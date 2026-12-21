# OCR ويندوز المدمج (Windows.Media.Ocr): بدون إنترنت. يطبع سطور النص UTF-8.
# الاستعمال: powershell -File ocr.ps1 <مسار الصورة> [auto|ar|en|…]
param([string]$Path, [string]$Lang = 'auto')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime] | Out-Null
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
function Read-With($engine) {
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  # ويندوز يرتّب الكلمات من اليسار؛ السطر العربي نعكس ترتيب كلماته
  @($result.Lines | ForEach-Object {
    $words = @($_.Words | ForEach-Object { $_.Text })
    if ($_.Text -match '[\u0600-\u06FF]') { [array]::Reverse($words) }
    $words -join ' '
  }) -join "`n"
}
function Score($text) { ([regex]::Matches($text, '\p{L}')).Count }
if ($Lang -ne 'auto') {
  $language = [Windows.Globalization.Language]::new($Lang)
  $engine = if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($language)) { [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language) } else { [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
  if (-not $engine) { Write-Error 'no_ocr_language'; exit 2 }
  Read-With $engine
  exit 0
}
# auto: العربية أولاً إن كانت الصورة عربية، وإلا أفضل نتيجة من كل لغات القراءة المثبتة على ويندوز
$best = ''
$langs = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages)
$ar = $langs | Where-Object { $_.LanguageTag -like 'ar*' } | Select-Object -First 1
if ($ar) {
  $best = Read-With ([Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($ar))
  if (([regex]::Matches($best, '[\u0600-\u06FF]')).Count -ge 10) { $best; exit 0 }
}
foreach ($l in $langs) {
  if ($ar -and $l.LanguageTag -eq $ar.LanguageTag) { continue }
  $text = Read-With ([Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($l))
  if ((Score $text) -gt (Score $best)) { $best = $text }
}
if (-not $langs.Count) { Write-Error 'no_ocr_language'; exit 2 }
$best

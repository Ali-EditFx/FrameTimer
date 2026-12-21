<#
  FrameTimer — one-click setup and launch for Windows 10/11 (x64).

  Run it via FrameTimer.cmd in the project folder (double-click). Each time it:
    1. checks Node.js and Python
    2. installs the app packages (npm) when they change
    3. creates the voice server environment (companion_hub\.venv) and its packages
    4. installs the NVIDIA libraries (cuBLAS + cuDNN) when the PC has an NVIDIA GPU, so Whisper runs on the GPU
    5. adds a Windows Firewall rule (once, asks for admin) so the phone can reach the PC on the local Wi-Fi
    6. builds FrameTimer.exe (only when the code has changed) and creates Desktop + Start Menu shortcuts with the app icon
    7. launches FrameTimer — the app then starts the voice/phone server by itself in the background

  Switches:
    -Dev           run in development mode (npm run dev) instead of the built app
    -SetupOnly     prepare everything without launching
    -SkipFirewall  do not touch the Windows Firewall
    -Rebuild       force rebuilding FrameTimer.exe
#>
param(
  [switch]$Dev,
  [switch]$SetupOnly,
  [switch]$SkipFirewall,
  [switch]$Rebuild
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$Root = Split-Path -Parent $PSScriptRoot
$Hub = Join-Path $Root 'companion_hub'
$VenvPython = Join-Path $Hub '.venv\Scripts\python.exe'
$AppDataDir = Join-Path $env:APPDATA 'FrameTimer'
$AppId = 'app.frametimer.desktop'
$FirewallRule = 'FrameTimer companion_hub'
$FirewallPorts = '48765-48774'
$ShortcutName = 'فريم تايمر'

$script:Warnings = New-Object System.Collections.Generic.List[string]
$script:Step = 0
$TotalSteps = 7

function Write-Step([string]$text) {
  $script:Step++
  Write-Host ''
  Write-Host ("[{0}/{1}] {2}" -f $script:Step, $TotalSteps, $text) -ForegroundColor Cyan
}
function Write-Ok([string]$text) { Write-Host "      OK  $text" -ForegroundColor Green }
function Write-Info([string]$text) { Write-Host "      ..  $text" -ForegroundColor Gray }
function Write-Warn([string]$text) {
  Write-Host "      !!  $text" -ForegroundColor Yellow
  $script:Warnings.Add($text) | Out-Null
}

function Show-ArabicMessage([string]$text, [string]$title = 'فريم تايمر') {
  try {
    Add-Type -AssemblyName System.Windows.Forms
    $rtl = [System.Windows.Forms.MessageBoxOptions]::RtlReading -bor [System.Windows.Forms.MessageBoxOptions]::RightAlign
    [System.Windows.Forms.MessageBox]::Show($text, $title, 'OK', 'Warning', 'Button1', $rtl) | Out-Null
  } catch { }
}

function Stop-WithError([string]$english, [string]$arabic, [string]$url = '') {
  Write-Host ''
  Write-Host "ERROR: $english" -ForegroundColor Red
  Show-ArabicMessage $arabic
  if ($url) { Start-Process $url }
  exit 1
}

# يشغّل أمراً خارجياً ويتوقف برسالة واضحة إذا فشل
function Invoke-Native([string]$exe, [string[]]$arguments, [string]$what) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) {
    Stop-WithError "$what failed (exit code $LASTEXITCODE). See the messages above." "فشل: $what`nراجع الرسائل في نافذة الأوامر."
  }
}

function Get-FileSha([string]$path) {
  return (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash
}

function Get-NewestWrite([string[]]$paths) {
  $newest = [datetime]::MinValue
  foreach ($p in $paths) {
    if (-not (Test-Path -LiteralPath $p)) { continue }
    $item = Get-Item -LiteralPath $p
    if ($item.PSIsContainer) {
      $f = Get-ChildItem -LiteralPath $p -Recurse -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
      if ($f -and $f.LastWriteTimeUtc -gt $newest) { $newest = $f.LastWriteTimeUtc }
    } elseif ($item.LastWriteTimeUtc -gt $newest) {
      $newest = $item.LastWriteTimeUtc
    }
  }
  return $newest
}

Write-Host '==============================================' -ForegroundColor DarkCyan
Write-Host '   FrameTimer  -  setup and launch' -ForegroundColor White
Write-Host '==============================================' -ForegroundColor DarkCyan
Write-Host "   $Root" -ForegroundColor DarkGray

if (-not [Environment]::Is64BitOperatingSystem) {
  Stop-WithError 'FrameTimer needs 64-bit Windows.' 'فريم تايمر يحتاج ويندوز 64 بت.'
}

# ------------------------------------------------------------------
Write-Step 'Checking Node.js and Python'
# ------------------------------------------------------------------
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  Stop-WithError 'Node.js is not installed. Install the LTS version from nodejs.org, then run FrameTimer.cmd again.' `
    "Node.js غير مثبت.`nثبّت نسخة LTS من nodejs.org ثم شغّل FrameTimer.cmd مرة ثانية." 'https://nodejs.org/'
}
$nodeVersion = (& node -v).Trim()
$nodeMajor = [int]($nodeVersion.TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 20) {
  Stop-WithError "Node.js $nodeVersion is too old (need 20 or newer)." "نسخة Node.js قديمة ($nodeVersion).`nثبّت نسخة 20 أو أحدث من nodejs.org." 'https://nodejs.org/'
}
Write-Ok "Node.js $nodeVersion"

# Python: مشغّل py أولاً، ثم python الحقيقي (ليس اختصار متجر Microsoft)
$pyExe = $null
$pyArgs = @()
if (Get-Command py -ErrorAction SilentlyContinue) {
  $pyExe = 'py'; $pyArgs = @('-3')
} else {
  $cmd = Get-Command python -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source -notmatch 'WindowsApps') { $pyExe = $cmd.Source }
}
if (-not (Test-Path -LiteralPath $VenvPython)) {
  if (-not $pyExe) {
    Stop-WithError 'Python is not installed. Install Python 3.11+ from python.org (tick "Add python.exe to PATH"), then run FrameTimer.cmd again.' `
      "Python غير مثبت.`nثبّت Python 3.11 أو أحدث من python.org`n(فعّل خيار Add python.exe to PATH) ثم شغّل FrameTimer.cmd مرة ثانية." 'https://www.python.org/downloads/windows/'
  }
  # بدون علامات تنصيص مزدوجة: PowerShell 5.1 يحذفها من وسائط البرامج الخارجية
  $pyVersion = (& $pyExe @pyArgs -c 'import sys; print(sys.version_info[0], sys.version_info[1], sep=chr(46))').Trim()
  $pyMinor = [int]($pyVersion.Split('.')[1])
  if ($pyVersion.Split('.')[0] -ne '3' -or $pyMinor -lt 10) {
    Stop-WithError "Python $pyVersion is too old (need 3.10 or newer)." "نسخة Python قديمة ($pyVersion).`nثبّت 3.11 أو أحدث من python.org." 'https://www.python.org/downloads/windows/'
  }
  Write-Ok "Python $pyVersion"
} else {
  Write-Ok ('Python environment ready (' + (& $VenvPython -c 'import sys; print(sys.version.split()[0])').Trim() + ')')
}

# ------------------------------------------------------------------
Write-Step 'App packages (npm)'
# ------------------------------------------------------------------
Push-Location $Root
try {
  # content hash of package.json + package-lock.json (timestamps are unreliable:
  # npm does not touch node_modules when nothing changed, which caused reinstall loops)
  $pkgStamp = Join-Path $Root 'node_modules\.ft-packages.sha256'
  $pkgHash = Get-FileSha (Join-Path $Root 'package.json')
  $lock = Join-Path $Root 'package-lock.json'
  if (Test-Path -LiteralPath $lock) { $pkgHash = $pkgHash + (Get-FileSha $lock) }
  $oldPkg = if (Test-Path -LiteralPath $pkgStamp) { (Get-Content -LiteralPath $pkgStamp -Raw).Trim() } else { '' }
  $needInstall = (-not (Test-Path -LiteralPath (Join-Path $Root 'node_modules\electron'))) -or ($oldPkg -ne $pkgHash)
  if ($needInstall) {
    Write-Info 'npm install (first time takes a few minutes)...'
    Invoke-Native 'npm.cmd' @('install', '--no-audit', '--no-fund', '--loglevel=error') 'npm install'
    # npm install may rewrite package-lock.json: stamp the final contents
    $pkgHash = Get-FileSha (Join-Path $Root 'package.json')
    if (Test-Path -LiteralPath $lock) { $pkgHash = $pkgHash + (Get-FileSha $lock) }
    Set-Content -LiteralPath $pkgStamp -Value $pkgHash -Encoding ASCII
    Write-Ok 'packages installed'
  } else {
    Write-Ok 'packages up to date'
  }
} finally {
  Pop-Location
}

# ------------------------------------------------------------------
Write-Step 'Voice + phone server (companion_hub)'
# ------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $VenvPython)) {
  Write-Info 'creating Python environment...'
  Invoke-Native $pyExe ($pyArgs + @('-m', 'venv', (Join-Path $Hub '.venv'))) 'python -m venv'
}
$reqFile = Join-Path $Hub 'requirements.txt'
$reqStamp = Join-Path $Hub '.venv\.ft-requirements.sha256'
$reqHash = Get-FileSha $reqFile
$stamp = if (Test-Path -LiteralPath $reqStamp) { (Get-Content -LiteralPath $reqStamp -Raw).Trim() } else { '' }
if ($stamp -ne $reqHash) {
  Write-Info 'installing server packages (first time takes a few minutes)...'
  Invoke-Native $VenvPython @('-m', 'pip', 'install', '--disable-pip-version-check', '-q', '-r', $reqFile) 'pip install -r requirements.txt'
  Set-Content -LiteralPath $reqStamp -Value $reqHash -Encoding ASCII
  Write-Ok 'server packages installed'
} else {
  Write-Ok 'server packages up to date'
}

# ------------------------------------------------------------------
Write-Step 'NVIDIA GPU acceleration for Whisper'
# ------------------------------------------------------------------
$gpu = $null
try {
  $gpu = Get-CimInstance Win32_VideoController -ErrorAction Stop | Where-Object { $_.Name -match 'NVIDIA' } | Select-Object -First 1
} catch { }
if (-not $gpu) {
  Write-Info 'no NVIDIA GPU found - Whisper will use the CPU (slower, still works)'
} else {
  Write-Info $gpu.Name
  $check = Join-Path $Hub 'gpu_check.py'
  & $VenvPython $check | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Info 'installing NVIDIA cuBLAS + cuDNN (about 1.2 GB, once)...'
    & $VenvPython -m pip install --disable-pip-version-check -q nvidia-cublas-cu12 'nvidia-cudnn-cu12==9.*'
    if ($LASTEXITCODE -ne 0) { Write-Warn 'NVIDIA libraries could not be installed - Whisper will use the CPU' }
    $result = (& $VenvPython $check)
    if ($LASTEXITCODE -eq 0) { Write-Ok 'Whisper will run on the GPU (CUDA)' }
    else { Write-Warn "GPU check failed: $result - update the NVIDIA driver; Whisper will use the CPU meanwhile" }
  } else {
    Write-Ok 'Whisper will run on the GPU (CUDA)'
  }
}

# ------------------------------------------------------------------
Write-Step 'Windows Firewall (phone on the same Wi-Fi)'
# ------------------------------------------------------------------
if ($SkipFirewall) {
  Write-Info 'skipped (-SkipFirewall)'
} else {
  $rule = $null
  try { $rule = Get-NetFirewallRule -DisplayName $FirewallRule -ErrorAction SilentlyContinue } catch { }
  if ($rule) {
    Write-Ok 'firewall rule present'
  } else {
    Write-Info 'Windows will ask for permission once - choose "Yes"...'
    $cmd = "New-NetFirewallRule -DisplayName '$FirewallRule' -Description 'FrameTimer: phone camera/file transfer on the local network' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $FirewallPorts -Profile Private | Out-Null"
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($cmd))
    try {
      $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -WindowStyle Hidden -PassThru -Wait `
        -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded)
      if ($p.ExitCode -eq 0) { Write-Ok "rule added (TCP $FirewallPorts, private networks only)" }
      else { Write-Warn 'firewall rule was not added - the phone may not connect' }
    } catch {
      Write-Warn 'firewall permission was declined - the phone may not connect (run FrameTimer.cmd again to retry)'
    }
  }
  try {
    $public = Get-NetConnectionProfile -ErrorAction Stop | Where-Object { $_.NetworkCategory -eq 'Public' -and $_.IPv4Connectivity -ne 'Disconnected' }
    foreach ($n in $public) {
      Write-Warn ("network '{0}' is Public - set it to Private (Settings > Network > Wi-Fi > {0}) so the phone can connect" -f $n.Name)
    }
  } catch { }
}

# ------------------------------------------------------------------
Write-Step 'Building FrameTimer'
# ------------------------------------------------------------------
# مكان الخادم لنسخة الـ exe (تقرأه عند التشغيل)
New-Item -ItemType Directory -Force -Path $AppDataDir | Out-Null
[System.IO.File]::WriteAllText((Join-Path $AppDataDir 'companion_hub_path.txt'), $Hub, (New-Object System.Text.UTF8Encoding($false)))

$version = (Get-Content -LiteralPath (Join-Path $Root 'package.json') -Raw | ConvertFrom-Json).version
$exe = Join-Path $Root "release\$version\win-unpacked\FrameTimer.exe"
$launchExe = $null
$launchArgs = ''

if ($Dev) {
  Write-Info 'development mode - skipping the build'
} else {
  $sources = @('src', 'electron', 'public', 'build', 'index.html', 'package.json', 'vite.config.mts', 'tsconfig.json') | ForEach-Object { Join-Path $Root $_ }
  $needBuild = $Rebuild -or -not (Test-Path -LiteralPath $exe)
  if (-not $needBuild) { $needBuild = (Get-NewestWrite $sources) -gt (Get-Item -LiteralPath $exe).LastWriteTimeUtc }

  if ($needBuild) {
    # كل عمليات البرنامج، ومنها العمليات الفرعية المتبقية التي لا يظهر مسارها، تُعرف من سطر تشغيلها
    $mine = { Get-CimInstance Win32_Process -Filter "Name='FrameTimer.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*$exe*" } }
    $running = & $mine
    if ($running) {
      Write-Info 'closing the running FrameTimer to update it...'
      $running | ForEach-Object { (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).CloseMainWindow() | Out-Null }
      Start-Sleep -Seconds 3
      & $mine | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
      Start-Sleep -Seconds 1
    }
    Push-Location $Root
    try {
      Write-Info 'compiling (about a minute)...'
      Invoke-Native 'npm.cmd' @('run', 'build', '--silent') 'npm run build'
      Write-Info 'packaging FrameTimer.exe...'
      & 'npx.cmd' electron-builder --win --dir --x64 --publish never
      if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $exe)) {
        Write-Warn 'packaging failed - FrameTimer will run through Electron directly this time'
      } else {
        Write-Ok "built $exe"
      }
    } finally {
      Pop-Location
    }
  } else {
    Write-Ok 'FrameTimer.exe is up to date'
  }

  if (Test-Path -LiteralPath $exe) {
    $launchExe = $exe
  } else {
    $launchExe = Join-Path $Root 'node_modules\electron\dist\electron.exe'
    $launchArgs = '"' + $Root + '"'
  }
}

# اختصارات سطح المكتب وقائمة ابدأ (بنفس معرّف التطبيق ⇒ التثبيت في شريط المهام يعمل صحيحاً)
if ($launchExe -and (Test-Path -LiteralPath $exe)) {
  try {
    if (-not ('FrameTimerSetup.Shortcut' -as [type])) {
      Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
namespace FrameTimerSetup {
  [ComImport, Guid("00021401-0000-0000-C000-000000000046")] class CShellLink { }
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
  interface IShellLinkW {
    void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder f, int c, IntPtr fd, uint fl);
    void GetIDList(out IntPtr p); void SetIDList(IntPtr p);
    void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int c);
    void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s);
    void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int c);
    void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s);
    void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int c);
    void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s);
    void GetHotkey(out short h); void SetHotkey(short h);
    void GetShowCmd(out int c); void SetShowCmd(int c);
    void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int c, out int i);
    void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s, int i);
    void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s, uint r);
    void Resolve(IntPtr h, uint f);
    void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s);
  }
  [StructLayout(LayoutKind.Sequential, Pack = 4)] struct PropertyKey { public Guid fmtid; public uint pid; }
  [StructLayout(LayoutKind.Explicit, Size = 16)] struct PropVariant { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; }
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99")]
  interface IPropertyStore {
    void GetCount(out uint c); void GetAt(uint i, out PropertyKey k);
    void GetValue(ref PropertyKey k, out PropVariant v); void SetValue(ref PropertyKey k, ref PropVariant v);
    void Commit();
  }
  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010b-0000-0000-C000-000000000046")]
  interface IPersistFile {
    void GetClassID(out Guid g); [PreserveSig] int IsDirty();
    void Load([MarshalAs(UnmanagedType.LPWStr)] string f, uint m);
    void Save([MarshalAs(UnmanagedType.LPWStr)] string f, bool r);
    void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string f);
    void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string f);
  }
  public static class Shortcut {
    public static void Create(string lnk, string target, string workDir, string description, string appId) {
      IShellLinkW link = (IShellLinkW)new CShellLink();
      link.SetPath(target);
      link.SetWorkingDirectory(workDir);
      link.SetIconLocation(target, 0);
      link.SetDescription(description);
      IPropertyStore store = (IPropertyStore)link;
      PropertyKey key = new PropertyKey();
      key.fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3");
      key.pid = 5; // System.AppUserModel.ID
      PropVariant pv = new PropVariant();
      pv.vt = 31; // VT_LPWSTR
      pv.p = Marshal.StringToCoTaskMemUni(appId);
      try { store.SetValue(ref key, ref pv); store.Commit(); }
      finally { Marshal.FreeCoTaskMem(pv.p); }
      ((IPersistFile)link).Save(lnk, true);
    }
  }
}
'@
    }
    $desc = 'FrameTimer - Pomodoro timer, tasks and focus for video editors'
    $targets = @(
      (Join-Path ([Environment]::GetFolderPath('Desktop')) "$ShortcutName.lnk"),
      (Join-Path ([Environment]::GetFolderPath('Programs')) "$ShortcutName.lnk")
    )
    foreach ($lnk in $targets) {
      [FrameTimerSetup.Shortcut]::Create($lnk, $exe, (Split-Path -Parent $exe), $desc, $AppId)
    }
    Write-Ok 'Desktop and Start Menu shortcuts ready (right-click the taskbar icon > Pin to taskbar)'
  } catch {
    Write-Warn "could not create shortcuts: $($_.Exception.Message)"
  }
}

# ------------------------------------------------------------------
Write-Step 'Launching'
# ------------------------------------------------------------------
if ($script:Warnings.Count -gt 0) {
  Write-Host ''
  Write-Host 'Notes:' -ForegroundColor Yellow
  foreach ($w in $script:Warnings) { Write-Host "  - $w" -ForegroundColor Yellow }
}

if ($SetupOnly) {
  Write-Ok 'setup complete (-SetupOnly: not launching)'
  exit 0
}

if ($Dev) {
  Write-Info 'npm run dev (close this window to stop)...'
  Push-Location $Root
  try { & 'npm.cmd' run dev } finally { Pop-Location }
  exit $LASTEXITCODE
}

if ($launchArgs) {
  Start-Process -FilePath $launchExe -ArgumentList $launchArgs -WorkingDirectory $Root
} else {
  Start-Process -FilePath $launchExe -WorkingDirectory (Split-Path -Parent $launchExe)
}
Write-Ok 'FrameTimer is starting - the voice and phone server starts with it automatically'
if ($script:Warnings.Count -gt 0) { Start-Sleep -Seconds 8 } else { Start-Sleep -Seconds 2 }
exit 0

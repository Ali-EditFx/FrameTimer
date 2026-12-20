/**
 * كاشف برامج المونتاج — مراقب النافذة النشطة لويندوز.
 *
 * الآلية منخفضة الاستهلاك:
 *  - عملية PowerShell واحدة طويلة العمر (وليس عملية جديدة كل مرة) تحمّل كود C# صغيراً عبر Add-Type.
 *  - حلقة C# تنام 2.5 ثانية وتستدعي GetForegroundWindow مباشرة (ميكروثوانٍ)، ولا تطبع سطراً إلا عند التغيّر.
 *  - المخرجات ASCII فقط (\uXXXX) ⇒ لا مشاكل ترميز مع العناوين العربية.
 *  - تنتهي العملية تلقائياً إذا مات التطبيق (مراقبة PID الأب) أو انكسر الـ pipe.
 *  - صفر اعتماديات Native ⇒ لا حاجة لإعادة بناء مع Electron.
 *
 * يصدّر onActiveWindowChange(cb) ليستخدمه focusGuard.ts بدون Polling ثانٍ.
 *
 * قناة أوامر عبر stdin لنفس العملية (بدون عمليات إضافية):
 *   interval <ms>   تسريع/إبطاء المراقبة (1 ثانية أثناء القفل الصارم)
 *   focus <hwnd>    إحضار نافذة للمقدمة (العودة لبرنامج المونتاج)
 *   minimize <hwnd> تصغير نافذة برنامج محظور (بدون إغلاقه ⇒ لا فقدان بيانات)
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { screen } from 'electron';
import type { ActiveWindowInfo, EditorAppType, EditorDetectorStatus, IpcResult, Unsubscribe } from '../src/types/app';
import { tr } from './lang';

/* ============================================================
 * التصنيف
 * ============================================================ */

const EDITOR_EXES: Record<string, EditorAppType> = {
  'afterfx.exe': 'after_effects',
  'adobe premiere pro.exe': 'premiere',
  'resolve.exe': 'davinci',
  'capcut.exe': 'capcut',
};

const BROWSER_EXES = new Set([
  'chrome.exe',
  'msedge.exe',
  'brave.exe',
  'firefox.exe',
  'opera.exe',
  'opera_gx.exe',
  'vivaldi.exe',
  'arc.exe',
]);

export function classifyProcess(processName: string): EditorAppType {
  return EDITOR_EXES[processName.toLowerCase()] ?? 'unknown';
}

export function isBrowserProcess(processName: string): boolean {
  return BROWSER_EXES.has(processName.toLowerCase());
}

/** أسماء تظهر في العنوان وليست مشاريع */
const NON_PROJECT_TITLES = /^(untitled( project)?|home|project manager|welcome|start|بدون عنوان|capcut)$/i;
const APP_NAME_SEGMENT =
  /^(adobe\s+)?(after effects|premiere( pro)?|davinci resolve( studio)?|capcut)(\s+\(?beta\)?)?(\s+\d{2,4}(\.\d+)*)?(\s+\(?beta\)?)?$/i;
const PROJECT_EXT = /\.(aep|aepx|prproj|drp)$/i;

/**
 * يستخرج اسم المشروع من عنوان النافذة وينظفه:
 *   "Adobe After Effects 2025 - C:\Work\Promo_v3.aep *"   → "Promo_v3"
 *   "Adobe Premiere - D:\Clients\Ad.prproj"               → "Ad"   (Premiere 2026)
 *   "DaVinci Resolve Studio - Wedding Edit"               → "Wedding Edit"
 *   "CapCut"                                              → undefined
 */
export function extractProjectName(app: EditorAppType, title: string): string | undefined {
  if (app === 'unknown' || !title) return undefined;

  const segments = title
    .split(/\s+[-–—|]\s+/)
    .map((s) => s.replace(/\s*\*+\s*$/, '').trim())
    .filter(Boolean);

  // أولوية: مقطع يحتوي امتداد مشروع
  let candidate = segments.find((s) => PROJECT_EXT.test(s));
  // وإلا: أول مقطع ليس اسم البرنامج نفسه
  if (!candidate) candidate = segments.find((s) => !APP_NAME_SEGMENT.test(s));
  if (!candidate) return undefined;

  const name = path.win32
    .basename(candidate)
    .replace(PROJECT_EXT, '')
    .replace(/[\s*]+$/, '')
    .trim();

  if (!name || NON_PROJECT_TITLES.test(name) || APP_NAME_SEGMENT.test(name)) return undefined;
  return name.slice(0, 160);
}

/* ============================================================
 * سكربت المراقبة (PowerShell + C#)
 * ============================================================ */

const CSHARP = String.raw`
using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class FtActiveWindow {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L; public int T; public int R; public int B; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowTextLengthW(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern IntPtr SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageNameW(IntPtr h, uint flags, StringBuilder s, ref uint size);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);

  static volatile int interval = 2500;

  // إحضار نافذة للمقدمة رغم قيود Windows على سرقة التركيز:
  // نربط مدخلات خيطنا بخيط النافذة الحالية مؤقتاً، ثم (احتياطياً) ضغطة Alt وهمية.
  static void Focus(IntPtr h) {
    if (!IsWindow(h)) return;
    if (IsIconic(h)) ShowWindow(h, 9); // SW_RESTORE
    uint dummy;
    uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out dummy);
    uint me = GetCurrentThreadId();
    bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
    try {
      BringWindowToTop(h);
      if (!SetForegroundWindow(h)) {
        keybd_event(0x12, 0, 0, UIntPtr.Zero);
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        SetForegroundWindow(h);
      }
    } finally {
      if (attached) AttachThreadInput(me, fgThread, false);
    }
  }

  static void ReadCommands() {
    try {
      string line;
      while ((line = Console.In.ReadLine()) != null) {
        try {
          string[] p = line.Trim().Split(' ');
          if (p.Length < 2) continue;
          long v = long.Parse(p[1]);
          if (p[0] == "interval") interval = (int)Math.Max(250, Math.Min(10000, v));
          else if (p[0] == "focus") Focus(new IntPtr(v));
          else if (p[0] == "minimize") { IntPtr h = new IntPtr(v); if (IsWindow(h)) ShowWindow(h, 6); } // SW_MINIMIZE
        } catch { }
      }
    } catch { }
  }

  static string Esc(string s) {
    var sb = new StringBuilder(s.Length + 8);
    foreach (char c in s) {
      if (c == '"' || c == '\\') { sb.Append('\\').Append(c); }
      else if (c < 0x20 || c > 0x7e) { sb.Append("\\u").Append(((int)c).ToString("x4")); }
      else { sb.Append(c); }
    }
    return sb.ToString();
  }

  static string ExePath(uint pid) {
    IntPtr h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
    if (h == IntPtr.Zero) return "";
    try {
      var sb = new StringBuilder(1024); uint n = 1024;
      return QueryFullProcessImageNameW(h, 0, sb, ref n) ? sb.ToString() : "";
    } finally { CloseHandle(h); }
  }

  public static void Run(int intervalMs, int parentPid) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { } // Per-Monitor v2 ⇒ إحداثيات حقيقية
    interval = intervalMs;
    var reader = new Thread(ReadCommands); reader.IsBackground = true; reader.Start();
    Process parent = null;
    try { parent = Process.GetProcessById(parentPid); } catch { }
    var output = Console.Out;
    string last = null; uint lastPid = 0; string lastExe = "";
    output.WriteLine("{\"ready\":true}"); output.Flush();

    while (true) {
      if (parent != null && parent.HasExited) return;
      try {
        IntPtr h = GetForegroundWindow();
        if (h != IntPtr.Zero) {
          uint pid; GetWindowThreadProcessId(h, out pid);
          int len = GetWindowTextLengthW(h);
          var title = new StringBuilder(Math.Min(Math.Max(len, 0), 1024) + 1);
          GetWindowTextW(h, title, title.Capacity);
          RECT r; GetWindowRect(h, out r);
          if (pid != lastPid) { lastExe = ExePath(pid); lastPid = pid; }
          string line = "{\"hwnd\":" + h.ToInt64() + ",\"pid\":" + pid + ",\"exe\":\"" + Esc(lastExe) +
            "\",\"title\":\"" + Esc(title.ToString()) + "\",\"l\":" + r.L + ",\"t\":" + r.T + ",\"r\":" + r.R + ",\"b\":" + r.B + "}";
          if (line != last) { last = line; output.WriteLine(line); output.Flush(); }
        }
      } catch (IOException) { return; }   // انكسر الـ pipe ⇒ التطبيق أُغلق
      catch (Exception) { }
      Thread.Sleep(interval);
    }
  }
}
`;

function buildScript(intervalMs: number, parentPid: number): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    "Add-Type -TypeDefinition @'",
    CSHARP,
    "'@",
    `[FtActiveWindow]::Run(${Math.round(intervalMs)}, ${parentPid})`,
  ].join('\n');
}

/* ============================================================
 * الحالة
 * ============================================================ */

type Listener = (info: ActiveWindowInfo) => void;
type StatusListener = (status: EditorDetectorStatus) => void;

interface RawWindow {
  ready?: boolean;
  hwnd: number;
  pid: number;
  exe: string;
  title: string;
  l: number;
  t: number;
  r: number;
  b: number;
}

const INTERVAL_MS = 2500;
/** أثناء القفل الصارم: كشف أسرع (نفس العملية، نفس الحلقة) */
export const FAST_INTERVAL_MS = 1000;
const RESTART_DELAYS = [2000, 5000, 15000, 30000, 60000];

const listeners = new Set<Listener>();
const statusListeners = new Set<StatusListener>();

let child: ChildProcessWithoutNullStreams | null = null;
let wanted = false;
let restartTimer: ReturnType<typeof setTimeout> | null = null;
let restartAttempt = 0;
let lastKey = '';
let lastWindow: ActiveWindowInfo | null = null;
let lastEditor: ActiveWindowInfo | null = null;
let lastError: string | undefined;
let stderrTail = '';
let currentInterval = INTERVAL_MS;

let autoShowOverlay = false;
/** البرامج التي أظهرنا لها النافذة المصغرة تلقائياً في هذه الجلسة (مرة واحدة لكل برنامج) */
const autoShownFor = new Set<EditorAppType>();
let onEditorActivated: ((info: ActiveWindowInfo) => void) | null = null;

/* ============================================================
 * الواجهة العامة
 * ============================================================ */

/** اشتراك في تغيّر النافذة النشطة (يُستدعى فقط عند تغيّر العملية/العنوان/الشاشة). */
export function onActiveWindowChange(cb: Listener): Unsubscribe {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function onDetectorStatusChange(cb: StatusListener): Unsubscribe {
  statusListeners.add(cb);
  return () => {
    statusListeners.delete(cb);
  };
}

export function configureDetector(options: { onEditorActivated?: (info: ActiveWindowInfo) => void }): void {
  onEditorActivated = options.onEditorActivated ?? null;
}

export function setAutoShowOverlay(enabled: boolean): void {
  autoShowOverlay = !!enabled;
  if (!autoShowOverlay) autoShownFor.clear();
  emitStatus();
}

export function getDetectorStatus(): EditorDetectorStatus {
  return {
    running: !!child && wanted,
    supported: process.platform === 'win32',
    intervalMs: currentInterval,
    lastWindow,
    lastEditor,
    autoShowOverlay,
    error: lastError,
  };
}

export function getLastEditorWindow(): ActiveWindowInfo | null {
  return lastEditor;
}

/** إرسال أمر لعملية المراقبة (focus / minimize / interval). false إن لم تكن تعمل. */
export function sendDetectorCommand(command: 'focus' | 'minimize' | 'interval', value: number): boolean {
  if (!child || !Number.isFinite(value)) return false;
  try {
    child.stdin.write(`${command} ${Math.trunc(value)}\n`);
    return true;
  } catch {
    return false;
  }
}

/** تغيير فترة المراقبة بدون إعادة تشغيل العملية */
export function setDetectorInterval(ms: number): void {
  currentInterval = Math.max(250, Math.min(10_000, Math.round(ms)));
  sendDetectorCommand('interval', currentInterval);
  emitStatus();
}

/** آخر نافذة نشطة معروفة (لإعادة التقييم عند انتهاء تصريح البحث مثلاً) */
export function getLastActiveWindow(): ActiveWindowInfo | null {
  return lastWindow;
}

export function startEditorDetector(): IpcResult {
  if (process.platform !== 'win32') {
    lastError = tr('كاشف البرامج يعمل على Windows فقط');
    emitStatus();
    return { ok: false, error: lastError };
  }
  wanted = true;
  restartAttempt = 0;
  if (!child) spawnMonitor();
  return { ok: true };
}

export function stopEditorDetector(): void {
  wanted = false;
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = null;
  killChild();
  emitStatus();
}

/* ============================================================
 * التنفيذ الداخلي
 * ============================================================ */

function emitStatus(): void {
  const status = getDetectorStatus();
  for (const l of statusListeners) {
    try {
      l(status);
    } catch {
      /* تجاهل */
    }
  }
}

function killChild(): void {
  const c = child;
  child = null;
  if (!c) return;
  c.stdout.removeAllListeners();
  c.stderr.removeAllListeners();
  c.removeAllListeners();
  try {
    c.kill();
  } catch {
    /* انتهت مسبقاً */
  }
}

function spawnMonitor(): void {
  const script = buildScript(currentInterval, process.pid);
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  stderrTail = '';

  let proc: ChildProcessWithoutNullStreams;
  try {
    proc = spawn(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, stdio: 'pipe' },
    );
  } catch (err) {
    lastError = tr('تعذر تشغيل PowerShell: {0}', err instanceof Error ? err.message : String(err));
    scheduleRestart();
    return;
  }
  child = proc;

  const rl = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity });
  rl.on('line', handleLine);

  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (chunk: string) => {
    stderrTail = (stderrTail + chunk).slice(-600);
  });

  proc.on('error', (err) => {
    lastError = err.message;
  });

  proc.on('exit', (code) => {
    rl.close();
    if (child !== proc) return; // أوقفناها عمداً
    child = null;
    if (wanted) {
      lastError = tr('توقف المراقب (code {0}){1}', code ?? '?', stderrTail ? `: ${stderrTail.trim().split('\n').pop()}` : '');
      scheduleRestart();
    }
    emitStatus();
  });
}

function scheduleRestart(): void {
  if (!wanted || restartTimer) return;
  if (restartAttempt >= RESTART_DELAYS.length) {
    wanted = false;
    emitStatus();
    return;
  }
  const delay = RESTART_DELAYS[restartAttempt++];
  restartTimer = setTimeout(() => {
    restartTimer = null;
    if (wanted && !child) spawnMonitor();
  }, delay);
}

function handleLine(line: string): void {
  if (!line.startsWith('{')) return;
  let raw: RawWindow;
  try {
    raw = JSON.parse(line) as RawWindow;
  } catch {
    return;
  }

  if (raw.ready) {
    restartAttempt = 0;
    lastError = undefined;
    emitStatus();
    return;
  }

  const info = toInfo(raw);
  const key = `${info.pid}|${info.processName}|${info.title}|${info.displayId ?? ''}`;
  if (key === lastKey) return; // تغيّر في الإحداثيات فقط على نفس الشاشة
  lastKey = key;
  lastWindow = info;

  if (info.app !== 'unknown') {
    lastEditor = info;
    maybeAutoShowOverlay(info);
  }

  for (const l of listeners) {
    try {
      l(info);
    } catch (err) {
      console.error('[editorDetector] listener error', err);
    }
  }
}

function toInfo(raw: RawWindow): ActiveWindowInfo {
  const processName = raw.exe ? path.win32.basename(raw.exe) : '';
  const app = classifyProcess(processName);

  let displayId: number | undefined;
  const width = raw.r - raw.l;
  const height = raw.b - raw.t;
  if (width > 0 && height > 0 && raw.l > -30000) {
    try {
      const dip = screen.screenToDipRect(null, { x: raw.l, y: raw.t, width, height });
      displayId = screen.getDisplayMatching(dip).id;
    } catch {
      /* الشاشة غير متاحة لحظياً */
    }
  }

  return {
    processName,
    title: raw.title,
    app,
    projectName: extractProjectName(app, raw.title),
    pid: raw.pid,
    displayId,
    isBrowser: isBrowserProcess(processName),
    isSelf: raw.pid === process.pid,
    hwnd: raw.hwnd,
    exePath: raw.exe || undefined,
    timestamp: Date.now(),
  };
}

function maybeAutoShowOverlay(info: ActiveWindowInfo): void {
  if (!autoShowOverlay || !onEditorActivated || autoShownFor.has(info.app)) return;
  autoShownFor.add(info.app);
  try {
    onEditorActivated(info);
  } catch {
    /* تجاهل */
  }
}

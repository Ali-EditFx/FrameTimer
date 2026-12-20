/**
 * حارس التركيز الصارم (العملية الرئيسية).
 *
 *  - صفر Polling إضافي: يشترك في editorDetector.onActiveWindowChange، ويطلب منه فقط تسريع
 *    نفس حلقته إلى ثانية واحدة أثناء الجلسة المقفلة (ثم يرجعها 2.5 ثانية).
 *  - القرار لكل نافذة نشطة (evaluateWindow — دالة نقية قابلة للاختبار):
 *      فريم تايمر نفسه / برامج المونتاج / القائمة البيضاء  ⇒ مسموح دائماً
 *      القائمة السوداء أو لعبة من مجلدات Steam/Epic/Riot...  ⇒ مخالفة + تصغير نافذتها (بدون قتل العملية)
 *      متصفح                                                 ⇒ مسموح، لكن العنوان يُفحص بكلمات الترفيه
 *      غير ذلك                                               ⇒ محايد، أو ممنوع بالقفل العام (strict)
 *  - المخالفة: درع فوري (النافذة الرئيسية فوق كل شيء) + مهلة 5 ثوانٍ للعودة لبرنامج المونتاج قبل الخصم.
 *  - تصريح بحث تعليمي: 3 دقائق للمتصفح، مرتان لكل جلسة.
 *  - وضع الرندر: لا عقوبة على الخمول، ويبقى حظر الألعاب والمواقع.
 *  - لا شيء هنا يمكن أن يعلّق Windows: لا Hooks للنظام، لا قتل عمليات، لا حجب شبكة.
 */
import { BrowserWindow, powerMonitor, screen } from 'electron';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { IPC } from '../src/types/ipc';
import type {
  ActiveWindowInfo,
  FocusGuardStatus,
  FocusLockConfig,
  FocusViolation,
  IpcResult,
  OpenApp,
  ResearchPassState,
} from '../src/types/app';
import {
  FAST_INTERVAL_MS,
  classifyProcess,
  getLastActiveWindow,
  getLastEditorWindow,
  isBrowserProcess,
  onActiveWindowChange,
  sendDetectorCommand,
  setDetectorInterval,
} from './editorDetector';
import {
  DEFAULT_ALLOWED_APPS,
  DEFAULT_BLOCKED_APPS,
  DEFAULT_BLOCKED_KEYWORDS,
  IDLE_LIMIT_SEC,
  RESEARCH_PASSES_PER_SESSION,
  RESEARCH_PASS_MS,
  RETURN_GRACE_MS,
  SYSTEM_APPS,
} from '../src/data/focusDefaults';
import { tr } from './lang';

/* ============================================================
 * الثوابت والقوائم الافتراضية
 * ============================================================ */

const IDLE_CHECK_MS = 30_000;
const NORMAL_INTERVAL_MS = 2500;
/** حماية: لا جلسة مقفلة أطول من 4 ساعات حتى لو تعطلت الواجهة */
const WATCHDOG_MS = 4 * 60 * 60_000;

export { DEFAULT_ALLOWED_APPS, DEFAULT_BLOCKED_APPS, DEFAULT_BLOCKED_KEYWORDS };

/** مجلدات تثبيت الألعاب ⇒ أي برنامج منها يُعامل كلعبة محظورة */
const GAME_PATH_HINTS = [
  '\\steamapps\\common\\',
  '\\epic games\\',
  '\\riot games\\',
  '\\ubisoft game launcher\\games\\',
  '\\gog galaxy\\games\\',
  '\\gog games\\',
  '\\xboxgames\\',
  '\\ea games\\',
  '\\battle.net\\',
];

const FRIENDLY_APP: Record<string, string> = {
  'steam.exe': 'Steam',
  'epicgameslauncher.exe': 'Epic Games',
  'discord.exe': 'Discord',
  'playnite.desktopapp.exe': 'Playnite',
  'ubisoftconnect.exe': 'Ubisoft Connect',
  'riotclientservices.exe': 'Riot Client',
  'chrome.exe': 'Chrome',
  'msedge.exe': 'Edge',
  'brave.exe': 'Brave',
  'firefox.exe': 'Firefox',
  'opera.exe': 'Opera',
  'opera_gx.exe': 'Opera GX',
  'vivaldi.exe': 'Vivaldi',
  'arc.exe': 'Arc',
};

/* ============================================================
 * المطابقة (دوال نقية)
 * ============================================================ */

export const normalizeExe = (name: string): string => {
  const n = name.trim().toLowerCase();
  return n && !n.endsWith('.exe') ? `${n}.exe` : n;
};

export const friendlyAppName = (processName: string): string =>
  FRIENDLY_APP[processName.toLowerCase()] ?? processName.replace(/\.exe$/i, '');

/** علامات الاتجاه الخفية التي تضيفها المتصفحات للعناوين العربية */
const BIDI_MARKS = /[‎‏‪-‮⁦-⁩​]/g;
/** فواصل أجزاء العنوان: " - "  " | "  " — "  " • "  " : "  " / " */
const SEGMENT_SPLIT = /\s+[-–—|•·:/]\s+/;
/** صفحات محركات البحث مسموحة دائماً (الممنتج يبحث عن شرح أو خط) */
const SEARCH_SEGMENT = /^(google search|بحث google|البحث في google|bing|microsoft bing|duckduckgo|ecosia|yandex|startpage|brave search|search)$/;

export function titleSegments(title: string): string[] {
  return title
    .replace(BIDI_MARKS, '')
    .split(SEGMENT_SPLIT)
    .map((s) =>
      s
        .trim()
        .replace(/^\(\d+\+?\)\s*/, '') // عدادات الإشعارات "(3) Facebook"
        .toLowerCase(),
    )
    .filter(Boolean);
}

/** "X /" أو "x" ⇒ "x" ؛ مسافات زائدة ⇒ واحدة */
export const normalizeKeyword = (k: string): string =>
  k
    .replace(BIDI_MARKS, '')
    .replace(/[\s/|]+$/g, '')
    .replace(/^[\s/|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** شكل العرض للكلمة المطابقة ("X /" ⇒ "X") */
const displayKeyword = (raw: string): string => raw.replace(BIDI_MARKS, '').replace(/[\s/|]+$/g, '').trim() || raw.trim();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const DEFAULT_KEYWORD_SET = new Set(DEFAULT_BLOCKED_KEYWORDS.map(normalizeKeyword));

/**
 * هل عنوان نافذة المتصفح لموقع ترفيهي؟ ترجع الكلمة المطابقة أو null.
 * مطابقة ذكية بالأجزاء لتجنب الإيجابيات الكاذبة:
 *   "Lofi beats - YouTube - Google Chrome"            ⇒ YouTube   (جزء = الكلمة)
 *   "Name • Instagram photos and videos"              ⇒ Instagram (جزء يبدأ بالكلمة، للكلمات ≥ 6 أحرف)
 *   "Home / X"                                         ⇒ X         (الكلمات القصيرة: تطابق تام فقط)
 *   "after effects tutorial youtube - بحث Google"      ⇒ null      (صفحة بحث)
 *   "Kick drum samples - Splice"                       ⇒ null      ("Kick" قصيرة ⇒ لا مطابقة جزئية)
 *   "Post title : r/AfterEffects"                      ⇒ Reddit
 * الكلمات التي يضيفها المستخدم تطابق أيضاً ككلمة كاملة في أي مكان من العنوان.
 */
export function matchBlockedKeyword(title: string, keywords: string[]): string | null {
  if (!title) return null;
  const segments = titleSegments(title);
  if (segments.some((s) => SEARCH_SEGMENT.test(s))) return null;
  const cleanTitle = title.replace(BIDI_MARKS, '');

  for (const raw of keywords) {
    const k = normalizeKeyword(raw);
    if (!k) continue;

    if (segments.some((s) => s === k)) return displayKeyword(raw);
    if (k.length >= 6 && segments.some((s) => s.startsWith(`${k} `))) return displayKeyword(raw);
    if (k === 'reddit' && segments.some((s) => /^r\/[a-z0-9_]{2,}$/.test(s))) return displayKeyword(raw);

    if (!DEFAULT_KEYWORD_SET.has(k) && k.length >= 3) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(k)}($|[^\\p{L}\\p{N}])`, 'iu');
      if (re.test(cleanTitle)) return displayKeyword(raw);
    }
  }
  return null;
}

export function isGamePath(exePath: string | undefined): boolean {
  if (!exePath) return false;
  const p = exePath.toLowerCase();
  return GAME_PATH_HINTS.some((h) => p.includes(h));
}

/** اسم اللعبة = المجلد الذي يلي مجلد المكتبة مباشرة ("...\steamapps\common\Counter-Strike\bin\x.exe" ⇒ "Counter-Strike") */
export function gameNameFromPath(exePath: string): string {
  const lower = exePath.toLowerCase();
  for (const hint of GAME_PATH_HINTS) {
    const i = lower.indexOf(hint);
    if (i >= 0) {
      const rest = exePath.slice(i + hint.length);
      const folder = rest.split('\\')[0];
      if (folder && !/\.exe$/i.test(folder)) return folder;
    }
  }
  return path.win32.basename(exePath).replace(/\.exe$/i, '');
}

/** كل برامج Adobe (فوتوشوب، ميديا إنكودر، كرييتف كلاود…) من مجلد التثبيت */
const isAdobePath = (exePath: string | undefined): boolean =>
  !!exePath && /\\program files( \(x86\))?\\(common files\\)?adobe\\/i.test(exePath);
const SYSTEM_SET = new Set(SYSTEM_APPS);

export type GuardVerdict =
  | { action: 'allow'; reason: 'self' | 'editor' | 'allowed_list' | 'browser' | 'research_pass' | 'neutral' }
  | { action: 'block'; kind: 'blocked_app' | 'blocked_site'; matched: string; label: string; minimize: boolean };

/** القرار لنافذة نشطة واحدة (نقي: بدون أي آثار جانبية) */
export function evaluateWindow(
  info: Pick<ActiveWindowInfo, 'processName' | 'title' | 'isSelf' | 'exePath'>,
  config: Pick<FocusLockConfig, 'allowedApps' | 'blockedApps' | 'blockedBrowserKeywords' | 'strict' | 'allowGames'>,
  researchPassActive: boolean,
): GuardVerdict {
  const exe = normalizeExe(info.processName || '');
  if (info.isSelf) return { action: 'allow', reason: 'self' };
  if (!exe) return { action: 'allow', reason: 'neutral' };
  if (classifyProcess(exe) !== 'unknown') return { action: 'allow', reason: 'editor' };

  const allowed = new Set(config.allowedApps.map(normalizeExe));
  if (allowed.has(exe)) return { action: 'allow', reason: 'allowed_list' };

  const blocked = new Set(config.blockedApps.map(normalizeExe));
  if (blocked.has(exe)) {
    return { action: 'block', kind: 'blocked_app', matched: info.processName, label: friendlyAppName(info.processName), minimize: true };
  }
  if (!config.allowGames && isGamePath(info.exePath)) {
    const name = info.exePath ? gameNameFromPath(info.exePath) : friendlyAppName(exe);
    return { action: 'block', kind: 'blocked_app', matched: info.processName, label: tr('لعبة: {0}', name), minimize: true };
  }

  if (config.strict) {
    if (SYSTEM_SET.has(exe) || isAdobePath(info.exePath)) return { action: 'allow', reason: 'allowed_list' };
    if (researchPassActive && isBrowserProcess(exe)) return { action: 'allow', reason: 'research_pass' };
    // تطبيقات المتجر كلها باسم ApplicationFrameHost ⇒ نعرض عنوان النافذة
    const label = exe === 'applicationframehost.exe' && info.title ? info.title : friendlyAppName(info.processName);
    return { action: 'block', kind: 'blocked_app', matched: info.processName, label, minimize: true };
  }

  if (isBrowserProcess(exe)) {
    if (researchPassActive) return { action: 'allow', reason: 'research_pass' };
    const hit = matchBlockedKeyword(info.title, config.blockedBrowserKeywords);
    if (hit) {
      return {
        action: 'block',
        kind: 'blocked_site',
        matched: hit,
        label: tr('{0} في {1}', hit, friendlyAppName(exe)),
        minimize: false, // لا نصغّر المتصفح: قد تكون فيه تحميلات خطوط وصوتيات
      };
    }
    return { action: 'allow', reason: 'browser' };
  }
  return { action: 'allow', reason: 'neutral' };
}

/* ============================================================
 * الحالة
 * ============================================================ */

interface ShieldRestore {
  wasMinimized: boolean;
  wasVisible: boolean;
  bounds: Electron.Rectangle | null;
}

let config: FocusLockConfig = {
  isLocked: false,
  secondScreenMode: 'full_lock',
  blockedApps: DEFAULT_BLOCKED_APPS,
  blockedBrowserKeywords: DEFAULT_BLOCKED_KEYWORDS,
  allowedApps: DEFAULT_ALLOWED_APPS,
  isRenderMode: false,
  renderModeUntil: null,
  strict: false,
  inSession: true,
};

let active = false;
let getMainWindow: () => BrowserWindow | null = () => null;
let onStopped: (reason: FocusGuardStatus['stoppedBy']) => void = () => undefined;
let getCurtainCount: () => number = () => 0;

let pending: FocusViolation | null = null;
let pendingHwnd: number | undefined;
let graceTimer: ReturnType<typeof setTimeout> | null = null;
let passesLeft = RESEARCH_PASSES_PER_SESSION;
let passUntil: number | null = null;
let passTimer: ReturnType<typeof setTimeout> | null = null;
let idleTimer: ReturnType<typeof setInterval> | null = null;
let watchdog: ReturnType<typeof setTimeout> | null = null;
let offDetector: (() => void) | null = null;
let shieldRestore: ShieldRestore | null = null;
let seq = 0;

export function configureFocusGuard(deps: {
  getMainWindow: () => BrowserWindow | null;
  /** تُستدعى عند إيقاف الحارس من جهة main (مخرج طوارئ/حماية) لإزالة الستارة */
  onStopped?: (reason: FocusGuardStatus['stoppedBy']) => void;
  getCurtainCount?: () => number;
}): void {
  getMainWindow = deps.getMainWindow;
  if (deps.onStopped) onStopped = deps.onStopped;
  if (deps.getCurtainCount) getCurtainCount = deps.getCurtainCount;
}

const researchState = (): ResearchPassState => ({
  remaining: passesLeft,
  activeUntil: passUntil && passUntil > Date.now() ? passUntil : null,
});

export function getGuardStatus(stoppedBy?: FocusGuardStatus['stoppedBy']): FocusGuardStatus {
  return { active, research: researchState(), stoppedBy, curtainDisplays: getCurtainCount() };
}

function send(channel: string, payload: unknown): void {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

const emitViolation = (v: FocusViolation) => send(IPC.guardViolation, v);
export const emitGuardStatus = (stoppedBy?: FocusGuardStatus['stoppedBy']) => send(IPC.guardStatus, getGuardStatus(stoppedBy));

/** إعدادات من الواجهة (قوائم + وضع الرندر) — تُعقّم قبل الاستخدام */
export function setGuardConfig(next: FocusLockConfig): IpcResult {
  const list = (v: unknown, fallback: string[]) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 120)).slice(0, 200) : fallback;
  const wasInSession = config.inSession;
  config = {
    ...config,
    ...next,
    strict: next?.strict === true,
    allowGames: next?.allowGames === true,
    inSession: next?.inSession !== false,
    blockedApps: list(next?.blockedApps, DEFAULT_BLOCKED_APPS),
    allowedApps: list(next?.allowedApps, DEFAULT_ALLOWED_APPS),
    blockedBrowserKeywords: list(next?.blockedBrowserKeywords, DEFAULT_BLOCKED_KEYWORDS),
    isRenderMode: !!next?.isRenderMode,
    renderModeUntil: typeof next?.renderModeUntil === 'number' ? next.renderModeUntil : null,
  };
  // القفل الدائم: كل جلسة تركيز جديدة تبدأ بتصاريحها وحمايتها
  if (active && config.inSession !== wasInSession) {
    if (config.inSession) passesLeft = RESEARCH_PASSES_PER_SESSION;
    armWatchdog();
    emitGuardStatus();
  }
  return { ok: true };
}

const renderModeActive = () =>
  config.isRenderMode && (config.renderModeUntil == null || config.renderModeUntil > Date.now());

/* ============================================================
 * الدرع: إحضار النافذة الرئيسية فوق كل شيء ثم إرجاعها كما كانت
 * ============================================================ */

function nativeHandle(win: BrowserWindow): number | null {
  try {
    const buf = win.getNativeWindowHandle();
    return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0);
  } catch {
    return null;
  }
}

function presentShield(displayId?: number): void {
  const win = getMainWindow();
  if (!win || win.isDestroyed()) return;

  if (!shieldRestore) {
    shieldRestore = { wasMinimized: win.isMinimized(), wasVisible: win.isVisible(), bounds: null };
  }
  if (win.isMinimized()) win.restore();

  // نقل النافذة لشاشة المخالفة إن كانت على شاشة أخرى (ثم نعيدها بعد الحل)
  if (displayId !== undefined && !win.isMaximized() && !win.isFullScreen()) {
    const target = screen.getAllDisplays().find((d) => d.id === displayId);
    const current = screen.getDisplayMatching(win.getBounds());
    if (target && target.id !== current.id) {
      if (!shieldRestore.bounds) shieldRestore.bounds = win.getBounds();
      const b = win.getBounds();
      const w = Math.min(b.width, target.workArea.width);
      const h = Math.min(b.height, target.workArea.height);
      win.setBounds({
        x: Math.round(target.workArea.x + (target.workArea.width - w) / 2),
        y: Math.round(target.workArea.y + (target.workArea.height - h) / 2),
        width: w,
        height: h,
      });
    }
  }

  win.setAlwaysOnTop(true, 'screen-saver');
  win.show();
  win.moveTop();
  win.focus();
  // Windows يمنع سرقة التركيز من الخلفية ⇒ نطلبها عبر نفس عملية المراقبة
  const hwnd = nativeHandle(win);
  if (hwnd) sendDetectorCommand('focus', hwnd);
}

function releaseShield(restoreWindow: boolean): void {
  const win = getMainWindow();
  const restore = shieldRestore;
  shieldRestore = null;
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(false);
  if (!restore || !restoreWindow) return;
  if (restore.bounds) win.setBounds(restore.bounds);
  if (restore.wasMinimized) win.minimize();
  else if (!restore.wasVisible) win.hide();
}

/* ============================================================
 * المخالفات
 * ============================================================ */

function clearGrace(): void {
  if (graceTimer) clearTimeout(graceTimer);
  graceTimer = null;
}

function raiseViolation(info: ActiveWindowInfo | null, verdict: Extract<GuardVerdict, { action: 'block' }> | null, idle = false): void {
  // مخالفة قائمة لم تُحل بعد ⇒ لا مخالفة جديدة، فقط نعيد إظهار الدرع (ونصغّر البرنامج المحظور مجدداً)
  if (pending) {
    if (verdict?.minimize && info?.hwnd) sendDetectorCommand('minimize', info.hwnd);
    presentShield(info?.displayId);
    return;
  }

  const now = Date.now();
  const minimized = !!verdict?.minimize && !!info?.hwnd && sendDetectorCommand('minimize', info.hwnd);
  pending = {
    id: `vio_${now.toString(36)}_${(++seq).toString(36)}`,
    kind: idle ? 'idle' : verdict!.kind,
    processName: info?.processName ?? '',
    windowTitle: (info?.title ?? '').slice(0, 300),
    matched: idle ? tr('خمول') : verdict!.matched,
    label: idle ? tr('لا حركة منذ {0} دقائق', Math.round(IDLE_LIMIT_SEC / 60)) : verdict!.label,
    createdAt: now,
    deadline: now + RETURN_GRACE_MS,
    resolved: false,
    penalized: false,
    minimized,
  };
  pendingHwnd = info?.hwnd;
  emitViolation(pending);
  presentShield(info?.displayId);

  clearGrace();
  if (!config.inSession) return; // خارج جلسة التركيز: منع بدون خصم
  graceTimer = setTimeout(() => {
    graceTimer = null;
    if (!pending || pending.resolved) return;
    pending = { ...pending, penalized: true };
    emitViolation(pending);
  }, RETURN_GRACE_MS);
}

function resolvePending(resolution: NonNullable<FocusViolation['resolution']>, restoreWindow: boolean): void {
  clearGrace();
  if (!pending) {
    if (shieldRestore) releaseShield(restoreWindow);
    return;
  }
  pending = { ...pending, resolved: true, resolution };
  emitViolation(pending);
  pending = null;
  pendingHwnd = undefined;
  releaseShield(restoreWindow);
}

function handleWindow(info: ActiveWindowInfo): void {
  if (!active) return;
  const verdict = evaluateWindow(info, config, researchState().activeUntil !== null);

  if (verdict.action === 'block') {
    raiseViolation(info, verdict);
    return;
  }
  // العودة لبرنامج المونتاج تحل المخالفة (الدرع يُغلق والنافذة الرئيسية ترجع لحالتها)
  // (بالقفل العام: الرجوع لأي برنامج بقائمة المسموح يكفي)
  const back = verdict.reason === 'editor' || (config.strict && verdict.reason === 'allowed_list' && !SYSTEM_SET.has(normalizeExe(info.processName)));
  if (back && pending) resolvePending('returned', true);
}

/* ============================================================
 * دورة الحياة
 * ============================================================ */

function startIdleWatch(): void {
  stopIdleWatch();
  idleTimer = setInterval(() => {
    if (!active || !config.inSession || pending || renderModeActive()) return; // وضع الرندر: لا عقوبة على الخمول
    let idleSec = 0;
    try {
      idleSec = powerMonitor.getSystemIdleTime();
    } catch {
      return;
    }
    if (idleSec >= IDLE_LIMIT_SEC) raiseViolation(getLastActiveWindow(), null, true);
  }, IDLE_CHECK_MS);
}

function stopIdleWatch(): void {
  if (idleTimer) clearInterval(idleTimer);
  idleTimer = null;
}

function clearPass(): void {
  if (passTimer) clearTimeout(passTimer);
  passTimer = null;
  passUntil = null;
}

/** حماية الـ 4 ساعات تخص جلسة التركيز (القفل الدائم خارجها ينطفي عادي من الزر) */
function armWatchdog(): void {
  if (watchdog) clearTimeout(watchdog);
  watchdog = config.inSession ? setTimeout(() => stopFocusGuard('watchdog'), WATCHDOG_MS) : null;
}

const LIST_APPS_PS =
  '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { $_.ProcessName + [char]9 + $_.MainWindowTitle }';

/** البرامج اللي عندها نافذة ظاهرة الآن */
export function listOpenApps(): Promise<OpenApp[]> {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', LIST_APPS_PS], { windowsHide: true, timeout: 10_000, encoding: 'utf8' }, (_err, out) => {
      const seen = new Map<string, OpenApp>();
      for (const line of String(out ?? '').split(/\r?\n/)) {
        const [name, title] = line.split('\t');
        if (!name || !title) continue;
        const exe = `${name}.exe`;
        if (!SYSTEM_SET.has(exe.toLowerCase()) && !seen.has(exe)) seen.set(exe, { exe, title: title.slice(0, 120) });
      }
      resolve([...seen.values()]);
    });
  });
}

export function startFocusGuard(): IpcResult<ResearchPassState> {
  if (!active) {
    active = true;
    passesLeft = RESEARCH_PASSES_PER_SESSION;
    clearPass();
    offDetector = onActiveWindowChange(handleWindow);
    setDetectorInterval(FAST_INTERVAL_MS);
    startIdleWatch();
    armWatchdog();
    // تقييم النافذة الحالية فوراً (قد يكون YouTube مفتوحاً لحظة بدء الجلسة)
    const current = getLastActiveWindow();
    if (current) handleWindow(current);
  }
  emitGuardStatus();
  return { ok: true, data: researchState() };
}

/** إيقاف كامل ونظيف (نهاية الجلسة / مخرج الطوارئ / إغلاق التطبيق / حماية) */
export function stopFocusGuard(stoppedBy: FocusGuardStatus['stoppedBy'] = 'renderer'): void {
  const wasActive = active;
  active = false;
  offDetector?.();
  offDetector = null;
  stopIdleWatch();
  clearPass();
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  resolvePending(stoppedBy === 'emergency_exit' ? 'emergency_exit' : 'session_end', false);
  if (wasActive) setDetectorInterval(NORMAL_INTERVAL_MS);
  if (stoppedBy !== 'renderer') onStopped(stoppedBy);
  emitGuardStatus(stoppedBy);
}

export function grantResearchPass(): IpcResult<ResearchPassState> {
  if (!active) return { ok: false, error: tr('القفل الصارم غير مفعّل') };
  if (researchState().activeUntil) return { ok: true, data: researchState() };
  if (passesLeft <= 0) return { ok: false, error: tr('استهلكت تصريحي البحث لهذه الجلسة') };

  passesLeft -= 1;
  passUntil = Date.now() + RESEARCH_PASS_MS;
  const browserHwnd = pending?.kind === 'blocked_site' ? pendingHwnd : undefined;
  if (pending?.kind === 'blocked_site') resolvePending('research_pass', false);
  // إرجاع المستخدم لصفحة الشرح مباشرة
  if (browserHwnd) sendDetectorCommand('focus', browserHwnd);

  passTimer = setTimeout(() => {
    passTimer = null;
    passUntil = null;
    emitGuardStatus();
    // انتهى التصريح وهو ما زال على YouTube ⇒ يُقيَّم فوراً (الكاشف لا يبلغ إلا عند التغيّر)
    const current = getLastActiveWindow();
    if (active && current) handleWindow(current);
  }, RESEARCH_PASS_MS);

  emitGuardStatus();
  return { ok: true, data: researchState() };
}

export function emergencyExit(reason: unknown): IpcResult {
  if (typeof reason !== 'string' || reason.trim().length < 5) {
    return { ok: false, error: tr('اكتب سبب الخروج (5 أحرف على الأقل)') };
  }
  stopFocusGuard('emergency_exit');
  return { ok: true };
}

/** زر «العودة للمونتاج»: يفك تثبيت الدرع ثم يحضر آخر نافذة برنامج مونتاج */
export function focusLastEditor(): IpcResult {
  const editor = getLastEditorWindow();
  if (!editor?.hwnd) return { ok: false, error: tr('لم يُكتشف برنامج مونتاج مفتوح — افتحه ثم ارجع') };
  const win = getMainWindow();
  // الدرع يبقى ظاهراً لكن بدون «فوق الكل» حتى يتقدم برنامج المونتاج عليه
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(false);
  const sent = sendDetectorCommand('focus', editor.hwnd);
  return sent ? { ok: true } : { ok: false, error: tr('كاشف البرامج متوقف') };
}

export const isFocusGuardActive = (): boolean => active;

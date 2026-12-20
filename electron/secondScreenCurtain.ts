/**
 * ستارة الشاشة الثانية — تغطي كل شاشة غير «شاشة العمل» أثناء جلسة التركيز المقفلة.
 *
 *  - شاشة العمل = الشاشة التي عليها آخر نافذة برنامج مونتاج (وإلا الشاشة الرئيسية).
 *  - نافذة لكل شاشة أخرى: fullscreen، بدون إطار، alwaysOnTop بمستوى 'screen-saver'، لا تأخذ التركيز،
 *    تعرض فقط المؤقت واسم المهمة ورسالة «الشاشة الثانية مقفلة لحماية تركيزك» (المسار #/curtain).
 *  - وضعان:
 *      full_lock     تعتيم كامل ومنع كل النقرات على الشاشة الثانية.
 *      editors_only  الستارة تمرّر النقرات، وتختفي تلقائياً فقط حين تكون النافذة النشطة برنامج مونتاج
 *                    على تلك الشاشة (أو برنامج مونتاج سبق تفعيله عليها)، وترجع عند أي برنامج آخر.
 *  - صفر Polling: الاعتماد على editorDetector.onActiveWindowChange وأحداث screen.
 *  - التدمير نظيف ومضمون: destroy() لكل نافذة + إلغاء كل الاشتراكات (نهاية الجلسة/الطوارئ/الإغلاق).
 */
import { BrowserWindow, screen, type Display } from 'electron';
import { IPC } from '../src/types/ipc';
import type { ActiveWindowInfo, IpcResult, SecondScreenMode, TimerSnapshot } from '../src/types/app';
import { getLastEditorWindow, onActiveWindowChange } from './editorDetector';
import { bringOverlayToFront, loadFloatingRenderer, lockDownNavigation, secureWebPreferences } from './overlayWindow';
import { tr } from './lang';

const CURTAIN_BG = '#0b0b0d';
const REBUILD_DEBOUNCE_MS = 600;

let enabled = false;
let mode: SecondScreenMode = 'full_lock';
let workDisplayId: number | null = null;
const curtains = new Map<number, BrowserWindow>();
/** شاشات فُعّل عليها برنامج مونتاج خلال الجلسة (لوضع editors_only) */
const editorSeenOn = new Set<number>();
let foreground: ActiveWindowInfo | null = null;
let offDetector: (() => void) | null = null;
let rebuildTimer: ReturnType<typeof setTimeout> | null = null;
let screenHooked = false;

/* ============================================================
 * الشاشات
 * ============================================================ */

function pickWorkDisplayId(): number {
  const editor = getLastEditorWindow();
  const ids = new Set(screen.getAllDisplays().map((d) => d.id));
  if (editor?.displayId !== undefined && ids.has(editor.displayId)) return editor.displayId;
  return screen.getPrimaryDisplay().id;
}

function curtainDisplays(): Display[] {
  return screen.getAllDisplays().filter((d) => d.id !== workDisplayId);
}

/* ============================================================
 * الظهور حسب الوضع
 * ============================================================ */

function shouldShow(displayId: number): boolean {
  if (mode === 'full_lock') return true;
  const fg = foreground;
  const editorActive = !!fg && fg.app !== 'unknown';
  return !(editorActive && (fg.displayId === displayId || editorSeenOn.has(displayId)));
}

function applyVisibility(displayId: number): void {
  const win = curtains.get(displayId);
  if (!win || win.isDestroyed()) return;
  if (shouldShow(displayId)) {
    // editors_only: تعتيم بدون منع النقرات حتى يستطيع الممنتج تفعيل لوحة برنامجه على هذه الشاشة
    win.setIgnoreMouseEvents(mode === 'editors_only');
    if (!win.isVisible()) win.showInactive();
    win.moveTop();
  } else if (win.isVisible()) {
    win.hide();
  }
  bringOverlayToFront();
}

/* ============================================================
 * إنشاء/تدمير النوافذ
 * ============================================================ */

function createCurtain(display: Display): BrowserWindow {
  const { x, y, width, height } = display.bounds;
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    fullscreen: true,
    frame: false,
    backgroundColor: CURTAIN_BG,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: true,
    focusable: false, // لا تسرق التركيز من برنامج المونتاج أبداً
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    title: tr('فريم تايمر — ستارة الشاشة الثانية'),
    webPreferences: secureWebPreferences(),
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setBounds(display.bounds);
  lockDownNavigation(win);

  const displayId = display.id;
  win.once('ready-to-show', () => applyVisibility(displayId));
  win.on('closed', () => {
    if (curtains.get(displayId) === win) curtains.delete(displayId);
  });
  // انهيار صفحة الستارة ⇒ لا نترك شاشة سوداء بلا مؤقت: نعيد بناءها
  win.webContents.on('render-process-gone', () => scheduleRebuild());

  void loadFloatingRenderer(win, `/curtain?mode=${mode}`);
  return win;
}

function destroyWindows(): void {
  for (const win of curtains.values()) {
    if (!win.isDestroyed()) win.destroy();
  }
  curtains.clear();
}

function build(): number {
  destroyWindows();
  workDisplayId = pickWorkDisplayId();
  for (const d of curtainDisplays()) curtains.set(d.id, createCurtain(d));
  return curtains.size;
}

function scheduleRebuild(): void {
  if (!enabled) return;
  if (rebuildTimer) clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null;
    if (enabled) build();
  }, REBUILD_DEBOUNCE_MS);
}

function hookScreenEvents(): void {
  if (screenHooked) return;
  screenHooked = true;
  // شاشة وُصلت/فُصلت/تغيّر دقتها ⇒ إعادة بناء الستائر بالأبعاد الصحيحة
  screen.on('display-added', scheduleRebuild);
  screen.on('display-removed', scheduleRebuild);
  screen.on('display-metrics-changed', scheduleRebuild);
}

function unhookScreenEvents(): void {
  if (!screenHooked) return;
  screenHooked = false;
  screen.off('display-added', scheduleRebuild);
  screen.off('display-removed', scheduleRebuild);
  screen.off('display-metrics-changed', scheduleRebuild);
}

/* ============================================================
 * الواجهة العامة
 * ============================================================ */

/** تفعيل/إلغاء الستارة. ترجع عدد الشاشات المغطاة (0 = لا توجد شاشة ثانية). */
export function setSecondScreenCurtain(on: boolean, nextMode: SecondScreenMode): IpcResult<{ displays: number }> {
  if (!on) {
    destroyAllCurtains();
    return { ok: true, data: { displays: 0 } };
  }
  const modeChanged = nextMode !== mode;
  mode = nextMode === 'editors_only' ? 'editors_only' : 'full_lock';

  if (!enabled) {
    enabled = true;
    editorSeenOn.clear();
    const editor = getLastEditorWindow();
    if (editor?.displayId !== undefined) editorSeenOn.add(editor.displayId);
    foreground = null;
    offDetector = onActiveWindowChange((info) => {
      foreground = info;
      if (info.app !== 'unknown' && info.displayId !== undefined) editorSeenOn.add(info.displayId);
      if (mode === 'editors_only') for (const id of curtains.keys()) applyVisibility(id);
    });
    hookScreenEvents();
    return { ok: true, data: { displays: build() } };
  }

  // مفعّلة مسبقاً: تغيير الوضع يحتاج إعادة تحميل الصفحة (التلميح يختلف) + تطبيق الظهور
  if (modeChanged) return { ok: true, data: { displays: build() } };
  return { ok: true, data: { displays: curtains.size } };
}

/** تدمير نظيف ومضمون (يُستدعى من نهاية الجلسة/مخرج الطوارئ/إغلاق التطبيق/الحماية) */
export function destroyAllCurtains(): void {
  enabled = false;
  if (rebuildTimer) clearTimeout(rebuildTimer);
  rebuildTimer = null;
  offDetector?.();
  offDetector = null;
  unhookScreenEvents();
  destroyWindows();
  editorSeenOn.clear();
  foreground = null;
  workDisplayId = null;
}

/** نفس لقطة المؤقت التي تذهب للنافذة المصغرة */
export function pushCurtainState(snapshot: TimerSnapshot): void {
  for (const win of curtains.values()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.overlayTimerState, snapshot);
  }
}

export const getCurtainCount = (): number => curtains.size;

/**
 * عند فتح النافذة الرئيسية صراحةً أثناء الستارة: إن كانت على شاشة مغطاة ننقلها لشاشة العمل
 * (وإلا ستبقى خلف الستارة ولا يصل المستخدم لمخرج الطوارئ).
 */
export function moveWindowOffCurtain(win: BrowserWindow | null): void {
  if (!enabled || !win || win.isDestroyed() || workDisplayId === null) return;
  const current = screen.getDisplayMatching(win.getBounds());
  if (!curtains.has(current.id)) return;
  const work = screen.getAllDisplays().find((d) => d.id === workDisplayId);
  if (!work) return;
  if (win.isMaximized()) win.unmaximize();
  if (win.isFullScreen()) win.setFullScreen(false);
  const b = win.getBounds();
  const w = Math.min(b.width, work.workArea.width);
  const h = Math.min(b.height, work.workArea.height);
  win.setBounds({
    x: Math.round(work.workArea.x + (work.workArea.width - w) / 2),
    y: Math.round(work.workArea.y + (work.workArea.height - h) / 2),
    width: w,
    height: h,
  });
}

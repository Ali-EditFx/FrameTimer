/**
 * اختصارات لوحة المفاتيح العالمية — تعمل والتركيز داخل After Effects أو Premiere.
 *
 * كلها على Ctrl+Alt+Shift لأن برامج المونتاج تستهلك تقريباً كل تركيبات Ctrl / Ctrl+Shift / Ctrl+Alt
 * (Ctrl+Alt+Shift+S مثلاً غير مستخدم في AE ولا Premiere، بخلاف Ctrl+Alt+S «Render Queue» في AE).
 *
 *   Ctrl+Alt+Shift+S  تشغيل/إيقاف المؤقت
 *   Ctrl+Alt+Shift+O  إظهار/إخفاء النافذة المصغرة
 *   Ctrl+Alt+Shift+V  فتح التسجيل الصوتي للمهام
 *   Ctrl+Alt+Shift+M  نقل النافذة المصغرة بين الشاشات
 *   Ctrl+Alt+Shift+P  ربط الهاتف (QR)
 *
 * - ما يخص النوافذ ينفَّذ هنا مباشرة (أسرع، ويعمل حتى لو كانت الواجهة مصغرة).
 * - ما يخص الواجهة يُرسل لها عبر IPC.shortcutAction (وتظهر النافذة الرئيسية عند الحاجة).
 * - اختصار يحجزه برنامج آخر لا يُسجَّل ويُبلَّغ عنه في الإعدادات بدل الفشل الصامت.
 * - التسجيل idempotent: كل تفعيل يلغي تسجيلاتنا السابقة أولاً.
 */
import { globalShortcut, type BrowserWindow } from 'electron';
import { IPC } from '../src/types/ipc';
import type { IpcResult, ShortcutAction, ShortcutBinding, ShortcutStatus } from '../src/types/app';
import { isOverlayVisible, moveOverlayToNextDisplay, showOverlay, toggleOverlay } from './overlayWindow';
import { tr } from './lang';

const MOD = 'Control+Alt+Shift+';

export const SHORTCUT_BINDINGS: ShortcutBinding[] = [
  { action: 'toggle_timer', accelerator: `${MOD}S`, label: tr('تشغيل/إيقاف المؤقت') },
  { action: 'toggle_overlay', accelerator: `${MOD}O`, label: tr('إظهار/إخفاء النافذة المصغرة') },
  { action: 'open_voice', accelerator: `${MOD}V`, label: tr('فتح التسجيل الصوتي للمهام') },
  { action: 'move_overlay_display', accelerator: `${MOD}M`, label: tr('نقل النافذة المصغرة للشاشة الأخرى') },
  { action: 'open_phone_bridge', accelerator: `${MOD}P`, label: tr('ربط كاميرا وملفات الهاتف (QR)') },
];

/** أوامر تحتاج النافذة الرئيسية ظاهرة */
const NEEDS_MAIN_WINDOW = new Set<ShortcutAction>(['open_voice', 'open_phone_bridge']);
/** ضغطتان متتاليتان بسرعة (تكرار المفتاح) = ضغطة واحدة */
const REPEAT_GUARD_MS = 250;

let enabled = false;
let failed: string[] = [];
const lastFired = new Map<ShortcutAction, number>();

let getMainWindow: () => BrowserWindow | null = () => null;
let revealMainWindow: (win: BrowserWindow) => void = (win) => {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
};

export function configureShortcuts(deps: {
  getMainWindow: () => BrowserWindow | null;
  /** إظهار الرئيسية (مع نقلها من تحت ستارة الشاشة الثانية إن لزم) */
  revealMainWindow?: (win: BrowserWindow) => void;
}): void {
  getMainWindow = deps.getMainWindow;
  if (deps.revealMainWindow) revealMainWindow = deps.revealMainWindow;
}

function sendToRenderer(action: ShortcutAction): void {
  const win = getMainWindow();
  if (!win || win.isDestroyed()) return;
  if (NEEDS_MAIN_WINDOW.has(action)) revealMainWindow(win);
  win.webContents.send(IPC.shortcutAction, action);
}

function run(action: ShortcutAction): void {
  const now = Date.now();
  if (now - (lastFired.get(action) ?? 0) < REPEAT_GUARD_MS) return;
  lastFired.set(action, now);

  switch (action) {
    case 'toggle_overlay':
      toggleOverlay();
      return;
    case 'move_overlay_display':
      // مخفية ⇒ نظهرها أولاً حتى يرى المستخدم أين انتقلت
      if (!isOverlayVisible()) showOverlay();
      moveOverlayToNextDisplay();
      return;
    default:
      // toggle_timer لا يُظهر النافذة: يبقى المستخدم داخل برنامج المونتاج
      sendToRenderer(action);
  }
}

function unregisterOurs(): void {
  for (const b of SHORTCUT_BINDINGS) {
    if (globalShortcut.isRegistered(b.accelerator)) globalShortcut.unregister(b.accelerator);
  }
}

export function getShortcutStatus(): ShortcutStatus {
  return { enabled, bindings: SHORTCUT_BINDINGS, failed: [...failed] };
}

export function setShortcutsEnabled(next: boolean): IpcResult<ShortcutStatus> {
  unregisterOurs();
  failed = [];
  enabled = !!next;
  if (enabled) {
    for (const b of SHORTCUT_BINDINGS) {
      let ok = false;
      try {
        ok = globalShortcut.register(b.accelerator, () => run(b.action));
      } catch {
        ok = false;
      }
      if (!ok) failed.push(b.accelerator);
    }
  }
  const status = getShortcutStatus();
  if (enabled && failed.length === SHORTCUT_BINDINGS.length) {
    return { ok: false, data: status, error: tr('تعذر تسجيل الاختصارات — قد يكون برنامج آخر يحجزها') };
  }
  return { ok: true, data: status };
}

/** عند الخروج من التطبيق */
export function disposeShortcuts(): void {
  unregisterOurs();
  enabled = false;
}

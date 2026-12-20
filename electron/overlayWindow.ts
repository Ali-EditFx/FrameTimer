/**
 * النوافذ العائمة:
 *  1) النافذة المصغرة (Mini-Overlay) 250×88 — شفافة، بدون إطار، فوق برامج المونتاج بمستوى 'screen-saver'.
 *     قابلة للسحب لأي زاوية أو شاشة مع حفظ آخر موقع، وتستقبل لقطات المؤقت عند التغيّر فقط.
 *  2) نافذة المرجع العائم openReferencePinWindow(imageUrl, title) — صورة ورقة تخطيط/مرجع فوق برنامج المونتاج،
 *     قابلة لتغيير الحجم والشفافية.
 */
import { app, BrowserWindow, screen, type Rectangle } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IPC } from '../src/types/ipc';
import type { IpcResult, ReferencePinPayload, TimerSnapshot } from '../src/types/app';
import { tr } from './lang';

/* ============================================================
 * الاعتماديات (تُمرَّر من main.ts لتفادي الاستيراد الدائري)
 * ============================================================ */

export interface FloatingDeps {
  preloadPath: string;
  /** أيقونة التطبيق (شريط المهام) */
  iconPath?: string;
  loadRenderer(win: BrowserWindow, hash: string): Promise<void>;
}

let deps: FloatingDeps | null = null;

export function initFloatingWindows(d: FloatingDeps): void {
  deps = d;
}

function requireDeps(): FloatingDeps {
  if (!deps) throw new Error(tr('initFloatingWindows() لم تُستدعَ'));
  return deps;
}

export const secureWebPreferences = (): Electron.WebPreferences => ({
  preload: requireDeps().preloadPath,
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  spellcheck: false,
  backgroundThrottling: false,
});

export function lockDownNavigation(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

/* ============================================================
 * النافذة المصغرة
 * ============================================================ */

export const OVERLAY_SIZE = { width: 250, height: 88 } as const;
const EDGE_MARGIN = 24;

let overlay: BrowserWindow | null = null;
let lastSnapshot: TimerSnapshot | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const overlayStateFile = () => path.join(app.getPath('userData'), 'overlay-state.json');

function readSavedPosition(): { x: number; y: number } | null {
  try {
    const raw = JSON.parse(fs.readFileSync(overlayStateFile(), 'utf8')) as { x?: unknown; y?: unknown };
    if (typeof raw.x === 'number' && typeof raw.y === 'number' && Number.isFinite(raw.x) && Number.isFinite(raw.y)) {
      return { x: Math.round(raw.x), y: Math.round(raw.y) };
    }
  } catch {
    /* لا يوجد موقع محفوظ */
  }
  return null;
}

function savePositionSoon(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!overlay || overlay.isDestroyed()) return;
    const { x, y } = overlay.getBounds();
    void fsp.writeFile(overlayStateFile(), JSON.stringify({ x, y }), 'utf8').catch(() => undefined);
  }, 400);
}

/** هل مركز المستطيل داخل منطقة عمل أي شاشة (حماية من شاشة فُصلت) */
function isOnSomeDisplay(rect: Rectangle): boolean {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  return screen.getAllDisplays().some(({ workArea: w }) => cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height);
}

function defaultPosition(display: Electron.Display = screen.getPrimaryDisplay()): { x: number; y: number } {
  const w = display.workArea;
  return {
    x: w.x + w.width - OVERLAY_SIZE.width - EDGE_MARGIN,
    y: w.y + w.height - OVERLAY_SIZE.height - EDGE_MARGIN,
  };
}

function createOverlay(): BrowserWindow {
  const saved = readSavedPosition();
  const pos = saved && isOnSomeDisplay({ ...saved, ...OVERLAY_SIZE }) ? saved : defaultPosition();

  const win = new BrowserWindow({
    ...pos,
    ...OVERLAY_SIZE,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    title: tr('فريم تايمر — مصغّر'),
    webPreferences: secureWebPreferences(),
  });

  // مستوى 'screen-saver' ليبقى فوق After Effects و Premiere حتى بملء الشاشة
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  lockDownNavigation(win);

  win.on('moved', savePositionSoon);
  win.on('closed', () => {
    if (overlay === win) overlay = null;
  });
  // عرض بدون سرقة التركيز من برنامج المونتاج
  win.once('ready-to-show', () => win.showInactive());

  void requireDeps().loadRenderer(win, '/overlay');
  return win;
}

/** تحميل صفحة الواجهة في نافذة عائمة أخرى (الستارة) */
export function loadFloatingRenderer(win: BrowserWindow, hash: string): Promise<void> {
  return requireDeps().loadRenderer(win, hash);
}

/** إبقاء النافذة المصغرة فوق الستارة (نفس المستوى ⇒ الأحدث يعلو) */
export function bringOverlayToFront(): void {
  if (overlay && !overlay.isDestroyed() && overlay.isVisible()) overlay.moveTop();
}

export function isOverlayVisible(): boolean {
  return !!overlay && !overlay.isDestroyed() && overlay.isVisible();
}

export function showOverlay(): boolean {
  if (!overlay || overlay.isDestroyed()) {
    overlay = createOverlay();
    return true;
  }
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.showInactive();
  return true;
}

export function hideOverlay(): boolean {
  if (overlay && !overlay.isDestroyed()) overlay.hide();
  return false;
}

export function toggleOverlay(): boolean {
  return isOverlayVisible() ? hideOverlay() : showOverlay();
}

/** نقل النافذة المصغرة للشاشة التالية مع الحفاظ على نفس الزاوية النسبية */
export function moveOverlayToNextDisplay(): IpcResult {
  if (!overlay || overlay.isDestroyed()) showOverlay();
  const win = overlay;
  if (!win) return { ok: false, error: tr('تعذر فتح النافذة المصغرة') };

  const displays = screen.getAllDisplays();
  if (displays.length < 2) return { ok: false, error: tr('توجد شاشة واحدة فقط') };

  const bounds = win.getBounds();
  const current = screen.getDisplayMatching(bounds);
  const idx = Math.max(0, displays.findIndex((d) => d.id === current.id));
  const next = displays[(idx + 1) % displays.length];

  const cw = current.workArea;
  const nw = next.workArea;
  const rel = (v: number, start: number, span: number) => (span > 0 ? Math.min(1, Math.max(0, (v - start) / span)) : 1);
  const rx = rel(bounds.x, cw.x, cw.width - bounds.width);
  const ry = rel(bounds.y, cw.y, cw.height - bounds.height);

  win.setBounds({
    x: Math.round(nw.x + rx * (nw.width - bounds.width)),
    y: Math.round(nw.y + ry * (nw.height - bounds.height)),
    width: OVERLAY_SIZE.width,
    height: OVERLAY_SIZE.height,
  });
  win.showInactive();
  savePositionSoon();
  return { ok: true };
}

/** الرئيسية → النافذة المصغرة. تُستدعى عند تغيّر الحالة فقط (ليس كل تكّة). */
export function pushTimerState(snapshot: TimerSnapshot): void {
  lastSnapshot = snapshot;
  if (overlay && !overlay.isDestroyed()) {
    overlay.webContents.send(IPC.overlayTimerState, snapshot);
  }
}

export function getLastTimerSnapshot(): TimerSnapshot | null {
  return lastSnapshot;
}

/* ============================================================
 * نافذة المرجع العائم
 * ============================================================ */

const MAX_PINS = 6;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const IMAGE_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
};

interface PinEntry {
  win: BrowserWindow;
  payload: ReferencePinPayload;
}

/** المفتاح = webContents.id لنافذة المرجع */
const pins = new Map<number, PinEntry>();

/** يحوّل المسار المحلي إلى data URL (الصفحة لا تستطيع قراءة file:// من أصل http أثناء التطوير) */
async function resolveImageSource(imageUrl: string): Promise<string> {
  const value = imageUrl.trim();
  if (/^https?:\/\//i.test(value) || /^data:image\//i.test(value)) return value;

  const filePath = /^file:/i.test(value) ? fileURLToPath(value) : value;
  if (!path.isAbsolute(filePath)) throw new Error(tr('مسار الصورة غير صالح'));

  const mime = IMAGE_MIME[path.extname(filePath).toLowerCase()];
  if (!mime) throw new Error(tr('صيغة الصورة غير مدعومة'));

  const stat = await fsp.stat(filePath);
  if (!stat.isFile()) throw new Error(tr('المسار ليس ملفاً'));
  if (stat.size > MAX_IMAGE_BYTES) throw new Error(tr('الصورة أكبر من 30MB'));

  const data = await fsp.readFile(filePath);
  return `data:${mime};base64,${data.toString('base64')}`;
}

export async function openReferencePinWindow(imageUrl: string, title: string): Promise<IpcResult> {
  try {
    if (typeof imageUrl !== 'string' || !imageUrl) throw new Error(tr('لا توجد صورة'));
    const src = await resolveImageSource(imageUrl);
    const safeTitle = (typeof title === 'string' && title.trim() ? title.trim() : tr('مرجع')).slice(0, 120);

    // حد أقصى للنوافذ المفتوحة: نغلق الأقدم
    if (pins.size >= MAX_PINS) {
      const oldest = pins.values().next().value;
      oldest?.win.close();
    }

    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const offset = (pins.size % 6) * 28;
    const width = 420;
    const height = 320;

    const win = new BrowserWindow({
      x: display.workArea.x + 80 + offset,
      y: display.workArea.y + 80 + offset,
      width,
      height,
      minWidth: 180,
      minHeight: 140,
      frame: false,
      resizable: true,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      backgroundColor: '#141416',
      show: false,
      title: tr('مرجع — {0}', safeTitle),
      icon: requireDeps().iconPath,
      webPreferences: secureWebPreferences(),
    });
    win.setAlwaysOnTop(true, 'floating');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    lockDownNavigation(win);

    const id = win.webContents.id;
    pins.set(id, { win, payload: { imageUrl: src, title: safeTitle } });
    win.on('closed', () => pins.delete(id));
    win.once('ready-to-show', () => win.show());

    await requireDeps().loadRenderer(win, '/reference');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function getReferencePayload(webContentsId: number): IpcResult<ReferencePinPayload> {
  const entry = pins.get(webContentsId);
  return entry ? { ok: true, data: entry.payload } : { ok: false, error: tr('ليست نافذة مرجع') };
}

export function setReferenceOpacity(webContentsId: number, value: number): void {
  const entry = pins.get(webContentsId);
  if (!entry || typeof value !== 'number' || !Number.isFinite(value)) return;
  entry.win.setOpacity(Math.min(1, Math.max(0.2, value)));
}

export function closeAllReferenceWindows(): void {
  for (const { win } of [...pins.values()]) {
    if (!win.isDestroyed()) win.close();
  }
}

/* ============================================================
 * التنظيف
 * ============================================================ */

export function destroyFloatingWindows(): void {
  closeAllReferenceWindows();
  if (overlay && !overlay.isDestroyed()) overlay.destroy();
  overlay = null;
}

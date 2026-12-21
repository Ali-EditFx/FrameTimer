/**
 * FrameTimer — عملية Electron الرئيسية.
 * - نافذة رئيسية بدون إطار مع أزرار تحكم مخصصة.
 * - قنوات IPC نظيفة لكل وحدات التطبيق؛ ما لم يُبنَ بعد يرجع Stub آمناً ({ ok:false, stub:true }).
 */
import { app, BrowserWindow, dialog, ipcMain, screen, session, shell } from 'electron';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { IPC } from '../src/types/ipc';
import {
  closeAllReferenceWindows,
  destroyFloatingWindows,
  getLastTimerSnapshot,
  getReferencePayload,
  hideOverlay,
  initFloatingWindows,
  isOverlayVisible,
  moveOverlayToNextDisplay,
  openReferencePinWindow,
  pushTimerState,
  setReferenceOpacity,
  showOverlay,
  toggleOverlay,
} from './overlayWindow';
import {
  configureDetector,
  getDetectorStatus,
  onActiveWindowChange,
  onDetectorStatusChange,
  setAutoShowOverlay,
  startEditorDetector,
  stopEditorDetector,
} from './editorDetector';
import { parseProjectFile } from './projectParser';
import {
  configureFocusGuard,
  emergencyExit,
  focusLastEditor,
  grantResearchPass,
  isFocusGuardActive,
  listOpenApps,
  setGuardConfig,
  startFocusGuard,
  stopFocusGuard,
} from './focusGuard';
import { destroyAllCurtains, getCurtainCount, moveWindowOffCurtain, pushCurtainState, setSecondScreenCurtain } from './secondScreenCurtain';
import { configureShortcuts, disposeShortcuts, getShortcutStatus, setShortcutsEnabled } from './shortcuts';
import { getSecret, hasSecret, setSecret } from './secretStore';
import { getCompanionLaunchStatus, launchCompanion, stopCompanion } from './companionLauncher';
import { stopAi } from './ai';
import type {
  DisplayInfo,
  FocusLockConfig,
  IpcResult,
  OverlayCommand,
  PersistedAppState,
  SecondScreenMode,
  TimerSnapshot,
} from '../src/types/app';
import { tr } from './lang';
import { registerFeaturesIpc } from './features';
import { saveCrash } from './extras';

/* ============================================================
 * المسارات
 * ============================================================ */

const DIST_ELECTRON = __dirname;
const DIST_RENDERER = path.join(DIST_ELECTRON, '../dist');
const PRELOAD_PATH = path.join(DIST_ELECTRON, 'preload.js');
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const IS_DEV = !!DEV_SERVER_URL;

const APP_BG = '#1a1210';

/** أيقونة التطبيق: public أثناء التطوير، dist بعد البناء (Vite ينسخ public إلى dist) */
const APP_ICON = [path.join(DIST_ELECTRON, '../public/icon.ico'), path.join(DIST_RENDERER, 'icon.ico')].find((p) =>
  existsSync(p),
);

app.setAppUserModelId('app.frametimer.desktop');
// للتجربة على نسخة بيانات منفصلة: FT_USER_DATA=مجلد (لازم قبل أي getPath)
if (process.env.FT_USER_DATA) app.setPath('userData', process.env.FT_USER_DATA);

/* ============================================================
 * الحالة العامة للعملية الرئيسية
 * ============================================================ */

let mainWindow: BrowserWindow | null = null;

process.on('uncaughtException', (e) => (console.error(e), void saveCrash('main', e)));
process.on('unhandledRejection', (e) => (console.error(e), void saveCrash('main', e)));

const ok = <T = undefined>(data?: T): IpcResult<T> => ({ ok: true, data });

/** فك القفل والستارة فوراً وبأمان (انهيار الواجهة/إعادة تحميلها/الإغلاق) */
function shutdownLock(): void {
  if (isFocusGuardActive()) stopFocusGuard('window_closed');
  destroyAllCurtains();
}
const fail = (error: unknown): IpcResult => ({
  ok: false,
  error: error instanceof Error ? error.message : String(error),
});

/* ============================================================
 * إنشاء النافذة الرئيسية
 * ============================================================ */

function loadRenderer(win: BrowserWindow, hash = ''): Promise<void> {
  if (DEV_SERVER_URL) {
    return win.loadURL(hash ? `${DEV_SERVER_URL}#${hash}` : DEV_SERVER_URL);
  }
  return win.loadFile(path.join(DIST_RENDERER, 'index.html'), hash ? { hash } : undefined);
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1100,
    minHeight: 700,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: APP_BG,
    show: false,
    title: tr('فريم تايمر'),
    icon: APP_ICON,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false, // المؤقت يجب ألا يتباطأ في الخلفية
    },
  });

  win.once('ready-to-show', () => win.show());

  const sendMax = () => win.webContents.send(IPC.windowMaximizeChanged, win.isMaximized());
  win.on('maximize', sendMax);
  win.on('unmaximize', sendMax);

  // أمان: لا نوافذ جديدة ولا تنقّل خارج التطبيق؛ الروابط الخارجية تفتح في المتصفح
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = DEV_SERVER_URL ? url.startsWith(DEV_SERVER_URL) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  // أمان القفل: انهيار/إعادة تحميل الواجهة ⇒ لا ستارة يتيمة ولا حارس بلا واجهة
  win.webContents.on('render-process-gone', (_e, d) => {
    shutdownLock();
    if (d.reason !== 'clean-exit') void saveCrash('renderer', new Error(`render-process-gone ${d.reason} ${d.exitCode}`));
  });
  win.webContents.on('did-start-loading', shutdownLock);

  win.on('closed', () => {
    shutdownLock();
    mainWindow = null;
    // إغلاق الرئيسية = إغلاق النافذة المصغرة والمراجع العائمة حتى يخرج التطبيق بنظافة
    destroyFloatingWindows();
  });

  void loadRenderer(win);
  if (IS_DEV) win.webContents.openDevTools({ mode: 'detach' });

  return win;
}

/** سياسة أمان المحتوى في النسخة النهائية فقط (Vite يحتاج inline scripts أثناء التطوير) */
function applyProductionCsp(): void {
  if (IS_DEV) return;
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    // صور وملفات صندوق الهاتف من companion_hub (أي منفذ loopback)
    "img-src 'self' data: blob: file: http://localhost:* http://127.0.0.1:*",
    "media-src 'self' data: blob: file: https://cdn.mp3quran.net http://localhost:* http://127.0.0.1:*",
    "font-src 'self' data:",
    // الخادم المحلي على أي منفذ loopback (المنفذ قابل للتغيير من الإعدادات)
    // geocoding-api.open-meteo.com: البحث عن المدينة بالاسم (يُرسل اسم المدينة فقط)
    "connect-src 'self' https://geocoding-api.open-meteo.com https://api.alquran.cloud https://www.mp3quran.net https://mp3quran.net https://frametimer-leaderboard.alieditfx.workers.dev http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*",
  ].join('; ');
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] },
    });
  });
}

/* ============================================================
 * IPC: التحكم بالنافذة
 * ============================================================ */

function registerWindowIpc(): void {
  const fromEvent = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) =>
    BrowserWindow.fromWebContents(e.sender);

  ipcMain.on(IPC.windowMinimize, (e) => fromEvent(e)?.minimize());
  ipcMain.on(IPC.windowToggleMaximize, (e) => {
    const win = fromEvent(e);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.on(IPC.windowClose, (e) => fromEvent(e)?.close());
  ipcMain.handle(IPC.windowIsMaximized, (e) => fromEvent(e)?.isMaximized() ?? false);
}

/* ============================================================
 * IPC: النافذة المصغرة + المرجع العائم (overlayWindow.ts)
 * ============================================================ */

function isSnapshot(value: unknown): value is TimerSnapshot {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as TimerSnapshot).status === 'string' &&
    typeof (value as TimerSnapshot).remainingMs === 'number'
  );
}

function registerOverlayIpc(): void {
  ipcMain.handle(IPC.overlayShow, () => ok(showOverlay()));
  ipcMain.handle(IPC.overlayHide, () => ok(hideOverlay()));
  ipcMain.handle(IPC.overlayToggle, () => ok(toggleOverlay()));
  ipcMain.handle(IPC.overlayMoveDisplay, () => moveOverlayToNextDisplay());
  ipcMain.handle(IPC.overlayGetState, () => getLastTimerSnapshot());

  // الرئيسية → النافذة المصغرة (عند تغيّر الحالة فقط)
  ipcMain.on(IPC.overlayTimerState, (e, snapshot: unknown) => {
    if (e.sender !== mainWindow?.webContents || !isSnapshot(snapshot)) return;
    pushTimerState(snapshot);
    pushCurtainState(snapshot);
  });

  // النافذة المصغرة → الرئيسية
  ipcMain.on(IPC.overlayCommand, (_e, cmd: OverlayCommand) => {
    if (!mainWindow) return;
    if (cmd === 'open_main') {
      if (mainWindow.isMinimized()) mainWindow.restore();
      moveWindowOffCurtain(mainWindow);
      mainWindow.show();
      mainWindow.focus();
      return;
    }
    if (cmd === 'toggle_timer' || cmd === 'extend_5') {
      mainWindow.webContents.send(IPC.overlayCommand, cmd);
    }
  });

  ipcMain.handle(IPC.referenceOpen, (_e, imageUrl: string, title: string) => openReferencePinWindow(imageUrl, title));
  ipcMain.handle(IPC.referenceCloseAll, () => {
    closeAllReferenceWindows();
    return ok();
  });
  ipcMain.handle(IPC.referenceGetPayload, (e) => getReferencePayload(e.sender.id));
  ipcMain.on(IPC.referenceSetOpacity, (e, value: number) => setReferenceOpacity(e.sender.id, value));
}

/* ============================================================
 * IPC: الشاشات والستارة (الستارة Stub — البرومبت 6)
 * ============================================================ */

function getDisplays(): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: d.label || tr('شاشة {0}', i + 1),
    isPrimary: d.id === primaryId,
    bounds: { ...d.bounds },
    scaleFactor: d.scaleFactor,
  }));
}

function registerScreenIpc(): void {
  ipcMain.handle(IPC.screenGetDisplays, () => getDisplays());
  ipcMain.handle(IPC.screenSetCurtain, (_e, enabled: boolean, mode: SecondScreenMode) => {
    const res = setSecondScreenCurtain(!!enabled, mode);
    if (enabled) moveWindowOffCurtain(mainWindow);
    return res;
  });
}

/* ============================================================
 * IPC: كاشف البرامج (editorDetector.ts)
 * ============================================================ */

function registerDetectorIpc(): void {
  ipcMain.handle(IPC.detectorStart, () => startEditorDetector());
  ipcMain.handle(IPC.detectorStop, () => {
    stopEditorDetector();
    return ok();
  });
  ipcMain.handle(IPC.detectorStatus, () => getDetectorStatus());
  ipcMain.handle(IPC.detectorSetAutoShow, (_e, enabled: boolean) => {
    setAutoShowOverlay(enabled === true);
    return ok();
  });

  // عند فتح برنامج مونتاج: إظهار النافذة المصغرة تلقائياً (إن كان الخيار مفعلاً)
  configureDetector({
    onEditorActivated: () => {
      if (!isOverlayVisible()) showOverlay();
    },
  });

  // بث التغيّرات للواجهة — المراقب يرسل فقط عند تغيّر العملية/العنوان/الشاشة
  onActiveWindowChange((info) => mainWindow?.webContents.send(IPC.detectorChanged, info));
  onDetectorStatusChange((status) => mainWindow?.webContents.send(IPC.detectorStatusChanged, status));
}

/* ============================================================
 * IPC: الملفات
 * ============================================================ */

function registerFilesIpc(): void {
  ipcMain.handle(IPC.filesOpenProjectDialog, async () => {
    const parent = mainWindow ?? undefined;
    const options: Electron.OpenDialogOptions = {
      title: tr('اختر ملف مشروع'),
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: tr('مشاريع المونتاج'), extensions: ['aep', 'prproj', 'drp', 'json'] },
        { name: tr('كل الملفات'), extensions: ['*'] },
      ],
    };
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle(IPC.filesParseProject, async (_e, filePath: string) => {
    try {
      return ok(await parseProjectFile(filePath));
    } catch (err) {
      return fail(err);
    }
  });

  ipcMain.handle(IPC.filesShowInFolder, async (_e, filePath: string) => {
    try {
      await fs.access(filePath);
      shell.showItemInFolder(filePath);
      return ok();
    } catch (err) {
      return fail(err);
    }
  });

  ipcMain.handle(IPC.filesOpenPath, async (_e, filePath: string) => {
    const error = await shell.openPath(filePath);
    return error ? fail(error) : ok();
  });
}

/* ============================================================
 * IPC: الحفظ المحلي (كتابة ذرّية لحماية الملف من الانقطاع)
 * ============================================================ */

const STATE_FILE = () => path.join(app.getPath('userData'), 'frametimer-state.json');

/** حد أعلى لحجم ملف الحالة (حماية من بيانات تالفة أو ضخمة) */
const MAX_STATE_BYTES = 32 * 1024 * 1024;
/** كتابة جارية — before-quit ينتظرها حتى لا يُقطع الحفظ الأخير */
let pendingWrite: Promise<unknown> | null = null;

function isPersistedState(value: unknown): value is PersistedAppState {
  const v = value as PersistedAppState | null;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.schemaVersion === 'number' &&
    typeof v.stores === 'object' &&
    v.stores !== null &&
    !Array.isArray(v.stores)
  );
}

async function writeAtomic(file: string, content: string): Promise<void> {
  const tmp = `${file}.tmp`;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(tmp, content, 'utf8');
  try {
    await fs.copyFile(file, `${file}.bak`);
  } catch {
    /* لا توجد نسخة سابقة بعد */
  }
  await fs.rename(tmp, file);
}

async function readStateFile(file: string): Promise<PersistedAppState | null> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(file, 'utf8'));
    return isPersistedState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function registerStorageIpc(): void {
  ipcMain.handle(IPC.storageLoad, async () => {
    const file = STATE_FILE();
    const state = (await readStateFile(file)) ?? (await readStateFile(`${file}.bak`));
    return ok(state);
  });

  ipcMain.handle(IPC.storageSave, async (e, state: PersistedAppState) => {
    try {
      // كاتب واحد فقط: النافذة الرئيسية
      if (e.sender !== mainWindow?.webContents) throw new Error(tr('مصدر غير مسموح'));
      if (!isPersistedState(state)) throw new Error(tr('بيانات غير صالحة'));
      const json = JSON.stringify(state);
      if (json.length > MAX_STATE_BYTES) throw new Error(tr('ملف الحالة أكبر من المسموح'));
      const write = writeAtomic(STATE_FILE(), json);
      pendingWrite = write;
      await write;
      if (pendingWrite === write) pendingWrite = null;
      return ok();
    } catch (err) {
      return fail(err);
    }
  });

  ipcMain.handle(IPC.storageExport, async (_e, state: PersistedAppState) => {
    try {
      const date = new Date().toISOString().slice(0, 10);
      const options: Electron.SaveDialogOptions = {
        title: tr('تصدير نسخة احتياطية'),
        defaultPath: path.join(app.getPath('documents'), `FrameTimer-backup-${date}.json`),
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const res = mainWindow ? await dialog.showSaveDialog(mainWindow, options) : await dialog.showSaveDialog(options);
      if (res.canceled || !res.filePath) return { ok: false, error: tr('أُلغي') };
      await fs.writeFile(res.filePath, JSON.stringify(state, null, 2), 'utf8');
      return ok(res.filePath);
    } catch (err) {
      return fail(err);
    }
  });

  ipcMain.handle(IPC.storageImport, async () => {
    try {
      const options: Electron.OpenDialogOptions = {
        title: tr('استيراد نسخة احتياطية'),
        properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const res = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
      if (res.canceled || !res.filePaths[0]) return { ok: false, error: tr('أُلغي') };
      const state = await readStateFile(res.filePaths[0]);
      if (!state) throw new Error(tr('الملف ليس نسخة احتياطية صالحة لفريم تايمر'));
      return ok(state);
    } catch (err) {
      return fail(err);
    }
  });

  ipcMain.handle(IPC.storageDataPath, () => app.getPath('userData'));
}

/* ============================================================
 * IPC: الحارس الصارم + الاختصارات (Stubs — البرومبت 6 و 7)
 * ============================================================ */

function registerGuardIpc(): void {
  configureFocusGuard({
    getMainWindow: () => mainWindow,
    // إيقاف من جهة main (طوارئ/حماية) ⇒ الستارة تُزال فوراً أيضاً
    onStopped: () => destroyAllCurtains(),
    getCurtainCount,
  });

  ipcMain.handle(IPC.guardSetConfig, (_e, config: FocusLockConfig) => setGuardConfig(config));
  ipcMain.handle(IPC.guardStart, () => startFocusGuard());
  ipcMain.handle(IPC.guardStop, () => {
    stopFocusGuard('renderer');
    return ok();
  });
  ipcMain.handle(IPC.guardResearchPass, () => grantResearchPass());
  ipcMain.handle(IPC.guardEmergencyExit, (_e, reason: unknown) => {
    const res = emergencyExit(reason);
    if (res.ok) destroyAllCurtains(); // فك فوري وآمن حتى لو فشل أي شيء آخر
    return res;
  });
  ipcMain.handle(IPC.guardFocusEditor, () => focusLastEditor());
  ipcMain.handle(IPC.guardListApps, () => listOpenApps());
}

function registerShortcutsIpc(): void {
  configureShortcuts({
    getMainWindow: () => mainWindow,
    revealMainWindow: (win) => {
      if (win.isMinimized()) win.restore();
      moveWindowOffCurtain(win);
      win.show();
      win.focus();
    },
  });
  ipcMain.handle(IPC.shortcutsSetEnabled, (_e, enabled: unknown) => setShortcutsEnabled(enabled === true));
  ipcMain.handle(IPC.shortcutsStatus, () => getShortcutStatus());
}

function registerSecretsIpc(): void {
  ipcMain.handle(IPC.secretsSet, (_e, name: unknown, value: unknown) => setSecret(name, value));
  ipcMain.handle(IPC.secretsGet, (_e, name: unknown) => getSecret(name));
  ipcMain.handle(IPC.secretsHas, (_e, name: unknown) => hasSecret(name));
}

function registerCompanionIpc(): void {
  ipcMain.handle(IPC.companionLaunch, (e, serverUrl: unknown) => {
    if (e.sender !== mainWindow?.webContents) return { ok: false, error: tr('مصدر غير مسموح') };
    return launchCompanion(serverUrl);
  });
  ipcMain.handle(IPC.companionStatus, () => getCompanionLaunchStatus());
}

/* ============================================================
 * دورة حياة التطبيق
 * ============================================================ */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    moveWindowOffCurtain(mainWindow);
    mainWindow.show();
    mainWindow.focus();
  });

  void app.whenReady().then(() => {
    applyProductionCsp();
    registerWindowIpc();
    registerOverlayIpc();
    registerScreenIpc();
    registerDetectorIpc();
    registerFilesIpc();
    registerStorageIpc();
    registerGuardIpc();
    registerShortcutsIpc();
    registerSecretsIpc();
    registerCompanionIpc();
    registerFeaturesIpc(() => mainWindow);

    initFloatingWindows({ preloadPath: PRELOAD_PATH, iconPath: APP_ICON, loadRenderer });
    mainWindow = createMainWindow();
    if (process.platform === 'win32') startEditorDetector();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) mainWindow = createMainWindow();
    });
  });

  let quitAfterWrite = false;
  app.on('before-quit', (e) => {
    // آخر حفظ ما زال يُكتب ⇒ ننتظره ثم نخرج (مرة واحدة فقط)
    if (pendingWrite && !quitAfterWrite) {
      quitAfterWrite = true;
      e.preventDefault();
      void pendingWrite.finally(() => app.quit());
      return;
    }
    shutdownLock();
    stopEditorDetector();
    destroyFloatingWindows();
    stopCompanion();
    stopAi();
  });

  app.on('will-quit', () => disposeShortcuts());

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

/** للاستخدام من وحدات الخطوات القادمة */
export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

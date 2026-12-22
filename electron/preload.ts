/**
 * FrameTimer — جسر Preload الآمن.
 * يعرّض window.frameTimerAPI فقط، بدون أي وصول مباشر لـ Node أو ipcRenderer.
 */
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import { IPC } from '../src/types/ipc';
import type {
  ActiveWindowInfo,
  EditorDetectorStatus,
  FocusGuardStatus,
  FocusViolation,
  FrameTimerAPI,
  OverlayCommand,
  ShortcutAction,
  TimerSnapshot,
  Unsubscribe,
} from '../src/types/app';

function subscribe<T>(channel: string, cb: (payload: T) => void): Unsubscribe {
  const listener = (_e: IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: FrameTimerAPI = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? '',
  },

  window: {
    minimize: () => ipcRenderer.send(IPC.windowMinimize),
    toggleMaximize: () => ipcRenderer.send(IPC.windowToggleMaximize),
    close: () => ipcRenderer.send(IPC.windowClose),
    isMaximized: () => ipcRenderer.invoke(IPC.windowIsMaximized),
    onMaximizeChange: (cb) => subscribe<boolean>(IPC.windowMaximizeChanged, cb),
  },

  overlay: {
    show: () => ipcRenderer.invoke(IPC.overlayShow),
    hide: () => ipcRenderer.invoke(IPC.overlayHide),
    toggle: () => ipcRenderer.invoke(IPC.overlayToggle),
    moveToNextDisplay: () => ipcRenderer.invoke(IPC.overlayMoveDisplay),
    getTimerState: () => ipcRenderer.invoke(IPC.overlayGetState),
    pushTimerState: (snapshot) => ipcRenderer.send(IPC.overlayTimerState, snapshot),
    onTimerState: (cb) => subscribe<TimerSnapshot>(IPC.overlayTimerState, cb),
    sendCommand: (cmd) => ipcRenderer.send(IPC.overlayCommand, cmd),
    onCommand: (cb) => subscribe<OverlayCommand>(IPC.overlayCommand, cb),
  },

  reference: {
    open: (imageUrl, title) => ipcRenderer.invoke(IPC.referenceOpen, imageUrl, title),
    closeAll: () => ipcRenderer.invoke(IPC.referenceCloseAll),
    getPayload: () => ipcRenderer.invoke(IPC.referenceGetPayload),
    setOpacity: (value) => ipcRenderer.send(IPC.referenceSetOpacity, value),
  },

  secondScreen: {
    getDisplays: () => ipcRenderer.invoke(IPC.screenGetDisplays),
    setCurtain: (enabled, mode) => ipcRenderer.invoke(IPC.screenSetCurtain, enabled, mode),
  },

  editorDetector: {
    start: () => ipcRenderer.invoke(IPC.detectorStart),
    stop: () => ipcRenderer.invoke(IPC.detectorStop),
    getStatus: () => ipcRenderer.invoke(IPC.detectorStatus),
    setAutoShowOverlay: (enabled) => ipcRenderer.invoke(IPC.detectorSetAutoShow, enabled),
    onChange: (cb) => subscribe<ActiveWindowInfo>(IPC.detectorChanged, cb),
    onStatus: (cb) => subscribe<EditorDetectorStatus>(IPC.detectorStatusChanged, cb),
  },

  files: {
    openProjectDialog: () => ipcRenderer.invoke(IPC.filesOpenProjectDialog),
    parseProject: (filePath) => ipcRenderer.invoke(IPC.filesParseProject, filePath),
    showInFolder: (filePath) => ipcRenderer.invoke(IPC.filesShowInFolder, filePath),
    openPath: (filePath) => ipcRenderer.invoke(IPC.filesOpenPath, filePath),
    pickAny: () => ipcRenderer.invoke(IPC.filesPickAny),
    getPathForFile: (file) => webUtils.getPathForFile(file),
  },

  storage: {
    load: () => ipcRenderer.invoke(IPC.storageLoad),
    save: (state) => ipcRenderer.invoke(IPC.storageSave, state),
    exportBackup: (state) => ipcRenderer.invoke(IPC.storageExport, state),
    importBackup: () => ipcRenderer.invoke(IPC.storageImport),
    getDataPath: () => ipcRenderer.invoke(IPC.storageDataPath),
  },

  focusGuard: {
    setConfig: (config) => ipcRenderer.invoke(IPC.guardSetConfig, config),
    start: () => ipcRenderer.invoke(IPC.guardStart),
    stop: () => ipcRenderer.invoke(IPC.guardStop),
    grantResearchPass: () => ipcRenderer.invoke(IPC.guardResearchPass),
    emergencyExit: (reason) => ipcRenderer.invoke(IPC.guardEmergencyExit, reason),
    focusEditor: () => ipcRenderer.invoke(IPC.guardFocusEditor),
    listApps: () => ipcRenderer.invoke(IPC.guardListApps),
    onViolation: (cb) => subscribe<FocusViolation>(IPC.guardViolation, cb),
    onStatus: (cb) => subscribe<FocusGuardStatus>(IPC.guardStatus, cb),
  },

  shortcuts: {
    setEnabled: (enabled) => ipcRenderer.invoke(IPC.shortcutsSetEnabled, enabled),
    getStatus: () => ipcRenderer.invoke(IPC.shortcutsStatus),
    onAction: (cb) => subscribe<ShortcutAction>(IPC.shortcutAction, cb),
  },

  companion: {
    launch: (serverUrl) => ipcRenderer.invoke(IPC.companionLaunch, serverUrl),
    status: () => ipcRenderer.invoke(IPC.companionStatus),
    shareFiles: (paths) => ipcRenderer.invoke(IPC.companionShare, paths),
    openHotspotSettings: () => ipcRenderer.invoke(IPC.companionHotspot),
    resetPairing: () => ipcRenderer.invoke(IPC.companionResetPairing),
  },

  games: {
    scanSteam: () => ipcRenderer.invoke(IPC.gamesScan),
    scanFolder: () => ipcRenderer.invoke(IPC.gamesScanFolder),
    launch: (target) => ipcRenderer.invoke(IPC.gamesLaunch, target),
    pickExe: () => ipcRenderer.invoke(IPC.gamesPickExe),
    pickCover: (gameId) => ipcRenderer.invoke(IPC.gamesPickCover, gameId),
  },

  album: {
    save: (id, jpeg) => ipcRenderer.invoke(IPC.albumSave, id, jpeg),
    capture: () => ipcRenderer.invoke(IPC.albumCapture),
    remove: (id) => ipcRenderer.invoke(IPC.albumRemove, id),
  },
  reports: {
    savePdf: (html, name) => ipcRenderer.invoke(IPC.reportsSavePdf, html, name),
  },
  paper: {
    available: () => ipcRenderer.invoke(IPC.paperAvailable),
    read: (jpeg, glossary, mode, tiles) => ipcRenderer.invoke(IPC.paperRead, jpeg, glossary, mode, tiles),
    saveImage: (id, jpeg) => ipcRenderer.invoke(IPC.paperSaveImage, id, jpeg),
    loadImage: (filePath) => ipcRenderer.invoke(IPC.paperLoadImage, filePath),
    learn: (doc) => ipcRenderer.invoke(IPC.paperLearn, doc),
    remove: (id) => ipcRenderer.invoke(IPC.paperRemove, id),
  },

  ai: {
    status: () => ipcRenderer.invoke(IPC.aiStatus),
    start: () => ipcRenderer.invoke(IPC.aiStart),
    stop: () => ipcRenderer.invoke(IPC.aiStop),
    download: (id) => ipcRenderer.invoke(IPC.aiDownload, id),
    removeModel: (id) => ipcRenderer.invoke(IPC.aiRemoveModel, id),
    cancelDownload: () => ipcRenderer.send(IPC.aiCancelDownload),
    setFolders: (list) => ipcRenderer.send(IPC.aiSetFolders, list),
    listModels: () => ipcRenderer.invoke(IPC.aiListModels),
    pickModel: () => ipcRenderer.invoke(IPC.aiPickModel),
    ocr: (base64) => ipcRenderer.invoke(IPC.ocrImage, base64),
    setModel: (p) => ipcRenderer.send(IPC.aiSetModel, p),
    pickFolder: () => ipcRenderer.invoke(IPC.aiPickFolder),
    listFolder: (p) => ipcRenderer.invoke(IPC.aiListFolder, p),
    readFile: (p) => ipcRenderer.invoke(IPC.aiReadFile, p),
  },

  quran: {
    download: (reciter, surah) => ipcRenderer.invoke(IPC.quranDownload, reciter, surah),
    cancel: (reciter, surah) => ipcRenderer.invoke(IPC.quranCancel, reciter, surah),
    status: (reciter) => ipcRenderer.invoke(IPC.quranStatus, reciter),
    remove: (reciter, surah) => ipcRenderer.invoke(IPC.quranRemove, reciter, surah),
  },
  extras: {
    pickSound: () => ipcRenderer.invoke(IPC.soundPick),
    autoBackup: (dir, state) => ipcRenderer.invoke(IPC.backupAuto, dir, state),
    checkUpdate: () => ipcRenderer.invoke(IPC.updateCheck),
    version: () => ipcRenderer.invoke(IPC.appVersion),
    crash: (where, text) => ipcRenderer.invoke(IPC.crashReport, where, text),
    allowCrashReports: (on) => ipcRenderer.invoke(IPC.crashAllow, on),
    openCrashes: () => ipcRenderer.invoke(IPC.crashOpen),
    draftCrash: () => ipcRenderer.invoke(IPC.crashDraft),
  },

  app: {
    setLang: (lang) => ipcRenderer.send(IPC.appSetLang, lang),
    notify: (title, body) => ipcRenderer.send(IPC.appNotify, title, body),
    copyText: (text) => ipcRenderer.send(IPC.appCopyText, text),
  },

  secrets: {
    set: (name, value) => ipcRenderer.invoke(IPC.secretsSet, name, value),
    get: (name) => ipcRenderer.invoke(IPC.secretsGet, name),
    has: (name) => ipcRenderer.invoke(IPC.secretsHas, name),
  },
};

contextBridge.exposeInMainWorld('frameTimerAPI', api);

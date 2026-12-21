/**
 * أسماء قنوات IPC — مصدر واحد مشترك بين main و preload.
 * invoke = طلب/رد، send = اتجاه واحد، event = من main إلى الواجهة.
 */
export const IPC = {
  // التحكم بالنافذة
  windowMinimize: 'window:minimize',
  windowToggleMaximize: 'window:toggle-maximize',
  windowClose: 'window:close',
  windowIsMaximized: 'window:is-maximized',
  windowMaximizeChanged: 'window:maximize-changed',

  // النافذة المصغرة
  overlayShow: 'overlay:show',
  overlayHide: 'overlay:hide',
  overlayToggle: 'overlay:toggle',
  overlayMoveDisplay: 'overlay:move-display',
  overlayTimerState: 'overlay:timer-state',
  overlayCommand: 'overlay:command',
  overlayGetState: 'overlay:get-state',

  // المرجع العائم
  referenceOpen: 'reference:open',
  referenceCloseAll: 'reference:close-all',
  referenceGetPayload: 'reference:get-payload',
  referenceSetOpacity: 'reference:set-opacity',

  // الشاشة الثانية
  screenGetDisplays: 'screen:get-displays',
  screenSetCurtain: 'screen:set-curtain',

  // كاشف البرامج
  detectorStart: 'detector:start',
  detectorStop: 'detector:stop',
  detectorStatus: 'detector:status',
  detectorChanged: 'detector:changed',
  detectorStatusChanged: 'detector:status-changed',
  detectorSetAutoShow: 'detector:set-auto-show',

  // الملفات
  filesOpenProjectDialog: 'files:open-project-dialog',
  filesParseProject: 'files:parse-project',
  filesShowInFolder: 'files:show-in-folder',
  filesOpenPath: 'files:open-path',
  filesPickAny: 'files:pick-any',

  // الحفظ المحلي
  storageLoad: 'storage:load',
  storageSave: 'storage:save',
  storageExport: 'storage:export',
  storageImport: 'storage:import',
  storageDataPath: 'storage:data-path',

  // الحارس الصارم
  guardSetConfig: 'guard:set-config',
  guardStart: 'guard:start',
  guardStop: 'guard:stop',
  guardResearchPass: 'guard:research-pass',
  guardEmergencyExit: 'guard:emergency-exit',
  guardFocusEditor: 'guard:focus-editor',
  guardListApps: 'guard:list-apps',
  guardViolation: 'guard:violation',
  guardStatus: 'guard:status',

  // الاختصارات
  shortcutsSetEnabled: 'shortcuts:set-enabled',
  shortcutsStatus: 'shortcuts:status',
  shortcutAction: 'shortcuts:action',

  // الخادم المحلي companion_hub
  companionLaunch: 'companion:launch',
  companionStatus: 'companion:status',
  companionShare: 'companion:share-files',
  companionHotspot: 'companion:open-hotspot',
  companionResetPairing: 'companion:reset-pairing',

  // الألعاب
  gamesScan: 'games:scan-steam',
  gamesScanFolder: 'games:scan-folder',
  gamesLaunch: 'games:launch',
  gamesPickExe: 'games:pick-exe',
  gamesPickCover: 'games:pick-cover',

  // الورقة
  albumSave: 'album:save',
  albumCapture: 'album:capture',
  albumRemove: 'album:remove',
  reportsSavePdf: 'reports:save-pdf',
  paperAvailable: 'paper:available',
  paperRead: 'paper:read',
  paperSaveImage: 'paper:save-image',
  paperLoadImage: 'paper:load-image',
  paperLearn: 'paper:learn',
  paperRemove: 'paper:remove',

  // عام
  quranDownload: 'quran:download',
  quranCancel: 'quran:cancel',
  quranStatus: 'quran:status',
  quranRemove: 'quran:remove',
  soundPick: 'sound:pick',
  backupAuto: 'backup:auto',
  updateCheck: 'update:check',
  appVersion: 'app:version',
  crashReport: 'crash:report',
  crashAllow: 'crash:allow',
  crashOpen: 'crash:open',
  crashDraft: 'crash:draft',
  aiRemoveModel: 'ai:remove-model',
  aiDownload: 'ai:download',
  aiCancelDownload: 'ai:cancel-download',
  aiStatus: 'ai:status',
  aiStart: 'ai:start',
  aiStop: 'ai:stop',
  aiSetFolders: 'ai:set-folders',
  aiListModels: 'ai:list-models',
  aiPickModel: 'ai:pick-model',
  ocrImage: 'ocr:image',
  aiSetModel: 'ai:set-model',
  aiPickFolder: 'ai:pick-folder',
  aiListFolder: 'ai:list-folder',
  aiReadFile: 'ai:read-file',
  appSetLang: 'app:set-lang',
  appNotify: 'app:notify',
  appCopyText: 'app:copy-text',

  // الأسرار المحلية (safeStorage)
  secretsSet: 'secrets:set',
  secretsGet: 'secrets:get',
  secretsHas: 'secrets:has',
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

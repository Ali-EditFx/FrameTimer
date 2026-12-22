/**
 * FrameTimer — الأنواع الموحّدة للمشروع بالكامل.
 * هذا الملف هو المرجع الوحيد للأنواع بين الواجهة (Renderer) و Electron (Main/Preload).
 * لا يحتوي أي كود تنفيذي؛ أنواع فقط.
 */

/* ============================================================
 * أساسيات عامة
 * ============================================================ */

export type ID = string;
/** طابع زمني بالمللي ثانية (Date.now()) */
export type Timestamp = number;
/** دالة إلغاء الاشتراك في حدث */
export type Unsubscribe = () => void;

/* ============================================================
 * برامج المونتاج والمراحل
 * ============================================================ */

export type EditorAppType = 'after_effects' | 'premiere' | 'davinci' | 'capcut' | 'unknown';

export type EditingStage =
  | 'rough_cut'
  | 'final_cut'
  | 'camera'
  | 'motion_plan'
  | 'intro'
  | 'vfx_ae'
  | 'audio'
  | 'color'
  | 'export'
  /** مهمة يومية بلا مرحلة مونتاج */
  | 'general';

export interface EditingStageMeta {
  id: EditingStage;
  label: string;
  shortLabel: string;
  /** اسم أيقونة lucide-react */
  icon: string;
  /** لون هادئ (hex) */
  color: string;
  order: number;
}

/* ============================================================
 * المهام والمشاريع
 * ============================================================ */

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskSource = 'manual' | 'voice' | 'template' | 'sequence';

export interface EditorTask {
  id: ID;
  projectId: ID;
  title: string;
  stage: EditingStage;
  status: TaskStatus;
  /** ترتيب المهمة داخل المشروع */
  order: number;
  estimatedMinutes?: number;
  /** كم جلسة (عدّة) تحتاج */
  estimatedSessions?: number;
  /** الجلسات المكتملة فعلاً */
  doneSessions?: number;
  /** الدقائق المركّزة الفعلية المحتسبة لهذه المهمة */
  spentMinutes: number;
  notes?: string;
  /** صورة مرجعية (مسار محلي) واسم أيقونة */
  image?: string;
  icon?: string;
  /** لون المهمة في التايملاين (#rrggbb)؛ بدونه لون تلقائي */
  color?: string;
  source: TaskSource;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  completedAt?: Timestamp;
}

export type InboxFileType = 'image' | 'video' | 'audio' | 'file';

export interface InboxFile {
  id: ID;
  name: string;
  type: InboxFileType;
  /** المسار المحلي على الحاسبة (للفتح في المجلد أو السحب لبرنامج المونتاج) */
  localPath: string;
  /** رابط العرض (من الخادم المحلي أو file://) */
  url: string;
  createdAt: Timestamp;
  projectId?: ID;
  sizeBytes?: number;
  mimeType?: string;
  /** ملاحظة قصيرة أضيفت من الهاتف */
  note?: string;
  /** اسم الملف على القرص داخل uploads/<projectId>/ (للحذف عبر الخادم) */
  filename?: string;
  source?: 'phone_camera' | 'phone_upload' | 'local';
}

/** مونتاج | حياة يومية */
export type SpaceKind = 'edit' | 'life';

export interface EditorProject {
  id: ID;
  name: string;
  /** غير موجود = مشروع مونتاج */
  kind?: SpaceKind;
  /** المساحة (بدونها: حسب النوع، راجع spaceIdOf) */
  spaceId?: ID;
  /** قائمة عامة للمساحة لا مشروع بعينه */
  list?: boolean;
  /** «مهام الأسبوع»: يوم نهاية ذلك الأسبوع */
  week?: string;
  /** صورة الغلاف (مسار محلي) والوصف */
  cover?: string;
  description?: string;
  /** أول يوم عمل فعلي عليه، وتاريخ تسليمه */
  startedAt?: Timestamp;
  deliveredAt?: Timestamp;
  /** تعديلات طلبها العميل */
  revisions?: Revision[];
  editorApp: EditorAppType;
  /** مسار ملف المشروع (.prproj / .aep / .drp / draft_content.json) */
  filePath?: string;
  /** أسماء الـ Sequences المستخرجة من ملف المشروع */
  sequences?: string[];
  /** معلومات ملف المشروع وقت آخر قراءة */
  fileInfo?: {
    kind: ProjectFileKind;
    sizeBytes: number;
    modifiedAt: Timestamp;
    trackCount?: number;
    durationSeconds?: number;
  };
  /** صندوق وارد الهاتف والملفات المرتبطة بالمشروع */
  inboxFiles?: InboxFile[];
  /** لون تمييز اختياري */
  color?: string;
  /** وقت إعلان اكتمال المشروع (من الألبوم) */
  completedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  lastOpenedAt?: Timestamp;
  totalFocusMinutes?: number;
  archived?: boolean;
  /** ديدلاين اختياري (نهاية اليوم المختار) — لمشاريع المونتاج فقط */
  deadline?: Timestamp;
}

/** تعديل مطلوب على مقطع أو مشروع */
export interface Revision {
  id: ID;
  text: string;
  /** موضعه في المقطع، مثل 0:42 */
  time?: string;
  /** المقطع أو المهمة التي يخصّها */
  taskId?: ID;
  image?: string;
  done?: boolean;
  at: Timestamp;
}

export interface TemplateStep {
  title: string;
  stage: EditingStage;
  sessions: number;
}

/** قالب خطوات يسويه المستخدم (أو جاهز يعدّل عليه) */
export interface TaskTemplate {
  id: ID;
  name: string;
  kind: SpaceKind;
  /** يظهر لمساحات هذه الأدوار فقط؛ بدونه يظهر لكل مساحة من نوعه */
  roles?: string[];
  steps: TemplateStep[];
}

/* ============================================================
 * الألعاب والجوائز
 * ============================================================ */

export interface Game {
  id: ID;
  name: string;
  /** steam://rungameid/… أو مسار برنامج كامل */
  launch: string;
  steamAppId?: string;
  /** مسار صورة محلية أو رابط داخل التطبيق */
  cover?: string;
  wide?: string;
}

export type RewardKind = 'game' | 'rest' | 'food' | 'watch' | 'outing' | 'custom';
export type RewardGoal =
  | { type: 'sessions'; count: number }
  | { type: 'project'; projectId: ID };

export interface Reward {
  id: ID;
  kind: RewardKind;
  title: string;
  gameId?: ID;
  /** مدة الجائزة بالدقائق */
  minutes: number;
  /** دقائق مفاجأة أضيفت أثناء الشغل */
  bonusMinutes: number;
  goal: RewardGoal;
  /** جلسات محتسبة من وقت إضافة الجائزة */
  progress: number;
  createdAt: Timestamp;
  unlockedAt?: Timestamp;
  /** الدقائق الباقية إذا بدأ بالجائزة ووقفها قبل ما تخلص */
  minutesLeft?: number;
  claimedAt?: Timestamp;
  /** تتجدد بعد أخذها بهذا العدد من الأيام */
  everyDays?: number;
  /** جوائز مؤجلة في المخزون، وما بقي من المفتوحة منها */
  banked?: number;
  bankedLeft?: number;
  image?: string;
}

/* ============================================================
 * الورقة ← كتابة
 * ============================================================ */

export type PaperLineKind = 'heading' | 'task' | 'cue' | 'shot' | 'text';
export type PaperLineStatus = 'todo' | 'doing' | 'done' | 'cancelled';

export interface PaperReadLine {
  kind: PaperLineKind;
  text: string;
  time?: string;
  status: PaperLineStatus;
  unsure: boolean;
}

export interface PaperReadResult {
  title: string;
  date: string;
  lines: PaperReadLine[];
}

export interface PaperDoc {
  id: ID;
  title: string;
  date: string;
  lines: Array<PaperReadLine & { id: ID }>;
  /** مسار الصورة المصغّرة المحفوظة */
  image?: string;
  createdAt: Timestamp;
  /** بدونه = «بدون بروجكت» */
  projectId?: ID;
  /** المستخدم صححها وثبّتها كمثال للقراءة الجاية */
  learned?: boolean;
  /** general = أي خط، بدونه دفتر مونتاج */
  mode?: 'edit' | 'general';
}

/* ============================================================
 * قراءة ملفات المشاريع وكاشف البرامج
 * ============================================================ */

export type ProjectFileKind = 'prproj' | 'aep' | 'drp' | 'capcut_json' | 'unknown';

export interface ParsedProjectFile {
  kind: ProjectFileKind;
  editorApp: EditorAppType;
  projectName: string;
  filePath: string;
  sizeBytes: number;
  modifiedAt: Timestamp;
  sequences?: string[];
  /** CapCut: عدد المسارات */
  trackCount?: number;
  /** CapCut: المدة بالثواني */
  durationSeconds?: number;
  warnings?: string[];
}

export interface ActiveWindowInfo {
  processName: string;
  title: string;
  app: EditorAppType;
  /** اسم المشروع المستخرج والمنظّف من عنوان النافذة */
  projectName?: string;
  pid?: number;
  /** معرّف الشاشة التي تقع عليها النافذة */
  displayId?: number;
  isBrowser?: boolean;
  /** النافذة تابعة لفريم تايمر نفسه */
  isSelf?: boolean;
  /** مقبض النافذة (HWND) — للعودة لبرنامج المونتاج لاحقاً */
  hwnd?: number;
  /** المسار الكامل للملف التنفيذي (لكشف الألعاب من مجلدات Steam/Epic...) */
  exePath?: string;
  timestamp: Timestamp;
}

export interface EditorDetectorStatus {
  running: boolean;
  /** النظام مدعوم (Windows فقط) */
  supported: boolean;
  intervalMs: number;
  lastWindow: ActiveWindowInfo | null;
  /** آخر برنامج مونتاج شوهد نشطاً */
  lastEditor: ActiveWindowInfo | null;
  autoShowOverlay: boolean;
  error?: string;
}

/* ============================================================
 * المؤقت
 * ============================================================ */

/** طور الجلسة الحالي */
export type TimerMode = 'focus' | 'break';
export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished';
export type TimerPresetId = 'deep_edit' | 'motion_ae' | 'quick_reels' | 'five_min_rule' | 'custom';
export type TimerStyleId = 'classic' | 'smpte' | 'playhead' | 'digits' | 'film';
export type SmpteFps = 24 | 25 | 30 | 60;

export interface TimerPreset {
  id: TimerPresetId;
  label: string;
  description: string;
  focusMinutes: number;
  breakMinutes: number;
  /** قاعدة الـ 5 دقائق: بدون ضغط ولا خصم */
  noPressure?: boolean;
}

/** الأطوار كما يختارها المستخدم */
export type TimerPhase = 'focus' | 'short' | 'long';

/** لقطة خفيفة لحالة المؤقت تُرسل للنافذة المصغرة والستارة عبر IPC */
export interface TimerSnapshot {
  status: TimerStatus;
  mode: TimerMode;
  presetId: TimerPresetId;
  remainingMs: number;
  totalMs: number;
  endTimestamp: Timestamp | null;
  taskTitle?: string;
  projectName?: string;
  isRenderMode: boolean;
  renderModeUntil?: Timestamp | null;
  isLocked: boolean;
  /** اسم الوضع المعروض (مونتاج عميق...) */
  presetLabel?: string;
  isLongBreak?: boolean;
  /** السكين الحالي لتطابق النافذة المصغرة مع الرئيسية */
  skin?: SkinId;
  /** وقت آخر تذكير حفظ (Ctrl+S) — النافذة المصغرة تعرضه 4 ثوانٍ */
  saveReminderAt?: Timestamp | null;
}

export type TimerCompletionReason = 'completed' | 'skipped' | 'stopped';

/** أحداث محرك المؤقت — للمنبه، النقاط، ومذكرة «وين وصلت؟» */
export type TimerEvent =
  | { type: 'started'; mode: TimerMode; presetId: TimerPresetId }
  | { type: 'paused' }
  | { type: 'resumed' }
  /** record = وقت تركيز اشتغله المستخدم قبل الإعادة (ينحسب إله) */
  | { type: 'reset'; record?: TimerSessionRecord }
  | { type: 'extended'; minutes: number }
  | { type: 'focus_complete'; record: TimerSessionRecord; nextMode: TimerMode }
  | { type: 'break_complete'; record: TimerSessionRecord }
  | { type: 'skipped'; record: TimerSessionRecord }
  | { type: 'render_mode_started'; until: Timestamp }
  | { type: 'render_mode_ended'; reason: 'expired' | 'manual' };

/** بيانات نافذة المرجع العائم */
export interface ReferencePinPayload {
  imageUrl: string;
  title: string;
}

export interface TimerSessionRecord {
  id: ID;
  projectId?: ID;
  taskId?: ID;
  mode: TimerMode;
  presetId: TimerPresetId;
  plannedMinutes: number;
  actualMinutes: number;
  startedAt: Timestamp;
  endedAt: Timestamp;
  reason: TimerCompletionReason;
  wasLocked: boolean;
  violations: number;
  /** جلسة كاملة تُحتسب من عدّات المهمة (5 دقائق بس لا تُحتسب) */
  countsAsSession: boolean;
}

/* ============================================================
 * القفل الصارم وحارس التركيز
 * ============================================================ */

export type SecondScreenMode = 'full_lock' | 'editors_only';

export interface FocusLockConfig {
  isLocked: boolean;
  secondScreenMode: SecondScreenMode;
  /** أسماء العمليات المحظورة (مثل steam.exe) */
  blockedApps: string[];
  /** كلمات عنوان نافذة المتصفح المحظورة (مثل YouTube) */
  blockedBrowserKeywords: string[];
  /** أسماء العمليات المسموحة دائماً */
  allowedApps: string[];
  /** وضع الرندر: لا يُعاقب الخمول أثناء التصدير */
  isRenderMode: boolean;
  renderModeUntil?: Timestamp | null;
  /** تفعيل ستارة الشاشة الثانية مع القفل */
  secondScreenEnabled?: boolean;
  /** قفل عام: كل برنامج مو بالقائمة المسموحة ممنوع */
  strict: boolean;
  /** لعبة بالخلفية برضا المستخدم ⇒ مجلدات الألعاب ما تنمنع */
  allowGames?: boolean;
  /** جلسة تركيز شغّالة الآن (العقوبات والخمول تنحسب بيها فقط) */
  inSession: boolean;
}

/** برنامج مفتوح الآن — للاختيار منه بقائمة المسموح */
export interface OpenApp {
  exe: string;
  title: string;
}

/** مرة فُتح بيها القفل لضرورة */
export interface NeedRecord {
  at: Timestamp;
  minutes: number;
  reason: string;
}

export type ViolationKind = 'blocked_app' | 'blocked_site' | 'idle';

export interface FocusViolation {
  id: ID;
  kind: ViolationKind;
  processName: string;
  windowTitle: string;
  /** الكلمة أو البرنامج الذي سبّب الحظر */
  matched: string;
  /** اسم ودّي للعرض (YouTube في Chrome، Steam، لعبة...) */
  label: string;
  createdAt: Timestamp;
  /** نهاية مهلة العودة (createdAt + 5 ثوانٍ) */
  deadline: Timestamp;
  /** هل عاد المستخدم لبرنامج المونتاج */
  resolved: boolean;
  /** كيف انتهت المخالفة */
  resolution?: 'returned' | 'research_pass' | 'emergency_exit' | 'session_end';
  penalized: boolean;
  /** صُغّرت نافذة البرنامج المحظور تلقائياً */
  minimized?: boolean;
}

export interface ResearchPassState {
  remaining: number;
  activeUntil: Timestamp | null;
}

export interface FocusGuardStatus {
  active: boolean;
  research: ResearchPassState;
  /** سبب آخر إيقاف من جهة main (حماية) */
  stoppedBy?: 'renderer' | 'emergency_exit' | 'watchdog' | 'window_closed';
  /** عدد الشاشات المغطاة بالستارة */
  curtainDisplays: number;
}

export interface DisplayInfo {
  id: number;
  label: string;
  isPrimary: boolean;
  bounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
}

/* ============================================================
 * النقاط والمتجر
 * ============================================================ */

export type SkinId = 'ember' | 'paper' | 'adobe-charcoal' | 'davinci-slate' | 'pure-oled' | 'warm-studio' | 'cool-silver-glass' | 'forest' | 'midnight' | 'plum' | 'sunset' | 'sand' | 'rose' | 'ocean-deep' | 'olive' | 'copper' | 'cherry' | 'lavender' | 'graphite-lime' | 'desert-night' | 'arctic' | 'teal' | 'coffee' | 'storm' | 'emerald' | 'ruby' | 'sapphire' | 'amber' | 'mint' | 'dusk' | 'steel' | 'royal' | 'aurora' | 'neon' | 'sky-day' | 'blossom';
export type LogoId = 'timeline_blade' | 'keyframe_diamond' | 'cinema_lens' | 'golden_clapper' | 'frame_4k' | 'waveform' | 'film_reel' | 'crown';
export type AmbientSoundId =
  | 'rain'
  | 'ocean'
  | 'stream'
  | 'forest'
  | 'wind'
  | 'fire'
  | 'cafe'
  | 'brown'
  | 'pink'
  | 'tape_hiss'
  | 'room_tone'
  | 'fan'
  | 'airplane'
  | 'waterfall'
  | 'underwater';
export type AlarmToneId = 'studio_bell' | 'digital_pulse' | 'deep_focus' | 'cinema_bell' | 'studio_click' | 'marimba' | 'kalimba' | 'singing_bowl' | 'harp_rise' | 'soft_chime' | 'gong' | 'piano_chord' | 'retro_coin';

export type ShopCategory = 'skin' | 'logo' | 'timer_style' | 'ambient' | 'alarm' | 'title' | 'frame';
/** لقب يظهر بجانب اسمك، وإطار حول صورتك (لوحة المتصدرين) */
export type TitleId = `title_${string}`;
export type FrameId = `frame_${string}`;

export interface ShopItem {
  id: ID;
  category: ShopCategory;
  name: string;
  description: string;
  /** 0 = مجاني ومملوك دائماً */
  price: number;
  /** القيمة المرتبطة (SkinId / LogoId / TimerStyleId / AmbientSoundId / AlarmToneId) */
  value: SkinId | LogoId | TimerStyleId | AmbientSoundId | AlarmToneId | TitleId | FrameId;
  /** ألوان المعاينة للسكينات: [الخلفية، اللوحة، اللون المميز] */
  swatch?: [string, string, string];
}

export interface EquippedItems {
  skin: SkinId;
  logo: LogoId;
  timerStyle: TimerStyleId;
  alarmTone: AlarmToneId;
  title: TitleId;
  frame: FrameId;
}

export type PointReason =
  | 'focus_block'
  | 'lock_clean_bonus'
  | 'task_done'
  | 'task_reopened'
  | 'streak_bonus'
  | 'violation'
  | 'emergency_exit'
  | 'purchase'
  | 'refund'
  | 'habit'
  | 'manual';

export interface PointTransaction {
  id: ID;
  amount: number;
  reason: PointReason;
  label: string;
  createdAt: Timestamp;
  /** عنصر المتجر (للشراء) */
  itemId?: ID;
  /** السلسلة قبل مخرج الطوارئ — ترجع وياه */
  streakBefore?: { days: number; date?: string };
  /** انرجعت */
  undone?: boolean;
}

export interface GamificationState {
  points: number;
  totalEarned: number;
  /** مجموع خصومات كسر القفل والطوارئ (للّيدربورد) */
  penalties?: number;
  streakDays: number;
  lastStreakDate?: string; // YYYY-MM-DD
  unlockedItemIds: ID[];
  equipped: EquippedItems;
  /** آخر 200 معاملة */
  transactions: PointTransaction[];
  /** دقائق تركيز متبقية لم تكمل كتلة 20 دقيقة بعد */
  focusCarryMinutes: number;
  /** مهام كوفئ عليها مسبقاً (لا مكافأة مكررة عند إعادة الفتح والإنجاز) */
  rewardedTaskIds: ID[];
  /** إنجازات انستلمت مكافأتها */
  claimedAchievements: ID[];
  /** مكافآت صغيرة انأخذت: عادة أو صلاة أو مي بيوم معيّن ← النقاط (مرة وحدة لكل مفتاح) */
  grants: Record<string, number>;
}

/* ============================================================
 * الطبقة الإنسانية (الطاقة، المذكرات، الاستراحة)
 * ============================================================ */

export type EnergyLevel = 'high' | 'medium' | 'low';

export interface HandoverNote {
  id: ID;
  projectId: ID;
  text: string;
  /** موقع الـ Playhead في التايملاين مثل 00:02:15:12 */
  timelinePosition?: string;
  source: 'text' | 'voice';
  createdAt: Timestamp;
}

/** نومة وحدة — من سؤال الاستيقاظ */
export interface SleepRecord {
  sleptAt: Timestamp;
  wokeAt: Timestamp;
}

/** شلون نحسب وقت الخلاص */
export type ForecastMode = 'breaks' | 'no_breaks' | 'nonstop' | 'real';

export interface WellbeingState {
  energyLevel: EnergyLevel | null;
  /** تاريخ آخر فحص طاقة YYYY-MM-DD */
  energyCheckedDate?: string;
  handoverNotes: HandoverNote[];
  /** دقائق العمل المتصل بدون استراحة حقيقية */
  continuousMinutes: number;
  saveReminderEnabled: boolean;
  saveReminderIntervalMin?: number;
  lastBreakAt?: Timestamp | null;
}

/* ============================================================
 * الصوت
 * ============================================================ */

export interface AmbientChannelState {
  id: AmbientSoundId;
  enabled: boolean;
  /** 0..1 */
  volume: number;
}

export type BreathingPattern = 'box' | 'calm_478';
export type BreathingPhase = 'inhale' | 'hold' | 'exhale' | 'hold_out';

/* ============================================================
 * الإعدادات والحفظ
 * ============================================================ */

export type WhisperModel = 'medium' | 'large-v3-turbo' | 'small';

export interface CompanionSettings {
  serverUrl: string;
  whisperModel: WhisperModel;
  /** قاموس المستخدم: أسماء ومصطلحات يكتبها الإملاء كما هي */
  words?: string;
  /** مفتاح LLM اختياري — يبقى محلياً فقط */
  llmApiKey?: string;
  autoConnect: boolean;
  /** المؤقت والمهام يطلعون بالتلفون ويتحكم بيهم */
  phoneRemote: boolean;
}

export interface AppSettings {
  customFocusMinutes: number;
  customBreakMinutes: number;
  defaultPresetId: TimerPresetId;
  smpteFps: SmpteFps;
  /** 0..1 مع سقف آمن داخل محرك المنبه */
  alarmVolume: number;
  alarmRepeatUntilStopped: boolean;
  autoShowOverlayOnEditor: boolean;
  startMinimizedToTray?: boolean;
  shortcutsEnabled: boolean;
  companion: CompanionSettings;
}

export interface DailyFocusStat {
  date: string; // YYYY-MM-DD
  projectId: ID | null;
  focusMinutes: number;
  sessions: number;
  violations: number;
}

/**
 * ملف الحفظ في userData (frametimer-state.json) والنسخ الاحتياطية.
 * stores = نسخة كل متجر كما يحفظها zustand persist (المفتاح ft-xxx-v1 → { state, version }).
 * الأسرار (مفتاح LLM) لا تدخل هنا أبداً — مشفّرة منفصلة عبر safeStorage.
 */
export interface PersistedAppState {
  app: 'FrameTimer';
  schemaVersion: number;
  savedAt: Timestamp;
  stores: Record<string, unknown>;
}

/* ============================================================
 * الخادم المحلي (companion_hub) والهاتف
 * ============================================================ */

export interface ParsedVoiceTask {
  title: string;
  stage: EditingStage;
  estimatedMinutes?: number;
  confidence?: number;
}

export interface TranscribeResult {
  text: string;
  language?: string;
  tasks: ParsedVoiceTask[];
  durationMs?: number;
  /** whisper = الخادم المحلي، local = المحلل المدمج في الواجهة (Fallback) */
  engine?: 'whisper' | 'local';
  /** من رتّب المهام في الخادم: محلل محلي أو Claude (مع مفتاح API) */
  parser?: 'local' | 'llm';
  /** cuda | cpu */
  device?: string;
  model?: string;
}

/** أحداث المهام — للنقاط (الخطوة 7) */
export type TaskEvent =
  | { type: 'task_completed'; task: EditorTask }
  | { type: 'task_reopened'; task: EditorTask }
  | { type: 'tasks_added'; tasks: EditorTask[] };

/** حالة نموذج Whisper في companion_hub */
export interface WhisperStatus {
  available: boolean;
  model: string | null;
  loaded: boolean;
  /** اسم النموذج الجاري تحميله (أول مرة: تنزيل) */
  loading: string | null;
  device: 'cuda' | 'cpu' | null;
  computeType: string | null;
  error: string | null;
}

export interface CompanionHealth {
  ok: boolean;
  version?: string;
  /** يوجد كرت NVIDIA يراه CTranslate2 */
  cuda: boolean;
  whisper?: WhisperStatus;
  phoneOnline?: boolean;
  desktopClients?: number;
}

export interface CompanionConnectionInfo extends CompanionHealth {
  lanIp: string | null;
  /** الحاسبة متصلة بشبكة محلية (واي فاي/كيبل) */
  lanAvailable: boolean;
  lanUrl: string;
  /** رابط صفحة الهاتف مع رمز الجلسة — هذا ما يحمله الـ QR */
  phoneUrl: string;
  token: string;
  port: number;
  uploadDir: string;
  phoneLastSeenAt: Timestamp | null;
  activeProject: { id: ID; name: string } | null;
}

/** ملف أرسلته الحاسبة وينتظر التنزيل من التلفون */
export interface AiStatus {
  installed: boolean;
  /** النموذج المختار يرى الصور */
  vision?: boolean;
  running: boolean;
  ready: boolean;
  url?: string;
  model?: string;
  /** أي موديلات من القائمة موجودة (id) */
  have: string[];
  /** المحرك موجود (يكفي ننزل الموديل) */
  engine: boolean;
  download?: { id: string; done: number; total: number };
  error?: string;
}

export interface OutboxFile {
  id: ID;
  name: string;
  sizeBytes: number;
  mimeType?: string;
  createdAt: Timestamp;
  downloads: number;
}

/** أوامر التلفون المسموحة — نفس القائمة في companion_hub/server.py */
export type PhoneCommand = 'toggle' | 'skip' | 'reset' | 'extend' | 'phase' | 'five' | 'task_done' | 'task_active' | 'task_add' | 'water' | 'habit' | 'pray' | 'plan' | 'tasbih' | 'note';

/** ما يعرضه التلفون من البرنامج */
export interface PhoneRemoteState {
  timer: Pick<TimerSnapshot, 'status' | 'mode' | 'isLongBreak' | 'remainingMs' | 'totalMs' | 'endTimestamp' | 'taskTitle'>;
  locked: boolean;
  project: string | null;
  tasks: Array<{ id: ID; title: string; done: boolean; active: boolean; sessions: number; doneSessions: number }>;
  todayMinutes: number;
  streak: number;
  points: number;
  reward: { title: string; ratio: number; ready: boolean } | null;
  water: { ml: number; goal: number; cup: number };
  habits: Array<{ id: ID; title: string; done: boolean }>;
  plan: Array<{ id: ID; title: string; start: Timestamp; minutes: number; done: boolean }>;
  /** null = قسم الدين مطفي */
  faith: { prayers: Array<{ id: string; title: string; at: Timestamp; done: boolean }>; tasbihText: string; tasbihToday: number } | null;
}

export type CompanionEvent =
  | { type: 'outbox_changed'; files: OutboxFile[] }
  | { type: 'hello'; version: string; phoneOnline: boolean; whisper: WhisperStatus }
  | { type: 'file_uploaded'; projectId: ID; file: InboxFile }
  | { type: 'file_deleted'; projectId: ID; fileId: ID | null }
  | { type: 'phone_connected'; userAgent?: string | null }
  | { type: 'upload_progress'; id: string; name: string; done: number; total: number }
  | { type: 'phone_command'; cmd: PhoneCommand; arg: string }
  | { type: 'ping'; phoneOnline?: boolean }
  | { type: 'pong' };

/** تشغيل companion_hub من Electron (يبحث عن .venv داخل مجلد companion_hub) */
export interface CompanionLaunchStatus {
  /** عملية الخادم شغّلها فريم تايمر وما زالت تعمل */
  running: boolean;
  pid?: number;
  hubDir: string | null;
  python: string | null;
  /** آخر أسطر سجل الخادم (للتشخيص) */
  lastLog: string[];
  exitCode?: number | null;
  error?: string;
  /** العنوان الفعلي للخادم (قد يختلف عن الإعدادات إذا كان المنفذ مستخدماً من برنامج آخر) */
  url?: string;
}

export type CompanionStatus = 'offline' | 'connecting' | 'online';

/* ============================================================
 * الاختصارات والنوافذ
 * ============================================================ */

export type ShortcutAction =
  | 'toggle_timer'
  | 'toggle_overlay'
  | 'open_voice'
  | 'move_overlay_display'
  | 'open_phone_bridge';

export interface ShortcutBinding {
  action: ShortcutAction;
  /** صيغة Electron مثل Control+Alt+Shift+S */
  accelerator: string;
  label: string;
}

export interface ShortcutStatus {
  enabled: boolean;
  bindings: ShortcutBinding[];
  /** اختصارات حجزها برنامج آخر فلم تُسجّل */
  failed: string[];
}

/** أسرار محلية مشفّرة بـ safeStorage (لا تُحفظ في ملف الحالة ولا في النسخ الاحتياطية) */
export type SecretName = 'llmApiKey';

/** أوامر صادرة من النافذة المصغرة إلى النافذة الرئيسية */
export type OverlayCommand = 'toggle_timer' | 'extend_5' | 'open_main';

/* ============================================================
 * واجهة window.frameTimerAPI (Preload Bridge)
 * ============================================================ */

export interface IpcResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
  /** true عندما تكون الوظيفة غير مبنية بعد (Stub آمن) */
  stub?: boolean;
}

export interface QuranDownload {
  reciter: string;
  surah: number;
  done: number;
  total: number;
}

export interface UpdateInfo {
  version: string;
  notes: string;
  url: string;
}

export interface FrameTimerAPI {
  quran: {
    download(reciter: string, surah: number): Promise<IpcResult<string>>;
    cancel(reciter: string, surah: number): Promise<void>;
    status(reciter: string): Promise<{ dir: string; surahs: number[]; jobs: QuranDownload[] }>;
    remove(reciter: string, surah: number): Promise<IpcResult>;
  };
  extras: {
    pickSound(): Promise<string | null>;
    autoBackup(dir: string, state: PersistedAppState): Promise<IpcResult<string>>;
    checkUpdate(): Promise<UpdateInfo | null>;
    version(): Promise<string>;
    crash(where: string, text: string): Promise<void>;
    allowCrashReports(on: boolean): Promise<void>;
    openCrashes(): Promise<void>;
    draftCrash(): Promise<IpcResult>;
  };

  readonly platform: string;
  readonly versions: { electron: string; chrome: string; node: string };

  window: {
    minimize(): void;
    toggleMaximize(): void;
    close(): void;
    isMaximized(): Promise<boolean>;
    onMaximizeChange(cb: (maximized: boolean) => void): Unsubscribe;
  };

  overlay: {
    /** data = هل النافذة المصغرة ظاهرة بعد العملية */
    show(): Promise<IpcResult<boolean>>;
    hide(): Promise<IpcResult<boolean>>;
    toggle(): Promise<IpcResult<boolean>>;
    moveToNextDisplay(): Promise<IpcResult>;
    /** آخر لقطة محفوظة في main (تطلبها النافذة المصغرة عند فتحها) */
    getTimerState(): Promise<TimerSnapshot | null>;
    /** الرئيسية → النافذة المصغرة/الستارة */
    pushTimerState(snapshot: TimerSnapshot): void;
    /** داخل النافذة المصغرة: استقبال الحالة */
    onTimerState(cb: (snapshot: TimerSnapshot) => void): Unsubscribe;
    /** النافذة المصغرة → الرئيسية */
    sendCommand(cmd: OverlayCommand): void;
    onCommand(cb: (cmd: OverlayCommand) => void): Unsubscribe;
  };

  reference: {
    /** imageUrl: http(s) / data:image / مسار محلي مطلق / file:// */
    open(imageUrl: string, title: string): Promise<IpcResult>;
    closeAll(): Promise<IpcResult>;
    /** داخل نافذة المرجع: جلب الصورة والعنوان */
    getPayload(): Promise<IpcResult<ReferencePinPayload>>;
    /** داخل نافذة المرجع: الشفافية 0.2..1 */
    setOpacity(value: number): void;
  };

  secondScreen: {
    getDisplays(): Promise<DisplayInfo[]>;
    /** ترجع عدد الشاشات التي غُطيت (0 = لا توجد شاشة ثانية) */
    setCurtain(enabled: boolean, mode: SecondScreenMode): Promise<IpcResult<{ displays: number }>>;
  };

  editorDetector: {
    start(): Promise<IpcResult>;
    stop(): Promise<IpcResult>;
    getStatus(): Promise<EditorDetectorStatus>;
    /** إظهار النافذة المصغرة تلقائياً عند فتح برنامج مونتاج */
    setAutoShowOverlay(enabled: boolean): Promise<IpcResult>;
    onChange(cb: (info: ActiveWindowInfo) => void): Unsubscribe;
    onStatus(cb: (status: EditorDetectorStatus) => void): Unsubscribe;
  };

  files: {
    openProjectDialog(): Promise<string[]>;
    parseProject(filePath: string): Promise<IpcResult<ParsedProjectFile>>;
    showInFolder(filePath: string): Promise<IpcResult>;
    openPath(filePath: string): Promise<IpcResult>;
    /** اختيار أي ملفات (للإرسال إلى التلفون) */
    pickAny(): Promise<string[]>;
    /** المسار الحقيقي لملف مسحوب (Drag & Drop) */
    getPathForFile(file: File): string;
  };

  storage: {
    load(): Promise<IpcResult<PersistedAppState | null>>;
    save(state: PersistedAppState): Promise<IpcResult>;
    exportBackup(state: PersistedAppState): Promise<IpcResult<string>>;
    importBackup(): Promise<IpcResult<PersistedAppState>>;
    getDataPath(): Promise<string>;
  };

  focusGuard: {
    setConfig(config: FocusLockConfig): Promise<IpcResult>;
    /** بدء جلسة مقفلة (يُصفّر تصاريح البحث) */
    start(): Promise<IpcResult<ResearchPassState>>;
    stop(): Promise<IpcResult>;
    grantResearchPass(): Promise<IpcResult<ResearchPassState>>;
    emergencyExit(reason: string): Promise<IpcResult>;
    focusEditor(): Promise<IpcResult>;
    /** البرامج المفتوحة الآن (نوافذ ظاهرة) */
    listApps(): Promise<OpenApp[]>;
    /** مخالفة جديدة أو تحديث لنفس المخالفة (عودة/خصم) */
    onViolation(cb: (violation: FocusViolation) => void): Unsubscribe;
    onStatus(cb: (status: FocusGuardStatus) => void): Unsubscribe;
  };

  shortcuts: {
    setEnabled(enabled: boolean): Promise<IpcResult<ShortcutStatus>>;
    getStatus(): Promise<ShortcutStatus>;
    onAction(cb: (action: ShortcutAction) => void): Unsubscribe;
  };

  companion: {
    /** تشغيل companion_hub في الخلفية (serverUrl من الإعدادات — loopback فقط) */
    launch(serverUrl: string): Promise<IpcResult<CompanionLaunchStatus>>;
    status(): Promise<CompanionLaunchStatus>;
    /** إرسال ملفات من الحاسبة إلى التلفون (بدون نسخ) */
    shareFiles(paths: string[]): Promise<IpcResult<OutboxFile[]>>;
    openHotspotSettings(): Promise<IpcResult>;
    /** رمز ربط جديد: التلفونات القديمة تنقطع */
    resetPairing(): Promise<IpcResult>;
  };

  games: {
    /** ألعاب ستيم المثبتة مع أغلفتها من ذاكرة ستيم المحلية */
    scanSteam(): Promise<IpcResult<Game[]>>;
    /** يسأل عن مجلد ألعاب ويقرأ ما فيه؛ null = ألغى الاختيار */
    scanFolder(): Promise<IpcResult<Game[]> | null>;
    launch(target: string): Promise<IpcResult>;
    pickExe(): Promise<string | null>;
    /** ينسخ الصورة داخل بيانات البرنامج ويرجع مسارها */
    pickCover(gameId: ID): Promise<string | null>;
  };

  album: {
    /** jpegBase64 بدون ترويسة ← مسار الملف */
    save(id: ID, jpegBase64: string): Promise<IpcResult<string>>;
    /** لقطة للشاشة اللي عليها البرنامج (نافذتنا تختفي لحظة) ← data URL */
    capture(): Promise<IpcResult<string>>;
    remove(id: ID): Promise<IpcResult>;
  };
  reports: {
    /** يحفظ التقرير PDF بمكان يختاره المستخدم */
    savePdf(html: string, name: string): Promise<IpcResult<string>>;
  };
  paper: {
    /** claude = بحساب المستخدم، ocr = قارئ ويندوز (والنموذج المحلي قبله إن وُجد) */
    available(): Promise<'claude' | 'ocr'>;
    /** jpegBase64 بدون ترويسة data:، tiles أجزاء مكبّرة من الصفحة نفسها */
    read(jpegBase64: string, glossary: string, mode: 'edit' | 'general', tiles: string[]): Promise<IpcResult<PaperReadResult>>;
    saveImage(id: ID, jpegBase64: string): Promise<IpcResult<string>>;
    /** صورة محلية ← data URL (لصور وصلت من التلفون) */
    loadImage(filePath: string): Promise<IpcResult<string>>;
    /** حفظ الصفحة المصححة كمثال */
    learn(doc: PaperDoc): Promise<IpcResult>;
    remove(id: ID): Promise<IpcResult>;
  };

  ai: {
    status(): Promise<AiStatus>;
    /** يشغّل الموديل (قد ياخذ دقيقة) */
    start(): Promise<IpcResult<AiStatus>>;
    stop(): Promise<void>;
    setFolders(list: string[]): void;
    /** موديلات gguf الموجودة (ai\models و LM Studio) */
    listModels(): Promise<Array<{ path: string; name: string; sizeGb: number }>>;
    pickModel(): Promise<string | null>;
    /** صورة (base64) ← نص بقارئ ويندوز */
    ocr(base64: string): Promise<IpcResult<string>>;
    /** ينزل الموديل الخفيف (يكمل من مكانه إذا انقطع) */
    /** id من data/aiModels.ts */
    download(id: string): Promise<IpcResult>;
    removeModel(id: string): Promise<IpcResult>;
    cancelDownload(): void;
    /** '' = الخفيف */
    setModel(path: string): void;
    pickFolder(): Promise<string | null>;
    listFolder(path: string): Promise<IpcResult<string[]>>;
    readFile(path: string): Promise<IpcResult<{ kind: 'text' | 'image'; content: string }>>;
  };
  app: {
    setLang(lang: 'ar' | 'en'): void;
    /** إشعار ويندوز */
    notify(title: string, body: string): void;
    copyText(text: string): void;
  };

  secrets: {
    /** value = null ⇒ حذف */
    set(name: SecretName, value: string | null): Promise<IpcResult>;
    get(name: SecretName): Promise<IpcResult<string | null>>;
    has(name: SecretName): Promise<boolean>;
  };
}

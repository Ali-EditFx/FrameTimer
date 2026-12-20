/**
 * متجر القفل الصارم: القوائم البيضاء والسوداء والكلمات المحظورة، حالة القفل،
 * المخالفات، تصاريح البحث، الستارة، ومخرج الطوارئ.
 *
 * المصطلحات:
 *  - armed          المستخدم فعّل القفل (يبقى مفعّلاً للجلسات القادمة حتى يلغيه خارج الجلسة).
 *  - sessionActive  جلسة تركيز مقفلة تعمل الآن ⇒ الحارس والستارة يعملان، ولا فك إلا بمخرج الطوارئ.
 * (الحفظ في ملف userData عبر storage.ts — Debounce 500ms)
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import type { FocusLockConfig, FocusViolation, ID, NeedRecord, ResearchPassState, SecondScreenMode, Timestamp, TimerSessionRecord } from '@/types/app';
import {
  DEFAULT_ALLOWED_APPS,
  DEFAULT_BLOCKED_APPS,
  DEFAULT_BLOCKED_KEYWORDS,
  RESEARCH_PASSES_PER_SESSION,
} from '@/data/focusDefaults';

/** مع جلسات التركيز فقط، أو طول ما البرنامج مفتوح */
export type LockScope = 'session' | 'always';
/** شنو يشتغل بالخلفية وإنت تشتغل، وكم تنحسب من الدقائق بالنقاط */
export type MediaKind = 'none' | 'series' | 'movie' | 'game';
export type MediaRate = 0 | 0.5 | 1;
/** مشغلات ينسمح بيها ويا مسلسل أو فلم حتى بالقفل العام */
const PLAYER_APPS = ['vlc.exe', 'mpc-hc64.exe', 'mpc-be64.exe', 'PotPlayerMini64.exe', 'mpv.exe', 'Microsoft.Media.Player.exe', 'Netflix.exe', 'chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe'];
export type FocusList = 'allowedApps' | 'blockedApps' | 'blockedKeywords';

const MAX_VIOLATIONS = 40;
const MAX_LIST = 200;
const MAX_NEED_LOG = 200;

interface FocusLockState {
  armed: boolean;
  sessionActive: boolean;
  /** جلسة تركيز شغّالة الآن */
  inSession: boolean;
  /** قفل عام: بس المسموح يشتغل */
  strict: boolean;
  lockScope: LockScope;
  media: { kind: MediaKind; rate: MediaRate };
  setMedia(media: { kind: MediaKind; rate: MediaRate }): void;
  /** «أحتاج شي ضروري»: القفل مفتوح لين هالوقت */
  needUntil: Timestamp | null;
  needOpen: boolean;
  needLog: NeedRecord[];
  /** بداية آخر جلسة مقفلة (لمكافأة القفل النظيف) */
  sessionStartedAt: Timestamp | null;

  secondScreenEnabled: boolean;
  secondScreenMode: SecondScreenMode;
  /** عدد الشاشات المغطاة الآن (0 = لا ستارة أو لا توجد شاشة ثانية) */
  curtainDisplays: number;

  allowedApps: string[];
  blockedApps: string[];
  blockedKeywords: string[];

  /** مخالفات الجلسة الحالية (الأحدث أولاً) */
  violations: FocusViolation[];
  /** المخالفة المعروضة في الدرع */
  activeViolationId: ID | null;
  research: ResearchPassState;
  /** مجموع ما خُصم في هذه الجلسة */
  sessionPenalty: number;

  exitOpen: boolean;
  lastEmergencyExit: { at: Timestamp; reason: string } | null;

  setArmed(armed: boolean): void;
  setSessionActive(active: boolean): void;
  setInSession(inSession: boolean): void;
  setStrict(strict: boolean): void;
  setLockScope(scope: LockScope): void;
  setNeedOpen(open: boolean): void;
  startNeed(reason: string, minutes: number): void;
  endNeed(): void;
  setSecondScreen(enabled: boolean, mode?: SecondScreenMode): void;
  setCurtainDisplays(count: number): void;

  addToList(list: FocusList, value: string): boolean;
  removeFromList(list: FocusList, value: string): void;
  resetLists(): void;

  /** مخالفة جديدة أو تحديث لها. يرجع ما تغيّر (للخصم والإشعارات). */
  applyViolation(v: FocusViolation): { isNew: boolean; newlyPenalized: boolean };
  /** إغلاق الدرع محلياً (بدون Electron أو بعد فشل الاتصال) */
  dismissActiveViolation(resolution: NonNullable<FocusViolation['resolution']>): void;
  addPenalty(points: number): void;
  setResearch(research: ResearchPassState): void;

  openExit(): void;
  closeExit(): void;
  /** نجاح مخرج الطوارئ: فك القفل فوراً وتسجيل السبب (الخطوة 7 تكسر السلسلة منه) */
  recordEmergencyExit(reason: string): void;
}

const cleanEntry = (list: FocusList, value: string): string => {
  const v = value.replace(/[‎‏]/g, '').trim().slice(0, 120);
  if (!v) return '';
  // أسماء البرامج: إضافة .exe تلقائياً إن نسيها المستخدم
  if (list !== 'blockedKeywords' && !/\.exe$/i.test(v)) return `${v}.exe`;
  return v;
};

const freshResearch = (): ResearchPassState => ({ remaining: RESEARCH_PASSES_PER_SESSION, activeUntil: null });

export const useFocusLockStore = create<FocusLockState>()(
  persist(
    (set, get) => ({
      armed: false,
      sessionActive: false,
      inSession: false,
      strict: true,
      lockScope: 'session',
      media: { kind: 'none', rate: 0.5 },
      setMedia(media) {
        // داخل جلسة مقفلة: الإيقاف مسموح، والتشغيل ينتظر نهايتها
        if (media.kind !== 'none' && selectLocked(get())) return;
        set({ media });
      },
      needUntil: null,
      needOpen: false,
      needLog: [],
      sessionStartedAt: null,

      secondScreenEnabled: true,
      secondScreenMode: 'editors_only',
      curtainDisplays: 0,

      allowedApps: [...DEFAULT_ALLOWED_APPS],
      blockedApps: [...DEFAULT_BLOCKED_APPS],
      blockedKeywords: [...DEFAULT_BLOCKED_KEYWORDS],

      violations: [],
      activeViolationId: null,
      research: freshResearch(),
      sessionPenalty: 0,

      exitOpen: false,
      lastEmergencyExit: null,

      setArmed(armed) {
        // داخل جلسة مقفلة لا فك إلا بمخرج الطوارئ
        if (!armed && selectLocked(get())) return;
        set(armed ? { armed } : { armed, needUntil: null });
      },

      setSessionActive(active) {
        if (active === get().sessionActive) return;
        if (active) {
          set({
            sessionActive: true,
            sessionStartedAt: Date.now(),
            violations: [],
            activeViolationId: null,
            research: freshResearch(),
            sessionPenalty: 0,
          });
        } else {
          set({ sessionActive: false, activeViolationId: null, curtainDisplays: 0, exitOpen: false, needOpen: false });
        }
      },

      setInSession(inSession) {
        if (inSession === get().inSession) return;
        // القفل الدائم: كل جلسة تركيز تنحسب وحدها (المخالفات ومكافأة القفل النظيف)
        set(inSession ? { inSession, sessionStartedAt: Date.now(), violations: [], activeViolationId: null, sessionPenalty: 0 } : { inSession });
      },
      setStrict(strict) {
        if (!selectLocked(get())) set({ strict });
      },
      setLockScope(lockScope) {
        if (!selectLocked(get())) set({ lockScope });
      },
      setNeedOpen: (needOpen) => set({ needOpen }),
      startNeed(reason, minutes) {
        const at = Date.now();
        set((s) => ({
          needOpen: false,
          needUntil: at + minutes * 60_000,
          needLog: [{ at, minutes, reason: reason.trim().slice(0, 300) }, ...s.needLog].slice(0, MAX_NEED_LOG),
        }));
      },
      endNeed: () => set({ needUntil: null }),

      setSecondScreen(enabled, mode) {
        set((s) => ({ secondScreenEnabled: enabled, secondScreenMode: mode ?? s.secondScreenMode }));
      },

      setCurtainDisplays: (curtainDisplays) => set({ curtainDisplays: Math.max(0, curtainDisplays | 0) }),

      addToList(list, value) {
        const v = cleanEntry(list, value);
        if (!v) return false;
        const current = get()[list];
        if (current.some((x) => x.toLowerCase() === v.toLowerCase()) || current.length >= MAX_LIST) return false;
        // برنامج لا يكون في القائمتين معاً
        const other: FocusList | null = list === 'allowedApps' ? 'blockedApps' : list === 'blockedApps' ? 'allowedApps' : null;
        set({
          [list]: [...current, v],
          ...(other ? { [other]: get()[other].filter((x) => x.toLowerCase() !== v.toLowerCase()) } : {}),
        } as Partial<FocusLockState>);
        return true;
      },

      removeFromList(list, value) {
        set({ [list]: get()[list].filter((x) => x !== value) } as Partial<FocusLockState>);
      },

      resetLists() {
        set({
          allowedApps: [...DEFAULT_ALLOWED_APPS],
          blockedApps: [...DEFAULT_BLOCKED_APPS],
          blockedKeywords: [...DEFAULT_BLOCKED_KEYWORDS],
        });
      },

      applyViolation(v) {
        const s = get();
        const prev = s.violations.find((x) => x.id === v.id);
        const isNew = !prev;
        const newlyPenalized = v.penalized && !prev?.penalized;
        const violations = isNew ? [v, ...s.violations].slice(0, MAX_VIOLATIONS) : s.violations.map((x) => (x.id === v.id ? v : x));
        let activeViolationId = s.activeViolationId;
        if (!v.resolved) activeViolationId = v.id;
        else if (activeViolationId === v.id) activeViolationId = null;
        set({ violations, activeViolationId });
        return { isNew, newlyPenalized };
      },

      dismissActiveViolation(resolution) {
        const s = get();
        if (!s.activeViolationId) return;
        set({
          violations: s.violations.map((x) => (x.id === s.activeViolationId ? { ...x, resolved: true, resolution } : x)),
          activeViolationId: null,
        });
      },

      addPenalty: (points) => set((s) => ({ sessionPenalty: s.sessionPenalty + Math.max(0, points) })),

      setResearch: (research) => set({ research }),

      openExit: () => set({ exitOpen: true }),
      closeExit: () => set({ exitOpen: false }),

      recordEmergencyExit(reason) {
        const s = get();
        set({
          armed: false,
          sessionActive: false,
          activeViolationId: null,
          curtainDisplays: 0,
          exitOpen: false,
          violations: s.violations.map((x) => (x.resolved ? x : { ...x, resolved: true, resolution: 'emergency_exit' as const })),
          lastEmergencyExit: { at: Date.now(), reason: reason.trim().slice(0, 300) },
        });
      },
    }),
    {
      name: 'ft-focus-lock-v1',
      storage: createJSONStorage(() => fileStateStorage),
      // v2: برامج المساعدة تنضاف للمسموح (كانت تنحسب مخالفة بالغلط)
      version: 2,
      migrate: (old) => {
        const p = old as FocusLockState;
        const apps = p.allowedApps ?? [...DEFAULT_ALLOWED_APPS];
        const missing = ['claude.exe', 'ChatGPT.exe'].filter((a) => !apps.some((x) => x.toLowerCase() === a.toLowerCase()));
        return { ...p, allowedApps: [...apps, ...missing] };
      },
      partialize: (s) => ({
        armed: s.armed,
        strict: s.strict,
        lockScope: s.lockScope,
        media: s.media,
        needLog: s.needLog,
        secondScreenEnabled: s.secondScreenEnabled,
        secondScreenMode: s.secondScreenMode,
        allowedApps: s.allowedApps,
        blockedApps: s.blockedApps,
        blockedKeywords: s.blockedKeywords,
        lastEmergencyExit: s.lastEmergencyExit,
      }),
    },
  ),
);

/** جلسة تركيز مقفلة شغّالة: القفل ما يصير ينطفي ولا يضعف */
export const selectLocked = (s: Pick<FocusLockState, 'sessionActive' | 'inSession'>): boolean => s.sessionActive && s.inSession;

export const selectActiveViolation = (s: FocusLockState): FocusViolation | null =>
  s.activeViolationId ? (s.violations.find((v) => v.id === s.activeViolationId) ?? null) : null;

/** هامش بين بدء المؤقت وبدء القفل (نفس اللحظة عملياً) */
const LOCK_START_TOLERANCE_MS = 5000;

/**
 * مكافأة القفل النظيف: جلسة التركيز كانت مقفلة من أولها لآخرها (لم يُفعَّل القفل في منتصفها
 * ولم يُفك بمخرج الطوارئ) وبدون أي مخالفة — حتى لو عاد المستخدم خلال المهلة.
 */
export function isCleanLockedSession(record: TimerSessionRecord): boolean {
  const s = useFocusLockStore.getState();
  return (
    record.wasLocked &&
    s.sessionStartedAt !== null &&
    s.sessionStartedAt <= record.startedAt + LOCK_START_TOLERANCE_MS &&
    s.violations.length === 0
  );
}

/** إعدادات الحارس التي تُرسل للعملية الرئيسية */
export function buildGuardConfig(
  s: FocusLockState,
  render: { isRenderMode: boolean; renderModeUntil: number | null },
): FocusLockConfig {
  const watching = s.media.kind === 'series' || s.media.kind === 'movie';
  const gaming = s.media.kind === 'game';
  return {
    isLocked: s.sessionActive,
    secondScreenMode: s.secondScreenMode,
    secondScreenEnabled: s.secondScreenEnabled,
    blockedApps: gaming ? [] : s.blockedApps,
    allowedApps: watching ? [...s.allowedApps, ...PLAYER_APPS] : s.allowedApps,
    blockedBrowserKeywords: watching || gaming ? [] : s.blockedKeywords,
    allowGames: gaming,
    isRenderMode: render.isRenderMode,
    renderModeUntil: render.renderModeUntil,
    strict: s.strict && !gaming,
    inSession: s.inSession,
  };
}

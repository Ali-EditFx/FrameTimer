/**
 * محرك المؤقت عالي الدقة.
 * - الوقت المتبقي يُحسب دائماً من endTimestamp - Date.now() ⇒ لا انحراف أثناء الرندر الثقيل أو نوم الجهاز.
 * - التكّة (250ms) تعمل فقط عند الحاجة (مؤقت يعمل أو وضع رندر نشط).
 * - الأحداث تُبث عبر onTimerEvent() للمنبه والنقاط ومذكرة «وين وصلت؟».
 * - يُحفظ فقط تفضيل العرض والأوقات (الوضع، الأوقات المخصصة، نمط المؤقت، FPS) — لا تُستأنف جلسة قديمة تلقائياً.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import type {
  ID,
  SmpteFps,
  TimerCompletionReason,
  TimerEvent,
  TimerMode,
  TimerPhase,
  TimerPreset,
  TimerPresetId,
  TimerSessionRecord,
  TimerSnapshot,
  TimerStatus,
  TimerStyleId,
  Unsubscribe,
} from '@/types/app';
import { ringAlarm, stopAlarm } from '@/audio/alarmEngine';
import { tr } from '@/lib/i18n';

/* ============================================================
 * الثوابت والأوضاع
 * ============================================================ */

export const MINUTE_MS = 60_000;
export const CUSTOM_MIN_MINUTES = 1;
export const CUSTOM_MAX_MINUTES = 180;
export const RENDER_MODE_MIN = 5;
export const RENDER_MODE_MAX = 15;
export const EXTEND_MINUTES = 5;
const TICK_MS = 250;
export const LONG_BREAK_DEFAULT = 20;
export const SESSIONS_BEFORE_LONG_DEFAULT = 4;

export const TIMER_PRESETS: Record<TimerPresetId, TimerPreset> = {
  deep_edit: {
    id: 'deep_edit',
    label: tr('مونتاج عميق'),
    description: tr('الافتراضي — 45 دقيقة عمل / 10 دقائق راحة'),
    focusMinutes: 45,
    breakMinutes: 10,
  },
  motion_ae: {
    id: 'motion_ae',
    label: tr('موشن وأفتر إفكت'),
    description: tr('50 دقيقة عمل / 10 دقائق راحة'),
    focusMinutes: 50,
    breakMinutes: 10,
  },
  quick_reels: {
    id: 'quick_reels',
    label: tr('تقطيع سريع وريلز'),
    description: tr('25 دقيقة عمل / 5 دقائق راحة'),
    focusMinutes: 25,
    breakMinutes: 5,
  },
  five_min_rule: {
    id: 'five_min_rule',
    label: tr('قاعدة الـ 5 دقائق'),
    description: tr('5 دقائق فقط بدون ضغط لكسر الكسل'),
    focusMinutes: 5,
    breakMinutes: 0,
    noPressure: true,
  },
  custom: {
    id: 'custom',
    label: tr('مخصص'),
    description: tr('اختيار حر من 1 إلى 180 دقيقة'),
    focusMinutes: 30,
    breakMinutes: 5,
  },
};

export const PRESET_ORDER: TimerPresetId[] = ['deep_edit', 'motion_ae', 'quick_reels', 'five_min_rule', 'custom'];

export const clampMinutes = (n: number) =>
  Math.min(CUSTOM_MAX_MINUTES, Math.max(CUSTOM_MIN_MINUTES, Math.round(Number.isFinite(n) ? n : CUSTOM_MIN_MINUTES)));

/* ============================================================
 * الأحداث (Callbacks)
 * ============================================================ */

type TimerListener = (event: TimerEvent) => void;
const listeners = new Set<TimerListener>();

/** اشتراك في أحداث المؤقت. يرجع دالة إلغاء الاشتراك. */
export function onTimerEvent(listener: TimerListener): Unsubscribe {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(event: TimerEvent): void {
  for (const l of listeners) {
    try {
      l(event);
    } catch (err) {
      console.error('[timer] listener error', err);
    }
  }
}

/* ============================================================
 * الحالة
 * ============================================================ */

/** سياق خارجي يضبطه التطبيق (المهمة النشطة، المشروع، القفل) */
export interface TimerContext {
  projectId?: ID;
  projectName?: string;
  taskId?: ID;
  taskTitle?: string;
  isLocked: boolean;
}

/** جلسة تركيز شغّالة تنحفظ كل دقيقة: إذا انطفت الحاسبة ما يضيع وقتها */
export interface OpenSession {
  at: number;
  minutes: number;
  projectId?: ID;
  taskId?: ID;
}

interface TimerState {
  openSession: OpenSession | null;
  presetId: TimerPresetId;
  customFocusMinutes: number;
  customBreakMinutes: number;
  /** الراحة الطويلة بعد كل كم جلسة */
  longBreakMinutes: number;
  sessionsBeforeLong: number;
  /** جلسات مكتملة ضمن اليوم الحالي (تحدد الجولة والراحة الطويلة) */
  cycleCount: number;
  cycleDate: string;
  /** يرجع لهذا الوضع بعد «5 دقائق بس» */
  resumePresetId: TimerPresetId | null;

  mode: TimerMode;
  isLongBreak: boolean;
  status: TimerStatus;
  totalMs: number;
  remainingMs: number;
  /** موجود فقط أثناء التشغيل */
  endTimestamp: number | null;
  /** بداية الطور الحالي (أول تشغيل) */
  phaseStartedAt: number | null;

  isRenderMode: boolean;
  renderModeUntil: number | null;

  timerStyleId: TimerStyleId;
  smpteFps: SmpteFps;
  completedFocusCount: number;
  context: TimerContext;

  // التحكم
  start(): void;
  pause(): void;
  resume(): void;
  toggle(): void;
  reset(): void;
  skip(): void;
  extend(minutes?: number): void;

  // الأوضاع
  selectPreset(id: TimerPresetId): boolean;
  /** تركيز | راحة قصيرة | راحة طويلة — متاح والمؤقت واقف */
  selectPhase(phase: TimerPhase): boolean;
  /** كسر التسويف: خمس دقائق ثم يرجع الوضع السابق */
  startFiveMinutes(): void;
  setLongBreak(minutes: number, every: number): void;
  setCustomDurations(focusMinutes: number, breakMinutes: number): void;

  // وضع الرندر
  startRenderMode(minutes: number): void;
  stopRenderMode(): void;

  // العرض والسياق
  setTimerStyle(style: TimerStyleId): void;
  setSmpteFps(fps: SmpteFps): void;
  setContext(patch: Partial<TimerContext>): void;

  /** داخلي: تكّة المحرك */
  tick(): void;
}

function phaseDurationMs(
  presetId: TimerPresetId,
  mode: TimerMode,
  customFocus: number,
  customBreak: number,
  longMinutes?: number,
): number {
  if (mode === 'break' && longMinutes) return longMinutes * MINUTE_MS;
  const preset = TIMER_PRESETS[presetId];
  const minutes =
    presetId === 'custom'
      ? mode === 'focus'
        ? customFocus
        : customBreak
      : mode === 'focus'
        ? preset.focusMinutes
        : preset.breakMinutes;
  return minutes * MINUTE_MS;
}

const DEFAULT_PRESET: TimerPresetId = 'deep_edit';
const INITIAL_MS = TIMER_PRESETS[DEFAULT_PRESET].focusMinutes * MINUTE_MS;

let seq = 0;
const newId = () => `ses_${Date.now().toString(36)}_${(++seq).toString(36)}`;

/** تاريخ اليوم المحلي — اليوم الجديد يبدأ بجولة أولى */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** ما يُحفظ من المؤقت */
type PersistedTimer = Pick<TimerState, 'longBreakMinutes' | 'sessionsBeforeLong' | 'cycleCount' | 'cycleDate' | 'presetId' | 'customFocusMinutes' | 'customBreakMinutes' | 'timerStyleId' | 'smpteFps' | 'openSession'>;

export const useTimerStore = create<TimerState>()(
  persist(
    (set, get) => {
      /** يجهّز طوراً جديداً في حالة الخمول */
      const preparePhase = (mode: TimerMode, long = false) => {
        const s = get();
        const ms = phaseDurationMs(s.presetId, mode, s.customFocusMinutes, s.customBreakMinutes, long ? s.longBreakMinutes : undefined);
        set({
          mode,
          isLongBreak: mode === 'break' && long,
          status: 'idle',
          totalMs: ms,
          remainingMs: ms,
          endTimestamp: null,
          phaseStartedAt: null,
          openSession: null,
        });
      };

      /** إعادة أو تغيير الوضع بنص جلسة تركيز: الدقائق اللي اشتغلها تنحسب إله */
      const workedSoFar = (): TimerSessionRecord | undefined => {
        const s = get();
        if (s.mode !== 'focus' || (s.status !== 'running' && s.status !== 'paused')) return undefined;
        const record = buildRecord('stopped');
        return record.actualMinutes >= 1 ? record : undefined;
      };

      const buildRecord = (reason: TimerCompletionReason): TimerSessionRecord => {
        const s = get();
        const now = Date.now();
        const remaining = s.endTimestamp ? Math.max(0, s.endTimestamp - now) : s.remainingMs;
        const elapsed = Math.max(0, s.totalMs - remaining);
        return {
          id: newId(),
          projectId: s.context.projectId,
          taskId: s.context.taskId,
          mode: s.mode,
          presetId: s.presetId,
          plannedMinutes: Math.round(s.totalMs / MINUTE_MS),
          actualMinutes: Math.round((elapsed / MINUTE_MS) * 10) / 10,
          startedAt: s.phaseStartedAt ?? now,
          endedAt: now,
          reason,
          wasLocked: s.context.isLocked,
          violations: 0,
          countsAsSession: reason === 'completed' && s.mode === 'focus' && !TIMER_PRESETS[s.presetId].noPressure,
        };
      };

      /** إنهاء الطور الحالي (اكتمال أو تخطٍ) ثم تجهيز الطور التالي */
      const finishPhase = (reason: 'completed' | 'skipped') => {
        const s = get();
        const record = buildRecord(reason);
        const breakMs = phaseDurationMs(s.presetId, 'break', s.customFocusMinutes, s.customBreakMinutes);
        const nextMode: TimerMode = s.mode === 'focus' && breakMs > 0 ? 'break' : 'focus';

        let long = false;
        if (record.countsAsSession) {
          const today = dayKey();
          const cycleCount = (s.cycleDate === today ? s.cycleCount : 0) + 1;
          set({ completedFocusCount: s.completedFocusCount + 1, cycleCount, cycleDate: today });
          long = cycleCount % s.sessionsBeforeLong === 0;
        }
        if (s.resumePresetId) set({ presetId: s.resumePresetId, resumePresetId: null });
        preparePhase(nextMode, long);
        syncDriver();
        if (reason === 'completed') ringAlarm(); // النغمة/المستوى/التكرار من إعدادات useAudioStore

        if (reason === 'skipped') emit({ type: 'skipped', record });
        else if (record.mode === 'focus') emit({ type: 'focus_complete', record, nextMode });
        else emit({ type: 'break_complete', record });
      };

      return {
        openSession: null,
        presetId: DEFAULT_PRESET,
        customFocusMinutes: TIMER_PRESETS.custom.focusMinutes,
        customBreakMinutes: TIMER_PRESETS.custom.breakMinutes,
        longBreakMinutes: LONG_BREAK_DEFAULT,
        sessionsBeforeLong: SESSIONS_BEFORE_LONG_DEFAULT,
        cycleCount: 0,
        cycleDate: dayKey(),
        resumePresetId: null,

        mode: 'focus',
        isLongBreak: false,
        status: 'idle',
        totalMs: INITIAL_MS,
        remainingMs: INITIAL_MS,
        endTimestamp: null,
        phaseStartedAt: null,

        isRenderMode: false,
        renderModeUntil: null,

        timerStyleId: 'classic',
        smpteFps: 24,
        completedFocusCount: 0,
        context: { isLocked: false },

        start() {
          stopAlarm(); // بدء الطور التالي = إسكات المنبه
          const s = get();
          if (s.status === 'running') return;
          if (s.status === 'paused') return get().resume();
          const now = Date.now();
          const remaining = s.remainingMs > 0 ? s.remainingMs : s.totalMs;
          set({ status: 'running', endTimestamp: now + remaining, remainingMs: remaining, phaseStartedAt: now });
          syncDriver();
          emit({ type: 'started', mode: s.mode, presetId: s.presetId });
        },

        pause() {
          const s = get();
          if (s.status !== 'running' || !s.endTimestamp) return;
          set({ status: 'paused', remainingMs: Math.max(0, s.endTimestamp - Date.now()), endTimestamp: null });
          syncDriver();
          emit({ type: 'paused' });
        },

        resume() {
          const s = get();
          if (s.status !== 'paused') return;
          stopAlarm();
          set({ status: 'running', endTimestamp: Date.now() + s.remainingMs });
          syncDriver();
          emit({ type: 'resumed' });
        },

        toggle() {
          const { status } = get();
          if (status === 'running') get().pause();
          else get().start();
        },

        reset() {
          stopAlarm();
          const record = workedSoFar();
          const { resumePresetId } = get();
          if (resumePresetId) set({ presetId: resumePresetId, resumePresetId: null });
          preparePhase('focus');
          syncDriver();
          emit({ type: 'reset', record });
        },

        skip() {
          stopAlarm();
          finishPhase('skipped');
        },

        extend(minutes = EXTEND_MINUTES) {
          const s = get();
          stopAlarm();
          const add = Math.max(1, Math.round(minutes)) * MINUTE_MS;
          if (s.status === 'running' && s.endTimestamp) {
            set({ endTimestamp: s.endTimestamp + add, totalMs: s.totalMs + add, remainingMs: s.remainingMs + add });
          } else {
            set({ totalMs: s.totalMs + add, remainingMs: s.remainingMs + add });
          }
          emit({ type: 'extended', minutes: Math.round(add / MINUTE_MS) });
        },

        selectPreset(id) {
          if (get().status === 'running') return false;
          const record = workedSoFar();
          set({ presetId: id, resumePresetId: null });
          preparePhase('focus');
          syncDriver();
          if (record) emit({ type: 'reset', record });
          return true;
        },

        selectPhase(phase) {
          const s = get();
          if (s.status === 'running') return false;
          const record = workedSoFar();
          if (s.resumePresetId) set({ presetId: s.resumePresetId, resumePresetId: null });
          preparePhase(phase === 'focus' ? 'focus' : 'break', phase === 'long');
          syncDriver();
          if (record) emit({ type: 'reset', record });
          return true;
        },

        startFiveMinutes() {
          const s = get();
          if (s.status === 'running') return;
          const record = workedSoFar();
          set({ resumePresetId: s.resumePresetId ?? (s.presetId === 'five_min_rule' ? DEFAULT_PRESET : s.presetId), presetId: 'five_min_rule' });
          preparePhase('focus');
          if (record) emit({ type: 'reset', record });
          get().start();
        },

        setLongBreak(minutes, every) {
          set({ longBreakMinutes: Math.min(60, Math.max(5, Math.round(minutes))), sessionsBeforeLong: Math.min(10, Math.max(2, Math.round(every))) });
          const s = get();
          if (s.status === 'idle' && s.isLongBreak) preparePhase('break', true);
        },

        setCustomDurations(focusMinutes, breakMinutes) {
          set({ customFocusMinutes: clampMinutes(focusMinutes), customBreakMinutes: clampMinutes(breakMinutes) });
          const s = get();
          if (s.presetId === 'custom' && s.status === 'idle') preparePhase(s.mode, s.isLongBreak);
        },

        startRenderMode(minutes) {
          const m = Math.min(RENDER_MODE_MAX, Math.max(RENDER_MODE_MIN, Math.round(minutes)));
          const until = Date.now() + m * MINUTE_MS;
          set({ isRenderMode: true, renderModeUntil: until });
          syncDriver();
          emit({ type: 'render_mode_started', until });
        },

        stopRenderMode() {
          if (!get().isRenderMode) return;
          set({ isRenderMode: false, renderModeUntil: null });
          syncDriver();
          emit({ type: 'render_mode_ended', reason: 'manual' });
        },

        setTimerStyle: (timerStyleId) => set({ timerStyleId }),
        setSmpteFps: (smpteFps) => set({ smpteFps }),
        setContext: (patch) => set((s) => ({ context: { ...s.context, ...patch } })),

        tick() {
          const s = get();
          const now = Date.now();

          if (s.isRenderMode && s.renderModeUntil !== null && now >= s.renderModeUntil) {
            set({ isRenderMode: false, renderModeUntil: null });
            emit({ type: 'render_mode_ended', reason: 'expired' });
          }

          if (s.status === 'running' && s.endTimestamp) {
            const remaining = s.endTimestamp - now;
            if (remaining <= 0) {
              finishPhase('completed');
              return;
            }
            set({ remainingMs: remaining });
            const minutes = Math.floor((s.totalMs - remaining) / MINUTE_MS);
            if (s.mode === 'focus' && minutes !== (s.openSession?.minutes ?? 0))
              set({ openSession: { at: s.phaseStartedAt ?? now, minutes, projectId: s.context.projectId, taskId: s.context.taskId } });
          }
          syncDriver();
        },
      };
    },
    {
      name: 'ft-timer-v1',
      storage: createJSONStorage<PersistedTimer>(() => fileStateStorage),
      partialize: (s): PersistedTimer => ({
        presetId: s.resumePresetId ?? s.presetId,
        longBreakMinutes: s.longBreakMinutes,
        sessionsBeforeLong: s.sessionsBeforeLong,
        cycleCount: s.cycleCount,
        cycleDate: s.cycleDate,
        customFocusMinutes: s.customFocusMinutes,
        customBreakMinutes: s.customBreakMinutes,
        timerStyleId: s.timerStyleId,
        smpteFps: s.smpteFps,
        openSession: s.openSession,
      }),
      // الأوقات المحفوظة ⇒ إعادة حساب مدة الطور الأول بدل 45 دقيقة الافتراضية
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedTimer>;
        const presetId = p.presetId && p.presetId in TIMER_PRESETS ? p.presetId : current.presetId;
        const customFocusMinutes = clampMinutes(p.customFocusMinutes ?? current.customFocusMinutes);
        const customBreakMinutes = clampMinutes(p.customBreakMinutes ?? current.customBreakMinutes);
        const ms = phaseDurationMs(presetId, 'focus', customFocusMinutes, customBreakMinutes);
        return {
          ...current,
          presetId,
          openSession: p.openSession ?? null,
          longBreakMinutes: p.longBreakMinutes ?? current.longBreakMinutes,
          sessionsBeforeLong: p.sessionsBeforeLong ?? current.sessionsBeforeLong,
          cycleCount: p.cycleDate === dayKey() ? (p.cycleCount ?? 0) : 0,
          cycleDate: dayKey(),
          customFocusMinutes,
          customBreakMinutes,
          timerStyleId: p.timerStyleId ?? current.timerStyleId,
          smpteFps: p.smpteFps ?? current.smpteFps,
          totalMs: ms,
          remainingMs: ms,
        };
      },
    },
  ),
);

/* ============================================================
 * المحرّك: interval واحد يعمل فقط عند الحاجة
 * ============================================================ */

let intervalId: ReturnType<typeof setInterval> | null = null;

function syncDriver(): void {
  const s = useTimerStore.getState();
  const needed = s.status === 'running' || s.isRenderMode;
  if (needed && intervalId === null) {
    intervalId = setInterval(() => useTimerStore.getState().tick(), TICK_MS);
  } else if (!needed && intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

/* ============================================================
 * نقل الجلسة عبر إعادة تحميل الواجهة (تبديل اللغة)
 * ============================================================ */

const RESUME_KEY = 'timer-resume';
const RESUME_FIELDS = ['presetId', 'resumePresetId', 'mode', 'isLongBreak', 'status', 'totalMs', 'remainingMs', 'endTimestamp', 'phaseStartedAt', 'openSession'] as const;

export function stashTimerSession(): void {
  const s = useTimerStore.getState();
  sessionStorage.setItem(RESUME_KEY, JSON.stringify(Object.fromEntries(RESUME_FIELDS.map((k) => [k, s[k]]))));
}

if (typeof sessionStorage !== 'undefined') {
  const raw = sessionStorage.getItem(RESUME_KEY);
  if (raw) {
    sessionStorage.removeItem(RESUME_KEY);
    useTimerStore.setState(JSON.parse(raw) as Partial<TimerState>);
    syncDriver();
  }
}

// عند العودة من الخلفية أو نوم الجهاز: تحديث فوري بدل انتظار التكّة
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') useTimerStore.getState().tick();
  });
}

/* ============================================================
 * أدوات مساعدة للعرض والمزامنة
 * ============================================================ */

export function getPresetLabel(presetId: TimerPresetId): string {
  return TIMER_PRESETS[presetId].label;
}

/** أزمنة الجلسة العادية (حتى أثناء «5 دقائق بس») — للتوقّع */
export function cycleTimes(s: Pick<TimerState, 'presetId' | 'resumePresetId' | 'customFocusMinutes' | 'customBreakMinutes' | 'longBreakMinutes' | 'sessionsBeforeLong'>) {
  const id = s.resumePresetId ?? s.presetId;
  return {
    focusMs: phaseDurationMs(id, 'focus', s.customFocusMinutes, s.customBreakMinutes),
    shortMs: phaseDurationMs(id, 'break', s.customFocusMinutes, s.customBreakMinutes),
    longMs: s.longBreakMinutes * MINUTE_MS,
    every: s.sessionsBeforeLong,
  };
}

/** نسبة التقدم المنقضي 0..1 */
export function elapsedRatio(remainingMs: number, totalMs: number): number {
  if (totalMs <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remainingMs / totalMs));
}

/** لقطة خفيفة للنافذة المصغرة والستارة */
export function buildTimerSnapshot(s: TimerState, extra: Pick<TimerSnapshot, 'skin' | 'saveReminderAt'> = {}): TimerSnapshot {
  return {
    status: s.status,
    mode: s.mode,
    presetId: s.presetId,
    presetLabel: getPresetLabel(s.presetId),
    isLongBreak: s.isLongBreak,
    remainingMs: s.status === 'running' && s.endTimestamp ? Math.max(0, s.endTimestamp - Date.now()) : s.remainingMs,
    totalMs: s.totalMs,
    endTimestamp: s.endTimestamp,
    taskTitle: s.context.taskTitle,
    projectName: s.context.projectName,
    isRenderMode: s.isRenderMode,
    renderModeUntil: s.renderModeUntil,
    isLocked: s.context.isLocked,
    skin: extra.skin,
    saveReminderAt: extra.saveReminderAt ?? null,
  };
}

/**
 * مفتاح تغيّر اللقطة: لا يتغير مع كل تكّة أثناء التشغيل
 * (النافذة المصغرة تحسب الوقت بنفسها من endTimestamp) ⇒ IPC خفيف جداً.
 */
export function snapshotKey(snap: TimerSnapshot): string {
  return [
    snap.status,
    snap.mode,
    snap.presetId,
    snap.totalMs,
    snap.endTimestamp ?? '',
    snap.status === 'running' ? '' : snap.remainingMs,
    snap.taskTitle ?? '',
    snap.projectName ?? '',
    snap.isRenderMode ? 1 : 0,
    snap.renderModeUntil ?? '',
    snap.isLocked ? 1 : 0,
    snap.skin ?? '',
    snap.saveReminderAt ?? '',
  ].join('|');
}

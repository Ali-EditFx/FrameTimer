/**
 * الطبقة الإنسانية للممنتج: الطاقة اليومية، مذكرات «وين وصلت؟»، العمل المتصل، وتذكير الحفظ.
 * جزء محفوظ (ملف userData عبر storage.ts) + جزء واجهة مؤقت (النوافذ المفتوحة).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import { DEFAULT_ACTIVITIES, type BreakActivity } from '@/data/breakActivities';
import { shouldAskSleep } from '@/lib/sleep';
import type { EnergyLevel, HandoverNote, ID, SleepRecord, WellbeingState } from '@/types/app';

/** فجوة بدون تركيز تعتبر استراحة حقيقية وتصفّر العمل المتصل */
export const REAL_BREAK_GAP_MS = 20 * 60_000;
/** حد الإرهاق: 3 ساعات عمل متصل */
export const FATIGUE_MINUTES = 180;
export const SAVE_REMINDER_DEFAULT_MIN = 15;
export const SAVE_TOAST_MS = 4000;
const MAX_NOTES = 200;
// سنتان، حتى يصحّ تقرير السنة
const MAX_SLEEP_LOG = 800;

export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

interface HandoverUi {
  open: boolean;
  projectId: ID | null;
  /** فُتحت تلقائياً بنهاية جلسة تركيز */
  fromSession: boolean;
}

interface WellbeingStore extends WellbeingState {
  lastFocusEndedAt: number | null;
  lastSaveReminderAt: number | null;
  /** سؤال الطاقة أول فتح باليوم */
  askEnergyDaily: boolean;
  setAskEnergyDaily(v: boolean): void;
  /** سؤال «شوكت كعدت؟» أول ما تبدي يومك */
  askSleep: boolean;
  setAskSleep(v: boolean): void;
  /** الأحدث أولاً */
  sleepLog: SleepRecord[];
  sleepAskedAt: number | null;
  sleepOpen: boolean;
  needsSleepCheck(now?: number): boolean;
  openSleep(): void;
  /** null = تخطي (أو ما نمت بعد) */
  closeSleep(record: SleepRecord | null): void;
  activities: BreakActivity[];
  setActivities(list: BreakActivity[]): void;

  // واجهة (غير محفوظة)
  energyOpen: boolean;
  handover: HandoverUi;
  breakCoachOpen: boolean;
  /** إظهار مدرب الاستراحة بعد إغلاق مذكرة «وين وصلت؟» */
  pendingBreakCoach: boolean;
  /** وقت ظهور تذكير الحفظ الحالي (null = مخفي) */
  saveToastAt: number | null;
  /** مشاريع أُخفي شريط المذكرة لها في هذه الجلسة */
  dismissedBanners: ID[];

  // الطاقة
  needsEnergyCheck(): boolean;
  openEnergy(): void;
  closeEnergy(): void;
  setEnergy(level: EnergyLevel): void;

  // مذكرة «وين وصلت؟»
  openHandover(projectId: ID, fromSession?: boolean): void;
  closeHandover(): void;
  addHandoverNote(note: Omit<HandoverNote, 'id' | 'createdAt'>): HandoverNote | null;
  removeHandoverNote(id: ID): void;
  dismissBanner(projectId: ID): void;

  // العمل المتصل والاستراحة
  noteFocusStarted(now?: number): void;
  recordFocus(minutes: number, endedAt?: number): void;
  recordRealBreak(now?: number): void;
  openBreakCoach(): void;
  closeBreakCoach(): void;
  setPendingBreakCoach(pending: boolean): void;

  // تذكير الحفظ
  setSaveReminderEnabled(enabled: boolean): void;
  /** فاصل تذكير Ctrl+S بالدقائق (5–60) */
  setSaveReminderInterval(minutes: number): void;
  triggerSaveReminder(now?: number): void;
  clearSaveToast(): void;
}

const newId = () => `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const useWellbeingStore = create<WellbeingStore>()(
  persist(
    (set, get) => ({
      energyLevel: null,
      energyCheckedDate: undefined,
      handoverNotes: [],
      continuousMinutes: 0,
      saveReminderEnabled: true,
      saveReminderIntervalMin: SAVE_REMINDER_DEFAULT_MIN,
      lastBreakAt: null,
      lastFocusEndedAt: null,
      lastSaveReminderAt: null,
      askEnergyDaily: false,
      setAskEnergyDaily: (askEnergyDaily) => set({ askEnergyDaily }),
      askSleep: true,
      setAskSleep: (askSleep) => set({ askSleep }),
      sleepLog: [],
      sleepAskedAt: null,
      sleepOpen: false,
      needsSleepCheck: (now = Date.now()) => get().askSleep && shouldAskSleep(get().sleepAskedAt, now),
      openSleep: () => set({ sleepOpen: true }),
      closeSleep: (record) =>
        set((s) => ({
          sleepOpen: false,
          sleepAskedAt: Date.now(),
          // تصحيح نفس الكعدة يبدّل السجل بدل ما يكرره
          sleepLog: record ? [record, ...s.sleepLog.filter((r) => Math.abs(r.wokeAt - record.wokeAt) > 4 * 3_600_000)].slice(0, MAX_SLEEP_LOG) : s.sleepLog,
        })),
      activities: DEFAULT_ACTIVITIES,
      setActivities: (activities) => set({ activities }),

      energyOpen: false,
      handover: { open: false, projectId: null, fromSession: false },
      breakCoachOpen: false,
      pendingBreakCoach: false,
      saveToastAt: null,
      dismissedBanners: [],

      needsEnergyCheck: () => get().energyCheckedDate !== todayKey(),
      openEnergy: () => set({ energyOpen: true }),
      closeEnergy: () => set({ energyOpen: false, energyCheckedDate: todayKey() }),
      setEnergy: (level) => set({ energyLevel: level, energyCheckedDate: todayKey(), energyOpen: false }),

      openHandover: (projectId, fromSession = false) => set({ handover: { open: true, projectId, fromSession } }),
      closeHandover: () => set((s) => ({ handover: { ...s.handover, open: false } })),

      addHandoverNote(note) {
        const text = note.text.trim().slice(0, 2000);
        if (!text) return null;
        const created: HandoverNote = {
          ...note,
          text,
          timelinePosition: note.timelinePosition?.trim() || undefined,
          id: newId(),
          createdAt: Date.now(),
        };
        set((s) => ({
          handoverNotes: [created, ...s.handoverNotes].slice(0, MAX_NOTES),
          // المذكرة الجديدة تظهر حتى لو أُخفي الشريط سابقاً
          dismissedBanners: s.dismissedBanners.filter((id) => id !== note.projectId),
        }));
        return created;
      },

      removeHandoverNote: (id) => set((s) => ({ handoverNotes: s.handoverNotes.filter((n) => n.id !== id) })),
      dismissBanner: (projectId) => set((s) => ({ dismissedBanners: [...s.dismissedBanners, projectId] })),

      noteFocusStarted(now = Date.now()) {
        const { lastFocusEndedAt } = get();
        if (lastFocusEndedAt && now - lastFocusEndedAt > REAL_BREAK_GAP_MS) get().recordRealBreak(now);
      },

      recordFocus(minutes, endedAt = Date.now()) {
        if (!(minutes > 0)) return;
        set((s) => ({
          continuousMinutes: Math.round((s.continuousMinutes + minutes) * 10) / 10,
          lastFocusEndedAt: endedAt,
        }));
      },

      recordRealBreak: (now = Date.now()) => set({ continuousMinutes: 0, lastBreakAt: now }),

      openBreakCoach: () => set({ breakCoachOpen: true, pendingBreakCoach: false }),
      closeBreakCoach: () => set({ breakCoachOpen: false }),
      setPendingBreakCoach: (pendingBreakCoach) => set({ pendingBreakCoach }),

      setSaveReminderEnabled: (saveReminderEnabled) => set({ saveReminderEnabled, saveToastAt: null }),
      setSaveReminderInterval: (minutes) =>
        set({ saveReminderIntervalMin: Math.min(60, Math.max(5, Math.round(Number.isFinite(minutes) ? minutes : SAVE_REMINDER_DEFAULT_MIN))) }),
      triggerSaveReminder: (now = Date.now()) => set({ saveToastAt: now, lastSaveReminderAt: now }),
      clearSaveToast: () => set({ saveToastAt: null }),
    }),
    {
      name: 'ft-wellbeing-v1',
      storage: createJSONStorage(() => fileStateStorage),
      partialize: (s) => ({
        energyLevel: s.energyLevel,
        energyCheckedDate: s.energyCheckedDate,
        handoverNotes: s.handoverNotes,
        continuousMinutes: s.continuousMinutes,
        saveReminderEnabled: s.saveReminderEnabled,
        saveReminderIntervalMin: s.saveReminderIntervalMin,
        lastBreakAt: s.lastBreakAt,
        lastFocusEndedAt: s.lastFocusEndedAt,
        askEnergyDaily: s.askEnergyDaily,
        askSleep: s.askSleep,
        sleepLog: s.sleepLog,
        sleepAskedAt: s.sleepAskedAt,
        activities: s.activities,
      }),
    },
  ),
);

/** آخر مذكرة «وين وصلت؟» للمشروع */
export function selectLatestNote(notes: HandoverNote[], projectId: ID | null | undefined): HandoverNote | null {
  if (!projectId) return null;
  return notes.find((n) => n.projectId === projectId) ?? null;
}

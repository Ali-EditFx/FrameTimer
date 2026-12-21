/** المود اليومي: نوع يومك. ينسأل من جديد بيوم جديد (مو بنص السهرة). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage, todayKey } from './storage';

export type DayType = 'work' | 'rest' | 'sleep' | 'study' | 'busy' | 'freelance' | 'custom';

interface DailyState {
  type: DayType | null;
  custom: string;
  setAt: number;
  /** أيام سمّاها المستخدم بنفسه: تنحفظ كقوالب */
  saved: string[];
  /** اقتراحات المستخدم لكل نوع يوم (المفتاح: نوع اليوم أو custom:الاسم) */
  ideas: Record<string, string[]>;
  choose(type: DayType | null, custom?: string): void;
  forget(name: string): void;
  setIdeas(key: string, list: string[]): void;
}

const MIN_HOURS = 8;

/** تاريخ ثاني، ومر وقت كافي: اللي سهران بعد 12 بالليل يبقى على نفس يومه */
export const dayExpired = (setAt: number, now = Date.now()): boolean => todayKey(new Date(setAt)) !== todayKey(new Date(now)) && now - setAt > MIN_HOURS * 3_600_000;

export const useDailyStore = create<DailyState>()(
  persist(
    (set) => ({
      type: null,
      custom: '',
      setAt: 0,
      saved: [],
      ideas: {},
      choose: (type, custom = '') =>
        set((s) => {
          const name = custom.trim().slice(0, 60);
          return { type, custom: name, setAt: Date.now(), saved: type === 'custom' && name && !s.saved.includes(name) ? [...s.saved, name].slice(-20) : s.saved };
        }),
      forget: (name) => set((s) => ({ saved: s.saved.filter((x) => x !== name) })),
      setIdeas: (key, list) => set((s) => ({ ideas: { ...s.ideas, [key]: [...new Set(list.map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 20) } })),
    }),
    {
      name: 'ft-daily-v1',
      storage: persistStorage<Pick<DailyState, 'type' | 'custom' | 'setAt' | 'saved' | 'ideas'>>(),
      partialize: ({ type, custom, setAt, saved, ideas }) => ({ type, custom, setAt, saved, ideas }),
    },
  ),
);

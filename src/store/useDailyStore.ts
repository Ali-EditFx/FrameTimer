/** المود اليومي: نوع يومك. ينسأل من جديد بيوم جديد (مو بنص السهرة). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage, todayKey } from './storage';

export type DayType = 'work' | 'rest' | 'sleep' | 'study' | 'busy' | 'freelance' | 'custom';

interface DailyState {
  type: DayType | null;
  custom: string;
  setAt: number;
  choose(type: DayType | null, custom?: string): void;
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
      choose: (type, custom = '') => set({ type, custom: custom.trim().slice(0, 60), setAt: Date.now() }),
    }),
    { name: 'ft-daily-v1', storage: persistStorage<Pick<DailyState, 'type' | 'custom' | 'setAt'>>(), partialize: ({ type, custom, setAt }) => ({ type, custom, setAt }) },
  ),
);

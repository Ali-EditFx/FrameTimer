/** تفضيلات «متى أخلص؟»: طريقة الحساب ومدد اليوم الواقعي. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ForecastMode } from '@/types/app';
import { persistStorage } from './storage';

interface ForecastPrefs {
  mode: ForecastMode;
  sleepHours: number;
  restMinutes: number;
  playMinutes: number;
}

interface ForecastStore extends ForecastPrefs {
  set(patch: Partial<ForecastPrefs>): void;
}

export const useForecastStore = create<ForecastStore>()(
  persist(
    (set) => ({
      mode: 'breaks',
      sleepHours: 8,
      restMinutes: 30,
      playMinutes: 0,
      set: (patch) => set(patch),
    }),
    {
      name: 'ft-forecast-v1',
      storage: persistStorage<ForecastPrefs>(),
      partialize: ({ mode, sleepHours, restMinutes, playMinutes }) => ({ mode, sleepHours, restMinutes, playMinutes }),
    },
  ),
);

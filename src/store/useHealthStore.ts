/** الصحة والأهداف: الوزن يوماً بيوم، ما تريد تركه، وأهدافك الخاصة. كله على جهازك. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/types/app';
import { persistStorage, todayKey } from './storage';
import { newLifeId, useLifeStore } from './useLifeStore';

export interface Quit {
  id: ID;
  title: string;
  icon?: string;
  startedAt: number;
  /** أوقات الرجوع إليها: كل رجوع يبدأ العد من جديد، والماضي يبقى */
  slips: number[];
  /** كم توفّر في اليوم */
  perDay?: number;
  currency?: string;
}
export interface Goal {
  id: ID;
  title: string;
  icon?: string;
  color: string;
  target: number;
  unit: string;
  log: Array<{ day: string; n: number }>;
  due?: number;
  doneAt?: number;
}
interface HealthState {
  weights: Record<string, number>;
  targetWeight?: number;
  quits: Quit[];
  goals: Goal[];
  setWeight(kg: number | null, day?: string): void;
  setTargetWeight(kg?: number): void;
  saveQuit(q: Quit): void;
  removeQuit(id: ID): () => void;
  slip(id: ID): () => void;
  saveGoal(g: Goal): void;
  removeGoal(id: ID): () => void;
  /** يرجع true إذا اكتمل الهدف بهذه الإضافة */
  progress(id: ID, n: number): boolean;
}
export const newHealthId = newLifeId;
export const goalValue = (g: Pick<Goal, 'log'>): number => Math.max(0, Math.round(g.log.reduce((a, l) => a + l.n, 0) * 100) / 100);
/** أيام الالتزام الحالية وأطول مدة */
export function quitDays(q: Pick<Quit, 'startedAt' | 'slips'>, now = Date.now()): { current: number; best: number } {
  const marks = [q.startedAt, ...q.slips, now];
  const gaps = marks.slice(1).map((t, i) => Math.max(0, Math.floor((t - marks[i]) / 86_400_000)));
  return { current: gaps[gaps.length - 1], best: Math.max(...gaps) };
}

export const useHealthStore = create<HealthState>()(
  persist(
    (set, get) => ({
      weights: {},
      quits: [],
      goals: [],
      setWeight(kg, day = todayKey()) {
        const weights = { ...get().weights };
        if (kg === null) delete weights[day];
        else if (kg >= 20 && kg <= 400) weights[day] = Math.round(kg * 10) / 10;
        set({ weights });
        // السعرات تُحسب من آخر وزن
        const last = Object.keys(weights).sort().at(-1);
        if (last) useLifeStore.getState().setProfile({ weight: weights[last] });
      },
      setTargetWeight: (targetWeight) => set({ targetWeight }),
      saveQuit: (q) => set((s) => ({ quits: s.quits.some((x) => x.id === q.id) ? s.quits.map((x) => (x.id === q.id ? q : x)) : [...s.quits, q] })),
      removeQuit(id) {
        const old = get().quits;
        set({ quits: old.filter((q) => q.id !== id) });
        return () => set({ quits: old });
      },
      slip(id) {
        const old = get().quits;
        set({ quits: old.map((q) => (q.id === id ? { ...q, slips: [...q.slips, Date.now()].slice(-500) } : q)) });
        return () => set({ quits: old });
      },
      saveGoal: (g) => set((s) => ({ goals: s.goals.some((x) => x.id === g.id) ? s.goals.map((x) => (x.id === g.id ? g : x)) : [...s.goals, g] })),
      removeGoal(id) {
        const old = get().goals;
        set({ goals: old.filter((g) => g.id !== id) });
        return () => set({ goals: old });
      },
      progress(id, n) {
        const g = get().goals.find((x) => x.id === id);
        if (!g || !n) return false;
        const day = todayKey();
        const log = g.log.some((l) => l.day === day) ? g.log.map((l) => (l.day === day ? { day, n: l.n + n } : l)) : [...g.log, { day, n }];
        const done = goalValue({ log }) >= g.target;
        get().saveGoal({ ...g, log: log.slice(-800), doneAt: done ? (g.doneAt ?? Date.now()) : undefined });
        return done && !g.doneAt;
      },
    }),
    {
      name: 'ft-health-v1',
      storage: persistStorage<Partial<HealthState>>(),
      partialize: ({ weights, targetWeight, quits, goals }) => ({ weights, targetWeight, quits, goals }),
    },
  ),
);

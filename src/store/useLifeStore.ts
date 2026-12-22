/**
 * أنت: ملفك الشخصي، أدوارك، المي والأكل، وعاداتك اليومية. كله يبقى على حاسبتك.
 *  - onboarded = خلص أسئلة البداية (أو تخطاها).
 *  - كل تسجيل (مي، أكلة، عادة) إله رجعة بزر «تراجع».
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/types/app';
import { k, tr } from '@/lib/i18n';
import { persistStorage, todayKey } from './storage';
import { useAppStore } from './useAppStore';
import { useGamificationStore } from './useGamificationStore';

export type Role = 'editor' | 'freelancer' | 'job' | 'student' | 'athlete';
export type WeightGoal = 'lose' | 'keep' | 'gain';
export type Sex = 'male' | 'female';
/** 1.2 قليل الحركة … 1.725 رياضي */
export type Activity = 1.2 | 1.375 | 1.55 | 1.725;

export interface Profile {
  name: string;
  age?: number;
  weight?: number;
  height?: number;
  sex?: Sex;
  activity: Activity;
  /** ساعات اليوم العادي «HH:MM» */
  wake: string;
  sleep: string;
  /** نوم غير منتظم: لا نعتمد على wake/sleep */
  sleepIrregular?: boolean;
  weightGoal?: WeightGoal;
  /** شنو يريد من البرنامج — يقراها المساعد */
  goal: string;
}

export interface Meal {
  id: ID;
  name: string;
  kcal: number;
  at: number;
}

export interface Habit {
  id: ID;
  title: string;
  points: number;
  /** أيام الأسبوع 0..6 — فاضي = كل يوم */
  days: number[];
}

export type ReminderId = 'water' | 'eyes' | 'move' | 'food' | 'sleep';
export interface LifeState {
  onboarded: boolean;
  profile: Profile;
  roles: Role[];
  /** مل لكل يوم */
  water: Record<string, number>;
  cupMl: number;
  meals: Record<string, Meal[]>;
  habits: Habit[];
  habitLog: Record<string, ID[]>;
  reminders: Record<ReminderId, boolean>;

  setProfile(p: Partial<Profile>): void;
  setRoles(r: Role[]): void;
  finishOnboarding(): void;
  addWater(ml: number): void;
  setCup(ml: number): void;
  addMeal(name: string, kcal: number): void;
  removeMeal(id: ID): void;
  saveHabit(h: Habit): void;
  removeHabit(id: ID): void;
  toggleHabit(id: ID, date?: string): void;
  setReminder(id: ReminderId, on: boolean): void;
}

const KEEP_DAYS = 800;
export const WATER_GOAL_POINTS = 5;
export const MAX_HABIT_POINTS = 10;
export const newLifeId = (): ID => `l_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** عادات مقترحة بدون إجبار */
export const HABIT_IDEAS: Array<{ title: string; points: number; need?: 'muslim' | Role }> = [
  { title: k('أمشي 20 دقيقة'), points: 5 },
  { title: k('أقرا 10 صفحات'), points: 5 },
  { title: k('أنام قبل 12'), points: 5 },
  { title: k('أرتب المكتب'), points: 3 },
  { title: k('تمارين خفيفة'), points: 5 },
  { title: k('بدون تلفون أول نص ساعة'), points: 5 },
  { title: k('أقرا قرآن'), points: 5, need: 'muslim' },
  { title: k('أراجع درس'), points: 5, need: 'student' },
  { title: k('أتعلم شي جديد بالمونتاج'), points: 5, need: 'editor' },
  { title: k('أتواصل ويا عميل'), points: 5, need: 'freelancer' },
  { title: k('تمرين كامل'), points: 8, need: 'athlete' },
  { title: k('أشرب ماء بعد الاستيقاظ'), points: 3 },
  { title: k('فطور صحي'), points: 4 },
  { title: k('أتصل بأهلي'), points: 5 },
  { title: k('أكتب ثلاثة أشياء جميلة حدثت'), points: 4 },
  { title: k('أرتب سريري'), points: 2 },
  { title: k('بلا سكر اليوم'), points: 6 },
  { title: k('أذكار الصباح والمساء'), points: 5, need: 'muslim' },
  { title: k('صلاة الضحى'), points: 4, need: 'muslim' },
  { title: k('صدقة ولو بالقليل'), points: 4, need: 'muslim' },
  { title: k('أحضّر درس الغد'), points: 4, need: 'student' },
  { title: k('تمدد 10 دقائق'), points: 3, need: 'athlete' },
];

const prune = <T,>(r: Record<string, T>): Record<string, T> => {
  const keys = Object.keys(r);
  return keys.length <= KEEP_DAYS ? r : Object.fromEntries(keys.sort().slice(-KEEP_DAYS).map((d) => [d, r[d]]));
};

/** هدف المي بالمل: EFSA 2010 (2.5 ل للرجل و2 للمرأة من كل المصادر، وحوالي 80% منها شرب) */
export const waterGoal = (p: Pick<Profile, 'sex'>): number => (p.sex === 'female' ? 1600 : 2000);

/** سعرات اليوم التقديرية: معادلة Mifflin–St Jeor × النشاط. ناقص معلومة ⇒ null */
export function dailyCalories(p: Profile): number | null {
  if (!p.weight || !p.height || !p.age || !p.sex) return null;
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const tdee = bmr * p.activity;
  // إنقاص الوزن: −700، بحد أدنى آمن (1500 للرجل، 1200 للمرأة)؛ الزيادة: +300
  const kcal = p.weightGoal === 'lose' ? Math.max(p.sex === 'male' ? 1500 : 1200, tdee - 700) : p.weightGoal === 'gain' ? tdee + 300 : tdee;
  return Math.round(kcal / 10) * 10;
}

export const habitsFor = (habits: Habit[], d = new Date()): Habit[] => habits.filter((h) => !h.days.length || h.days.includes(d.getDay()));

export const useLifeStore = create<LifeState>()(
  persist(
    (set, get) => ({
      onboarded: false,
      profile: { name: '', activity: 1.2, wake: '08:00', sleep: '00:00', goal: '' },
      roles: [],
      water: {},
      cupMl: 250,
      meals: {},
      habits: [],
      habitLog: {},
      reminders: { water: true, eyes: true, move: true, food: false, sleep: false },

      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),
      setRoles: (roles) => set({ roles }),
      finishOnboarding: () => set({ onboarded: true }),

      addWater(ml) {
        const d = todayKey();
        const before = get().water[d] ?? 0;
        const now = Math.max(0, before + ml);
        set((s) => ({ water: prune({ ...s.water, [d]: now }) }));
        const goal = waterGoal(get().profile);
        const game = useGamificationStore.getState();
        if (before < goal && now >= goal) game.grant(`water:${d}`, WATER_GOAL_POINTS, tr('هدف المي'));
        if (before >= goal && now < goal) game.revokeGrant(`water:${d}`, tr('تراجع: هدف المي'));
        if (ml > 0) useAppStore.getState().notify(now >= goal && before < goal ? tr('كملت هدف المي: +{0} نقاط', WATER_GOAL_POINTS) : tr('سجلت {0} مل مي', ml), 'ok', () => get().addWater(-ml));
      },
      setCup: (ml) => set({ cupMl: Math.min(1500, Math.max(50, Math.round(ml) || 250)) }),

      addMeal(name, kcal) {
        const d = todayKey();
        const meal: Meal = { id: newLifeId(), name: name.trim().slice(0, 80) || tr('وجبة'), kcal: Math.min(5000, Math.max(0, Math.round(kcal) || 0)), at: Date.now() };
        set((s) => ({ meals: prune({ ...s.meals, [d]: [...(s.meals[d] ?? []), meal] }) }));
        useAppStore.getState().notify(tr('انضافت «{0}»', meal.name), 'ok', () => get().removeMeal(meal.id));
      },
      removeMeal: (id) => set((s) => ({ meals: Object.fromEntries(Object.entries(s.meals).map(([d, l]) => [d, l.filter((m) => m.id !== id)])) })),

      saveHabit: (h) =>
        set((s) => {
          const clean = { ...h, title: h.title.trim().slice(0, 80), points: Math.min(MAX_HABIT_POINTS, Math.max(0, Math.round(h.points))) };
          if (!clean.title) return s;
          return { habits: s.habits.some((x) => x.id === h.id) ? s.habits.map((x) => (x.id === h.id ? clean : x)) : [...s.habits, clean] };
        }),
      removeHabit(id) {
        const old = get().habits;
        const h = old.find((x) => x.id === id);
        set({ habits: old.filter((x) => x.id !== id) });
        if (h) useAppStore.getState().notify(tr('انحذفت «{0}»', tr(h.title)), 'info', () => set({ habits: old }));
      },
      toggleHabit(id, date = todayKey()) {
        const h = get().habits.find((x) => x.id === id);
        if (!h) return;
        const list = get().habitLog[date] ?? [];
        const done = list.includes(id);
        set((s) => ({ habitLog: prune({ ...s.habitLog, [date]: done ? list.filter((x) => x !== id) : [...list, id] }) }));
        const game = useGamificationStore.getState();
        if (done) game.revokeGrant(`habit:${date}:${id}`, tr('تراجعت عن «{0}»', tr(h.title)));
        else {
          game.grant(`habit:${date}:${id}`, h.points, tr(h.title));
          useAppStore.getState().notify(`${tr(h.title)} ${h.points ? `+${h.points}` : ''}`, 'ok', () => get().toggleHabit(id, date));
        }
      },
      setReminder: (id, on) => set((s) => ({ reminders: { ...s.reminders, [id]: on } })),
    }),
    {
      name: 'ft-life-v1',
      storage: persistStorage<Partial<LifeState>>(),
      partialize: ({ onboarded, profile, roles, water, cupMl, meals, habits, habitLog, reminders }) => ({ onboarded, profile, roles, water, cupMl, meals, habits, habitLog, reminders }),
    },
  ),
);

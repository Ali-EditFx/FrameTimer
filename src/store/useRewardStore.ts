/**
 * الجوائز: اشتغل ← تنفتح الجائزة ← العب بوقت محدد.
 *  - هدف الجائزة: عدد جلسات، أو إنهاء مشروع كامل.
 *  - كل جلسة كاملة تقرّب كل الجوائز المقفلة، وأحياناً (ربع المرات) تجي معها دقائق مفاجأة لأقرب جائزة.
 *  - زر التشغيل يشتغل فقط بعد ما تنفتح الجائزة، ومعه مؤقت لعب ومنبه بنهايته.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ringAlarm } from '@/audio/alarmEngine';
import { ft } from '@/lib/bridge';
import { duration, k, tr } from '@/lib/i18n';
import type { Game, ID, Reward } from '@/types/app';
import { persistStorage } from './storage';
import { useAppStore } from './useAppStore';
import { useProjectStore } from './useProjectStore';
import { onTaskEvent, useTaskStore } from './useTaskStore';
import { onTimerEvent, useTimerStore } from './useTimerStore';

const BONUS_CHANCE = 0.25;
const BONUS_STEP = 10;
const BONUS_MAX = 30;
const ORPHAN_SESSIONS = 4;

export interface PlaySession {
  rewardId: ID;
  /** من المخزون: لا يمسّ تقدّم الجائزة الحالي */
  stored?: boolean;
  startedAt: number;
  endsAt: number;
}

interface RewardState {
  games: Game[];
  rewards: Reward[];
  play: PlaySession | null;
  /** كم جائزة أخذها من البداية (حتى لو جددها أو حذفها) */
  claimedCount: number;
  /** آخر جائزة انفتحت — لشاشة الاحتفال */
  celebrate: ID | null;
  /** انتهى وقت اللعب — شاشة «نرجع للشغل؟» */
  playOver: ID | null;

  saveGame(game: Game): void;
  removeGame(id: ID): void;
  addGames(games: Game[]): number;
  saveReward(reward: Reward): void;
  removeReward(id: ID): void;
  onSession(): void;
  checkProjects(): void;
  /** رجعت مهمة مخلصة ⇒ جائزة المشروع اللي ما انلمست تنقفل من جديد */
  relockProject(projectId: ID): void;
  /** يشغّل اللعبة (إن وُجدت) ويبدأ مؤقت اللعب */
  startPlay(id: ID, stored?: boolean): Promise<void>;
  /** تأجيل: الجائزة المفتوحة تذهب إلى المخزون ويبدأ كسبها من جديد */
  bank(id: ID): void;
  /** الجوائز التي تتجدد كل عدة أيام تعود عند موعدها */
  renewDue(now?: number): void;
  /** إيقاف قبل الوقت: الباقي ينحفظ بالجائزة */
  stopPlay(): void;
  endPlay(): void;
  dismiss(): void;
}

const LOCKED = { progress: 0, unlockedAt: undefined, claimedAt: undefined, minutesLeft: undefined };
const newReward = (r: Pick<Reward, 'id' | 'kind' | 'title' | 'minutes' | 'goal'> & Partial<Reward>): Reward => ({
  bonusMinutes: 0,
  progress: 0,
  createdAt: Date.now(),
  ...r,
});
export const createReward = newReward;
export const newRewardId = (): ID => `rw_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** الدقائق المتاحة للعب الآن */
export const playMinutes = (r: Reward): number => r.minutesLeft ?? r.minutes + r.bonusMinutes;

/** نسبة التقدم 0..1 وما بقي */
export function rewardProgress(r: Reward, tasks: ReturnType<typeof useTaskStore.getState>['tasks']): { ratio: number; left: number } {
  if (r.unlockedAt) return { ratio: 1, left: 0 };
  const { goal } = r;
  if (goal.type === 'sessions') return { ratio: Math.min(1, r.progress / goal.count), left: Math.max(0, goal.count - r.progress) };
  const list = tasks.filter((t) => t.projectId === goal.projectId);
  const left = list.filter((t) => t.status !== 'done').length;
  return { ratio: list.length ? 1 - left / list.length : 0, left };
}

export const useRewardStore = create<RewardState>()(
  persist(
    (set, get) => {
      const patch = (id: ID, p: Partial<Reward>) => set((s) => ({ rewards: s.rewards.map((r) => (r.id === id ? { ...r, ...p } : r)) }));
      const unlock = (id: ID) => {
        patch(id, { unlockedAt: Date.now() });
        set({ celebrate: id });
      };

      return {
        games: [],
        claimedCount: 0,
        rewards: [
          newReward({ id: 'rw_coffee', kind: 'food', title: k('استراحة قهوة'), minutes: 20, goal: { type: 'sessions', count: 4 } }),
        ],
        play: null,
        celebrate: null,
        playOver: null,

        saveGame: (game) => set((s) => ({ games: s.games.some((g) => g.id === game.id) ? s.games.map((g) => (g.id === game.id ? game : g)) : [...s.games, game] })),
        removeGame: (id) => set((s) => ({ games: s.games.filter((g) => g.id !== id) })),
        addGames(games) {
          const fresh = games.filter((g) => !get().games.some((x) => x.id === g.id));
          if (fresh.length) set((s) => ({ games: [...s.games, ...fresh] }));
          return fresh.length;
        },
        saveReward: (reward) => set((s) => ({ rewards: s.rewards.some((r) => r.id === reward.id) ? s.rewards.map((r) => (r.id === reward.id ? reward : r)) : [...s.rewards, reward] })),
        removeReward: (id) => set((s) => ({ rewards: s.rewards.filter((r) => r.id !== id), play: s.play?.rewardId === id ? null : s.play })),

        onSession() {
          const { tasks } = useTaskStore.getState();
          const locked = get().rewards.filter((r) => !r.unlockedAt);
          set((s) => ({ rewards: s.rewards.map((r) => (r.unlockedAt ? r : { ...r, progress: r.progress + 1 })) }));
          for (const r of locked) if (r.goal.type === 'sessions' && r.progress + 1 >= r.goal.count) unlock(r.id);

          const nearest = get()
            .rewards.filter((r) => !r.unlockedAt && r.bonusMinutes < BONUS_MAX)
            .sort((a, b) => rewardProgress(b, tasks).ratio - rewardProgress(a, tasks).ratio)[0];
          if (nearest && Math.random() < BONUS_CHANCE) {
            patch(nearest.id, { bonusMinutes: nearest.bonusMinutes + BONUS_STEP });
            useAppStore.getState().notify(tr('مفاجأة: +{0} دقائق على «{1}»', BONUS_STEP, tr(nearest.title)), 'ok');
          }
        },

        checkProjects() {
          const { tasks } = useTaskStore.getState();
          for (const r of get().rewards) {
            if (r.unlockedAt || r.goal.type !== 'project') continue;
            const { projectId } = r.goal;
            // المشروع انحذف ⇒ الجائزة ما تبقى معلّقة للأبد: تصير بعدد جلسات
            if (!useProjectStore.getState().projects.some((p) => p.id === projectId)) {
              patch(r.id, { goal: { type: 'sessions', count: r.progress + ORPHAN_SESSIONS } });
              continue;
            }
            const list = tasks.filter((t) => t.projectId === projectId);
            if (list.length && list.every((t) => t.status === 'done')) unlock(r.id);
          }
        },

        relockProject(projectId) {
          const { rewards, play, celebrate } = get();
          for (const r of rewards) {
            if (r.goal.type !== 'project' || r.goal.projectId !== projectId) continue;
            if (!r.unlockedAt || r.claimedAt || r.minutesLeft !== undefined || play?.rewardId === r.id) continue;
            patch(r.id, { unlockedAt: undefined });
            if (celebrate === r.id) set({ celebrate: null });
          }
        },

        bank(id) {
          const r = get().rewards.find((x) => x.id === id);
          if (!r?.unlockedAt || r.claimedAt || get().play?.rewardId === id) return;
          const fresh = { banked: Math.min(99, (r.banked ?? 0) + 1), bonusMinutes: 0, minutesLeft: undefined };
          patch(id, r.everyDays ? { ...fresh, claimedAt: Date.now() } : { ...fresh, ...LOCKED });
          useAppStore.getState().notify(tr('خُزّنت «{0}». استخدمها متى شئت من صفحة الجوائز.', tr(r.title)), 'ok', () => patch(id, r));
        },

        renewDue(now = Date.now()) {
          const due = (r: Reward) => !!r.everyDays && !!r.claimedAt && now >= r.claimedAt + r.everyDays * 86_400_000;
          if (get().rewards.some(due)) set((s) => ({ rewards: s.rewards.map((r) => (due(r) ? { ...r, ...LOCKED, bonusMinutes: 0 } : r)) }));
        },

        async startPlay(id, stored = false) {
          const { notify } = useAppStore.getState();
          const reward = get().rewards.find((r) => r.id === id);
          if (!reward || get().play) return;
          if (stored ? !reward.banked && !reward.bankedLeft : !reward.unlockedAt || reward.claimedAt) return;
          if (useTimerStore.getState().status === 'running') return notify(tr('المؤقت شغّال — وقّفه أو خلّص الجلسة أول'), 'warn');
          const game = get().games.find((g) => g.id === reward.gameId);
          if (game && ft) {
            // نطلّع الذكاء المحلي من كرت الشاشة حتى ما يثقل اللعبة
            await ft.ai.stop();
            const res = await ft.games.launch(game.launch);
            if (!res.ok) return notify(res.error ?? tr('تعذر تشغيل اللعبة'), 'warn');
          }
          const now = Date.now();
          const minutes = stored ? (reward.bankedLeft ?? reward.minutes) : playMinutes(reward);
          if (stored && !reward.bankedLeft) patch(id, { banked: (reward.banked ?? 1) - 1 });
          set({ play: { rewardId: id, stored, startedAt: now, endsAt: now + minutes * 60_000 }, celebrate: null });
        },

        stopPlay() {
          const { play } = get();
          if (!play) return;
          const left = Math.floor((play.endsAt - Date.now()) / 60_000);
          if (left < 1) return get().endPlay();
          patch(play.rewardId, play.stored ? { bankedLeft: left } : { minutesLeft: left });
          set({ play: null });
          useAppStore.getState().notify(tr('حفظنالك {0} تكملها بأي وقت', duration(left)), 'ok');
        },

        endPlay() {
          const { play } = get();
          if (!play) return;
          patch(play.rewardId, play.stored ? { bankedLeft: undefined } : { claimedAt: Date.now(), minutesLeft: undefined });
          set((s) => ({ play: null, playOver: play.rewardId, claimedCount: s.claimedCount + 1 }));
        },

        dismiss: () => set({ celebrate: null, playOver: null }),
      };
    },
    {
      name: 'ft-rewards-v1',
      storage: persistStorage<Pick<RewardState, 'games' | 'rewards' | 'play' | 'claimedCount'>>(),
      partialize: (s) => ({ games: s.games, rewards: s.rewards, play: s.play, claimedCount: s.claimedCount }),
    },
  ),
);

/** يُستدعى مرة واحدة في App */
export function useRewardBridge(): void {
  useEffect(
    () =>
      onTimerEvent((e) => {
        if (e.type === 'focus_complete' && e.record.countsAsSession) useRewardStore.getState().onSession();
      }),
    [],
  );

  useEffect(() => {
    const renew = () => useRewardStore.getState().renewDue();
    renew();
    const id = setInterval(renew, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    useRewardStore.getState().checkProjects();
    return useTaskStore.subscribe((s, prev) => {
      if (s.tasks !== prev.tasks) useRewardStore.getState().checkProjects();
    });
  }, []);

  useEffect(
    () =>
      onTaskEvent((e) => {
        if (e.type === 'task_reopened') useRewardStore.getState().relockProject(e.task.projectId);
      }),
    [],
  );

  // نهاية وقت اللعب: منبه + إشعار ويندوز (يظهر فوق اللعبة)
  const endsAt = useRewardStore((s) => s.play?.endsAt);
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => {
      if (Date.now() < endsAt) return;
      clearInterval(id);
      useRewardStore.getState().endPlay();
      ringAlarm();
      ft?.app.notify(tr('خلص وقت الجائزة'), tr('نرجع بخمس دقائق بس؟'));
    }, 1000);
    return () => clearInterval(id);
  }, [endsAt]);
}

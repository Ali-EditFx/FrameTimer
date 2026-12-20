/**
 * المؤقت والمهام بالتلفون: يرسل لقطة عند كل تغيير (مو كل ثانية — التلفون يحسب العداد من وقت النهاية)
 * وينفذ الأوامر المسموحة. الجلسة المقفلة ما تنكسر من التلفون.
 */
import { useEffect } from 'react';
import { ft } from '@/lib/bridge';
import { guessStage } from '@/lib/taskTextParser';
import { tr } from '@/lib/i18n';
import { companionSocket } from '@/services/companionClient';
import { statsForDay, useFocusStatsStore } from '@/store/storage';
import { selectLocked, useFocusLockStore } from '@/store/useFocusLockStore';
import { activeStreak, useGamificationStore } from '@/store/useGamificationStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { rewardProgress, useRewardStore } from '@/store/useRewardStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { prayerTimes, PRAYER_LABEL } from '@/lib/prayer';
import { todayKey } from '@/store/storage';
import { useAppStore } from '@/store/useAppStore';
import { PRAYERS, useFaithStore, type PrayerId } from '@/store/useFaithStore';
import { habitsFor, useLifeStore, waterGoal } from '@/store/useLifeStore';
import { todayBlocks, usePlanStore } from '@/store/usePlanStore';
import { sortTasks, useTaskStore } from '@/store/useTaskStore';
import { EXTEND_MINUTES, buildTimerSnapshot, snapshotKey, useTimerStore } from '@/store/useTimerStore';
import type { PhoneCommand, PhoneRemoteState, TimerPhase } from '@/types/app';

const MAX_TASKS = 80;

const MAX_TASBIH_BATCH = 200;

function faithState(): PhoneRemoteState['faith'] {
  const f = useFaithStore.getState();
  if (!f.enabled) return null;
  const d = todayKey();
  const times = f.prayersOn ? prayerTimes(f) : null;
  return {
    prayers: times ? PRAYERS.map((id) => ({ id, title: tr(PRAYER_LABEL[id]), at: times[id].getTime(), done: !!f.prayed[d]?.includes(id) })) : [],
    tasbihText: f.tasbihText,
    tasbihToday: f.tasbih[d] ?? 0,
  };
}

export function buildPhoneState(): PhoneRemoteState {
  const snap = buildTimerSnapshot(useTimerStore.getState());
  const project = selectActiveProject(useProjectStore.getState());
  const { tasks, activeTaskId } = useTaskStore.getState();
  const game = useGamificationStore.getState();
  const rewards = useRewardStore.getState().rewards.filter((r) => !r.claimedAt);
  const ready = rewards.find((r) => r.unlockedAt);
  const next = ready ?? [...rewards].sort((a, b) => rewardProgress(b, tasks).ratio - rewardProgress(a, tasks).ratio)[0];
  const life = useLifeStore.getState();
  const d = todayKey();
  const { status, mode, isLongBreak, remainingMs, totalMs, endTimestamp, taskTitle } = snap;
  return {
    timer: { status, mode, isLongBreak, remainingMs, totalMs, endTimestamp, taskTitle },
    locked: selectLocked(useFocusLockStore.getState()),
    project: project?.name ?? null,
    tasks: sortTasks(tasks.filter((t) => t.projectId === project?.id))
      .slice(0, MAX_TASKS)
      .map((t) => ({ id: t.id, title: t.title, done: t.status === 'done', active: t.id === activeTaskId, sessions: t.estimatedSessions ?? 1, doneSessions: t.doneSessions ?? 0 })),
    todayMinutes: Math.round(statsForDay(useFocusStatsStore.getState().daily).reduce((a, s) => a + s.focusMinutes, 0)),
    streak: activeStreak(game),
    points: game.points,
    reward: next ? { title: tr(next.title), ratio: rewardProgress(next, tasks).ratio, ready: !!ready } : null,
    water: { ml: life.water[d] ?? 0, goal: waterGoal(life.profile), cup: life.cupMl },
    habits: habitsFor(life.habits).map((h) => ({ id: h.id, title: h.title, done: !!life.habitLog[d]?.includes(h.id) })),
    plan: todayBlocks(usePlanStore.getState()).map((b) => ({ id: b.id, title: b.title || tr('راحة'), start: b.start, minutes: b.minutes, done: !!b.done })),
    faith: faithState(),
  };
}

export function runPhoneCommand(cmd: PhoneCommand, arg: string): void {
  if (!useSettingsStore.getState().companion.phoneRemote) return;
  const timer = useTimerStore.getState();
  const tasks = useTaskStore.getState();
  const locked = selectLocked(useFocusLockStore.getState());
  const projectId = useProjectStore.getState().activeProjectId;
  // المهام من المشروع المعروض بالتلفون فقط
  const task = tasks.tasks.find((t) => t.id === arg && t.projectId === projectId);
  switch (cmd) {
    case 'toggle':
      return timer.toggle();
    case 'extend':
      return timer.extend(EXTEND_MINUTES);
    case 'five':
      return timer.startFiveMinutes();
    case 'skip':
      return locked ? undefined : timer.skip();
    case 'reset':
      return locked ? undefined : timer.reset();
    case 'phase':
      if (!locked && ['focus', 'short', 'long'].includes(arg)) timer.selectPhase(arg as TimerPhase);
      return;
    case 'task_done':
      return task && tasks.toggleDone(task.id);
    case 'task_active':
      return task && task.status !== 'done' ? tasks.setActiveTask(task.id) : undefined;
    case 'water': {
      const { cupMl, addWater } = useLifeStore.getState();
      return addWater(arg === '-' ? -cupMl : cupMl);
    }
    case 'habit': {
      const life = useLifeStore.getState();
      return life.habits.some((h) => h.id === arg) ? life.toggleHabit(arg) : undefined;
    }
    case 'pray':
      return useFaithStore.getState().enabled && PRAYERS.includes(arg as PrayerId) ? useFaithStore.getState().togglePrayed(arg as PrayerId) : undefined;
    case 'plan': {
      const plan = usePlanStore.getState();
      const b = plan.blocks.find((x) => x.id === arg);
      return b && plan.patch(b.id, { done: !b.done });
    }
    case 'tasbih': {
      const n = Math.min(MAX_TASBIH_BATCH, Math.max(0, Math.floor(+arg) || 0));
      for (let i = 0; i < n; i++) useFaithStore.getState().tapTasbih();
      return;
    }
    case 'note':
      if (!arg) return;
      ft?.app.copyText(arg);
      return useAppStore.getState().notify(tr('وصلك نص من التلفون وانتسخ: {0}', arg.slice(0, 80)), 'ok');
    case 'task_add': {
      const project = selectActiveProject(useProjectStore.getState());
      if (project && arg) tasks.addTask({ projectId: project.id, title: arg, stage: project.kind === 'life' ? 'general' : guessStage(arg, 'final_cut'), source: 'manual' });
    }
  }
}

export function usePhoneRemote(): void {
  useEffect(() => {
    let lastKey = '';
    let queued = false;
    const push = () => {
      queued = false;
      if (!useSettingsStore.getState().companion.phoneRemote) {
        if (lastKey !== 'off') companionSocket.setPhoneState(null);
        lastKey = 'off';
        return;
      }
      const state = buildPhoneState();
      // تكّة المؤقت ما تغيّر شي بالتلفون ⇒ ما تنرسل
      const key = snapshotKey(buildTimerSnapshot(useTimerStore.getState())) + JSON.stringify({ ...state, timer: 0 });
      if (key === lastKey) return;
      lastKey = key;
      companionSocket.setPhoneState(state);
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(push);
    };
    const offs = [
      // تكّة المؤقت كل ربع ثانية: نتجاهلها إلا إذا تغيّر شي غير الباقي
      useTimerStore.subscribe((s, p) => {
        if (s.status !== p.status || s.mode !== p.mode || s.endTimestamp !== p.endTimestamp || s.totalMs !== p.totalMs || s.isLongBreak !== p.isLongBreak || s.context !== p.context || (s.status !== 'running' && s.remainingMs !== p.remainingMs)) schedule();
      }),
      ...[useTaskStore, useProjectStore, useRewardStore, useGamificationStore, useFocusLockStore, useFocusStatsStore, useSettingsStore, useLifeStore, useFaithStore, usePlanStore].map((store) => store.subscribe(schedule)),
      companionSocket.onOpen(() => {
        lastKey = '';
        push();
      }),
      companionSocket.onEvent((e) => {
        if (e.type === 'phone_command') runPhoneCommand(e.cmd, e.arg);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);
}

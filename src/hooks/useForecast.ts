import { useEffect, useMemo, useState } from 'react';
import { forecast, paceRange, type Forecast } from '@/lib/forecast';
import type { EditorTask } from '@/types/app';
import { useForecastStore } from '@/store/useForecastStore';
import { useProjectStore } from '@/store/useProjectStore';
import { sessionsOf, sortTasks, useTaskStore } from '@/store/useTaskStore';
import { TIMER_PRESETS, cycleTimes, useTimerStore } from '@/store/useTimerStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';

const HOUR = 3_600_000;

export interface ProjectForecast extends Forecast {
  open: EditorTask[];
  now: number;
  /** من — إلى، حسب سرعتك الفعلية بالمهام السابقة (null = بعد ما تكفي المعلومات) */
  range: { from: number; to: number } | null;
}

/** توقّع المشروع النشط. المهمة المربوطة بالمؤقت تجي أولاً، ويتحدث كل 15 ثانية. */
export function useForecast(): ProjectForecast {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const tasks = useTaskStore((s) => s.tasks);
  const activeTaskId = useTaskStore((s) => s.activeTaskId);
  const presetId = useTimerStore((s) => s.presetId);
  const resumePresetId = useTimerStore((s) => s.resumePresetId);
  const customFocusMinutes = useTimerStore((s) => s.customFocusMinutes);
  const customBreakMinutes = useTimerStore((s) => s.customBreakMinutes);
  const longBreakMinutes = useTimerStore((s) => s.longBreakMinutes);
  const sessionsBeforeLong = useTimerStore((s) => s.sessionsBeforeLong);
  const cycleCount = useTimerStore((s) => s.cycleCount);
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const endTimestamp = useTimerStore((s) => s.endTimestamp);
  const totalMs = useTimerStore((s) => s.totalMs);

  const calcMode = useForecastStore((s) => s.mode);
  const sleepHours = useForecastStore((s) => s.sleepHours);
  const restMinutes = useForecastStore((s) => s.restMinutes);
  const playMinutes = useForecastStore((s) => s.playMinutes);
  const wokeAt = useWellbeingStore((s) => s.sleepLog[0]?.wokeAt);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  return useMemo(() => {
    const at = Math.max(now, Date.now());
    const times = cycleTimes({ presetId, resumePresetId, customFocusMinutes, customBreakMinutes, longBreakMinutes, sessionsBeforeLong });
    const open = sortTasks(tasks.filter((t) => t.projectId === projectId && t.status !== 'done')).sort(
      (a, b) => Number(b.id === activeTaskId) - Number(a.id === activeTaskId),
    );
    const left = endTimestamp ? Math.max(0, endTimestamp - at) : useTimerStore.getState().remainingMs;
    const started = status === 'running' || status === 'paused';
    const isLead = mode === 'break' || !!TIMER_PRESETS[presetId].noPressure;
    const real = calcMode === 'real';
    const run = (pace: number) =>
      forecast({
        ...times,
        now: at,
        cycleCount,
        tasks: open.map((t) => {
          const total = sessionsOf(t, times.focusMs);
          return { id: t.id, title: t.title, sessions: Math.max(1, Math.round(total * pace) - (t.doneSessions ?? 0)) };
        }),
        leadMs: calcMode !== 'nonstop' && isLead && (started || mode === 'break') ? left : 0,
        currentFocusMs: !isLead && started ? left : undefined,
        noBreaks: calcMode === 'no_breaks' || calcMode === 'nonstop',
        day:
          real || calcMode === 'no_breaks'
            ? {
                sleepMs: sleepHours * HOUR,
                // ما نعرف شوكت كعد (أو السجل قديم) ⇒ نعتبره كعد هسه
                wokeAt: wokeAt && at - wokeAt < 24 * HOUR ? wokeAt : at,
                pauses: real ? [{ type: 'rest', ms: restMinutes * 60_000 }, { type: 'play', ms: playMinutes * 60_000 }] : [],
              }
            : undefined,
      });
    const pace = paceRange(tasks.filter((t) => t.status === 'done').map((t) => ({ estimated: t.estimatedSessions, actual: t.doneSessions, at: t.completedAt })));
    const from = pace ? run(pace.low).end : 0;
    const to = pace ? run(pace.high).end : 0;
    return { ...run(1), open, now: at, range: pace && open.length && to - from > 10 * 60_000 ? { from, to } : null };
  }, [now, tasks, projectId, activeTaskId, presetId, resumePresetId, customFocusMinutes, customBreakMinutes, longBreakMinutes, sessionsBeforeLong, cycleCount, mode, status, endTimestamp, totalMs, calcMode, sleepHours, restMinutes, playMinutes, wokeAt]);
}

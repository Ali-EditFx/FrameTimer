/**
 * متى أخلص؟ — يمدّ المهام على الوقت: جلسات تركيز، راحات قصيرة، وراحة طويلة كل N جلسات.
 * دالة نقية بلا حالة (الاختبار: scripts/forecast.test.mts).
 */

export interface ForecastTask {
  id: string;
  title: string;
  /** الجلسات الباقية (1 فأكثر) */
  sessions: number;
}

export interface ForecastInput {
  now: number;
  tasks: ForecastTask[];
  focusMs: number;
  shortMs: number;
  longMs: number;
  /** راحة طويلة بعد كل كم جلسة */
  every: number;
  /** جلسات اليوم المكتملة */
  cycleCount: number;
  /** باقي الراحة الحالية، أو باقي «5 دقائق بس» — يسبق أول جلسة */
  leadMs?: number;
  /** باقي جلسة التركيز الحالية إذا بدأت */
  currentFocusMs?: number;
  /** بدون استراحات بين الجلسات */
  noBreaks?: boolean;
  /** يوم واقعي: نوم ووقفات يومية */
  day?: DayPlan;
}

export interface DayPlan {
  /** 0 = بدون نوم */
  sleepMs: number;
  /** شوكت كعد — موعد النوم ينحسب منه مو من الساعة (للنوم المتلخبط) */
  wokeAt: number;
  /** وقفات مرة باليوم (راحة طويلة، لعب) تتوزع على شغل اليوم */
  pauses: Array<{ type: 'rest' | 'play'; ms: number }>;
}

const DAY_MS = 24 * 3_600_000;

/** موعد النوم الجاي حسب وقت الكعدة: يوم من 24 ساعة ناقص ساعات النوم */
export const bedtimeOf = (wokeAt: number, sleepMs: number): number => wokeAt + DAY_MS - sleepMs;

export interface Segment {
  type: 'lead' | 'focus' | 'short' | 'long' | 'rest' | 'play' | 'sleep';
  taskId?: string;
  start: number;
  end: number;
}

export interface Forecast {
  segments: Segment[];
  /** وقت انتهاء كل مهمة */
  taskEnds: Record<string, number>;
  end: number;
  sessions: number;
  focusMs: number;
  breakMs: number;
  /** وقت الشغل: تركيز + استراحاته، بدون نوم ولعب */
  workMs: number;
}

export function forecast(input: ForecastInput): Forecast {
  const { tasks, focusMs, shortMs, longMs, every, day } = input;
  const segments: Segment[] = [];
  const taskEnds: Record<string, number> = {};
  let t = input.now;
  let focusTotal = 0;
  let breakTotal = 0;
  let cycle = input.cycleCount;
  let left = tasks.reduce((sum, x) => sum + x.sessions, 0);
  const sessions = left;
  let first = true;

  const push = (type: Segment['type'], ms: number, taskId?: string) => {
    if (ms <= 0) return;
    segments.push({ type, taskId, start: t, end: t + ms });
    t += ms;
  };

  // خطة اليوم: وين تجي كل وقفة (بعد كم جلسة من بداية اليوم) وشوكت موعد النوم
  let bedtime = Infinity;
  let todaySessions = 0;
  let pauses: Array<{ type: 'rest' | 'play'; ms: number; after: number }> = [];
  const planDay = (wokeAt: number) => {
    if (!day) return;
    const list = day.pauses.filter((p) => p.ms > 0);
    bedtime = day.sleepMs > 0 ? bedtimeOf(wokeAt, day.sleepMs) : Infinity;
    const free = Math.min(bedtime, t + DAY_MS) - t - list.reduce((a, p) => a + p.ms, 0);
    const fits = Math.max(1, Math.min(left, Math.floor(free / (focusMs + (input.noBreaks ? 0 : shortMs)))));
    todaySessions = 0;
    pauses = list.map((p, i) => ({ ...p, after: Math.max(1, Math.round((fits * (i + 1)) / (list.length + 1))) }));
  };

  if (left > 0) push('lead', input.leadMs ?? 0);
  const lead = t - input.now;
  planDay(day?.wokeAt ?? t);

  for (const task of tasks) {
    for (let i = 0; i < task.sessions; i++) {
      const ms = first && input.currentFocusMs !== undefined ? input.currentFocusMs : focusMs;
      first = false;
      push('focus', ms, task.id);
      focusTotal += ms;
      cycle++;
      left--;
      todaySessions++;
      if (i === task.sessions - 1) taskEnds[task.id] = t;
      if (left === 0) break; // لا راحة بعد آخر جلسة

      const due = pauses.filter((p) => p.after <= todaySessions);
      pauses = pauses.filter((p) => p.after > todaySessions);
      due.forEach((p) => push(p.type, p.ms));

      const long = cycle % every === 0;
      const brk = input.noBreaks || due.length ? 0 : long ? longMs : shortMs;
      // الجلسة الجاية ما تلحق قبل موعد النوم ⇒ ننام ويبدأ يوم جديد
      if (day && t + brk + focusMs > bedtime) {
        pauses.forEach((p) => push(p.type, p.ms));
        push('sleep', day.sleepMs);
        planDay(t);
        continue;
      }
      push(long ? 'long' : 'short', brk);
      breakTotal += brk;
    }
  }

  return { segments, taskEnds, end: t, sessions, focusMs: focusTotal, breakMs: breakTotal, workMs: lead + focusTotal + breakTotal };
}

/** سرعة المستخدم: الجلسات الفعلية ÷ التقدير لآخر المهام المخلصة. null = بعد ما تكفي العيّنة */
export function paceRange(done: Array<{ estimated?: number; actual?: number; at?: number }>): { low: number; high: number; samples: number } | null {
  const ratios = done
    .filter((x): x is { estimated: number; actual: number; at?: number } => !!x.estimated && !!x.actual)
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, 30)
    .map((x) => Math.min(3, Math.max(0.5, x.actual / x.estimated)))
    .sort((a, b) => a - b);
  if (ratios.length < 5) return null;
  const q = (p: number) => ratios[Math.round((ratios.length - 1) * p)];
  return { low: q(0.25), high: q(0.75), samples: ratios.length };
}

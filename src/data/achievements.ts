/**
 * إنجازات طويلة المدى: تتحسب من أرقامك المحفوظة، ومكافأتها نقاط مرة وحدة.
 * كل مقياس سلّم درجات، وكل درجة إنجاز. القسم يحدد شنو ينعرض أول حسب نوع يومك.
 */
import { k } from '@/lib/i18n';
import { waterGoal, type LifeState } from '@/store/useLifeStore';
import type { EditorProject, EditorTask, SleepRecord } from '@/types/app';

export type Group = 'edit' | 'freelance' | 'study' | 'life' | 'health' | 'faith';
export type Metric =
  | 'focusHours' | 'bestDay' | 'activeDays' | 'streak' | 'tasks'
  | 'projects' | 'onTime' | 'shots' | 'lifeHours' | 'lifeTasks'
  | 'points' | 'rewards' | 'habits' | 'habitDays' | 'waterDays' | 'goodNights'
  | 'prayers' | 'fullDays' | 'pages' | 'tasbih' | 'adhkar' | 'listenHours';

export interface Achievement {
  id: string;
  /** فاضي = ينسمى من المقياس والرقم */
  name: string;
  metric: Metric;
  group: Group;
  target: number;
  points: number;
}

export const GROUP_LABEL: Record<Group, string> = { edit: k('المونتاج'), freelance: k('الفريلانس'), study: k('الدراسة واليومي'), life: k('الحياة'), health: k('الصحة والنوم'), faith: k('الدين') };

export const METRIC_LABEL: Record<Metric, string> = {
  focusHours: k('ساعات تركيز'),
  bestDay: k('ساعات بيوم واحد'),
  activeDays: k('أيام اشتغلت بيها'),
  streak: k('أيام ورا بعض'),
  tasks: k('مهام مخلصة'),
  projects: k('مشاريع كاملة'),
  onTime: k('تسليم قبل الديدلاين'),
  shots: k('صور بالألبوم'),
  lifeHours: k('ساعات دراسة أو مهام يومية'),
  lifeTasks: k('مهام يومية مخلصة'),
  points: k('نقاط مكتسبة'),
  rewards: k('جوائز أخذتها'),
  habits: k('مرات التزمت بعادة'),
  habitDays: k('أيام كملت كل عاداتك'),
  waterDays: k('أيام كملت هدف المي'),
  goodNights: k('ليالي نوم 7 لـ 9 ساعات'),
  prayers: k('صلوات مسجلة'),
  fullDays: k('أيام صليت بيها الخمسة'),
  pages: k('صفحات قرآن'),
  tasbih: k('تسبيحات'),
  adhkar: k('مرات كملت الأذكار'),
  listenHours: k('ساعات استماع للقرآن'),
};

const LADDER: Array<[Metric, Group, number[]]> = [
  ['focusHours', 'edit', [2, 5, 15, 25, 75, 100, 150, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000]],
  ['bestDay', 'edit', [2]],
  ['activeDays', 'edit', [3, 14, 60, 100, 150, 200, 365, 500, 730, 1000]],
  ['streak', 'edit', [5, 14, 21, 30, 45, 60, 100, 180, 365]],
  ['tasks', 'edit', [1, 25, 50, 250, 500, 1000, 2500]],
  ['shots', 'edit', [1, 10, 50, 100]],
  ['projects', 'freelance', [1, 2, 3, 4, 5, 7, 10, 12, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000]],
  ['onTime', 'freelance', [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000]],
  ['lifeHours', 'study', [1, 5, 20, 50, 100, 250]],
  ['lifeTasks', 'study', [1, 10, 30, 100, 300]],
  ['points', 'life', [100, 500, 1000, 5000, 10000, 25000]],
  ['rewards', 'life', [1, 5, 10, 25]],
  ['habits', 'life', [1, 10, 50, 100, 250, 500, 1000]],
  ['habitDays', 'life', [1, 3, 7, 30, 60, 100]],
  ['waterDays', 'health', [1, 3, 7, 14, 30, 60, 100, 200, 365]],
  ['goodNights', 'health', [1, 3, 7, 14, 30, 60, 100]],
  ['prayers', 'faith', [1, 10, 50, 100, 500]],
  ['fullDays', 'faith', [1, 7, 30]],
  ['pages', 'faith', [1, 20, 100, 300, 604]],
  ['tasbih', 'faith', [33, 100, 1000, 10000]],
  ['adhkar', 'faith', [1, 7, 30]],
  ['listenHours', 'faith', [1, 10, 30]],
];
const STEP_POINTS = [10, 20, 35, 60, 90, 130, 200, 260, 320];

/** الأصلية: المعرّفات محفوظة عند المستخدمين فما تتغير */
const FIRST: Achievement[] = [
  { id: 'h1', name: k('أول ساعة'), metric: 'focusHours', group: 'edit', target: 1, points: 10 },
  { id: 'h10', name: k('عشر ساعات'), metric: 'focusHours', group: 'edit', target: 10, points: 30 },
  { id: 'h50', name: k('خمسين ساعة'), metric: 'focusHours', group: 'edit', target: 50, points: 80 },
  { id: 'h200', name: k('محترف المية ميتين'), metric: 'focusHours', group: 'edit', target: 200, points: 200 },
  { id: 'd4', name: k('يوم قوي'), metric: 'bestDay', group: 'edit', target: 4, points: 25 },
  { id: 'd7', name: k('يوم أسطوري'), metric: 'bestDay', group: 'edit', target: 7, points: 50 },
  { id: 'a7', name: k('أسبوع شغل'), metric: 'activeDays', group: 'edit', target: 7, points: 25 },
  { id: 'a30', name: k('شهر شغل'), metric: 'activeDays', group: 'edit', target: 30, points: 90 },
  { id: 's3', name: k('ثلاث أيام ورا بعض'), metric: 'streak', group: 'edit', target: 3, points: 20 },
  { id: 's7', name: k('أسبوع بلا انقطاع'), metric: 'streak', group: 'edit', target: 7, points: 60 },
  { id: 't10', name: k('عشر مهام'), metric: 'tasks', group: 'edit', target: 10, points: 20 },
  { id: 't100', name: k('مية مهمة'), metric: 'tasks', group: 'edit', target: 100, points: 120 },
];

export const ACHIEVEMENTS: Achievement[] = [
  ...FIRST,
  ...LADDER.flatMap(([metric, group, targets]) => targets.map((target, i) => ({ id: `${metric}_${target}`, name: '', metric, group, target, points: STEP_POINTS[Math.min(i, STEP_POINTS.length - 1)] }))),
];

const hours = (m: number) => Math.floor((m / 60) * 10) / 10;

export function metricsOf(daily: Array<{ date: string; focusMinutes: number }>, streak: number, tasks: number): Pick<Record<Metric, number>, 'focusHours' | 'bestDay' | 'activeDays' | 'streak' | 'tasks'> {
  const byDay = new Map<string, number>();
  for (const d of daily) byDay.set(d.date, (byDay.get(d.date) ?? 0) + d.focusMinutes);
  const days = [...byDay.values()].filter((m) => m > 0);
  const total = days.reduce((a, m) => a + m, 0);
  return { focusHours: hours(total), bestDay: hours(Math.max(0, ...days)), activeDays: days.length, streak, tasks };
}

/** أقل من هيج مهام ما ينحسب مشروع كامل (حتى ما يصير مشروع بمهمة وحدة) */
const MIN_PROJECT_TASKS = 3;
const GOOD_SLEEP = [7, 9.25];

export function moreMetrics(d: {
  projects: EditorProject[];
  tasks: EditorTask[];
  shots: number;
  totalEarned: number;
  claimedRewards: number;
  life: Pick<LifeState, 'water' | 'habits' | 'habitLog' | 'profile'>;
  sleep: SleepRecord[];
  faith: { prayed: Record<string, string[]>; pages: Record<string, number[]>; tasbih: Record<string, number>; listened: Record<string, number> };
  grants: Record<string, number>;
}): Omit<Record<Metric, number>, 'focusHours' | 'bestDay' | 'activeDays' | 'streak' | 'tasks'> {
  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, v) => a + v, 0);
  const len = (r: Record<string, unknown[]>) => Object.values(r).reduce((a, v) => a + v.length, 0);
  const lifeIds = new Set(d.projects.filter((p) => p.kind === 'life').map((p) => p.id));
  const finished = d.projects
    .filter((p) => p.kind !== 'life')
    .map((p) => ({ p, list: d.tasks.filter((t) => t.projectId === p.id) }))
    .filter(({ list }) => list.length >= MIN_PROJECT_TASKS && list.every((t) => t.status === 'done'));
  const goal = waterGoal(d.life.profile);
  const habitIds = d.life.habits.map((h) => h.id);
  return {
    projects: finished.length,
    onTime: finished.filter(({ p, list }) => p.deadline && Math.max(...list.map((t) => t.completedAt ?? Infinity)) <= p.deadline).length,
    shots: d.shots,
    lifeHours: hours(d.projects.filter((p) => p.kind === 'life').reduce((a, p) => a + (p.totalFocusMinutes ?? 0), 0)),
    lifeTasks: d.tasks.filter((t) => t.status === 'done' && lifeIds.has(t.projectId)).length,
    points: d.totalEarned,
    rewards: d.claimedRewards,
    habits: len(d.life.habitLog),
    habitDays: habitIds.length ? Object.values(d.life.habitLog).filter((l) => habitIds.every((id) => l.includes(id))).length : 0,
    waterDays: Object.values(d.life.water).filter((ml) => ml >= goal).length,
    goodNights: d.sleep.filter((s) => (s.wokeAt - s.sleptAt) / 3_600_000 >= GOOD_SLEEP[0] && (s.wokeAt - s.sleptAt) / 3_600_000 <= GOOD_SLEEP[1]).length,
    prayers: len(d.faith.prayed),
    fullDays: Object.values(d.faith.prayed).filter((l) => l.length >= 5).length,
    pages: len(d.faith.pages),
    tasbih: sum(d.faith.tasbih),
    adhkar: Object.keys(d.grants).filter((x) => x.startsWith('adhkar:')).length,
    listenHours: hours(sum(d.faith.listened) / 60),
  };
}

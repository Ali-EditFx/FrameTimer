/** تجميع السجلات اليومية لتقارير الأسبوع والشهر والسنة. */
import { todayKey } from '@/store/storage';

export type Range = 'week' | 'month' | 'year';
const DAYS: Record<Range, number> = { week: 7, month: 30, year: 365 };
/** أيام المدة من الأقدم إلى اليوم؛ back=1 المدة التي قبلها */
export function rangeDays(range: Range, back = 0, now = new Date()): string[] {
  const n = DAYS[range];
  // setDate لا طرح ساعات: يتجاوز تغيير التوقيت الصيفي
  return Array.from({ length: n }, (_, i) => todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i) - back * n, 12)));
}
export interface Point {
  key: string;
  /** null = لا تسجيل */
  value: number | null;
}
const avg = (l: number[]): number | null => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
/** نقطة لكل يوم، وفي السنة معدل كل شهر */
export function series(range: Range, get: (day: string) => number | undefined, now = new Date()): Point[] {
  const days = rangeDays(range, 0, now);
  if (range !== 'year') return days.map((d) => ({ key: d, value: get(d) ?? null }));
  const months = new Map<string, number[]>();
  for (const d of days) {
    const m = d.slice(0, 7);
    if (!months.has(m)) months.set(m, []);
    const v = get(d);
    if (v !== undefined) months.get(m)!.push(v);
  }
  return [...months].slice(-12).map(([key, l]) => ({ key, value: avg(l) }));
}
/** المعدل الآن مقابل المدة السابقة (null = لا بيانات) */
export function compare(range: Range, get: (day: string) => number | undefined, now = new Date()): { now: number | null; before: number | null } {
  const of = (back: number) => avg(rangeDays(range, back, now).map(get).filter((x): x is number => x !== undefined));
  return { now: of(0), before: of(1) };
}
/** نسبة الالتزام بعادة: أيام الإنجاز من أيام المدة، ومقارنتها بما قبلها */
export function habitRate(log: Record<string, string[]>, id: string, days: number[], range: Range, now = new Date()): { now: number; before: number } {
  const of = (back: number) => {
    const due = rangeDays(range, back, now).filter((d) => !days.length || days.includes(new Date(`${d}T12:00`).getDay()));
    return due.length ? due.filter((d) => log[d]?.includes(id)).length / due.length : 0;
  };
  return { now: of(0), before: of(1) };
}

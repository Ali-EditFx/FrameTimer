/** المستويات وتحديات الأسبوع: تُحسب من سجل الجلسات والمهام المحفوظ، فلا تخزين جديد. */
import { k } from '@/lib/i18n';

/** المستوى n يبدأ عند 50·n·(n−1): 0، 100، 300، 600، 1000… */
const startOf = (level: number) => 50 * level * (level - 1);
export function levelOf(score: number): { level: number; from: number; to: number } {
  const level = Math.max(1, Math.floor((1 + Math.sqrt(1 + Math.max(0, score) / 12.5)) / 2));
  return { level, from: startOf(level), to: startOf(level + 1) };
}

/** بداية الأسبوع: السبت 00:00 بتوقيت الجهاز */
export function weekStart(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 1) % 7));
}

export interface Challenge {
  /** مفتاح المكافأة: مرة واحدة لكل أسبوع */
  key: string;
  label: string;
  have: number;
  need: number;
  points: number;
}

export function weeklyChallenges(entries: Array<{ at: number; minutes: number }>, tasks: Array<{ completedAt?: number }>, now = new Date()): Challenge[] {
  const start = weekStart(now);
  const week = entries.filter((e) => e.at >= start.getTime() && e.at <= now.getTime());
  const days = new Map<string, number>();
  for (const e of week) {
    const day = new Date(e.at).toDateString();
    days.set(day, (days.get(day) ?? 0) + e.minutes);
  }
  const id = `${start.getFullYear()}-${start.getMonth() + 1}-${start.getDate()}`;
  const make = (name: string, label: string, have: number, need: number, points: number): Challenge => ({ key: `week:${id}:${name}`, label, have: Math.floor(Math.min(have, need)), need, points });
  return [
    make('minutes', k('ركّز 300 دقيقة'), week.reduce((a, e) => a + e.minutes, 0), 300, 40),
    make('days', k('ركّز في 5 أيام مختلفة'), days.size, 5, 40),
    make('long', k('أكمل 8 جلسات مدتها 20 دقيقة أو أكثر'), week.filter((e) => e.minutes >= 20).length, 8, 30),
    make('best', k('اجمع 120 دقيقة في يوم واحد'), Math.max(0, ...days.values()), 120, 25),
    make('tasks', k('أنجز 10 مهام'), tasks.filter((t) => (t.completedAt ?? 0) >= start.getTime()).length, 10, 25),
  ];
}

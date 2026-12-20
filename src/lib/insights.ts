/** حسابات التقارير من سجل الجلسات والمهام والنوم — بدون واجهة. */
import type { SessionEntry } from '@/store/useSessionLogStore';
import type { EditingStage, EditorTask } from '@/types/app';

const HOUR = 3_600_000;

/** دقائق التركيز بكل ساعة من اليوم (0..23): الجلسة تتوزع على الساعات اللي عبرتها */
export function byHour(entries: SessionEntry[]): number[] {
  const out = Array<number>(24).fill(0);
  for (const e of entries) {
    let at = e.at;
    const end = e.at + e.minutes * 60_000;
    while (at < end) {
      const d = new Date(at);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const until = Math.min(end, next > at ? next : at + HOUR);
      out[d.getHours()] += (until - at) / 60_000;
      at = until;
    }
  }
  return out;
}

/** أحسن ساعتين ورا بعض (يلف حول نص الليل). null إذا ماكو بيانات كافية */
export function bestWindow(hours: number[]): { from: number; to: number } | null {
  const total = hours.reduce((a, m) => a + m, 0);
  if (total < 120) return null;
  let best = 0;
  for (let h = 1; h < 24; h++) if (hours[h] + hours[(h + 1) % 24] > hours[best] + hours[(best + 1) % 24]) best = h;
  return { from: best, to: (best + 2) % 24 };
}

export function byStage(entries: SessionEntry[]): Array<[EditingStage, number]> {
  const map = new Map<EditingStage, number>();
  for (const e of entries) if (e.stage) map.set(e.stage, (map.get(e.stage) ?? 0) + e.minutes);
  return [...map].sort((a, b) => b[1] - a[1]);
}

export interface Accuracy {
  tasks: Array<{ id: string; title: string; planned: number; actual: number }>;
  /** الفعلي ÷ المتوقع. 1.3 = ياخذ وقت أكثر بـ30% */
  ratio: number;
}

/** المتوقع مقابل الفعلي للمهام المخلصة اللي انحسبت إلها جلسات */
export function accuracy(tasks: EditorTask[], since: number): Accuracy | null {
  const list = tasks
    .filter((t) => t.status === 'done' && (t.completedAt ?? t.updatedAt) >= since && (t.doneSessions ?? 0) > 0)
    .sort((a, b) => (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt))
    .map((t) => ({ id: t.id, title: t.title, planned: t.estimatedSessions ?? 1, actual: t.doneSessions ?? 0 }));
  if (!list.length) return null;
  return { tasks: list, ratio: list.reduce((a, t) => a + t.actual, 0) / list.reduce((a, t) => a + t.planned, 0) };
}

export type SleepBand = 'short' | 'ok' | 'long';
/** معدل التركيز باليوم (من الكعدة للكعدة الجاية) حسب ساعات النوم. يحتاج نومتين بالأقل لكل خانة */
export function sleepVsFocus(sleep: Array<{ sleptAt: number; wokeAt: number }>, entries: SessionEntry[]): Array<{ band: SleepBand; days: number; minutes: number }> {
  const days = [...sleep].sort((a, b) => a.wokeAt - b.wokeAt);
  const bands: Record<SleepBand, number[]> = { short: [], ok: [], long: [] };
  days.forEach((s, i) => {
    const until = Math.min(days[i + 1]?.wokeAt ?? Infinity, s.wokeAt + 24 * HOUR);
    const focus = entries.filter((e) => e.at >= s.wokeAt && e.at < until).reduce((a, e) => a + e.minutes, 0);
    const h = (s.wokeAt - s.sleptAt) / HOUR;
    bands[h < 6 ? 'short' : h <= 8.5 ? 'ok' : 'long'].push(focus);
  });
  return (Object.keys(bands) as SleepBand[]).filter((b) => bands[b].length >= 2).map((band) => ({ band, days: bands[band].length, minutes: bands[band].reduce((a, m) => a + m, 0) / bands[band].length }));
}

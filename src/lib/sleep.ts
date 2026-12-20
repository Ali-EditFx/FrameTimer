/** حساب النوم والكعدة من ساعتين يكتبهم المستخدم (HH:MM) — يشتغل مع أي وقت نوم، حتى عبر نص الليل. */
const DAY = 24 * 3_600_000;

/** آخر مرة كانت الساعة HH:MM قبل `before` */
export function lastClock(hhmm: string, before: number): number {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(before);
  d.setHours(h, m, 0, 0);
  if (d.getTime() > before) d.setDate(d.getDate() - 1);
  return d.getTime();
}

export function resolveSleep(slept: string, woke: string, now: number): { sleptAt: number; wokeAt: number } {
  const wokeAt = lastClock(woke, now);
  // نفس الساعة بالضبط = نام يوم كامل مو صفر
  return { sleptAt: lastClock(slept, wokeAt - 1), wokeAt };
}

export type DayPart = 'dawn' | 'morning' | 'noon' | 'evening' | 'night';
export function dayPart(ts: number): DayPart {
  const h = new Date(ts).getHours();
  return h < 4 ? 'night' : h < 7 ? 'dawn' : h < 12 ? 'morning' : h < 17 ? 'noon' : h < 21 ? 'evening' : 'night';
}

export const toClock = (ts: number): string => {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** نسأل مرة لكل يوم صحو: إذا مرّ 14 ساعة على آخر جواب */
export const shouldAskSleep = (lastAskedAt: number | null, now: number): boolean => !lastAskedAt || now - lastAskedAt > (14 / 24) * DAY;

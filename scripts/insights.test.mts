import assert from 'node:assert/strict';
import { load } from './_load.mjs';

const { byHour, bestWindow, byStage, accuracy, sleepVsFocus, dayExpired } = await load(`
  export * from '@/lib/insights';
  export { dayExpired } from '@/store/useDailyStore';
`);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const s = (d: number, h: number, m: number, minutes: number, stage: string | null = null) => ({ at: at(d, h, m), minutes, projectId: 'p', stage });

// جلسة تعبر نص الليل تتوزع على الساعتين
const h = byHour([s(1, 23, 30, 60)]);
assert.equal(h[23], 30);
assert.equal(h[0], 30);
assert.deepEqual(bestWindow(byHour([s(1, 23, 0, 110), s(2, 10, 0, 20)])), { from: 23, to: 1 });
assert.equal(bestWindow(byHour([s(1, 10, 0, 30)])), null);
assert.deepEqual(byStage([s(1, 1, 0, 10, 'color'), s(1, 2, 0, 30, 'audio'), s(1, 3, 0, 5, 'color'), s(1, 3, 0, 9)]), [['audio', 30], ['color', 15]]);

const task = (o: object) => ({ id: 'x', title: 't', status: 'done', updatedAt: at(5, 1), completedAt: at(5, 1), estimatedSessions: 2, doneSessions: 3, ...o });
assert.equal(accuracy([task({}), task({ doneSessions: 0 }), task({ status: 'todo' })], at(1, 1))!.ratio, 1.5);
assert.equal(accuracy([task({ completedAt: at(1, 1) })], at(2, 1)), null);

const nights = [1, 2, 3, 4].map((d) => ({ sleptAt: at(d, d < 3 ? 4 : 0), wokeAt: at(d, 8) })); // 4 ساعات × 2 ثم 8 × 2
assert.deepEqual(sleepVsFocus(nights, [s(1, 10, 0, 60), s(2, 10, 0, 100), s(3, 10, 0, 200), s(4, 10, 0, 240)]), [
  { band: 'short', days: 2, minutes: 80 },
  { band: 'ok', days: 2, minutes: 220 },
]);

assert.equal(dayExpired(at(1, 22), at(2, 1)), false); // سهران
assert.equal(dayExpired(at(1, 22), at(2, 12)), true);
assert.equal(dayExpired(at(1, 9), at(1, 22)), false);
console.log('insights ok');

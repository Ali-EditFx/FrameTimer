// node scripts/trends.test.mts
// الفلوس والتقارير والأهداف: حسابات صحيحة عند الحدود
import assert from 'node:assert/strict';
import { load } from './_load.mjs';

const t = await load(`export * from '@/lib/trends'; export * from '@/store/useMoneyStore'; export * from '@/store/useHealthStore';`);
const m = t;
const h = t;
const now = new Date(2026, 11, 22, 10);
assert.equal(t.rangeDays('week', 0, now).join(), '2026-12-16,2026-12-17,2026-12-18,2026-12-19,2026-12-20,2026-12-21,2026-12-22');
assert.equal(t.rangeDays('week', 1, now).at(-1), '2026-12-15');
const year = t.series('year', (d: string) => (d.startsWith('2026-12') ? 8 : undefined), now);
assert.equal(year.length, 12);
assert.equal(year.at(-1).value, 8);
assert.equal(year[0].value, null);
const log = { '2026-12-22': ['a'], '2026-12-21': ['a'], '2026-12-15': ['a'] };
const r = t.habitRate(log, 'a', [], 'week', now);
assert.ok(r.now === 2 / 7 && r.before === 1 / 7);

const at = now.getTime();
const e = (p: object) => ({ id: 'x', type: 'in', title: '', amount: 10, currency: 'IQD', category: 'x', date: at, ...p });
const s = m.summarize([e({ paidAt: at }), e({}), e({ date: at - 9e8 }), e({ type: 'out', paidAt: at, amount: 4 }), e({ paidAt: at, currency: 'USD', amount: 99 })], 'IQD', at - 1, at + 1, at + 1);
assert.deepEqual(s, { received: 10, waiting: 20, late: 20, spent: 4 });
assert.equal(new Date(m.nextPay({ every: 'week', day: 2 }, now)).getDate(), 22); // اليوم ثلاثاء
assert.equal(new Date(m.nextPay({ every: 'month', day: 5 }, now)).getMonth(), 0);
assert.equal(m.nextPay({ every: 'project' }, now), null);

const D = 86_400_000;
assert.deepEqual(h.quitDays({ startedAt: at - 20 * D, slips: [at - 3 * D] }, at), { current: 3, best: 17 });
assert.equal(h.goalValue({ log: [{ day: 'a', n: 5 }, { day: 'b', n: -9 }] }), 0);
console.log('trends ok');

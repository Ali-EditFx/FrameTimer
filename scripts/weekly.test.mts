import assert from 'node:assert/strict';
import { load } from './_load.mjs';
const { levelOf, weekStart, weeklyChallenges } = await load(`export * from '@/lib/weekly'`);
for (const [score, level] of [[0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [600, 4], [1000, 5], [10000, 14]] as const) assert.equal(levelOf(score).level, level, `score ${score}`);
const now = new Date(2026, 11, 22, 12); // الثلاثاء
assert.equal(weekStart(now).toDateString(), new Date(2026, 11, 19).toDateString());
assert.equal(weekStart(new Date(2026, 11, 19)).getDate(), 19);
assert.equal(weekStart(new Date(2026, 11, 25)).getDate(), 19);
const at = (d: number) => new Date(2026, 11, d, 9).getTime();
const c = weeklyChallenges([{ at: at(18), minutes: 500 }, { at: at(19), minutes: 130 }, { at: at(20), minutes: 10 }], [{ completedAt: at(18) }, { completedAt: at(21) }, {}], now);
assert.deepEqual(c.map((x: { have: number }) => x.have), [140, 2, 1, 120, 1]);
assert.notEqual(c[0].key, weeklyChallenges([], [], new Date(2026, 11, 26))[0].key);
console.log('weekly ok');

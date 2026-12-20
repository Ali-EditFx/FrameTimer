import assert from 'node:assert/strict';
import { load } from './_load.mjs';

const { ACHIEVEMENTS, moreMetrics } = await load(`export * from '@/data/achievements';`);

// المعرّفات ما تتكرر، والإنجازات القديمة باقية بنفس معرفها
const ids = ACHIEVEMENTS.map((a: { id: string }) => a.id);
assert.equal(new Set(ids).size, ids.length);
for (const id of ['h1', 'h10', 'h50', 'h200', 'd4', 'd7', 'a7', 'a30', 's3', 's7', 't10', 't100']) assert.ok(ids.includes(id));
// 100 بدون قسم الدين، وكل واحد عنده نقاط
assert.ok(ACHIEVEMENTS.filter((a: { group: string }) => a.group !== 'faith').length >= 100);
assert.ok(ACHIEVEMENTS.every((a: { points: number }) => a.points > 0));

const day = 3_600_000;
const m = moreMetrics({
  projects: [{ id: 'p', kind: 'edit', deadline: 10 * day }, { id: 'l', kind: 'life', totalFocusMinutes: 90 }],
  tasks: [1, 2, 3].map((i) => ({ projectId: 'p', status: 'done', completedAt: i * day })).concat([{ projectId: 'l', status: 'done' }] as never),
  shots: 4, totalEarned: 50, claimedRewards: 2,
  life: { water: { a: 2000, b: 500 }, habits: [{ id: 'h' }], habitLog: { a: ['h'], b: [] }, profile: {} },
  sleep: [{ sleptAt: 0, wokeAt: 8 * day }, { sleptAt: 0, wokeAt: 4 * day }],
  faith: { prayed: { a: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], b: ['fajr'] }, pages: { a: [1, 2] }, tasbih: { a: 33 }, listened: { a: 3600 } },
  grants: { 'adhkar:a:morning': 5, 'water:a': 5 },
});
assert.equal(m.projects, 1);
assert.equal(m.onTime, 1);
assert.equal(m.lifeHours, 1.5);
assert.equal(m.lifeTasks, 1);
assert.equal(m.waterDays, 1);
assert.equal(m.habitDays, 1);
assert.equal(m.goodNights, 1);
assert.equal(m.prayers, 6);
assert.equal(m.fullDays, 1);
assert.equal(m.listenHours, 1);
assert.equal(m.adhkar, 1);
console.log('achievements ok');

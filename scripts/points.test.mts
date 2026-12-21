// node scripts/points.test.mts
import assert from 'node:assert/strict';
import { load } from './_load.mjs';

const { leaderboardScore, useTaskStore, onTaskEvent, useGamificationStore, useRewardStore, createReward, useProjectStore, useTimerStore, onTimerEvent, SHOP_ITEMS } = await load(`
  export { useTaskStore, onTaskEvent } from '@/store/useTaskStore';
  export { useGamificationStore, leaderboardScore } from '@/store/useGamificationStore';
  export { useRewardStore, createReward } from '@/store/useRewardStore';
  export { useProjectStore } from '@/store/useProjectStore';
  export { useTimerStore, onTimerEvent } from '@/store/useTimerStore';
  export { SHOP_ITEMS } from '@/data/shopItems';
`);
const points = () => useGamificationStore.getState();
// نفس ربط useGamificationBridge و useRewardBridge
onTaskEvent((e: { type: string; task: { projectId: string } }) => {
  if (e.type === 'task_completed') points().awardTaskDone(e.task), useRewardStore.getState().checkProjects();
  if (e.type === 'task_reopened') points().revokeTaskDone(e.task), useRewardStore.getState().relockProject(e.task.projectId);
});

const now0 = Date.now();
useProjectStore.setState({ projects: [{ id: 'p', name: 'p', editorApp: 'unknown', createdAt: now0, updatedAt: now0 }] });
const task = useTaskStore.getState().addTask({ projectId: 'p', title: 'قص', stage: 'general' });
const { toggleDone } = useTaskStore.getState();
useRewardStore.getState().saveReward(createReward({ id: 'r', kind: 'rest', title: 'x', minutes: 20, goal: { type: 'project', projectId: 'p' } }));
const reward = () => useRewardStore.getState().rewards.find((r: { id: string }) => r.id === 'r');

// خلصت ثم تراجعت: ماكو نقاط مجانية
toggleDone(task.id);
assert.equal(points().points, 5);
assert.ok(reward().unlockedAt);
toggleDone(task.id);
assert.equal(points().points, 0);
assert.equal(points().totalEarned, 0);
assert.equal(reward().unlockedAt, undefined);

// خلصت من جديد بصدق: تنطي النقاط مرة ثانية، ومهما تكررت ما تتراكم
for (let i = 0; i < 6; i++) toggleDone(task.id);
assert.equal(points().points, 0);
toggleDone(task.id);
assert.equal(points().points, 5);

// انصرفت النقاط ثم تراجع: الرصيد ما ينزل تحت الصفر وما تنطي مرة ثانية
useGamificationStore.setState({ points: 0 });
toggleDone(task.id);
toggleDone(task.id);
assert.equal(points().points, 0);

// جائزة بدأ بيها ما تنقفل
useRewardStore.getState().saveReward({ ...reward(), minutesLeft: 5 });
toggleDone(task.id);
assert.ok(reward().unlockedAt);

// المشروع انحذف ⇒ جائزته تصير بعدد جلسات بدل ما تبقى معلّقة
useRewardStore.getState().saveReward(createReward({ id: 'o', kind: 'rest', title: 'o', minutes: 5, goal: { type: 'project', projectId: 'gone' } }));
useRewardStore.getState().checkProjects();
assert.equal(useRewardStore.getState().rewards.find((r: { id: string }) => r.id === 'o').goal.type, 'sessions');

// الشراء يرجع بسعره، ومرة وحدة بس
const item = SHOP_ITEMS.find((i: { price: number; category: string }) => i.price > 0 && i.category === 'skin');
useGamificationStore.setState({ points: item.price, totalEarned: item.price });
assert.ok(points().buy(item.id).ok);
assert.equal(points().points, 0);
assert.equal(points().equipped.skin, item.value);
const buyTx = points().transactions[0];
assert.ok(points().undoTransaction(buyTx.id));
assert.equal(points().points, item.price);
assert.equal(points().totalEarned, item.price);
assert.notEqual(points().equipped.skin, item.value);
assert.equal(points().undoTransaction(buyTx.id), false);
assert.equal(points().refund(item.id), false);

// المخالفة ومخرج الطوارئ يرجعون (ويا السلسلة)
const today = new Date();
const key = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
useGamificationStore.setState({ points: 10, streakDays: 4, lastStreakDate: key });
points().penalizeViolation('x');
assert.equal(points().points, 0);
assert.ok(points().undoTransaction(points().transactions[0].id));
assert.equal(points().points, 10);
points().applyEmergencyExit();
assert.equal(points().streakDays, 0);
assert.ok(points().undoTransaction(points().transactions[0].id));
assert.deepEqual([points().points, points().streakDays, points().lastStreakDate], [10, 4, key]);

// مكافأة صغيرة: مرة لكل مفتاح، وترجع إذا تراجع
points().grant('habit:1', 2, 'مي');
points().grant('habit:1', 2, 'مي');
assert.equal(points().points, 12);
points().revokeGrant('habit:1', 'مي');
assert.equal(points().points, 10);

// إعادة بنص الجلسة: الدقائق توصل بالحدث، والجلسة المفتوحة تنحفظ كل دقيقة
const events: Array<{ type: string; record?: { actualMinutes: number } }> = [];
onTimerEvent((e: never) => void events.push(e));
const realNow = Date.now;
useTimerStore.getState().start();
Date.now = () => realNow() + 12 * 60_000 + 500;
useTimerStore.getState().tick();
assert.equal(useTimerStore.getState().openSession.minutes, 12);
useTimerStore.getState().reset();
assert.equal(events.at(-1)!.type, 'reset');
assert.equal(events.at(-1)!.record!.actualMinutes, 12);
assert.equal(useTimerStore.getState().openSession, null);
Date.now = realNow;

// الترتيب: الصرف لا يُنقصه، كسر القفل يُنقصه حتى لو الرصيد صفر، والتراجع يرجعه
useGamificationStore.setState({ points: 0, totalEarned: 100, penalties: 0, transactions: [] });
points().applyEmergencyExit();
const hit = leaderboardScore(points());
assert.ok(hit < 100, 'penalty counts with zero balance');
useGamificationStore.setState({ points: 500, totalEarned: 100, penalties: 0, transactions: [] });
points().applyEmergencyExit();
assert.equal(leaderboardScore(points()), hit);
points().undoTransaction(points().transactions[0].id);
assert.equal(leaderboardScore(points()), 100);

console.log('points ok');
process.exit(0);

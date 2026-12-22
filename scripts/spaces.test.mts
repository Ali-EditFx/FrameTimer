// node scripts/spaces.test.mts — المساحات، القوالب، تقسيم الورقة، وأدوات المساعد الجديدة
import assert from 'node:assert/strict';
import { load } from './_load.mjs';
const m = await load(`
  export * from '@/lib/spaces';
  export { tileRects } from '@/lib/toJpeg';
  export { runTool, saidNumber, moneyWay } from '@/lib/aiTools';
  export { useSpaceStore, pageShown, newSpace, spaceIdOf } from '@/store/useSpaceStore';
  export { useProjectStore } from '@/store/useProjectStore';
  export { useTaskStore } from '@/store/useTaskStore';
  export { useMoneyStore } from '@/store/useMoneyStore';
  export { useNotesStore } from '@/store/useNotesStore';
  export { useRewardStore, createReward } from '@/store/useRewardStore';
`);
const projects = () => m.useProjectStore.getState().projects as any[];
const tasks = () => m.useTaskStore.getState().tasks as any[];

// الترحيل: مشاريع قديمة بلا مساحة تنال مساحتها، ولا شيء يُحذف
assert.deepEqual(m.seedSpaces([{ kind: 'edit' }, { kind: 'life' }], ['student']).map((s: any) => s.role).sort(), ['editor', 'everyday', 'uni']);
assert.equal(m.seedSpaces([], []).length, 1);

// مساعد: مهمة بلا مشروع إلى قائمة المساحة لا مشروع وهمي
m.useSpaceStore.setState({ spaces: [m.newSpace('uni'), m.newSpace('editor')], current: 'sp_uni', seeded: true });
await m.runTool('add_tasks', { project: 'daily', tasks: ['مراجعة الفصل'] });
assert.equal(projects().length, 1);
assert.ok(projects()[0].list && m.spaceIdOf(projects()[0]) === 'sp_uni');
assert.match((await m.runTool('set_deadline', { project: 'daily', date: '2027-01-01' })).result, /error/);
await m.runTool('open_project', { name: 'بحث الفيزياء' });
assert.doesNotMatch((await m.runTool('set_deadline', { project: 'بحث الفيزياء', date: '2027-01-01' })).result, /error/);

// مال وملاحظات
assert.ok(m.saidNumber(50000, 'صرفت ٥٠ ألف') && m.saidNumber(1250, 'وصل 1,250') && m.saidNumber(100, 'مية') && !m.saidNumber(70, 'صرفت 50'));
assert.deepEqual(['اشتريت مايك', 'العميل دفعلي 50', 'مرحبا'].map(m.moneyWay), ['out', 'in', null]);
await m.runTool('log_money', { type: 'out', amount: 25000, title: 'مايك' });
assert.equal(m.useMoneyStore.getState().entries[0].amount, 25000);
assert.match((await m.runTool('log_money', { type: 'out', amount: 0, title: 'x' })).result, /error/);
await m.runTool('add_note', { text: 'رقم الحساب' });
assert.equal(m.useNotesStore.getState().notes.length, 1);

// أسبوع واحد لكل مساحة
const w = m.weekOf(m.homeSpace(), new Date(2026, 11, 22));
assert.equal(new Date(w.deadline ?? projects().find((p) => p.id === w.id).deadline).getDate(), 25);
assert.equal(m.weekOf(m.homeSpace(), new Date(2026, 11, 25)).id, w.id);
assert.notEqual(m.weekOf(m.homeSpace(), new Date(2026, 11, 26)).id, w.id);

// تبدأ جديدة كل يوم، ويمكن إرجاع الأمس، والمشاريع لا تُمس
m.useSpaceStore.getState().patch('sp_uni', { daily: true, day: '2026-12-21' });
const list = projects().find((p) => p.list);
m.useTaskStore.getState().addTasks([{ projectId: w.id, title: 'باقية', stage: 'general', estimatedSessions: 1 }]);
m.refreshDaily('2026-12-22');
assert.equal(tasks().filter((t) => t.projectId === list.id).length, 0);
assert.equal(tasks().length, 1);
assert.equal(m.restoreYesterday('sp_uni'), 1);
assert.equal(tasks().filter((t) => t.projectId === list.id).length, 1);

// أجزاء الورقة تغطي الصفحة كلها
for (const [W, H] of [[900, 1000], [2000, 2600], [1200, 3001]]) {
  const r = m.tileRects(W, H) as Array<{ x: number; y: number; w: number; h: number }>;
  assert.equal(Math.max(...r.map((t) => t.y + t.h)), H);
  assert.equal(Math.max(...r.map((t) => t.x + t.w)), W);
  assert.equal(Math.min(...r.map((t) => t.x)), 0);
}

// جائزة تُحفظ لوقت لاحق
const rs = m.useRewardStore;
rs.getState().saveReward({ ...m.createReward({ id: 'r1', title: 'لعب', kind: 'game', minutes: 60, goal: { type: 'sessions', count: 1 } }), unlockedAt: Date.now() });
rs.getState().bank('r1');
assert.equal(rs.getState().rewards.find((r: any) => r.id === 'r1').banked, 1);
console.log('spaces ok');

// رقم الحساب لا ينقلب بعد كلمة عربية، والنص حوله لا يتغير
const { keepNumbers } = await load(`export { keepNumbers } from '@/lib/i18n';`);
assert.equal(keepNumbers('الحساب 000-111'), 'الحساب \u2066000-111\u2069');
assert.equal(keepNumbers('هاتف +964 770 123'), 'هاتف \u2066+964 770 123\u2069');
assert.equal(keepNumbers('غرفة 5'), 'غرفة 5');

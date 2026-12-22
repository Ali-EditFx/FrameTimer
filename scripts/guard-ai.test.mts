import assert from 'node:assert/strict';
import { load } from './_load.mjs';
const { parseCommand, parseClock, parseMinutes, claimsAction, honest, refusedBy } = await load("export * from '@/lib/localCommands'; export * from '@/lib/aiGuard';");
const now = new Date(2026, 11, 20, 18, 0).getTime();

for (const t of ['تمام، عدّلت خطتك اليومية', 'أعتذر منك، نقلتها إلى المهام', 'تم إضافة اللعبة', 'سأضيفها إلى المهام الآن', 'لقد قمت بتعديل الخطة', 'أصبح الآن لديك مهام في قائمة المهام', 'أصبح جدولك اليوم: رياضة', 'سأقوم بإضافتها', 'I have updated your plan', 'Done!', '[done: x]']) assert.ok(claimsAction(t), t);
for (const t of ['ما سجلت أي وجبة اليوم', 'المهام التي أضفتها ثلاث', 'هل تريد أن أضيفها؟', 'الفرق أن الأول يقص اللقطة', 'أهلاً بك يا سامر', 'أصبحت الفكرة أوضح', 'لديك اليوم ثلاث مهام']) assert.ok(!claimsAction(t), t);
assert.ok(!claimsAction(honest('تمام، عدّلت خطتك. حظاً موفقاً!').split('\n\n')[0]));
assert.ok(honest('تمام، عدّلت خطتك. حظاً موفقاً!').includes('حظاً موفقاً'));

const both = (t: string) => { const r = refusedBy(t); return `${+r.plan}${+r.tasks}`; };
assert.equal(both('خلي اياها بالمهام، ما اريدها بالخطة اليومية'), '10');
assert.equal(both('ما اريد اسوي شي بالخطة، بس اعدل على المهام'), '10');
assert.equal(both('add it to tasks, not in the plan'), '10');
assert.equal(both('لا تضيفها للمهام، خليها بالخطة'), '01');
assert.equal(both('ليش ما سويت الخطة؟'), '00');
assert.equal(both('رتبلي خطة اليوم'), '00');

const T = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
assert.equal(parseClock(T('الساعة 9 بالليل'), 'next', now), '21:00');
assert.equal(parseClock(T('سبعة ونص الصبح'), 'next', now), '07:30');
assert.equal(parseClock('12 بالليل', 'next', now), '00:00');
assert.equal(parseClock('8', 'next', now), '20:00');
assert.equal(parseMinutes(T('ساعة ونص')), 90);
assert.equal(parseMinutes('ساعتين'), 120);
assert.equal(parseMinutes(T('نص ساعة')), 30);
assert.equal(parseMinutes(T('الساعة 9')), null);

const cmd = (text: string, name: string, args: object) => { const c = parseCommand(text, now) as any; assert.equal(c?.name, name, `${text} → ${JSON.stringify(c)}`); for (const [key, v] of Object.entries(args)) assert.deepEqual(c.args[key], v, `${text} → ${JSON.stringify(c)}`); };
cmd('راح العب جراند ثيفت اوتو 6 ساعتين', 'going_out', { minutes: 120, kind: 'fun', title: 'العب جراند ثيفت اوتو 6' });
cmd('حلعب FIFA 26 اليوم بالليل الساعة 9', 'plan_edit', { action: 'add', at: '21:00', kind: 'fun' });
cmd('لا خلي اياها بالمهام، ما اريدها بالخطة اليومية', 'plan_edit', { action: 'to_tasks', title: '' });
cmd('ما اريد اسوي شي بالخطة، بس ضيف شراء مايك جديد للمهام', 'add_tasks', { tasks: [{ title: 'شراء مايك جديد', sessions: 1 }] });
cmd('شيل الرياضة من الخطة', 'plan_edit', { action: 'remove' });
cmd('خلي الرياضة الساعة 11 بالليل', 'plan_edit', { action: 'move', at: '23:00' });
cmd('اريد اكعد الساعة 7 الصبح وانام 11 بالليل', 'set_profile', { wake: '07:00', sleep: '23:00' });
cmd('had 3 glasses of water', 'log_health', { kind: 'water', glasses: 3 });
cmd('add buy milk to my tasks, not the plan', 'add_tasks', { tasks: [{ title: 'buy milk', sessions: 1 }] });
cmd('خلصت قص المشاهد', 'task_action', { action: 'done' });
cmd('شربت كلاصين مي', 'log_health', { glasses: 2 });
cmd('لا رجّع آخر شي سويته', 'undo_last', {});
cmd('وزني 82 وطولي 178 وعمري 24', 'set_profile', { weight: 82, height: 178, age: 24 });
assert.equal(parseCommand('ليش ما سويت الخطة؟', now), null);
cmd('ضيفلي على مشروع إعلان العطور: مكساج صوت جلستين وتصدير', 'add_tasks', { tasks: [{ title: 'مكساج صوت', sessions: 2 }, { title: 'تصدير', sessions: 1 }] });
cmd('أضف اجتماع إلى الخطة الساعة 5 مساءً', 'plan_edit', { action: 'add', at: '17:00', title: 'اجتماع' });
cmd('احذف مهمة التلوين من فضلك', 'task_action', { action: 'delete' });
cmd('I finished color grading', 'task_action', { action: 'done' });
cmd('عندي اجتماع ويا الزبون الساعة 6 المسا، حطه بجدولي', 'plan_edit', { action: 'add', at: '18:00' });
cmd('أنا بصحى الساعة تمانية الصبح وبنام واحدة بالليل', 'set_profile', { wake: '08:00', sleep: '01:00' });
cmd('فرّغ خطة اليوم كلها', 'plan_edit', { action: 'clear' });
cmd('مو بالخطة! أريدها مهمة عادية: مراجعة السكربت', 'add_tasks', { tasks: [{ title: 'مراجعه السكربت', sessions: 1 }] });
cmd('نسيت أكلك، التلوين كملته', 'task_action', { action: 'done', title: 'تلوين' });
cmd('عوف الخطة مثل ما هي وسوّيلي مهمة اسمها تسجيل الفويس أوفر', 'add_tasks', {});
cmd('من فضلك انقل قص المشاهد إلى الساعة العاشرة ليلاً', 'plan_edit', { action: 'move', at: '22:00', title: 'قص المشاهد' });
assert.equal(both('عوف الخطة مثل ما هي'), '10');
// كلام عادي لا يصير أمراً
for (const t of ['حبيبي شلونك', 'حالتي تعبانة', 'راح أموت من التعب', 'راح العب باجر ويا صديقي', 'راح يخلص المشروع لو لا؟', 'ليش ما سويت الخطة؟', 'هل أضفت المهمة؟', 'شنو تنصحني اضيف للخطة؟']) assert.notEqual((parseCommand(t, now) as any)?.kind, 'tool', t);
console.log('guard-ai ok');

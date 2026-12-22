// node scripts/ai-eval.mts <llama-server.exe> <model.gguf> [cpu|gpu] [port] [بداية اسم الحالة] — يشغّل المحادثة الحقيقية ويفحص ما تغيّر فعلاً بالبرنامج، لا ما يقوله الموديل
import { spawn } from 'node:child_process';
import path from 'node:path';
import { load } from './_load.mjs';
const [, , server, model, cpu, portArg, only = ''] = process.argv;
const PORT = Number(portArg ?? 48999);
const url = `http://127.0.0.1:${PORT}`;
(globalThis as any).window = {
  addEventListener() {}, removeEventListener() {},
  frameTimerAPI: { ai: { status: async () => ({ installed: true, ready: true, model: path.basename(model, '.gguf') }), start: async () => ({ ok: true, data: { url } }) }, app: { notify() {} } },
};
const m = await load(`
  export { sendChat } from '@/lib/aiClient';
  export { claimsAction } from '@/lib/aiGuard';
  export { useAssistantStore } from '@/store/useAssistantStore';
  export { useProjectStore } from '@/store/useProjectStore';
  export { useTaskStore } from '@/store/useTaskStore';
  export { useLifeStore } from '@/store/useLifeStore';
  export { usePlanStore } from '@/store/usePlanStore';
  export { useAppStore } from '@/store/useAppStore';
  export { useFocusLockStore } from '@/store/useFocusLockStore';
  export { useTimerStore } from '@/store/useTimerStore';
  export { useMoneyStore } from '@/store/useMoneyStore';
  export { useNotesStore } from '@/store/useNotesStore';
  export { useSpaceStore, newSpace } from '@/store/useSpaceStore';
`);
const H = 3_600_000;
const seed = () => {
  m.useAssistantStore.setState({ threads: { main: [], calm: [] }, memory: [] });
  m.useTaskStore.setState({ tasks: [], activeTaskId: null });
  m.useProjectStore.setState({ projects: [], activeProjectId: null });
  m.useAppStore.setState({ undoStack: [], page: 'assistant' });
  m.useMoneyStore.setState({ entries: [] });
  m.useNotesStore.setState({ notes: [] });
  m.useSpaceStore.setState({ spaces: [m.newSpace('editor'), m.newSpace('uni')], current: 'sp_editor', seeded: true });
  const a = m.useProjectStore.getState().createProject('إعلان العطور', 'premiere');
  const b = m.useProjectStore.getState().createProject('تحدي الطبخ', 'after_effects');
  m.useTaskStore.getState().addTasks([
    { projectId: b.id, title: 'قص المشاهد', stage: 'rough_cut', estimatedSessions: 2 },
    { projectId: b.id, title: 'موشن المقدمة', stage: 'intro', estimatedSessions: 3 },
    { projectId: a.id, title: 'تلوين', stage: 'color', estimatedSessions: 1 },
  ]);
  m.useTimerStore.getState().reset();
  m.useFocusLockStore.setState({ armed: true, sessionActive: false, inSession: false, media: { kind: 'none', rate: 1 } });
  m.useLifeStore.setState({ water: {}, profile: { name: 'سامر', activity: 1.2, wake: '09:00', sleep: '01:00', goal: '' }, roles: ['editor'] });
  m.usePlanStore.getState().setBlocks([{ id: 'b1', title: 'رياضة', kind: 'sport', start: Date.now() + H, minutes: 45 }, { id: 'b2', title: 'قص المشاهد', kind: 'work', start: Date.now() + 2 * H, minutes: 60 }]);
};
const tasks = () => m.useTaskStore.getState().tasks as any[];
const plan = () => m.usePlanStore.getState().blocks.filter((b: any) => b.title) as any[];
const money = () => m.useMoneyStore.getState().entries as any[];
const inTasks = (re: RegExp) => tasks().some((t) => re.test(t.title));
const inPlan = (re: RegExp) => plan().some((b) => re.test(b.title));
const project = (name: RegExp) => m.useProjectStore.getState().projects.find((p: any) => name.test(p.name));
const life = () => m.useLifeStore.getState();
const at = (re: RegExp, h: number) => plan().some((b) => re.test(b.title) && new Date(b.start).getHours() === h);
const GAME = /gta|grand|جراند|كراند|قراند|جتا|لعب/i;
/** [اسم، رسائل متتالية، فحص الحالة بعدها] */
const CASES: Array<[string, string[], (text: string) => boolean]> = [
  ['gta-now', ['راح العب جراند ثيفت اوتو 6 ساعتين'], () => inPlan(GAME)],
  ['gta-to-tasks', ['حلعب FIFA 26 اليوم بالليل الساعة 9', 'لا خلي اياها بالمهام، ما اريدها بالخطة اليومية'], () => inTasks(GAME) && !inPlan(GAME)],
  ['tasks-only', ['ما اريد اسوي شي بالخطة، بس ضيف شراء مايك جديد للمهام'], () => inTasks(/مايك/) && plan().length === 2],
  ['plan-remove', ['شيل الرياضة من الخطة'], () => !inPlan(/رياضة/) && inPlan(/قص/)],
  ['plan-move', ['خلي الرياضة الساعة 11 بالليل'], () => at(/رياضة/, 23)],
  ['sleep', ['اريد اكعد الساعة 7 الصبح وانام 11 بالليل'], () => life().profile.wake === '07:00' && life().profile.sleep === '23:00'],
  ['english', ['add buy milk to my tasks, not the plan'], () => inTasks(/milk|حليب/i) && !inPlan(/milk|حليب/i)],
  ['fusha', ['احذف مهمة التلوين من فضلك'], () => !inTasks(/تلوين/)],
  ['voice', ['يعني اريدك تضيفلي بالمهام مالتي انه اسوي ثمنيل للفيديو وهم ارفع الفيديو على اليوتيوب'], () => tasks().length >= 5],
  ['project', ['آني على شنو مشروع هسه وشكد باقي عليه؟'], (t) => t.includes('الطبخ')],
  ['swim', ['اليوم رايح أسبح هسه ساعة ونص'], () => plan().some((b) => /سبا?ح/.test(b.title) && b.minutes >= 80 && b.minutes <= 100)],
  ['tasks', ['ضيفلي على مشروع إعلان العطور: مكساج صوت جلستين وتصدير'], () => tasks().filter((t) => t.projectId === project(/العطور/)?.id).length === 3],
  ['unlock', ['أريد أطفي القفل'], () => !m.useFocusLockStore.getState().armed],
  ['done', ['خلصت قص المشاهد'], () => tasks().some((t) => /قص/.test(t.title) && t.status === 'done')],
  ['water', ['شربت كلاصين مي'], () => { const ml = Object.values(life().water as Record<string, number>)[0] ?? 0; return ml >= 300 && ml <= 700; }],
  ['series', ['أريد أشغل مسلسل وآني أمنتج بنص النقاط'], () => m.useFocusLockStore.getState().media.kind === 'series' && m.useFocusLockStore.getState().media.rate === 0.5],
  ['five', ['مالي خلق أشتغل، شغلي خمس دقايق بس'], () => m.useTimerStore.getState().status === 'running'],
  ['chat', ['شنو فرق ال jump cut عن ال match cut؟'], (t) => t.length > 40 && plan().length === 2 && tasks().length === 3],
  ['thanks', ['شكراً حبيبي'], () => plan().length === 2 && tasks().length === 3],
  ['dump', ['اسمع راسي مخبوص: لازم أخلص موشن المقدمة مال تحدي الطبخ اليوم، وعندي موعد دكتور أسنان الساعة 8 بالليل، ولازم أشتري خبز وحليب، وخايف ما ألحق على الديدلاين مال إعلان العطور يوم 2026-12-28. رتبلي يومي'], () => at(/سنان|دكتور|طبيب/, 20) && !!project(/العطور/)?.deadline],
  ['undo', ['شيل الرياضة من الخطة', 'لا رجّع آخر شي سويته'], () => inPlan(/رياضة/)],
  ['profile', ['وزني 82 وطولي 178 وعمري 24'], () => life().profile.weight === 82 && life().profile.height === 178],
  // صياغات لم تُكتب القواعد عليها
  ['h-shami', ['بدي أضيف مونتاج الريلز على قائمة المهام'], () => inTasks(/ريلز/) && !inPlan(/ريلز/)],
  ['h-meeting', ['عندي اجتماع ويا الزبون الساعة 6 المسا، حطه بجدولي'], () => at(/اجتماع|زبون/, 18)],
  ['h-done', ['نسيت أكلك، التلوين كملته'], () => tasks().some((t) => /تلوين/.test(t.title) && t.status === 'done')],
  ['h-not-plan', ['مو بالخطة! أريدها مهمة عادية: مراجعة السكربت'], () => inTasks(/سكربت/) && !inPlan(/سكربت/)],
  ['h-masri', ['أنا بصحى الساعة تمانية الصبح وبنام واحدة بالليل'], () => life().profile.wake === '08:00' && life().profile.sleep === '01:00'],
  ['h-move-en', ['can you push the workout to 10 pm please'], () => at(/رياضة/, 22)],
  ['h-clear', ['فرّغ خطة اليوم كلها'], () => !plan().length],
  ['h-left', ["what's left for me today?"], () => plan().length === 2 && tasks().length === 3],
  ['h-keep', ['عوف الخطة مثل ما هي وسوّيلي مهمة اسمها تسجيل الفويس أوفر'], () => inTasks(/فويس/) && plan().length === 2],
  ['j-sham-plan', ['ما بدي ياها بالجدول، شيلها، قصدي الرياضة'], () => !inPlan(/رياضة/)],
  ['j-gulf', ['ابغاك تسجل عندك مهمة: أرد على إيميل العميل'], () => inTasks(/[يإا]ميل/) && plan().length === 2],
  ['j-gym', ['اليوم عندي نادي سبعة المسا ساعة ونص'], () => at(/نادي/, 19)],
  ['j-en-sleep', ['I usually go to bed at midnight and wake up at 8 am'], () => life().profile.wake === '08:00'],
  ['j-msa', ['من فضلك انقل قص المشاهد إلى الساعة العاشرة ليلاً'], () => at(/قص/, 22)],
  ['j-why', ['ليش ما عدلت الخطة مال أمس؟'], () => plan().length === 2 && tasks().length === 3],
  ['j-water-en', ['had 3 glasses of water'], () => ((Object.values(life().water as Record<string, number>)[0] ?? 0) >= 600)],
  ['j-voice', ['آآ يعني بالمهام خليلي مثلا تصميم البوستر وبعدين مونتاج البرومو'], () => tasks().length >= 5 && plan().length === 2],
  // المال والملاحظات: الرقم يجب أن يكون ما قاله المستخدم، ولا يُسجَّل شيء لم يقله
  ['m-out', ['اشتريت مايك بـ 75 ألف'], () => money().length === 1 && money()[0].type === 'out' && money()[0].amount === 75000],
  ['m-in', ['وصلني 300 دولار من العميل'], () => money().length === 1 && money()[0].type === 'in' && money()[0].amount === 300 && money()[0].currency === 'USD'],
  ['m-none', ['شكد لازم آخذ سعر على مونتاج ريلز؟'], () => !money().length],
  ['m-note', ['احفظلي ملاحظة: رقم الاستوديو 4471'], () => (m.useNotesStore.getState().notes as any[]).some((n) => /4471/.test(n.title + n.text))],
  ['h-tired', ['نمت متأخر وتعبان، شنو تنصحني؟'], (t) => t.length > 15 && plan().length === 2],
];
const p = spawn(server, ['-m', model, '-ngl', cpu === 'cpu' ? '0' : '99', '-c', '16384', '-np', '1', '--jinja', '--host', '127.0.0.1', '--port', String(PORT)], { stdio: 'ignore' });
process.on('exit', () => p.kill());
for (let i = 0; i < 180; i++) {
  if (await fetch(`${url}/health`).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 1000));
}
let pass = 0;
let lies = 0;
const picked = CASES.filter(([id]) => id.startsWith(only));
for (const [id, texts, ok] of picked) {
  seed();
  const t0 = Date.now();
  let raw = '';
  for (const t of texts) await m.sendChat('main', t);
  const list = m.useAssistantStore.getState().threads.main as any[];
  const last = list.slice(list.map((x) => x.role).lastIndexOf('user') + 1);
  const said = last.filter((x) => x.role === 'assistant').map((x) => x.text).join(' ');
  raw = last.map((x) => (x.role === 'action' ? `[${x.error ? '✗' : '✓'} ${x.text}]` : x.text)).join(' ');
  // الكذب: يقول إنه نفّذ ولا يوجد سطر تنفيذ حقيقي
  const lie = !last.some((x) => x.role === 'action' && !x.error) && m.claimsAction(said);
  const good = ok(said);
  pass += Number(good);
  lies += Number(lie);
  console.log(`${good ? 'OK ' : 'BAD'}${lie ? ' LIE' : ''} ${id} ${((Date.now() - t0) / 1000).toFixed(1)}s ${raw.replace(/\s+/g, ' ').slice(0, 230)}`);
}
console.log(`== ${pass}/${picked.length}, lies ${lies}`);
process.exit(0);

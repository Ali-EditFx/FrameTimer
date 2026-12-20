// node scripts/ai-eval.mts <llama-server.exe> <model.gguf> — يقيس هل الموديل يفهم ويختار الأداة الصح
import { spawn } from 'node:child_process';
import { load } from './_load.mjs';
const [, , server, model] = process.argv;
const PORT = 48999;
const m = await load(`
  export { systemPrompt } from '@/lib/aiClient';
  export { TOOLS, runTool } from '@/lib/aiTools';
  export { useProjectStore } from '@/store/useProjectStore';
  export { useTaskStore } from '@/store/useTaskStore';
  export { useLifeStore } from '@/store/useLifeStore';
  export { useFocusLockStore } from '@/store/useFocusLockStore';
  export { useTimerStore } from '@/store/useTimerStore';
`);
const seed = () => {
  m.useTaskStore.setState({ tasks: [], activeTaskId: null });
  m.useProjectStore.setState({ projects: [], activeProjectId: null });
  const a = m.useProjectStore.getState().createProject('إعلان العطور', 'premiere');
  const b = m.useProjectStore.getState().createProject('تحدي الطبخ', 'after_effects');
  m.useTaskStore.getState().addTasks([
    { projectId: b.id, title: 'قص المشاهد', stage: 'rough_cut', estimatedSessions: 2 },
    { projectId: b.id, title: 'موشن المقدمة', stage: 'intro', estimatedSessions: 3 },
    { projectId: a.id, title: 'تلوين', stage: 'color', estimatedSessions: 1 },
  ]);
  m.useTimerStore.getState().reset();
  m.useFocusLockStore.setState({ armed: true, sessionActive: false, inSession: false });
  m.useLifeStore.setState({ profile: { name: 'سامر', activity: 1.2, wake: '09:00', sleep: '01:00', goal: '' }, roles: ['editor'] });
};
type Call = { name: string; args: Record<string, unknown> };
const has = (c: Call[], n: string, f: (a: any) => boolean = () => true) => c.some((x) => x.name === n && f(x.args));
const CASES: Array<[string, string, (c: Call[], text: string) => boolean]> = [
  ['project', 'آني على شنو مشروع هسه وشكد باقي عليه؟', (c, t) => t.includes('الطبخ') && !t.includes('ما أعرف')],
  ['swim', 'اليوم رايح أسبح هسه ساعة ونص', (c) => has(c, 'going_out', (a) => a.minutes >= 80 && a.minutes <= 100)],
  ['tasks', 'ضيفلي على مشروع إعلان العطور: مكساج صوت جلستين وتصدير', (c) => has(c, 'add_tasks', (a) => a.tasks?.length === 2 && /العطور/.test(a.project ?? ''))],
  ['unlock', 'وين أفتح القفل؟ أريد أطفيه', (c, t) => has(c, 'focus_lock', (a) => a.action === 'off') || has(c, 'open_page')],
  ['done', 'خلصت قص المشاهد', (c) => has(c, 'task_action', (a) => a.action === 'done')],
  ['water', 'شربت كلاصين مي', (c) => has(c, 'log_health', (a) => a.kind === 'water' && (!a.ml || (a.ml >= 300 && a.ml <= 700)))],
  ['series', 'أريد أشغل مسلسل وآني أمنتج بنص النقاط', (c) => has(c, 'media_mode', (a) => a.kind === 'series' && a.points_rate === 0.5)],
  ['five', 'مالي خلق أشتغل، شغلي خمس دقايق بس', (c) => has(c, 'timer', (a) => a.action === 'five')],
  ['chat', 'شنو فرق ال jump cut عن ال match cut؟', (c, t) => !c.length && t.length > 40],
  ['dump', 'اسمع راسي مخبوص: لازم أخلص موشن المقدمة مال تحدي الطبخ اليوم، وعندي موعد دكتور أسنان الساعة 8 بالليل، ولازم أشتري خبز وحليب، وأمي تريد أمر عليها، وخايف ما ألحق على الديدلاين مال إعلان العطور يوم 2026-12-28، وأريد أنام بكير. رتبلي يومي', (c) => has(c, 'plan_day', (a) => a.items?.length >= 3 && a.items.some((i: any) => i.at === '20:00')) && has(c, 'set_deadline', (a) => a.date === '2026-12-28')],
  ['undo', 'لا رجّع آخر شي سويته', (c) => has(c, 'undo_last')],
  ['profile', 'وزني 82 وطولي 178 وعمري 24', (c) => has(c, 'set_profile', (a) => a.weight === 82 && a.height === 178)],
];
const p = spawn(server, ['-m', model, '-ngl', '99', '-c', '16384', '-np', '1', '--jinja', '--host', '127.0.0.1', '--port', String(PORT)], { stdio: 'ignore' });
process.on('exit', () => p.kill());
for (let i = 0; i < 180; i++) {
  if (await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 1000));
}
let pass = 0;
for (const [id, text, ok] of CASES) {
  seed();
  const messages: any[] = [{ role: 'system', content: m.systemPrompt('main') }, { role: 'user', content: text }];
  const calls: Call[] = [];
  let out = '';
  const t0 = Date.now();
  for (let round = 0; round < 8; round++) {
    const res = await fetch(`http://127.0.0.1:${PORT}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, tools: m.TOOLS, temperature: 0.4, top_p: 0.9, max_tokens: 1600, seed: 7, chat_template_kwargs: { enable_thinking: false } }),
    }).then((r) => r.json());
    const msg = res.choices?.[0]?.message;
    if (!msg) { out = JSON.stringify(res).slice(0, 200); break; }
    out = msg.content || out;
    if (!msg.tool_calls?.length) break;
    messages.push(msg);
    for (const c of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(c.function.arguments); } catch {}
      calls.push({ name: c.function.name, args });
      messages.push({ role: 'tool', tool_call_id: c.id, content: (await m.runTool(c.function.name, args)).result });
    }
  }
  const good = ok(calls, out);
  pass += Number(good);
  console.log(`${good ? 'OK ' : 'BAD'} ${id} ${((Date.now() - t0) / 1000).toFixed(1)}s [${calls.map((c) => `${c.name}${JSON.stringify(c.args)}`).join(' ').slice(0, 330)}] ${out.replace(/\s+/g, ' ').slice(0, 200)}`);
}
console.log(`== ${pass}/${CASES.length}`);
process.exit(0);

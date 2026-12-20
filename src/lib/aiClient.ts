/**
 * محادثة مع الموديل المحلي (llama-server، واجهة OpenAI) + أدوات تنفّذ داخل البرنامج.
 * كل أداة تغيّر شي تطلع وياها رسالة «سويت…» وإشعار بزر تراجع.
 */
import { ft } from '@/lib/bridge';
import { APP_GUIDE, appContext, FOLDER_TOOLS, openWork, remainingText, replyLanguage, runTool, TOOLS, type ToolOutcome } from '@/lib/aiTools';
import { lang, nSessions, tr } from '@/lib/i18n';
import { parseCommand, type Feeling, type LocalCommand } from '@/lib/localCommands';
import { newMsgId, useAssistantStore, type ChatMsg, type Thread } from '@/store/useAssistantStore';

const MAX_ROUNDS = 8;
const HISTORY = 24;

type Json = Record<string, unknown>;
interface ToolCall {
  id: string;
  function: { name: string; arguments: string };
}
type ApiMsg =
  | { role: 'system' | 'user' | 'assistant'; content: string | Json[]; tool_calls?: Json[] }
  | { role: 'tool'; tool_call_id: string; content: string };

/** رد يدّعي إنه غيّر شي بالبرنامج (حفظ، سجّل، ضاف…) */
export const claimsAction = (text: string): boolean => /(^|[\s«"])(تم|سجلت|سجّلت|حفظت|ضفت|أضفت|ضفتلك|شغلت|شغّلت|طفيت|بدلت|غيرت|غيّرت|حدثت|حدّثت|رتبت|خليت)(?=[\s،.!:]|$)|\b(I (have )?(saved|added|logged|updated|started|set|changed)|done)\b/i.test(text);

export function systemPrompt(thread: Thread): string {
  const { folders } = useAssistantStore.getState();
  return [
    'You are the assistant inside FrameTimer, a focus and life planner. You run offline on the user\'s PC and you can control the whole app with tools.',
    `Reply in ${replyLanguage()}. Be short: 1-4 sentences, no long lists unless asked. Be honest: use only facts from the state below; if you do not know, say so.`,
    `HOW TO ACT:
1. When the user asks for something or tells you something that changes their day, call the matching tool first, then answer in one or two sentences about what changed. Never claim you did something without calling its tool.
2. Questions about their projects, tasks, time, points, plan or prayers: answer directly from STATE.
3. Leaving or starting a non-work activity now → going_out with a sensible number of minutes.
4. Long brain dump (many mixed thoughts): pick out the real things to do; add_tasks for editing work in its project, add_tasks with project "daily" for errands, then plan_day with a realistic order for today only (every appointment with its exact time in "at", 24-hour: 8 in the evening = 20:00; hardest work when fresh; leave free time). Put only things the user said or that are in STATE. Worries and feelings are not tasks: mention them kindly in one sentence. Finish with the first small step.
5. Water: multiply glasses by the cup size in STATE. Times and dates: compute them from NOW.
6. Never invent tasks, dates or numbers the user did not say. If a needed detail is missing, choose a sensible default and say it.`,
    thread === 'calm'
      ? 'CALM MODE: the user feels stressed. Name the feeling kindly in one sentence, reassure honestly with the real numbers, remind them that delaying is human, and end with ONE tiny step (5-minute start, writing worries for 2 minutes, or 1 minute of slow breathing). You are not a doctor. If they mention self-harm or not wanting to live, urge them gently and clearly to contact someone they trust or local emergency services now.'
      : '',
    APP_GUIDE,
    folders.length ? `Folders you may read: ${folders.join(' | ')}` : '',
    `STATE:\n${appContext()}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/* ---------------------------------------------------------------- الإرسال */

const toApi = (m: ChatMsg, withImages: boolean): ApiMsg | null => {
  if (m.role === 'action') return { role: 'assistant', content: `[done: ${m.text}]` };
  if (m.error || !m.text.trim()) return null;
  if (m.role === 'user' && withImages && m.images?.length)
    return { role: 'user', content: [{ type: 'text', text: m.text }, ...m.images.map((url) => ({ type: 'image_url', image_url: { url } }))] };
  return { role: m.role, content: m.text };
};

/** يقرا رد SSE ويجمع النص واستدعاءات الأدوات */
async function stream(url: string, messages: ApiMsg[], onText: (t: string) => void, signal: AbortSignal) {
  const tools = useAssistantStore.getState().folders.length ? [...TOOLS, ...FOLDER_TOOLS] : TOOLS;
  const res = await fetch(`${url}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, stream: true, tools, temperature: 0.4, top_p: 0.9, max_tokens: 1600, chat_template_kwargs: { enable_thinking: false } }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let text = '';
  const calls: ToolCall[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      const delta = JSON.parse(data).choices?.[0]?.delta ?? {};
      if (delta.content) {
        text += delta.content;
        onText(text);
      }
      for (const tc of delta.tool_calls ?? []) {
        const c = (calls[tc.index ?? 0] ??= { id: tc.id ?? `call_${tc.index ?? 0}`, function: { name: '', arguments: '' } });
        if (tc.id) c.id = tc.id;
        if (tc.function?.name) c.function.name += tc.function.name;
        if (tc.function?.arguments) c.function.arguments += tc.function.arguments;
      }
    }
  }
  return { text, calls: calls.filter(Boolean) };
}

/* ---------------------------------------------------------------- أوامر بدون موديل */

const URGENT_REPLY = () =>
  tr('كلامك مهم وآني وياك. هذا أكبر من برنامج: اتصل هسه بواحد تثق بيه وخليه يبقى يمك، وإذا حاس بخطر على نفسك اتصل بالطوارئ ببلدك فوراً. ما لازم تشيلها وحدك.');

const FEELING_REPLY: Record<Feeling, () => string> = {
  tired: () => tr('طبيعي، مو كل يوم بيه خلق. لا تفكر بالشغل كله: ابدأ 5 دقائق بس، وإذا ما عجبك وقف. كلي «ابدأ خمس دقايق» وأشغلها إلك.'),
  worried: () => tr('مفهوم إنك متضايق، وهذا ما يعني إنك فاشل. خذ شهيقين وزفير طويل، وبعدها نشوف الأرقام سوا: الخوف يكبّر الشغل.'),
  sleep: () => tr('اطفي الشاشة شوية واكتب كلشي ببالك بـ«احجي كلشي» حتى يطلع من راسك. إذا ما نمت خلال 20 دقيقة، قوم سوي شي هادي بضوء خفيف وارجع من تنعس.'),
  eyes: () => tr('وقف شوية: باوع لشي بعيد 20 ثانية، اشرب مي، وحرّك رقبتك وأكتافك. إذا الوجع قوي أو يتكرر كل يوم، راجع طبيب.'),
  person: () => tr('احجي وياه بهدوء: جملة اعتذار وحدة واضحة بدون تبرير، واسأله شنو يريحه، وخليه يكمل كلامه. تكدر تكتب ملاحظاتك عنه بـ«الأشخاص» بصفحة الهدوء.'),
};

/** ينفذ أمر واضح ويرجع الجواب */
async function runCommand(thread: Thread, c: LocalCommand): Promise<string> {
  const tool = async (name: string, args: Json, ok: string) => {
    const out = await runTool(name, args);
    if (out.action) useAssistantStore.getState().push(thread, { id: newMsgId(), role: 'action', text: out.action });
    return out.action ? ok : out.result === 'timer is already running' ? tr('المؤقت شغّال أصلاً.') : tr('ما صارت. افتح مشروع أول، أو سويها من صفحة المهام.');
  };
  switch (c.kind) {
    case 'urgent':
      return URGENT_REPLY();
    case 'add':
      return tool('add_tasks', { tasks: c.tasks }, tr('تمام، انضافت: {0}.', c.tasks.map((t) => `${t.title} (${nSessions(t.sessions)})`).join(lang === 'ar' ? '، ' : ', ')));
    case 'project':
      return tool('create_project', { name: c.name }, tr('جاهز. كلي المهام وأضيفها.'));
    case 'deadline':
      return tool('set_deadline', { date: c.date }, tr('انحط الديدلاين.'));
    case 'start':
      return tool('start_focus', { five_minutes: c.five }, c.five ? tr('يلا، 5 دقائق بدون ضغط.') : tr('يلا، بالتوفيق.'));
    case 'remember':
      return tool('remember', { note: c.note }, tr('حفظتها.'));
    case 'remaining':
      return remainingText();
    case 'first': {
      const first = openWork().tasks[0];
      return first ? tr('ابدأ بـ«{0}» لأنها أول القائمة. كلي «ابدأ جلسة» وأشغل المؤقت.', first.title) : remainingText();
    }
    case 'feeling':
      return c.feeling === 'worried' ? `${FEELING_REPLY.worried()}\n\n${remainingText()}` : FEELING_REPLY[c.feeling]();
  }
}

let controller: AbortController | null = null;
export const stopChat = () => controller?.abort();

export async function sendChat(thread: Thread, text: string, images: string[] = []): Promise<void> {
  const st = useAssistantStore.getState();
  if (st.busy || (!text.trim() && !images.length)) return;
  st.push(thread, { id: newMsgId(), role: 'user', text: text.trim() || tr('شوف هالصورة'), images });
  st.setBusy(thread);
  controller = new AbortController();
  const replyId = newMsgId();
  st.push(thread, { id: replyId, role: 'assistant', text: '' });

  try {
    const before = await ft?.ai.status();
    const noModel = !before?.installed;
    const command = parseCommand(text);
    // كلام الخطر على النفس جوابه ثابت دائماً، والباقي حسب الموديل
    if (command && !images.length && (noModel || command.kind === 'urgent')) {
      const answer = await runCommand(thread, command);
      st.patch(thread, replyId, { text: answer });
      // الجواب تحت سطر «سويت…»
      useAssistantStore.setState((s) => {
        const list = s.threads[thread];
        return { threads: { ...s.threads, [thread]: [...list.filter((m) => m.id !== replyId), ...list.filter((m) => m.id === replyId)] } };
      });
      return;
    }
    if (noModel && ft) throw new Error(tr('اختار موديل ونزّله أول (فوك)، أو جرّب أمر مباشر مثل: ضيف مهمة، ابدأ جلسة، شكد باقي.'));
    const status = (await ft?.ai.start()) ?? { ok: false, error: tr('المساعد يشتغل بس داخل البرنامج على الويندوز') };
    if (!status.ok || !status.data?.url) throw new Error(status.error ?? tr('الموديل ما اشتغل'));
    const url = status.data.url;

    const history = useAssistantStore.getState().threads[thread].filter((m) => m.id !== replyId).slice(-HISTORY);
    const messages: ApiMsg[] = [{ role: 'system', content: systemPrompt(thread) }];
    history.forEach((m, i) => {
      const api = toApi(m, i === history.length - 1);
      if (api) messages.push(api);
    });

    let currentId = replyId;
    let usedTool = false;
    let nudged = false;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const { text: out, calls } = await stream(url, messages, (t) => useAssistantStore.getState().patch(thread, currentId, { text: t }), controller.signal);
      // الموديل يكول «سويت» بدون ما يستعمل أداة ⇒ نرجعه مرة وحدة يسويها صدك
      if (!calls.length && !usedTool && !nudged && claimsAction(out)) {
        nudged = true;
        messages.push({ role: 'assistant', content: out }, { role: 'user', content: '[system] You said you did it, but you called no tool, so nothing changed in the app. Call the right tool now, or say plainly that you cannot.' });
        useAssistantStore.getState().patch(thread, currentId, { text: '' });
        continue;
      }
      if (!calls.length) break;
      usedTool = true;
      messages.push({ role: 'assistant', content: out, tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: c.function })) });
      const images: string[] = [];
      for (const c of calls) {
        let args: Json = {};
        try {
          args = JSON.parse(c.function.arguments || '{}');
        } catch {
          /* معاملات مكسورة — الأداة ترجع خطأ */
        }
        const outcome = await runTool(c.function.name, args).catch((e: unknown) => ({ result: `error: ${e instanceof Error ? e.message : e}` }) as ToolOutcome);
        if (outcome.action) useAssistantStore.getState().push(thread, { id: newMsgId(), role: 'action', text: outcome.action });
        if (outcome.image) images.push(outcome.image);
        messages.push({ role: 'tool', tool_call_id: c.id, content: outcome.result.slice(0, 20_000) });
      }
      if (images.length) messages.push({ role: 'user', content: images.map((url) => ({ type: 'image_url', image_url: { url } })) });
      // الرد التالي بفقاعة جديدة تحت رسائل «سويت…»
      if (!out.trim()) useAssistantStore.getState().patch(thread, currentId, { text: '' });
      currentId = newMsgId();
      useAssistantStore.getState().push(thread, { id: currentId, role: 'assistant', text: '' });
    }
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError'))
      useAssistantStore.getState().push(thread, { id: newMsgId(), role: 'assistant', text: e instanceof Error ? e.message : String(e), error: true });
  } finally {
    // نشيل الفقاعات الفاضية
    const s = useAssistantStore.getState();
    useAssistantStore.setState({ threads: { ...s.threads, [thread]: s.threads[thread].filter((m) => m.role !== 'assistant' || m.text.trim()) } });
    s.setBusy(null);
    controller = null;
  }
}

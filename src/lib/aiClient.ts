/**
 * محادثة مع الموديل المحلي (llama-server، واجهة OpenAI) + أدوات تنفّذ داخل البرنامج.
 * كل أداة تغيّر شي تطلع وياها رسالة «سويت…» وإشعار بزر تراجع.
 */
import { AI_MODELS } from '@/data/aiModels';
import { ft } from '@/lib/bridge';
import { claimsAction, honest, refusedBy } from '@/lib/aiGuard';
import { allowedTools, APP_GUIDE, appContext, NO_ACTION, openWork, remainingText, replyLanguage, runTool, TOOL_LABEL, type ToolOutcome } from '@/lib/aiTools';
import { lang, nSessions, tr } from '@/lib/i18n';
import { parseCommand, type Feeling, type LocalCommand } from '@/lib/localCommands';
import { newMsgId, useAssistantStore, type ChatMsg, type Thread } from '@/store/useAssistantStore';

const MAX_ROUNDS = 8;
const HISTORY = 24;
const SMALL_GB = 2;
/** سؤال: الموديل الصغير يجيب فقط ولا يلمس شيئاً */
const ASKING = /[؟?]\s*$|^\s*(?:شنو|شكد|ليش|شلون|كيف|لماذا|ما هي|ما هو|كم|هل|متى|what|why|how|when|which|is |are |do )/i;

/** طلب نصيحة فقط: جواب بلا تعديل، مع أي نموذج */
const ADVICE = /(?:تنصح|نصيح|رأيك|رايك|advice|recommend|what do you think)[^.\n]*[؟?]?\s*$/i;

type Json = Record<string, unknown>;
interface ToolCall {
  id: string;
  function: { name: string; arguments: string };
}
type ApiMsg =
  | { role: 'system' | 'user' | 'assistant'; content: string | Json[]; tool_calls?: Json[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export { claimsAction };

export function systemPrompt(thread: Thread): string {
  const { folders } = useAssistantStore.getState();
  return [
    'You are the assistant inside FrameTimer, a focus and life planner. You run offline on the user\'s PC and you can control the whole app with tools.',
    `Reply in ${replyLanguage()}. Be short: 1-4 sentences, no long lists unless asked. Be honest: use only facts from the state below; if you do not know, say so.`,
    `HOW TO ACT:
1. When the user asks for something or tells you something that changes their day, call the matching tool first, then answer in one or two sentences about what changed. Never say something was added, changed or saved unless its tool returned success in this turn. If a tool returns an error, say plainly that it did not work and why.
2. Questions about their projects, tasks, time, points, plan or prayers: answer directly from STATE.
3. Leaving or starting a non-work activity now → going_out with a sensible number of minutes.
4. Long brain dump (many mixed thoughts): pick out the real things to do; add_tasks for editing work in its project, add_tasks with project "daily" for errands, then plan_day with a realistic order for today only (every appointment with its exact time in "at", 24-hour: 8 in the evening = 20:00; hardest work when fresh; leave free time). Put only things the user said or that are in STATE. Worries and feelings are not tasks: mention them kindly in one sentence. Finish with the first small step.
5. Water: multiply glasses by the cup size in STATE. Times and dates: compute them from NOW.
6. TASKS and PLAN are different places. "المهام / tasks" = the to-do list (add_tasks, task_action). "الخطة / plan / schedule" = today's timetable with times (plan_edit for one item, plan_day only to build a whole day). Use only the place the user named. If they name no place: something with a time, or that they will do today → plan_edit add; a thing to finish some day → add_tasks. "I don't want it in the plan, put it in tasks" → plan_edit to_tasks.
7. Users write any Arabic dialect, English, or a voice transcript with small mistakes: read for meaning. Iraqi: هسه=now, باجر=tomorrow, اكعد/اقعد=wake up, راح/حـ=will, سويلي=make for me, خلي=put, شيل=remove, اريد/ما اريد=want/don't want, شكد=how much, ماكو=there is no.
8. "I wake up at X and sleep at Y" → set_profile (wake, sleep), then plan_day if they also said what they will do.
9. Never invent tasks, dates or numbers the user did not say. If a needed detail is missing, choose a sensible default and say it.`,
    thread === 'calm'
      ? 'CALM MODE: the user feels stressed. Name the feeling kindly in one sentence, reassure honestly with the real numbers, remind them that delaying is human, and end with ONE tiny step (5-minute start, writing worries for 2 minutes, or 1 minute of slow breathing). You are not a doctor. If they mention self-harm or not wanting to live, urge them gently and clearly to contact someone they trust or local emergency services now.'
      : '',
    APP_GUIDE,
    folders.length ? `Folders you may read: ${folders.join(' | ')}` : '',
    `STATE:\n${appContext(thread)}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/* ---------------------------------------------------------------- الإرسال */

const toApi = (m: ChatMsg, withImages: boolean): ApiMsg | null => {
  // أسطر التنفيذ تذهب إلى STATE: لو رآها الموديل بكلامه لقلّدها بلا تنفيذ
  if (m.role === 'action') return null;
  if (m.error || !m.text.trim()) return null;
  if (m.role === 'user' && withImages && m.images?.length)
    return { role: 'user', content: [{ type: 'text', text: m.text }, ...m.images.map((url) => ({ type: 'image_url', image_url: { url } }))] };
  return { role: m.role, content: m.text };
};

/** يقرا رد SSE ويجمع النص واستدعاءات الأدوات */
async function stream(url: string, messages: ApiMsg[], tools: Json[], choice: 'auto' | 'none' | 'required', onText: (t: string) => void, signal: AbortSignal) {
  const { setWork } = useAssistantStore.getState();
  const res = await fetch(`${url}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, stream: true, ...(choice === 'none' ? {} : { tools, tool_choice: choice }), return_progress: true, temperature: 0.2, top_p: 0.9, max_tokens: 1600, chat_template_kwargs: { enable_thinking: false } }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let text = '';
  /** استدعاء أداة كُتب كنص لا يُعرض */
  const clean = (t: string) => t.replace(/<tool_call>[\s\S]*?(?:<\/tool_call>|$)/g, '').trim();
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
      const event = JSON.parse(data);
      const p = event.prompt_progress;
      if (p?.total) setWork({ label: tr('يقرأ طلبك وحالة برنامجك'), pct: Math.min(100, Math.round((p.processed / p.total) * 100)) });
      const delta = event.choices?.[0]?.delta ?? {};
      if (delta.content || delta.tool_calls) setWork({ label: delta.tool_calls ? tr('يجهّز التنفيذ') : tr('يكتب الرد'), pct: null });
      if (delta.content) {
        text += delta.content;
        onText(clean(text));
      }
      for (const tc of delta.tool_calls ?? []) {
        const c = (calls[tc.index ?? 0] ??= { id: tc.id ?? `call_${tc.index ?? 0}`, function: { name: '', arguments: '' } });
        if (tc.id) c.id = tc.id;
        if (tc.function?.name) c.function.name += tc.function.name;
        if (tc.function?.arguments) c.function.arguments += tc.function.arguments;
      }
    }
  }
  return { text: clean(text), calls: calls.filter(Boolean) };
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
    case 'tool': {
      const out = await runTool(c.name, c.args);
      if (out.action) useAssistantStore.getState().push(thread, { id: newMsgId(), role: 'action', text: out.action });
      return out.action ? tr('تمّ، ويمكنك التراجع بـ Ctrl+Z.') : tr('لم يتم ذلك: لم أجد ما ذكرته. تحقّق من الاسم وأعد المحاولة.');
    }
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
    // الأوامر الواضحة ينفّذها البرنامج بنفسه: أسرع ولا تخطئ. والموديل الصغير لا يُؤتمن حتى على البقية
    const small = !noModel && (AI_MODELS.find((m) => m.file === `${before?.model}.gguf`)?.needGb ?? 9) <= SMALL_GB;
    // كلام الخطر على النفس جوابه ثابت دائماً، والباقي حسب الموديل
    if (command && !images.length && (noModel || command.kind === 'urgent' || command.kind === 'tool' || (small && command.kind !== 'feeling'))) {
      const answer = await runCommand(thread, command);
      const did = command.kind !== 'tool' || useAssistantStore.getState().threads[thread].at(-1)?.role === 'action';
      if (did || noModel) st.patch(thread, replyId, { text: answer });
      if (did || noModel) {
        // الجواب تحت سطر التنفيذ
        useAssistantStore.setState((s) => {
          const list = s.threads[thread];
          return { threads: { ...s.threads, [thread]: [...list.filter((m) => m.id !== replyId), ...list.filter((m) => m.id === replyId)] } };
        });
        return;
      }
      // القاعدة لم تجد ما ذُكر (اسم مختلف مثلاً) ⇒ الموديل يحاول
    }
    if (noModel && ft) throw new Error(tr('اختار موديل ونزّله أول (فوك)، أو جرّب أمر مباشر مثل: ضيف مهمة، ابدأ جلسة، شكد باقي.'));
    st.setWork({ label: tr('يشغّل الموديل'), pct: null });
    const status = (await ft?.ai.start()) ?? { ok: false, error: tr('المساعد يشتغل بس داخل البرنامج على الويندوز') };
    if (!status.ok || !status.data?.url) throw new Error(status.error ?? tr('الموديل ما اشتغل'));
    const url = status.data.url;

    const history = useAssistantStore.getState().threads[thread].filter((m) => m.id !== replyId).slice(-HISTORY);
    const messages: ApiMsg[] = [{ role: 'system', content: systemPrompt(thread) }];
    history.forEach((m, i) => {
      const api = toApi(m, i === history.length - 1);
      if (api) messages.push(api);
    });

    const refused = refusedBy(text);
    const tools = allowedTools(refused, small);
    const answerOnly = (small && ASKING.test(text)) || ADVICE.test(text);
    if (answerOnly) messages[0].content += ('\n\nThis message only asks for an answer. No tools now: reply in words, change nothing, and do not claim that you changed anything.');
    const { setWork, patch, push } = useAssistantStore.getState();
    let currentId = replyId;
    let acted = false; // هل غيّرت أداة شيئاً فعلاً؟
    let forced = false;
    let lie = '';
    const ran = new Set<string>();
    /** الموديل ادّعى ولم ينفّذ: إن كان الأمر واضحاً نفّذه البرنامج، وإلا قلنا الحقيقة */
    const giveUp = async (said: string) => {
      if (command?.kind === 'tool' || command?.kind === 'add') {
        patch(thread, currentId, { text: '' });
        const answer = await runCommand(thread, command);
        push(thread, { id: newMsgId(), role: 'assistant', text: answer });
      } else patch(thread, currentId, { text: honest(said) });
    };
    for (let round = 0; round < MAX_ROUNDS; round++) {
      setWork({ label: lie ? tr('يتحقق من التنفيذ') : tr('يقرأ طلبك وحالة برنامجك'), pct: null });
      const show = (t: string) => patch(thread, currentId, { text: (!acted || small) && claimsAction(t) ? '' : t });
      const { text: out, calls } = await stream(url, messages, lie ? [...tools, NO_ACTION] : tools, lie ? 'required' : answerOnly ? 'none' : 'auto', show, controller.signal);
      if (!calls.length) {
        if (acted || !claimsAction(out)) {
          // الموديل الصغير قد يخطئ في وصف ما نُفّذ؛ علامات ✓ من البرنامج هي الصحيحة
          patch(thread, currentId, { text: acted && small && claimsAction(out) ? tr('تمّ، ويمكنك التراجع بـ Ctrl+Z.') : out });
          break;
        }
        // سؤال للموديل الصغير: لا نجبره على أداة، فقد ينفّذ شيئاً لم يُطلب
        if (forced || answerOnly) {
          await giveUp(out);
          break;
        }
        // ادّعى التنفيذ دون أداة ⇒ جولة إجبارية: أداة حقيقية أو no_action
        forced = true;
        lie = out;
        messages.push({ role: 'assistant', content: out }, { role: 'user', content: '[system] Nothing changed in the app: you called no tool. Call the tool that does what I asked in my last message, or no_action if nothing has to change.' });
        continue;
      }
      if (calls.every((c) => c.function.name === 'no_action')) {
        await giveUp(lie);
        break;
      }
      lie = '';
      // معاملات مقطوعة لو رجعت للخادم كما هي يرفض المحادثة كلها
      const parsed = calls.map((c) => {
        try {
          return JSON.parse(c.function.arguments || '{}') as Json;
        } catch {
          c.function.arguments = '{}';
          return {};
        }
      });
      messages.push({ role: 'assistant', content: out, tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: c.function })) });
      const images: string[] = [];
      let fresh = false;
      for (const [i, c] of calls.entries()) {
        const { name } = c.function;
        const key = `${name}${c.function.arguments}`;
        const args = parsed[i];
        setWork({ label: tr('ينفّذ: {0}', tr(TOOL_LABEL[name] ?? name)), pct: null });
        const repeat = ran.has(key);
        ran.add(key);
        fresh ||= !repeat;
        const outcome: ToolOutcome = repeat
          ? { result: 'already done in this turn; now answer the user' }
          : !tools.some((t) => t.function.name === name) || (name === 'plan_edit' && ((refused.plan && ['add', 'move'].includes(String(args.action))) || (refused.tasks && args.action === 'to_tasks') || (small && !['add', 'move'].includes(String(args.action)))))
            ? { result: 'error: the user said not to use this' }
            : await runTool(name, args).catch((e: unknown) => ({ result: `error: ${e instanceof Error ? e.message : e}` }));
        if (outcome.action) {
          acted = true;
          push(thread, { id: newMsgId(), role: 'action', text: outcome.action });
        } else if (outcome.result.startsWith('error')) push(thread, { id: newMsgId(), role: 'action', error: true, text: tr('لم يُنفَّذ: {0}', tr(TOOL_LABEL[name] ?? name)) });
        if (outcome.image) images.push(outcome.image);
        messages.push({ role: 'tool', tool_call_id: c.id, content: outcome.result.slice(0, 20_000) });
      }
      if (images.length) messages.push({ role: 'user', content: images.map((url) => ({ type: 'image_url', image_url: { url } })) });
      if (!fresh) break;
      // كلام قبل الأداة وعدٌ فقط؛ الرد الحقيقي يأتي بفقاعة جديدة تحت أسطر التنفيذ
      patch(thread, currentId, { text: '' });
      currentId = newMsgId();
      push(thread, { id: currentId, role: 'assistant', text: '' });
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

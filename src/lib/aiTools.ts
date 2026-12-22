/**
 * كل شي يكدر يسويه المساعد داخل البرنامج + الصورة الكاملة اللي ينطيها للموديل (appContext).
 * كل أداة تغيّر شي تستعمل notify ويا تراجع ⇒ «رجّع آخر شي» يشتغل عليها.
 */
import { ft } from '@/lib/bridge';
import { deadlineInfo, endOfDay, toDateInput } from '@/lib/deadline';
import { timeLeft } from '@/components/Deadline';
import { forecast } from '@/lib/forecast';
import { clockTime, duration, k, lang, locale, nSessions, tr } from '@/lib/i18n';
import { nextPrayer, prayerTimes, PRAYER_LABEL } from '@/lib/prayer';
import type { Refused } from '@/lib/aiGuard';
import { useAssistantStore, type Thread } from '@/store/useAssistantStore';
import { useAppStore, type Page, type SettingsSection } from '@/store/useAppStore';
import { dayExpired, useDailyStore, type DayType } from '@/store/useDailyStore';
import { PRAYERS, useFaithStore, type PrayerId } from '@/store/useFaithStore';
import { selectLocked, useFocusLockStore, type MediaKind, type MediaRate } from '@/store/useFocusLockStore';
import { activeStreak, useGamificationStore } from '@/store/useGamificationStore';
import { dailyCalories, habitsFor, newLifeId, useLifeStore, waterGoal, type Profile } from '@/store/useLifeStore';
import { bedtimeAfter, buildPlan, endOf, insertNow, layout, newBlockId, todayBlocks, usePlanStore, type BlockKind, type PlanBlock } from '@/store/usePlanStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { createReward, newRewardId, rewardProgress, useRewardStore } from '@/store/useRewardStore';
import { statsForDay, todayKey, useFocusStatsStore } from '@/store/storage';
import { sessionsOf, sortTasks, useTaskStore } from '@/store/useTaskStore';
import { cycleTimes, useTimerStore } from '@/store/useTimerStore';
import { homeSpace, isList, listOf, spaceName } from '@/lib/spaces';
import { CURRENCIES, IN_CATEGORIES, money, newMoneyId, OUT_CATEGORIES, summarize, useMoneyStore } from '@/store/useMoneyStore';
import { newNote, useNotesStore } from '@/store/useNotesStore';
import { kindOf, spaceIdOf, useSpaceStore } from '@/store/useSpaceStore';
import type { EditorProject, EditorTask, RewardKind } from '@/types/app';

type Json = Record<string, unknown>;
const MINUTE = 60_000;

/* ---------------------------------------------------------------- السياق */

export function openWork() {
  const project = selectActiveProject(useProjectStore.getState());
  const tasks = project ? sortTasks(useTaskStore.getState().tasks.filter((t) => t.projectId === project.id && t.status !== 'done')) : [];
  const t = useTimerStore.getState();
  const times = cycleTimes(t);
  const f = forecast({
    now: Date.now(),
    tasks: tasks.map((x) => ({ id: x.id, title: x.title, sessions: Math.max(1, sessionsOf(x, times.focusMs) - (x.doneSessions ?? 0)) })),
    focusMs: times.focusMs,
    shortMs: times.shortMs,
    longMs: times.longMs,
    every: t.sessionsBeforeLong,
    cycleCount: t.cycleCount,
  });
  return { project, tasks, f, times };
}

const MAX_PROJECTS = 8;
const MAX_TASKS = 12;

const spaceOf = (p: EditorProject): string => {
  const s = useSpaceStore.getState().spaces.find((x) => x.id === spaceIdOf(p));
  return s ? spaceName(s) : '';
};
/** المال: عملة المستخدم فقط، هذا الشهر */
function moneyLine(now: number): string {
  const { entries, currency } = useMoneyStore.getState();
  if (!entries.length) return `MONEY: currency ${currency}, nothing recorded yet.`;
  const d = new Date(now);
  const s = summarize(entries, currency, new Date(d.getFullYear(), d.getMonth(), 1).getTime(), now, now);
  return `MONEY this month (${currency}): received ${s.received}, spent ${s.spent}, still waiting ${s.waiting}${s.late ? ` (${s.late} late)` : ''}.`;
}

function projectLine(p: EditorProject, active: boolean, focusMs: number): string {
  const open = sortTasks(useTaskStore.getState().tasks.filter((t) => t.projectId === p.id && t.status !== 'done'));
  const left = open.reduce((a, x) => a + Math.max(1, sessionsOf(x, focusMs) - (x.doneSessions ?? 0)), 0);
  const d = p.deadline ? deadlineInfo(p.deadline, left * focusMs, useProjectStore.getState().workHoursPerDay) : null;
  const list = open
    .slice(0, active ? MAX_TASKS : 4)
    .map((x) => `"${x.title}" (${x.doneSessions ?? 0}/${sessionsOf(x, focusMs)} sessions)`)
    .join(', ');
  return `- ${active ? '[ACTIVE] ' : ''}"${p.name}" (${isList(p) ? 'general list' : 'project'}${spaceOf(p) ? ` in ${spaceOf(p)}` : ''}): ${open.length ? `${open.length} open tasks, ${left} sessions left: ${list}${open.length > (active ? MAX_TASKS : 4) ? ', …' : ''}` : 'no open tasks'}${
    d && p.deadline ? `. Deadline ${toDateInput(p.deadline)} (${timeLeft(d.hoursLeft)}, ${d.status})` : ''
  }${p.totalFocusMinutes ? `. Worked ${Math.round(p.totalFocusMinutes / 6) / 10}h so far` : ''}`;
}

const hm = (ts: number) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** كل شي مهم عن المستخدم وحالته هسه — قصير ومرتب */
export function appContext(thread: Thread = 'main'): string {
  const now = Date.now();
  const { projects } = useProjectStore.getState();
  const { project, tasks, f, times } = openWork();
  const life = useLifeStore.getState();
  const p = life.profile;
  const game = useGamificationStore.getState();
  const timer = useTimerStore.getState();
  const lock = useFocusLockStore.getState();
  const faith = useFaithStore.getState();
  const daily = useDailyStore.getState();
  const today = statsForDay(useFocusStatsStore.getState().daily);
  const kcal = dailyCalories(p);
  const meals = life.meals[todayKey()] ?? [];
  const blocks = todayBlocks(usePlanStore.getState(), now).filter((b) => endOf(b) > now && !b.done);
  const habits = habitsFor(life.habits);
  const done = life.habitLog[todayKey()] ?? [];
  const rewards = useRewardStore.getState().rewards.filter((r) => !r.claimedAt).slice(0, 5);
  const next = faith.enabled && faith.prayersOn ? nextPrayer(faith) : null;
  const { memory, threads } = useAssistantStore.getState();
  const { spaces, current } = useSpaceStore.getState();
  const changes = threads[thread].filter((m) => m.role === 'action' && !m.error).slice(-6).map((m) => m.text);
  const recent = [...projects].sort((a, b) => Number(b.id === project?.id) - Number(a.id === project?.id) || (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));

  const who = [
    p.name && `name ${p.name}`,
    life.roles.length && `roles: ${life.roles.join(', ')}`,
    p.age && `age ${p.age}`,
    p.weight && `${p.weight} kg`,
    p.height && `${p.height} cm`,
    kcal && `needs about ${kcal} kcal/day (estimate)`,
    p.sleepIrregular ? 'irregular sleep schedule' : `usual day ${p.wake}–${p.sleep}`,
    p.weightGoal && p.weightGoal !== 'keep' && `weight goal: ${p.weightGoal}`,
    p.goal && `wants: ${p.goal}`,
  ].filter(Boolean);

  return [
    `NOW: ${new Date(now).toDateString()} ${hm(now)}. Page open: ${useAppStore.getState().page}.`,
    `USER: ${who.join('; ')}.`,
    daily.type && !dayExpired(daily.setAt) ? `DAY TYPE: ${daily.type === 'custom' ? daily.custom : daily.type}.` : '',
    spaces.length ? `SPACES (areas of the user's life): ${spaces.map((s) => `"${spaceName(s)}"${s.id === current ? ' [OPEN]' : ''}`).join(', ')}.` : '',
    `PROJECTS (${projects.length}):\n${recent.slice(0, MAX_PROJECTS).map((x) => projectLine(x, x.id === project?.id, times.focusMs)).join('\n') || 'none yet'}`,
    tasks.length ? `Active project would finish nonstop at ${new Date(f.end).toLocaleString('en-GB')} (${f.sessions} sessions of ${Math.round(times.focusMs / MINUTE)} min).` : '',
    `TIMER: ${timer.status}, ${timer.mode}${timer.status === 'running' ? `, ${Math.ceil(timer.remainingMs / MINUTE)} min left` : ''}${timer.context.taskTitle ? `, on "${timer.context.taskTitle}"` : ''}. Today worked ${Math.round(today.reduce((a, s) => a + s.focusMinutes, 0))} min in ${today.reduce((a, s) => a + s.sessions, 0)} sessions.`,
    `LOCK: ${lock.armed ? 'on' : 'off'}${selectLocked(lock) ? ' and a locked session is running now (cannot be turned off from chat; only the emergency exit)' : ''}. Background media: ${lock.media.kind}${lock.media.kind !== 'none' ? ` (points ×${lock.media.rate})` : ''}.`,
    `POINTS: ${game.points}, streak ${activeStreak(game)} days.${rewards.length ? ` REWARDS: ${rewards.map((r) => `"${tr(r.title)}" ${r.unlockedAt ? 'ready to use' : `${Math.round(rewardProgress(r, useTaskStore.getState().tasks).ratio * 100)}%`}`).join(', ')}.` : ''}`,
    blocks.length ? `TODAY'S PLAN: ${blocks.map((b) => `${hm(b.start)} ${b.title || b.kind} (${b.minutes}m${b.fixed ? ', fixed' : ''})`).join('; ')}.` : "TODAY'S PLAN: empty.",
    `WATER: ${life.water[todayKey()] ?? 0}/${waterGoal(p)} ml (cup ${life.cupMl} ml).${meals.length ? ` FOOD: ${meals.map((m) => `${m.name} ${m.kcal}`).join(', ')}.` : ''}`,
    moneyLine(now),
    habits.length ? `HABITS today: ${habits.map((h) => `"${tr(h.title)}" ${done.includes(h.id) ? 'done' : 'not yet'}`).join(', ')}.` : '',
    next ? `NEXT PRAYER: ${next.id} at ${hm(next.at.getTime())}.` : '',
    changes.length ? `REAL CHANGES MADE FROM THIS CHAT (nothing else was changed): ${changes.join('; ')}.` : 'REAL CHANGES MADE FROM THIS CHAT: none.',
    memory.length ? `MEMORY:\n- ${memory.slice(-25).join('\n- ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** وين كل شي — حتى يدل المستخدم بدل ما يخمّن */
export const APP_GUIDE = `WHERE THINGS ARE (use open_page to take the user there):
timer = focus timer; tasks = projects and tasks (cover, price, client revisions are inside the project sheet); daily = daily life list; money = clients, income, spending, invoices; notes = quick notes to copy; plan = today's schedule; me = profile, water, food, habits; faith = prayer times, adhan, adhkar, tasbih; quran = full-window Quran reader; calm = calming, duas, journal, people; rewards = rewards and points shop; games = games library; achievements = badges; album = before/after photos; paper = photo of handwriting to editable goals; notebook = private diary (the assistant cannot read it); leaderboard = optional world ranking; transfer = phone link and files; reports = stats; settings = sections general, look, assistant, timer, breaks, alarm, lock, reminders, server, shortcuts, data, about.
FOCUS LOCK: the shield button at the top bar turns it on or off. While a locked session is running it opens only with the emergency exit in that same menu (costs points, but the user can take them back in rewards → points log), or "I need something urgent" for a few minutes.
TASK COLORS & ORDER: task_style sets a task's timeline color or moves it to the top.
DAILY PLAN: when the user describes their day, use set_day_type, add_tasks with project "daily", then plan_day.
UNDO: every action can be undone: Ctrl+Z, the undo button, or the undo_last tool.`;

/* ---------------------------------------------------------------- تعريف الأدوات */

const PAGES: Page[] = ['timer', 'tasks', 'daily', 'plan', 'me', 'faith', 'quran', 'calm', 'rewards', 'album', 'paper', 'transfer', 'reports', 'assistant', 'settings', 'leaderboard', 'notebook', 'money', 'notes', 'games', 'achievements'];
const SECTIONS: SettingsSection[] = ['general', 'look', 'assistant', 'timer', 'breaks', 'alarm', 'lock', 'reminders', 'server', 'shortcuts', 'data', 'about'];
const KINDS: BlockKind[] = ['work', 'study', 'break', 'food', 'prayer', 'sport', 'out', 'fun', 'sleep'];
const S = { type: 'string' };
const I = { type: 'integer' };
const en = (...v: readonly string[]) => ({ type: 'string', enum: v });
const tool = (name: string, description: string, properties: Json = {}, required: string[] = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });

export const TOOLS = [
  tool('add_tasks', 'Add one or more things the user has to do. project = name of an existing or new project; omit for the active one. Use project "daily" for general errands that belong to no project. sessions = focus sessions needed (default 1).', { project: S, tasks: { type: 'array', items: { type: 'object', properties: { title: S, sessions: I }, required: ['title'] } } }, ['tasks']),
  tool('open_project', 'Create a project or switch to an existing one by name.', { name: S }, ['name']),
  tool('task_action', 'Change an existing task by its title: finish it, reopen it, delete it, or start working on it now.', { title: S, action: en('done', 'reopen', 'delete', 'start') }, ['title', 'action']),
  tool('task_style', 'Change how a task looks or where it is: color in the day timeline (a color name like red, blue, green, yellow, orange, purple, pink, teal, or #rrggbb), and/or move it to the top of its list (most important first).', { title: S, color: S, top: { type: 'boolean' } }, ['title']),
  tool('set_deadline', 'Set the deadline of a project (YYYY-MM-DD).', { date: S, project: S }, ['date']),
  tool('plan_edit', "Change ONE item in today's plan and keep the rest: add it, remove it, move it to another time, or to_tasks = take it out of the plan and put it in the tasks list. clear = empty the whole plan.", { action: en('add', 'remove', 'move', 'to_tasks', 'clear'), title: S, at: S, minutes: I, kind: en(...KINDS) }, ['action']),
  tool('plan_day', 'Build a NEW full schedule for today from now on (replaces the old plan). Only when the user describes their day or asks to plan it. Items in the best order with minutes. at = HH:MM only if the user said a fixed time. Breaks are added automatically.', { items: { type: 'array', items: { type: 'object', properties: { title: S, minutes: I, kind: en(...KINDS), at: S }, required: ['title', 'minutes', 'kind'] } } }, ['items']),
  tool('going_out', 'The user is leaving or starting something now that is not work. Puts it in the plan now, pauses the timer, and moves everything after it.', { title: S, minutes: I, kind: en(...KINDS) }, ['title', 'minutes', 'kind']),
  tool('timer', 'Control the focus timer. five = easy 5-minute start.', { action: en('start', 'five', 'pause', 'resume', 'skip', 'extend', 'stop'), minutes: I }, ['action']),
  tool('focus_lock', 'Turn the distraction lock on or off, or allow an app (exe or app name) during focus.', { action: en('on', 'off', 'allow_app'), app: S }, ['action']),
  tool('media_mode', 'User wants to watch a series/movie or play something while working. points_rate: 1 full points, 0.5 half, 0 none.', { kind: en('none', 'series', 'movie', 'game'), points_rate: { type: 'number' } }, ['kind']),
  tool('log_health', 'Log water (glasses = how many glasses or cups they drank, or ml if they gave millilitres), or a meal with estimated kcal.', { kind: en('water', 'meal'), glasses: I, ml: I, name: S, kcal: I }, ['kind']),
  tool('set_profile', 'Save what the user said about themselves. wake and sleep = when they want to wake up and go to sleep, HH:MM 24-hour.', { name: S, age: I, weight: { type: 'number' }, height: { type: 'number' }, wake: S, sleep: S, goal: S }),
  tool('add_habit', 'Add a daily habit (reading, walking, Quran...). points 0-10.', { title: S, points: I }, ['title']),
  tool('add_reward', 'Add a reward the user will earn after some focus sessions.', { title: S, kind: en('game', 'rest', 'food', 'watch', 'outing', 'custom'), minutes: I, sessions: I }, ['title', 'minutes', 'sessions']),
  tool('log_money', 'Record money the user says they received or spent. amount = exactly the number they said (50 thousand = 50000). waiting = true if a client still owes it.', { type: en('in', 'out'), amount: { type: 'number' }, title: S, currency: en(...CURRENCIES), waiting: { type: 'boolean' } }, ['type', 'amount', 'title']),
  tool('add_note', 'Save a quick note the user wants to keep and copy later (a number, address, idea). Not for tasks.', { title: S, text: S }, ['text']),
  tool('set_day_type', 'Set what kind of day this is.', { type: en('work', 'rest', 'sleep', 'study', 'busy', 'freelance') }, ['type']),
  tool('prayer_times', "Get today's prayer times."),
  tool('open_page', 'Take the user to a page of the app.', { page: en(...PAGES), section: en(...SECTIONS) }, ['page']),
  tool('remember', 'Save one short lasting fact about the user.', { note: S }, ['note']),
  tool('undo_last', 'Undo the last change in the app.'),
];
/** أدوات المجلدات تنضاف بس إذا المستخدم سمح بمجلد — قائمة أقصر = اختيار أدق */
export const FOLDER_TOOLS = [
  tool('list_folder', 'List files in a shared folder (full Windows path).', { path: S }, ['path']),
  tool('read_file', 'Read a text file or look at an image in a shared folder (full Windows path).', { path: S }, ['path']),
];

/** في الجولة الإجبارية فقط: مخرج صادق حين لا توجد أداة مناسبة */
export const NO_ACTION = tool('no_action', 'Use when nothing in the app has to change, or no other tool can do what the user asked.');

/** الموديل الصغير يخطئ الأداة أحياناً: لا يُعطى ما يحذف أو يستبدل. الحذف الواضح تنفّذه القواعد (localCommands) */
const SAFE = ['add_tasks', 'plan_edit', 'going_out', 'log_health', 'set_profile', 'set_deadline', 'prayer_times', 'open_page', 'remember'];

/** الأدوات المتاحة بعد حجب ما رفضه المستخدم */
export function allowedTools(refused: Refused, small = false): typeof TOOLS {
  const all = small ? TOOLS.filter((t) => SAFE.includes(t.function.name)) : useAssistantStore.getState().folders.length ? [...TOOLS, ...FOLDER_TOOLS] : TOOLS;
  return all
    .filter((t) => !(refused.plan && (small ? ['going_out', 'plan_edit'] : ['plan_day', 'going_out']).includes(t.function.name)) && !(refused.tasks && t.function.name === 'add_tasks'))
    .map((t) => (t.function.name === 'plan_edit' && (small || refused.plan || refused.tasks) ? tool('plan_edit', t.function.description, { action: small ? en('add', 'move') : refused.plan ? en('remove', 'to_tasks', 'clear') : en('add', 'remove', 'move', 'clear'), title: S, at: S, minutes: I, kind: en(...KINDS) }, ['action']) : t));
}

/** ما يظهر للمستخدم أثناء تنفيذ الأداة */
export const TOOL_LABEL: Record<string, string> = {
  add_tasks: k('إضافة المهام'), open_project: k('فتح المشروع'), task_action: k('تعديل المهمة'), task_style: k('تعديل المهمة'), set_deadline: k('تحديد موعد التسليم'),
  plan_edit: k('تعديل خطة اليوم'), plan_day: k('ترتيب خطة اليوم'), going_out: k('تعديل خطة اليوم'), timer: k('التحكم بالمؤقت'), focus_lock: k('قفل التركيز'), media_mode: k('وضع المشاهدة'),
  log_health: k('تسجيل الماء والطعام'), set_profile: k('تحديث ملفك الشخصي'), add_habit: k('إضافة عادة'), add_reward: k('إضافة جائزة'), log_money: k('تسجيل المال'), add_note: k('حفظ ملاحظة'), set_day_type: k('نوع اليوم'),
  prayer_times: k('مواقيت الصلاة'), open_page: k('فتح الصفحة'), remember: k('الحفظ في الذاكرة'), undo_last: k('التراجع'), list_folder: k('قراءة المجلد'), read_file: k('قراءة الملف'),
};

export interface ToolOutcome {
  result: string;
  /** سطر يطلع للمستخدم بالمحادثة */
  action?: string;
  image?: string;
}

/* ---------------------------------------------------------------- التنفيذ */

const norm = (s: string) => s.toLowerCase().replace(/[\u064B-\u0652"«»]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
const closest = <T,>(list: T[], name: string, get: (x: T) => string): T | undefined => {
  const n = norm(name);
  return n ? (list.find((x) => norm(get(x)) === n) ?? list.find((x) => norm(get(x)).includes(n) || n.includes(norm(get(x))))) : undefined;
};

/** «14:30» أو «8» أو «8:00 pm» ← «HH:MM» */
export function to24(text: string): string | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm|ص|م)?/i.exec(text);
  if (!m) return null;
  const half = m[3]?.toLowerCase();
  const h = half && +m[1] <= 12 ? (+m[1] % 12) + (half === 'pm' || half === 'م' ? 12 : 0) : +m[1];
  return h > 23 || +(m[2] ?? 0) > 59 ? null : `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`;
}
/** وقت اليوم، وإذا فات منذ مدة فهو غداً */
function atTime(text: string, now: number): number | null {
  const hm24 = to24(text);
  if (!hm24) return null;
  const d = new Date(now);
  d.setHours(+hm24.slice(0, 2), +hm24.slice(3), 0, 0);
  return d.getTime() < now - 6 * 60 * MINUTE ? d.getTime() + 24 * 60 * MINUTE : d.getTime();
}

const DAILY_NAMES = ['daily', 'life', 'يومي'];

function projectFor(name: string): EditorProject | null {
  const ps = useProjectStore.getState();
  if (!name) return selectActiveProject(ps);
  if (DAILY_NAMES.includes(norm(name))) return listOf(homeSpace());
  return closest(ps.projects, name, (p) => p.name) ?? null;
}

const lastUserText = (): string => {
  const { threads, busy } = useAssistantStore.getState();
  return (busy ? threads[busy] : []).filter((m) => m.role === 'user').slice(-3).map((m) => m.text).join(' ');
};
/** المبلغ يجب أن يكون مما كتبه المستخدم: «50 ألف» = 50000. ما كُتب بالكلمات لا يمكن فحصه فيمرّ */
export function saidNumber(amount: number, text: string): boolean {
  const said = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/(\d)[,٬](?=\d{3})/g, '$1').replace(/٫/g, '.').match(/\d+(?:\.\d+)?/g);
  return !said || said.some((n) => [1, 1e3, 1e6].some((x) => Math.abs(+n * x - amount) < 0.001));
}

/** الاتجاه من كلام المستخدم إذا كان صريحاً: النموذج الصغير يخلط بين الدخل والمصروف */
export function moneyWay(text: string): 'in' | 'out' | null {
  const t = norm(text);
  const out = /اشتر|شريت|صرفت|دفعت|سددت|كلفني|bought|spent|i paid|purchased/.test(t);
  const inn = /وصل(ني|تني| لي)|استلمت|قبضت|حولولي|حول لي|دفعلي|دفعولي|دفع لي|received|got paid|paid me/.test(t);
  return out === inn ? null : out ? 'out' : 'in';
}

const planUndo = () => {
  const { blocks, date } = usePlanStore.getState();
  return () => usePlanStore.getState().setBlocks(blocks, date);
};

export async function runTool(name: string, args: Json): Promise<ToolOutcome> {
  const { notify, go, undoLast } = useAppStore.getState();
  const ps = useProjectStore.getState();
  const str = (key: string) => (typeof args[key] === 'string' ? (args[key] as string).trim() : '');
  const num = (key: string, min: number, max: number, fallback: number) => {
    const v = Number(args[key]);
    return args[key] === undefined || args[key] === null || !Number.isFinite(v) ? fallback : Math.min(max, Math.max(min, v));
  };
  const did = (result: string, action: string): ToolOutcome => ({ result, action });
  const now = Date.now();

  switch (name) {
    case 'create_project':
    case 'open_project': {
      const title = str('name');
      if (!title) return { result: 'error: name is empty' };
      const same = projectFor(title);
      const before = ps.activeProjectId;
      if (same) {
        ps.setActiveProject(same.id);
        if (before !== same.id) notify(tr('فتحت مشروع «{0}»', same.name), 'ok', () => useProjectStore.getState().setActiveProject(before));
        return did(`"${same.name}" is now active`, tr('فتحت مشروع «{0}»', same.name));
      }
      const p = ps.createProject(title, 'unknown', kindOf(homeSpace()), homeSpace().id);
      notify(tr('سويت مشروع «{0}»', p.name), 'ok', () => (useProjectStore.getState().removeProject(p.id), useProjectStore.getState().setActiveProject(before)));
      return did(`created and activated "${p.name}"`, tr('سويت مشروع «{0}»', p.name));
    }

    case 'add_tasks': {
      const wanted = str('project');
      let project = projectFor(wanted);
      let created: EditorProject | null = null;
      const before = ps.activeProjectId;
      if (!project) {
        if (wanted) created = project = ps.createProject(wanted, 'unknown', kindOf(homeSpace()), homeSpace().id);
        else project = listOf(homeSpace());
      }
      const target = project;
      const list = (Array.isArray(args.tasks) ? args.tasks : []).map((t: unknown) => (typeof t === 'string' ? { title: t } : (t as Json)));
      const known = new Set(useTaskStore.getState().tasks.filter((t) => t.projectId === target.id && t.status !== 'done').map((t) => norm(t.title)));
      const inputs = list
        .map((t) => ({ title: String(t.title ?? '').trim().slice(0, 200), sessions: Math.min(40, Math.max(1, Math.round(Number(t.sessions) || 1))) }))
        .filter((t) => t.title && !known.has(norm(t.title)))
        .map((t) => ({ projectId: target.id, title: t.title, stage: target.kind === 'life' ? ('general' as const) : ('final_cut' as const), estimatedSessions: t.sessions, source: 'voice' as const }));
      if (!inputs.length) return { result: list.length ? 'these tasks already exist' : 'error: no tasks given' };
      const added = useTaskStore.getState().addTasks(inputs);
      notify(tr('انضافت {0} لـ«{1}»', added.length, target.name), 'ok', () => {
        added.forEach((t) => useTaskStore.getState().removeTask(t.id));
        if (created) (useProjectStore.getState().removeProject(created.id), useProjectStore.getState().setActiveProject(before));
      });
      const total = inputs.reduce((a, t) => a + t.estimatedSessions, 0);
      return did(`added ${added.length} tasks (${total} sessions) to "${target.name}"`, tr('ضفت {0} مهام ({1}) لـ«{2}»', added.length, nSessions(total), target.name));
    }

    case 'task_action': {
      const all = useTaskStore.getState().tasks;
      const active = ps.activeProjectId;
      const action = str('action');
      const pool = all.filter((t) => (action === 'reopen' ? t.status === 'done' : t.status !== 'done')).sort((a, b) => Number(b.projectId === active) - Number(a.projectId === active));
      const t = closest<EditorTask>(pool, str('title'), (x) => x.title);
      if (!t) return { result: `error: no such task. Open tasks: ${pool.slice(0, 10).map((x) => x.title).join(', ') || 'none'}` };
      const store = useTaskStore.getState();
      if (action === 'done' || action === 'reopen') {
        store.toggleDone(t.id);
        const text = action === 'done' ? tr('خلصت «{0}»', t.title) : tr('رجعت «{0}»', t.title);
        notify(text, 'ok', () => useTaskStore.getState().toggleDone(t.id));
        return did(`${action}: ${t.title}`, text);
      }
      if (action === 'delete') {
        store.removeTask(t.id);
        notify(tr('انحذفت «{0}»', t.title), 'info', () => useTaskStore.getState().restoreTasks([t]));
        return did(`deleted ${t.title}`, tr('انحذفت «{0}»', t.title));
      }
      if (t.projectId !== active) ps.setActiveProject(t.projectId);
      store.setActiveTask(t.id);
      return runTool('timer', { action: 'start' }).then((r) => ({ result: `${r.result}, working on "${t.title}"`, action: tr('بديت على «{0}»', t.title) }));
    }

    case 'task_style': {
      const all = useTaskStore.getState().tasks.filter((t) => t.status !== 'done');
      const t = closest<EditorTask>(all, str('title'), (x) => x.title);
      if (!t) return { result: `error: no such task. Open tasks: ${all.slice(0, 10).map((x) => x.title).join(', ') || 'none'}` };
      const store = useTaskStore.getState();
      const NAMED: Record<string, string> = { red: '#e5484d', 'أحمر': '#e5484d', blue: '#3e8ed0', 'أزرق': '#3e8ed0', green: '#30a46c', 'أخضر': '#30a46c', yellow: '#f3d46b', 'أصفر': '#f3d46b', orange: '#f5a524', 'برتقالي': '#f5a524', purple: '#8e4ec6', 'بنفسجي': '#8e4ec6', pink: '#d98aa5', 'وردي': '#d98aa5', teal: '#4fb6b0', 'فيروزي': '#4fb6b0', gray: '#9a9a9a', 'رمادي': '#9a9a9a' };
      const raw = str('color').toLowerCase();
      const color = /^#[0-9a-f]{6}$/i.test(raw) ? raw : NAMED[raw];
      const beforeColor = t.color;
      const beforeOrder = [...store.tasks];
      const done: string[] = [];
      if (raw && !color) return { result: `error: unknown color "${raw}"` };
      if (color) (store.updateTask(t.id, { color }), done.push(`color ${color}`));
      if (args.top === true) {
        const first = store.tasks.filter((x) => x.projectId === t.projectId && x.status !== 'done').sort((a, b) => a.order - b.order)[0];
        if (first && first.id !== t.id) store.moveTask(t.id, first.id);
        done.push('moved to top');
      }
      if (!done.length) return { result: 'error: give color or top' };
      const text = tr('عدّلت «{0}»', t.title);
      notify(text, 'ok', () => useTaskStore.setState({ tasks: beforeOrder.map((x) => (x.id === t.id ? { ...x, color: beforeColor } : x)) }));
      return did(`${t.title}: ${done.join(', ')}`, text);
    }

    case 'set_deadline': {
      const project = projectFor(str('project'));
      const date = str('date');
      if (!project) return { result: 'error: no such project' };
      if (isList(project)) return { result: 'error: a general list has no deadline; name a project' };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { result: 'error: date must be YYYY-MM-DD' };
      const before = project.deadline;
      ps.setDeadline(project.id, endOfDay(date));
      notify(tr('الديدلاين: {0}', date), 'ok', () => useProjectStore.getState().setDeadline(project.id, before));
      return did(`deadline of "${project.name}" set to ${date}`, tr('حطيت الديدلاين {0}', date));
    }

    case 'plan_day': {
      const items = (Array.isArray(args.items) ? (args.items as Json[]) : [])
        .map((x) => ({
          title: String(x.title ?? '').trim().slice(0, 120),
          minutes: Math.min(720, Math.max(5, Math.round(Number(x.minutes) || 30))),
          kind: KINDS.includes(x.kind as BlockKind) ? (x.kind as BlockKind) : ('work' as const),
          at: typeof x.at === 'string' ? atTime(x.at, now) : null,
        }))
        .filter((x) => x.title)
        .slice(0, 30);
      if (!items.length) return { result: 'error: no items' };
      const undo = planUndo();
      const faith = useFaithStore.getState();
      const times = faith.enabled && faith.prayersOn ? prayerTimes(faith) : null;
      const named = items.some((x) => x.kind === 'prayer');
      const fixed: PlanBlock[] = [
        ...items.filter((x) => x.at).map((x) => ({ id: newBlockId(), title: x.title, kind: x.kind, minutes: x.minutes, start: x.at!, fixed: true })),
        ...(times && !named ? PRAYERS.filter((p) => times[p].getTime() > now).map((p) => ({ id: newBlockId(), title: tr(PRAYER_LABEL[p]), kind: 'prayer' as const, minutes: 15, start: times[p].getTime(), fixed: true })) : []),
      ];
      const tasks = useTaskStore.getState().tasks.filter((t) => t.status !== 'done');
      const start = Math.ceil(now / (5 * MINUTE)) * 5 * MINUTE;
      const { sleep, wake } = useLifeStore.getState().profile;
      // الأشياء اللي طلبها المستخدم بالاسم تبقى حتى لو بعد وقت النوم؛ بس الشغل المرن ينقص
      const blocks = buildPlan(items.filter((x) => !x.at).map((x) => ({ ...x, taskId: closest(tasks, x.title, (t) => t.title)?.id })), start, fixed, 10, items.some((x) => x.kind === 'sleep') ? Infinity : bedtimeAfter(sleep, wake, now));
      if (!blocks.length) return { result: 'error: nothing fits before bedtime ' + hm(bedtimeAfter(sleep, wake, now)) + '. Tell the user and offer tomorrow.' };
      usePlanStore.getState().setBlocks(blocks);
      notify(tr('رتبت يومك: {0} مقاطع', blocks.length), 'ok', undo);
      return did(`plan saved: ${blocks.map((b) => `${hm(b.start)} ${b.title || 'break'} ${b.minutes}m`).join('; ')}`, tr('رتبت خطة اليوم، تخلص {0}', clockTime(Math.max(...blocks.map(endOf)))));
    }

    case 'plan_edit': {
      const action = str('action');
      const blocks = todayBlocks(usePlanStore.getState(), now);
      const undo = planUndo();
      const save = (next: PlanBlock[], result: string, text: string) => {
        usePlanStore.getState().setBlocks(next);
        notify(text, 'ok', undo);
        return did(`${result}. Plan now: ${next.filter((b) => endOf(b) > now).map((b) => `${hm(b.start)} ${b.title || 'break'}`).join('; ') || 'empty'}`, text);
      };
      // «شيلها» و«خليها بالمهام» بلا اسم = آخر ما أُضيف إلى الخطة
      const newest = [...blocks].filter((b) => b.title && !b.done && b.kind !== 'prayer').sort((a, b) => (a.id < b.id ? 1 : -1))[0];
      const title = str('title') || (action === 'remove' || action === 'to_tasks' ? (newest?.title ?? '') : '');
      if (action === 'clear') return blocks.length ? save(blocks.filter((b) => b.done), 'plan cleared', tr('أفرغت خطة اليوم')) : { result: 'error: the plan is already empty' };
      if (!title) return { result: 'error: title is empty' };
      const at = str('at') ? atTime(str('at'), now) : null;
      if (action === 'add') {
        const minutes = Math.round(num('minutes', 5, 720, 60));
        const start = at ?? Math.max(Math.ceil(now / (5 * MINUTE)) * 5 * MINUTE, ...blocks.filter((b) => b.kind !== 'sleep' && b.kind !== 'prayer').map(endOf));
        const kind = KINDS.find((x) => x === args.kind) ?? 'work';
        const next = layout([...blocks, { id: newBlockId(), title: title.slice(0, 120), kind, minutes, start, fixed: at !== null }], now);
        const placed = next.find((b) => b.title === title.slice(0, 120))!;
        return save(next, `added "${title}"`, tr('أضفت «{0}» إلى خطة اليوم، {1}', title, clockTime(placed.start)));
      }
      const b = closest(blocks.filter((x) => x.title), title, (x) => x.title);
      if (action === 'to_tasks') {
        if (b) usePlanStore.getState().setBlocks(blocks.filter((x) => x.id !== b.id));
        const added = await runTool('add_tasks', { tasks: [{ title: b?.title ?? title }], project: args.project });
        if (!b) return added;
        notify(tr('نقلت «{0}» من الخطة إلى المهام', b.title), 'ok', undo);
        return did(`removed from the plan; tasks: ${added.result}`, tr('نقلت «{0}» من الخطة إلى المهام', b.title));
      }
      if (!b) return { result: `error: not in the plan. Plan has: ${blocks.map((x) => x.title).filter(Boolean).join(', ') || 'nothing'}` };
      if (action === 'remove') return save(blocks.filter((x) => x.id !== b.id), `removed "${b.title}"`, tr('حذفت «{0}» من خطة اليوم', b.title));
      if (action === 'move') {
        const minutes = Math.round(num('minutes', 5, 720, b.minutes));
        if (at === null && minutes === b.minutes) return { result: 'error: give a new time in at (HH:MM) or new minutes' };
        const moved = { ...b, minutes, start: at ?? b.start, fixed: at !== null || b.fixed };
        return save(layout(blocks.map((x) => (x.id === b.id ? moved : x)), now), `moved "${b.title}"`, tr('عدّلت «{0}»: {1}، {2}', b.title, clockTime(moved.start), duration(minutes)));
      }
      return { result: 'error: unknown action' };
    }

    case 'no_action':
      return { result: 'ok' };

    case 'going_out': {
      const title = str('title');
      if (!title) return { result: 'error: title is empty' };
      const minutes = Math.round(num('minutes', 5, 720, 60));
      const undoPlan = planUndo();
      const timer = useTimerStore.getState();
      const paused = timer.status === 'running' && timer.mode === 'focus' && !selectLocked(useFocusLockStore.getState());
      if (paused) timer.pause();
      const kind = KINDS.includes(args.kind as BlockKind) ? (args.kind as BlockKind) : 'out';
      const blocks = insertNow(todayBlocks(usePlanStore.getState(), now), { id: newBlockId(), title, kind, minutes, start: Math.floor(now / MINUTE) * MINUTE });
      usePlanStore.getState().setBlocks(blocks);
      const text = tr('«{0}» لين {1}، والباقي تأخر وحده', title, clockTime(now + minutes * MINUTE));
      notify(text, 'ok', () => {
        undoPlan();
        if (paused && useTimerStore.getState().status === 'paused') useTimerStore.getState().resume();
      });
      const rest = blocks.filter((b) => b.start > now);
      return did(`saved ${title} for ${minutes} min${paused ? ', timer paused' : ''}. After it: ${rest.map((b) => `${hm(b.start)} ${b.title || 'break'}`).join('; ') || 'nothing planned'}`, text);
    }

    case 'start_focus':
      return runTool('timer', { action: args.five_minutes ? 'five' : 'start' });
    case 'timer': {
      const t = useTimerStore.getState();
      const action = str('action');
      const locked = selectLocked(useFocusLockStore.getState());
      if (action === 'start' || action === 'five') {
        if (t.status === 'running') return { result: 'timer is already running' };
        if (action === 'five') t.startFiveMinutes();
        else if (t.status === 'paused') t.resume();
        else {
          if (t.mode !== 'focus') t.selectPhase('focus');
          t.start();
        }
        return did('timer started', action === 'five' ? tr('بديت 5 دقائق') : tr('بديت جلسة تركيز'));
      }
      if (locked && (action === 'stop' || action === 'skip')) return { result: 'error: a locked session is running. It can only end with the emergency exit in the shield menu at the top bar.' };
      if (action === 'pause') return t.status === 'running' ? (t.pause(), did('paused', tr('وقفت المؤقت'))) : { result: 'timer is not running' };
      if (action === 'resume') return t.status === 'paused' ? (t.resume(), did('resumed', tr('كمل المؤقت'))) : { result: 'timer is not paused' };
      if (action === 'extend') {
        const m = Math.round(num('minutes', 1, 60, 5));
        t.extend(m);
        return did(`extended ${m} min`, tr('زدت {0} دقايق', m));
      }
      if (action === 'skip') return t.skip(), did('skipped; worked minutes were counted', tr('تخطيت، ودقائقك انحسبت'));
      if (action === 'stop') return t.reset(), did('stopped; worked minutes were counted', tr('وقفت الجلسة، ودقائقك انحسبت'));
      return { result: 'error: unknown action' };
    }

    case 'focus_lock': {
      const lock = useFocusLockStore.getState();
      const action = str('action');
      if (action === 'allow_app') {
        const app = str('app');
        if (selectLocked(lock)) return { result: 'error: cannot change the allowed list during a locked session' };
        if (!lock.addToList('allowedApps', app)) return { result: 'already allowed or empty name' };
        const exe = /\.exe$/i.test(app) ? app : `${app}.exe`;
        notify(tr('سمحت لـ«{0}»', app), 'ok', () => useFocusLockStore.getState().removeFromList('allowedApps', exe));
        return did(`${exe} allowed`, tr('سمحت لـ«{0}»', app));
      }
      if (action === 'off' && selectLocked(lock)) {
        lock.openExit();
        return did('a locked session is running, so I opened the emergency exit window; the user must confirm there', tr('فتحتلك مخرج الطوارئ'));
      }
      const on = action === 'on';
      if (lock.armed === on) return { result: `lock is already ${on ? 'on' : 'off'}` };
      lock.setArmed(on);
      notify(on ? tr('انقفل: أي جلسة تركيز جاية بيها قفل') : tr('انفتح القفل'), 'ok', () => useFocusLockStore.getState().setArmed(!on));
      return did(`lock ${on ? 'on' : 'off'}`, on ? tr('شغلت القفل') : tr('فتحت القفل'));
    }

    case 'media_mode': {
      const lock = useFocusLockStore.getState();
      const kind = (['none', 'series', 'movie', 'game'].includes(str('kind')) ? str('kind') : 'none') as MediaKind;
      if (kind !== 'none' && selectLocked(lock)) return { result: 'error: cannot start media during a locked session' };
      const before = lock.media;
      const rate = num('points_rate', 0, 1, before.rate);
      lock.setMedia({ kind, rate: (rate >= 0.75 ? 1 : rate >= 0.25 ? 0.5 : 0) as MediaRate });
      const text = kind === 'none' ? tr('رجعنا للشغل الصافي') : tr('شغّل براحتك وإنت تمنتج، النقاط ×{0}', useFocusLockStore.getState().media.rate);
      notify(text, 'ok', () => useFocusLockStore.getState().setMedia(before));
      return did(`media mode ${kind}`, text);
    }

    case 'log_health': {
      const life = useLifeStore.getState();
      if (str('kind') === 'meal') {
        const kcal = Math.round(num('kcal', 0, 5000, 0));
        life.addMeal(str('name'), kcal);
        return did(`logged meal ${str('name')} ${kcal} kcal (an estimate)`, tr('سجلت «{0}» ({1} سعرة تقريباً)', str('name') || tr('وجبة'), kcal));
      }
      const ml = Math.round(num('glasses', 0, 20, 0) * life.cupMl || num('ml', 10, 3000, life.cupMl));
      life.addWater(ml);
      return did(`logged ${ml} ml; today ${useLifeStore.getState().water[todayKey()]} of ${waterGoal(life.profile)}`, tr('سجلت {0} مل مي', ml));
    }

    case 'set_profile': {
      const life = useLifeStore.getState();
      const before = life.profile;
      const p: Partial<Profile> = {};
      if (str('name')) p.name = str('name').slice(0, 60);
      if (str('goal')) p.goal = str('goal').slice(0, 300);
      if (Number(args.age) >= 5 && Number(args.age) <= 110) p.age = Math.round(Number(args.age));
      if (Number(args.weight) >= 20 && Number(args.weight) <= 400) p.weight = Number(args.weight);
      if (Number(args.height) >= 80 && Number(args.height) <= 250) p.height = Number(args.height);
      for (const key of ['wake', 'sleep'] as const) {
        const at = to24(str(key));
        if (at) p[key] = at;
      }
      if (!Object.keys(p).length) return { result: 'error: nothing valid to save' };
      life.setProfile(p);
      notify(tr('حدّثت ملفك الشخصي'), 'ok', () => useLifeStore.getState().setProfile({ age: undefined, weight: undefined, height: undefined, ...before }));
      return did(`profile updated: ${JSON.stringify(p)}`, tr('حدّثت ملفك الشخصي'));
    }

    case 'add_habit': {
      const title = str('title');
      if (!title) return { result: 'error: title is empty' };
      const life = useLifeStore.getState();
      if (closest(life.habits, title, (h) => h.title)) return { result: 'this habit already exists' };
      const id = newLifeId();
      life.saveHabit({ id, title, points: Math.round(num('points', 0, 10, 5)), days: [] });
      const old = life.habits;
      notify(tr('انضافت عادة «{0}»', title), 'ok', () => useLifeStore.setState({ habits: old }));
      return did(`habit added: ${title}`, tr('انضافت عادة «{0}»', title));
    }

    case 'add_reward': {
      const title = str('title');
      if (!title) return { result: 'error: title is empty' };
      const kinds: RewardKind[] = ['game', 'rest', 'food', 'watch', 'outing', 'custom'];
      const r = createReward({ id: newRewardId(), title: title.slice(0, 80), kind: kinds.find((x) => x === args.kind) ?? 'custom', minutes: Math.round(num('minutes', 5, 600, 60)), goal: { type: 'sessions', count: Math.round(num('sessions', 1, 60, 4)) } });
      useRewardStore.getState().saveReward(r);
      notify(tr('انضافت جائزة «{0}»', title), 'ok', () => useRewardStore.getState().removeReward(r.id));
      return did(`reward added: ${title}`, tr('انضافت جائزة «{0}»', title));
    }

    case 'log_money': {
      const amount = Number(args.amount);
      const type = moneyWay(lastUserText()) ?? (args.type === 'in' ? 'in' : 'out');
      const title = str('title');
      if (!(amount > 0) || !title) return { result: 'error: amount and title are needed; ask the user for the missing one' };
      if (!saidNumber(amount, lastUserText())) return { result: 'error: this amount is not what the user said. Ask them for the exact amount.' };
      const st = useMoneyStore.getState();
      const currency = CURRENCIES.find((x) => x === args.currency) ?? st.currency;
      const waiting = type === 'in' && args.waiting === true;
      const id = newMoneyId();
      st.save({ id, type, title, amount, currency, category: (type === 'in' ? IN_CATEGORIES : OUT_CATEGORIES).at(-1)!, date: now, ...(waiting ? {} : { paidAt: now }) });
      const text = waiting ? tr('سجّلت مبلغاً منتظراً: {0} ({1})', money(amount, currency), title) : type === 'in' ? tr('سجّلت دخلاً: {0} ({1})', money(amount, currency), title) : tr('سجّلت مصروفاً: {0} ({1})', money(amount, currency), title);
      notify(text, 'ok', () => useMoneyStore.getState().remove(id));
      return did(`saved as ${type === 'in' ? 'income' : 'spending'}: ${new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'name', maximumFractionDigits: 0 }).format(amount)}`, text);
    }

    case 'add_note': {
      const text = str('text');
      if (!text) return { result: 'error: empty' };
      const n = { ...newNote(), title: str('title'), text };
      useNotesStore.getState().save(n);
      const said = tr('حفظت ملاحظة «{0}»', (n.title || text).slice(0, 40));
      notify(said, 'ok', () => useNotesStore.getState().remove(n.id));
      return did('note saved', said);
    }

    case 'set_day_type': {
      const { type, custom, choose } = useDailyStore.getState();
      const next = (['work', 'rest', 'sleep', 'study', 'busy', 'freelance'] as DayType[]).find((x) => x === args.type);
      if (!next) return { result: 'error: unknown type' };
      choose(next);
      notify(tr('غيّرت نوع يومك'), 'ok', () => choose(type, custom));
      return did(`day type is ${next}`, tr('غيّرت نوع يومك'));
    }

    case 'prayer_times': {
      const faith = useFaithStore.getState();
      if (!faith.enabled) return { result: 'the faith section is turned off; the user can turn it on in settings → general' };
      const t = prayerTimes(faith);
      if (!t) return { result: 'no city chosen yet. Open the faith page so the user can pick a city.' };
      return { result: (['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as Array<PrayerId | 'sunrise'>).map((x) => `${x} ${hm(t[x].getTime())}`).join(', ') };
    }

    case 'open_page': {
      const page = PAGES.find((x) => x === args.page);
      if (!page) return { result: `error: pages are ${PAGES.join(', ')}` };
      go(page, SECTIONS.find((x) => x === args.section));
      return did(`opened ${page}`, tr('فتحتلك الصفحة'));
    }

    case 'remember': {
      const note = str('note');
      if (!note) return { result: 'error: empty' };
      const before = useAssistantStore.getState().memory;
      useAssistantStore.getState().remember(note);
      notify(tr('تذكرت: {0}', note), 'ok', () => useAssistantStore.getState().setMemory(before));
      return did('saved', tr('تذكرت: {0}', note));
    }

    case 'undo_last': {
      const text = undoLast();
      return text ? did(`undone: ${text}`, tr('رجّعت: {0}', text)) : { result: 'nothing to undo' };
    }

    case 'list_folder': {
      const res = await ft?.ai.listFolder(str('path'));
      return { result: res?.ok ? (res.data ?? []).join('\n') || '(empty)' : `error: ${res?.error ?? 'unavailable'}` };
    }
    case 'read_file': {
      const res = await ft?.ai.readFile(str('path'));
      if (!res?.ok || !res.data) return { result: `error: ${res?.error ?? 'unavailable'}` };
      if (res.data.kind === 'image') return { result: 'image attached below', image: res.data.content, action: tr('شفت الصورة') };
      return { result: res.data.content, action: tr('قريت الملف') };
    }
  }
  return { result: `error: unknown tool ${name}` };
}

/** جواب «شنو باقي» بدون موديل */
export function remainingText(): string {
  const { project, tasks, f } = openWork();
  if (!project) return tr('ماكو مشروع مفتوح. كلي «سوي مشروع اسمه …» وأسويه.');
  if (!tasks.length) return tr('ماكو مهام مفتوحة بـ«{0}». ماكو شي يلاحقك.', project.name);
  return tr('باقي {0} بـ«{1}»، تقريباً {2} ويا الراحات. إذا بديت هسه تخلص {3}.', nSessions(f.sessions), project.name, duration((f.end - Date.now()) / MINUTE), clockTime(f.end));
}

export const replyLanguage = (): string =>
  lang === 'ar' ? 'Arabic: warm, simple Modern Standard Arabic (فصحى بسيطة) that any Arab understands; understand any dialect the user writes in, but always answer in simple فصحى. Short sentences. Never switch to English' : 'the language the user writes in (default English)';

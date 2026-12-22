/**
 * أوامر المساعد الواضحة ينفذها البرنامج بنفسه، بدون موديل: الموديل الخفيف يغلط بيها.
 * تحليل نص فقط — التنفيذ بـ aiClient.
 */
import { refusedBy } from '@/lib/aiGuard';
import { endOfDay, toDateInput } from '@/lib/deadline';
import { normalizeArabic, parseTasksFromText } from '@/lib/taskTextParser';

export type LocalCommand =
  | { kind: 'urgent' }
  /** أداة من aiTools بمعاملاتها */
  | { kind: 'tool'; name: string; args: Record<string, unknown> }
  | { kind: 'add'; tasks: Array<{ title: string; sessions: number }> }
  | { kind: 'project'; name: string }
  | { kind: 'deadline'; date: string }
  | { kind: 'start'; five: boolean }
  | { kind: 'remaining' }
  | { kind: 'first' }
  | { kind: 'remember'; note: string }
  | { kind: 'feeling'; feeling: Feeling };

export type Feeling = 'tired' | 'worried' | 'sleep' | 'eyes' | 'person';

const URGENT = /انتحر|انتحار|اقتل نفسي|اموت نفسي|انهي حياتي|اذي نفسي|ما اريد اعيش|ماريد اعيش|اتمني اموت|اريد اموت|suicid|kill myself|end my life|hurt myself|want to die/;

const FEELINGS: Array<[Feeling, RegExp]> = [
  ['sleep', /ما ?(?:ا|د)?ا?كدر انام|ما اقدر انام|ما يجيني نوم|نومي مت|سهران|can'?t sleep|insomnia/],
  ['eyes', /(?:راسي|عيوني|عيني|رقبتي|ظهري|ايدي) (?:يوجع|توجع|تعب|يعور)|صداع|headache|eyes hurt/],
  ['person', /زعلان مني|زعلانه مني|متخاصم|تعاركت|(?:upset|angry|mad) (?:with|at) me/],
  ['worried', /فاشل|ما راح الحك|ما الحك|قلق|خايف|مخنوق|ضايج|متوتر|مضغوط|زعلان|حزين|مهموم|anxious|stressed|overwhelmed|worried|failure/],
  ['tired', /ما عندي خلق|مالي خلق|ماكو خلق|تعبان|كسلان|ما ?اكدر ابدي|no energy|don'?t feel like|tired|procrastinat/],
];

const DAYS = ['احد', 'اثنين', 'ثلاثاء', 'اربعاء', 'خميس', 'جمعه', 'سبت'];
const DAYS_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** YYYY-MM-DD من «باجر»، «بعد 3 ايام»، «الخميس»، 25/12 … */
export function parseDate(norm: string, now: number): string | null {
  const plus = (n: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + n);
    return toDateInput(d.getTime());
  };
  const iso = norm.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  const valid = (y: number, m: number, d: number) => {
    const at = new Date(y, m - 1, d);
    return at.getMonth() === m - 1 && at.getDate() === d ? toDateInput(at.getTime()) : null;
  };
  if (iso) return valid(+iso[1], +iso[2], +iso[3]);
  const dm = norm.match(/(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?/);
  if (dm) {
    const year = dm[3] ? +dm[3] : new Date(now).getFullYear();
    const date = valid(year, +dm[2], +dm[1]);
    return date && !dm[3] && endOfDay(date) < now ? valid(year + 1, +dm[2], +dm[1]) : date;
  }
  if (/بعد باجر|بعد بكره/.test(norm)) return plus(2);
  if (/باجر|بكره|tomorrow/.test(norm)) return plus(1);
  if (/اليوم|today/.test(norm)) return plus(0);
  if (/يومين/.test(norm)) return plus(2);
  if (/اسبوعين/.test(norm)) return plus(14);
  const n = norm.match(/(\d{1,3})\s*(?:يوم|ايام|days?)/);
  if (n) return plus(+n[1]);
  if (/اسبوع|a week|next week/.test(norm)) return plus(7);
  const day = DAYS.findIndex((x, i) => norm.includes(x) || norm.includes(DAYS_EN[i]));
  return day >= 0 ? plus((day - new Date(now).getDay() + 7) % 7 || 7) : null;
}

const SESSIONS = /\s*(?:(جلستين|two sessions)|(\d{1,2})\s*(?:جلسات|جلسه|جلسة|sessions?)|(?:جلسه|جلسة)(?:\s+(?:وحده|وحدة|واحده|واحدة))?|one session)(?![\p{L}])/iu;

function tasksOf(text: string): Array<{ title: string; sessions: number }> {
  return parseTasksFromText(text)
    .map((t) => {
      const m = t.title.match(SESSIONS);
      const title = m ? t.title.replace(m[0], ' ').replace(/\s+/g, ' ').trim() : t.title;
      return { title, sessions: m ? (m[1] ? 2 : m[2] ? +m[2] : 1) : t.estimatedMinutes ? Math.max(1, Math.round(t.estimatedMinutes / 45)) : 1 };
    })
    .filter((t) => t.title.length > 1);
}

/* ---------------- الوقت والمدة والأوامر الشائعة (بعد normalizeArabic) ---------------- */

const NUM: Record<string, number> = { واحده: 1, وحده: 1, ثنتين: 2, اثنين: 2, ثنين: 2, ثلاثه: 3, ثلاث: 3, تلاته: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, ثمانيه: 8, تمانيه: 8, تمنيه: 8, ثمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, احدعش: 11, دعش: 11, اثنعش: 12, طنعش: 12, 'الحاديه عشره': 11, 'الثانيه عشره': 12, الواحده: 1, الثانيه: 2, الثالثه: 3, الرابعه: 4, الخامسه: 5, السادسه: 6, السابعه: 7, الثامنه: 8, التاسعه: 9, العاشره: 10 };
const N = `(?:\\d{1,3}|${Object.keys(NUM).sort((a, b) => b.length - a.length).join('|')})`;
const num = (w: string) => (/^\d/.test(w) ? +w : (NUM[w] ?? 0));
const HALF = '(?:\\s*و?\\s*(نص|نصف|ربع|ثلث))?';
const TIME = new RegExp(`(?:(?:ال|لل|ب|عال)?ساعه|at|to)?\\s*(${N})(?::(\\d{2}))?${HALF}\\s*(الصبح|صباحا|الفجر|فجرا|am|بالليل|باليل|الليل|ليلا|المسا|المساء|مساء|بالمسا|العصر|عصرا|الظهر|ظهرا|المغرب|العشا|pm)?`, 'u');
const NEEDS_CLOCK = new RegExp(`(?:(?:ال|لل|بال)?ساعه|\\bat\\b|\\bto\\b)\\s*${N}(?![\\p{L}\\d])|${N}(?::\\d{2})?\\s*(?:الصبح|صباحا|الفجر|am|بالليل|باليل|ليلا|المسا|المساء|مساء|العصر|الظهر|المغرب|pm)`, 'u');
const FRACTION: Record<string, number> = { نص: 30, نصف: 30, ربع: 15, ثلث: 20 };

/** «9 بالليل» ← 21:00. night/morning = الأرجح حين لا يُذكر الوقت من اليوم */
export function parseClock(norm: string, guess: 'morning' | 'night' | 'next', now = Date.now()): string | null {
  const m = norm.match(TIME);
  if (!m || !num(m[1]) || num(m[1]) > 23) return null;
  let h = num(m[1]);
  const min = m[2] ? +m[2] : m[3] ? FRACTION[m[3]] : 0;
  const part = m[4] ?? '';
  if (h <= 12) {
    if (/صب|فجر|am/.test(part)) h %= 12;
    else if (/ليل/.test(part)) h = h === 12 ? 0 : h < 6 ? h : h + 12;
    else if (part) h = (h % 12) + 12;
    else if (guess === 'morning') h %= 12;
    else if (guess === 'night') h = h === 12 ? 0 : h < 6 ? h : h + 12;
    else {
      const cur = new Date(now).getHours() * 60 + new Date(now).getMinutes();
      h = h === 12 ? 12 : h * 60 + min > cur ? h : h + 12;
    }
  }
  return `${String(h % 24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const DURATION = new RegExp(`(نص|نصف|ربع|ثلث)\\s*ساعه|(ساعتين)${HALF}|(${N})\\s*(?:ساعات|ساعه|hours?|hrs?)${HALF}|(?:لمده\\s*)?(?<![\\p{L}])(ساعه|an hour)(?!\\s*${N}(?![\\p{L}\\d]))${HALF}|(${N})\\s*(?:دقيقه|دقايق|دقائق|minutes?|mins?|min)`, 'u');
export function parseMinutes(norm: string): number | null {
  const m = norm.match(DURATION);
  if (!m) return null;
  if (m[1]) return FRACTION[m[1]];
  if (m[2]) return 120 + (FRACTION[m[3]] ?? 0);
  if (m[4]) return num(m[4]) * 60 + (FRACTION[m[5]] ?? 0);
  if (m[6]) return 60 + (FRACTION[m[7]] ?? 0);
  return num(m[8]);
}

const PLAN = '(?:ال|بال|لل|the |my |today\'?s )*(?:خطه|خطتي|جدول|جدولي|plan|schedule)(?:\\s+(?:اليوميه|اليوم|مالتي|مالي))*';
const TASKS = '(?:ال|بال|لل|the |my )*(?:مهام|tasks?|to-?do)(?:\\s+(?:list|مالتي|مالي))*';
const KIND: Array<[string, RegExp]> = [
  ['fun', /لعب|العب|جيم|gta|فلم|فيلم|مسلسل|مباراه|play|game|watch/], ['sport', /سبح|سباح|رياضه|تمرين|نادي|اركض|تمشي|gym|swim|run|walk/],
  ['food', /غدا|عشا|فطور|اكل|اتغدي|اتعشي|افطر|lunch|dinner|eat/], ['study', /ادرس|دراسه|امتحان|study/],
];
const kindOf = (t: string, fallback: string) => KIND.find(([, re]) => re.test(t))?.[0] ?? fallback;
const PRONOUN = /^(?:اياها|اياه|ياها|ياه|هاي|هذي|هذا|هذه|it|this|that)$/;
const trimTitle = (t: string) => t.replace(/^[\s:،,.-]+|[\s:،,.-]+$/g, '').replace(/\s+/g, ' ').trim();
/** يحذف الوقت والمدة وكلمات الزمن من العنوان */
const bare = (t: string) => trimTitle(t.replace(NEEDS_CLOCK, ' ').replace(DURATION, ' ').replace(/(?<![\p{L}])(?:هسه|الان|الحين|اليوم|باجر|لمده|now|today|for|at|الساعه|بالليل|الصبح|المسا|مساء|صباحا)(?![\p{L}])/gu, ' '));

/** أوامر تُنفَّذ بلا موديل: الموديل الصغير لا يُؤتمن عليها. ترجع null حين لا يكون المعنى قاطعاً */
function parseTool(norm: string, now: number): LocalCommand | null {
  const t = norm.replace(/^(?:لا|طيب|زين|تمام|اوكي|ok|please|ممكن|من فضلك|رجاء|can you|could you)[،,\s]+/, '').replace(/\s+(?:من فضلك|رجاء|لو سمحت|please)$/, '').trim();
  const tool = (name: string, args: Record<string, unknown>): LocalCommand => ({ kind: 'tool', name, args });
  const refused = refusedBy(t);
  let m: RegExpMatchArray | null;

  if (/^(?:رجع|تراجع|ارجع|undo)(?:\s+(?:عن\s+)?(?:اخر|الاخير|last|that).*)?$/.test(t)) return tool('undo_last', {});
  if (/(?:اطفي|طفي|اطفا|افتح|شيل|الغي|وقف|turn off|disable|unlock).*(?:القفل|قفل|lock)/.test(t)) return tool('focus_lock', { action: 'off' });
  if (/(?:شغل|فعل|اقفل|turn on|enable).*(?:القفل|قفل|lock)/.test(t)) return tool('focus_lock', { action: 'on' });

  const body = { weight: t.match(/(?:وزني|weigh)\s*(?:هو\s*)?(\d{2,3})/), height: t.match(/(?:طولي|height is)\s*(\d{2,3})/), age: t.match(/(?:عمري)\s*(\d{1,3})|i am (\d{1,3}) years/) };
  if (body.weight || body.height || body.age) return tool('set_profile', Object.fromEntries(Object.entries(body).filter(([, x]) => x).map(([key, x]) => [key, +(x![1] ?? x![2])])));

  // «أريد أقعد 7 وأنام 11»
  const wake = t.match(/(?:[اب]قعد|[اب]كعد|[اب]صحي|بفيق|استيقظ|اجلس من النوم|wake up|wake)\s+(?:علي\s+)?(.{0,28})/);
  const sleep = t.match(/(?:[اب]نام|نومي|sleep|go to bed)\s+(?:علي\s+)?(.{0,28})/);
  const cut = (x: string) => x.split(/\s+(?:و?(?:[اب]نام|[اب]قعد|[اب]كعد|[اب]صحي|بفيق|استيقظ)|and)(?:\s|$)/)[0];
  if ((wake || sleep) && t.length < 90) {
    const w = wake && parseClock(cut(wake[1]), 'morning');
    const z = sleep && parseClock(cut(sleep[1]), 'night');
    if (w || z) return tool('set_profile', { ...(w ? { wake: w } : {}), ...(z ? { sleep: z } : {}) });
  }

  if (/^(?:اليوم\s+)?(?:شربت|i drank|drank|(?:i )?had (?=.*(?:water|glass)))/.test(t)) {
    const ml = t.match(/(\d{2,4})\s*(?:مل|ml)/);
    const cups = t.match(new RegExp(`(${N})\\s*(?:كلاص|كوب|كاس|اكواب|كلاصات|glass)`, 'u'));
    if (ml) return tool('log_health', { kind: 'water', ml: +ml[1] });
    if (cups) return tool('log_health', { kind: 'water', glasses: num(cups[1]) });
    if (/كلاصين|كوبين|كاسين/.test(t)) return tool('log_health', { kind: 'water', glasses: 2 });
    if (/كلاص|كوب|كاس|مي|ماء|water|glass/.test(t)) return tool('log_health', { kind: 'water', glasses: 1 });
  }

  const media = t.match(/(?:اشغل|شغل|اشوف|اتفرج|watch|play)\s.*?(مسلسل|series|فلم|فيلم|movie)/);
  if (media && /امنتج|اشتغل|اعمل|نقاط|while/.test(t)) return tool('media_mode', { kind: /مسلسل|series/.test(media[1]) ? 'series' : 'movie', points_rate: /نص|نصف|half/.test(t) ? 0.5 : /(?:بدون|بلا|no) (?:نقاط|points)/.test(t) ? 0 : 1 });

  if ((m = t.match(/^(?:خلصت|كملت|انهيت|انجزت|اكملت|(?:i )?(?:finished|completed))\s+(?:من\s+)?(?:مهمه\s+)?(.{2,60})$/))) return tool('task_action', { title: trimTitle(m[1]), action: 'done' });

  if ((m = t.match(/(?:^|[،,]\s*)(?:مهمه\s+)?([^،,]{2,50}?)\s+(?:كملت|خلصت|انهيت|انجزت)(?:ه|ها)$/))) return tool('task_action', { title: trimTitle(m[1]).replace(/^ال/, ''), action: 'done' });
  if (new RegExp(`^(?:فرغ|فضي|صفر|نظف|امسح|الغي|احذف|شيل|clear|empty|delete)\\s+(?:كل\\s+|all\\s+)?${PLAN}(?:\\s+(?:كلها|كله|كامله|بالكامل))?$`, 'u').test(t)) return tool('plan_edit', { action: 'clear' });
  // «مهمة عادية: مراجعة السكربت»، «سوّيلي مهمة اسمها كذا»
  if (!refused.tasks && (m = t.match(/(?:^|\s)و?(?:مهمه(?:\s+(?:عاديه|جديده))?\s*:|(?:سوي|سويلي|اعمل|اعملي|انشئ|ضيف|ضيفلي|اضف|create|add)\s+(?:لي\s+)?(?:a\s+)?(?:مهمه|task)(?:\s+جديده)?\s+(?:اسمها|باسم|عنوانها|called|named))\s*(.{2,80})$/))) return tool('add_tasks', { tasks: [{ title: trimTitle(m[1]), sessions: 1 }] });
  // «عندي اجتماع الساعة 6 المسا»
  if (!refused.plan && NEEDS_CLOCK.test(t) && t.length < 90 && !/باجر|بكره|tomorrow/.test(t) && (m = t.match(/^(?:اليوم\s+)?(?:عندي|لدي|i have (?:an? )?)\s*(.+)$/))) {
    const title = bare(m[1].split(/[،,]/)[0]);
    if (title.length > 1) return tool('plan_edit', { action: 'add', title, minutes: parseMinutes(m[1]) ?? 60, kind: kindOf(title, 'out'), at: parseClock(m[1].match(NEEDS_CLOCK)![0], 'next', now) });
  }

  // نقل إلى المهام: «خلي اياها بالمهام، ما اريدها بالخطة»
  if ((m = t.match(new RegExp(`^(?:خلي|خليها|خليه|حط|حطها|انقل|انقلها|حول|حولها|put|move)\\s*(.*?)\\s*(?:في|الي|ب|ل|in|to|into)?\\s*${TASKS}(?=$|[\\s،,.])`, 'u')))) {
    const title = trimTitle(m[1].replace(/\s*(?:من|from)\s+.*$/, ''));
    return tool('plan_edit', { action: 'to_tasks', title: PRONOUN.test(title) ? '' : title });
  }
  if ((m = t.match(new RegExp(`^(?:شيل|شيلها|احذف|احذفها|امسح|امسحها|الغي|الغيها|remove|delete)\\s*(.*?)\\s*(?:من|from)\\s+${PLAN}$`, 'u')))) return tool('plan_edit', { action: 'remove', title: PRONOUN.test(m[1]) ? '' : trimTitle(m[1]) });
  if ((m = t.match(/^(?:شيل|احذف|امسح|remove|delete)\s+(?:ال)?(?:مهمه|task)\s+(.{2,60}?)(?:\s+(?:من فضلك|رجاء|لو سمحت|please))?$/))) return tool('task_action', { title: trimTitle(m[1]).replace(/^ال/, ''), action: 'delete' });
  if (NEEDS_CLOCK.test(t) && (m = t.match(/^(?:خلي|غير|انقل|اجل|قدم|move|reschedule|push|shift)\s+(?:the\s+|my\s+|وقت\s+|موعد\s+)?(.+?)\s+(?:علي\s+|الي\s+|ل)?(?:الساعه|لل?ساعه|to|at)\s*(.+)$/))) {
    const at = parseClock(m[2], 'next', now);
    if (at) return tool('plan_edit', { action: 'move', title: trimTitle(m[1]).replace(/^ال/, ''), at });
  }

  // إضافة بوجهة صريحة، ولو سبقها «ما أريد شيئاً بالخطة، بس…»
  if ((m = t.match(new RegExp(`(?:^|[\\s،,])(?:و|بس\\s+)?(?:ضيف|ضيفلي|تضيف|تضيفلي|اضيف|نضيف|اضف|زيد|احط|سجل|حط|add)\\s+(?:لي\\s+)?(.+)$`, 'u')))) {
    const rest = m[1];
    const toTasks = new RegExp(`(?:^|\\s)(?:في\\s+|الي\\s+|علي\\s+|to\\s+|in\\s+)?${TASKS}(?=$|[\\s،,.:])`, 'u');
    const toPlan = new RegExp(`(?:^|\\s)(?:في\\s+|الي\\s+|علي\\s+|to\\s+|in\\s+)?${PLAN}(?=$|[\\s،,.:])`, 'u');
    const clean = trimTitle(rest.split(/[،,]\s*(?:مو|مش|ما|لا|not|don)/)[0].replace(toTasks, ' ').replace(toPlan, ' ').replace(/^\s*(?:انه|اني|ان)\s+/, ''));
    if (!refused.plan && toPlan.test(rest)) return tool('plan_edit', { action: 'add', title: bare(clean), kind: kindOf(clean, 'work'), minutes: parseMinutes(clean) ?? 60, ...(NEEDS_CLOCK.test(clean) ? { at: parseClock(clean.match(NEEDS_CLOCK)![0], 'next', now) } : {}) });
    const into = clean.match(/^(?:علي|ل|الي|to)?\s*(?:مشروع|project)\s+(.+?)\s*[:،]\s*(.+)$/);
    const list = tasksOf((into ? into[2] : clean).replace(/\s+(?:وهم|وبعدين|وكذلك|وايضا|and)\s+/g, '، ').replace(/(جلستين|جلسه|جلسات)\s+و(?=\S)/g, '$1، '));
    if (list.length && (into || refused.plan || toTasks.test(rest))) return tool('add_tasks', { ...(into ? { project: into[1] } : {}), tasks: list });
  }

  // «راح ألعب FIFA 26 ساعتين» = الآن، «حلعب الساعة 9» = بموعده
  if (!refused.plan && t.length < 90 && !/باجر|بكره|غدا(?!\p{L})|tomorrow|بعد (?:يوم|اسبوع)|الاسبوع/u.test(t) && (m = t.match(/^(?:اليوم\s+|هسه\s+)*(?:(?:رايح|رايحه)\s+|(?:راح|رح)\s+(?=ا(?:لعب|سبح|روح|طلع|كل|تغدي|تعشي|فطر|درس|تمرن|تمشي|ركض|شوف|شتغل|منتج|قرا|زور|تسوق|شتري)(?!\p{L}))|ح(?=ا?(?:لعب|سبح|روح|طلع|اكل|تغدي|تعشي|درس|تمرن|تمشي|شوف|شتغل)(?!\p{L}))|(?:i am|i'm|im) (?:going to |gonna )|i will )(.{2,70})$/u))) {
    const title = bare(m[1]);
    const minutes = parseMinutes(m[1]) ?? 60;
    const kind = kindOf(m[1], 'out');
    if (title.length > 1) return NEEDS_CLOCK.test(m[1]) ? tool('plan_edit', { action: 'add', title, minutes, kind, at: parseClock(m[1].match(NEEDS_CLOCK)![0], 'next', now) }) : tool('going_out', { title, minutes, kind });
  }
  return null;
}

export function parseCommand(raw: string, now = Date.now()): LocalCommand | null {
  const text = raw.trim();
  // نفس طول النص تقريباً، بس بحروف موحدة — للمطابقة فقط
  const norm = normalizeArabic(text).replace(/[؟?!.]+$/, '').trim();
  if (URGENT.test(norm)) return { kind: 'urgent' };
  // السؤال والكلام الطويل (تفريغ الأفكار) للموديل
  const direct = /[؟?]/.test(text) || text.length > 140 ? null : parseTool(norm, now);
  if (direct) return direct;

  const add = text.match(/^(?:ممكن\s+)?(?:ضيف|ضيفلي|أضف|اضف|زيد|زيدلي|سجل|سجّل|سجللي|add)\s+(?:لي\s+)?(?:(?:ال)?مهام|(?:ال)?مهمة|(?:ال)?مهمه|مهمتين|tasks?|a task)?\s*:?\s*(.+)$/isu);
  if (add) {
    const tasks = tasksOf(add[1]);
    if (tasks.length) return { kind: 'add', tasks };
  }
  const project = text.match(/^(?:سوي|سويلي|سوّي|اعمل|أنشئ|انشئ|افتح|create|make|new)\s+(?:لي\s+)?(?:a\s+|new\s+)*(?:مشروع|بروجكت|project)(?:\s+جديد)?(?:\s+(?:اسمه|إسمه|باسم|بإسم|called|named))?\s*:?\s+(.+)$/iu);
  if (project) return { kind: 'project', name: project[1].replace(/^[«"']|[»"']$/g, '').trim().slice(0, 80) };

  if (text.length < 90 && /ديدلاين|ددلاين|موعد التسليم|اسلم|التسليم|deadline|due/.test(norm)) {
    const date = parseDate(norm, now);
    if (date) return { kind: 'deadline', date };
  }
  const remember = text.match(/^(?:تذكر|تذكّر|احفظ|remember)\s+(?:(?:إن|ان|أن|that)\s+)?(.+)$/iu);
  if (remember) return { kind: 'remember', note: remember[1].trim() };

  const starts = /^(?:يلا\s+)?(?:ابدا|ابدي|ابلش|بلش|شغل|نبدي|نبلش|start|begin)/.test(norm);
  if ((starts && /خمس|5|five/.test(norm)) || /(?:شغل|ابد[اي]|ابلش)\S*\s+(?:لي\s+)?(?:خمس|5)\s*(?:دق|min)/.test(norm)) return { kind: 'start', five: true };
  if (starts && (/جلس|تركيز|مؤقت|موقت|تايمر|شغل|focus|session|timer/.test(norm) || norm.split(' ').length === 1)) return { kind: 'start', five: false };

  if (/(?:شكد|كم|شوكت|متي|how (?:much|long)|when).*(?:باقي|اخلص|نخلص|تخلص|يخلص|left|finish|done)/.test(norm)) return { kind: 'remaining' };
  if (/(?:بشنو|منين|من وين|بياهو|شنو).*(?:ابدي|ابدا|ابلش|اسوي هسه|اشتغل هسه)|what should i (?:do|start)|where do i start/.test(norm)) return { kind: 'first' };

  const feeling = FEELINGS.find(([, re]) => re.test(norm));
  return feeling ? { kind: 'feeling', feeling: feeling[0] } : null;
}

/** كلمات عراقية → فصحى: الموديل الخفيف يفهمها أحسن بهواي */
const PLAIN: Array<[string, string]> = [
  ['شلونك', 'كيف حالك'], ['شلون', 'كيف'], ['شنو', 'ما'], ['شكد', 'كم'], ['شوكت', 'متى'], ['ليش', 'لماذا'], ['وين', 'أين'], ['منو', 'من'],
  ['هسه', 'الآن'], ['باجر', 'غداً'], ['هواي', 'كثيراً'], ['هواية', 'كثيراً'], ['ماكو', 'لا يوجد'], ['اكو', 'يوجد'], ['أكو', 'يوجد'], ['زين', 'جيد'],
  ['ما اكدر', 'لا أستطيع'], ['ما أكدر', 'لا أستطيع'], ['اكدر', 'أستطيع'], ['أكدر', 'أستطيع'], ['تكدر', 'تستطيع'], ['انطيني', 'أعطني'], ['اكتبلي', 'اكتب لي'],
  ['كلي', 'قل لي'], ['زعلان', 'غاضب'], ['مال', 'الخاص بـ'], ['حيل', 'جداً'], ['شسوي', 'ماذا أفعل'], ['اسوي', 'أعمل'], ['أسوي', 'أعمل'], ['بشنو', 'بماذا'], ['وياه', 'معه'], ['ويا', 'مع'],
];
export const toPlainArabic = (s: string): string => PLAIN.reduce((a, [x, y]) => a.replace(new RegExp(`(?<!\\p{L})${x}(?!\\p{L})`, 'gu'), y), s);

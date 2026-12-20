/**
 * أوامر المساعد الواضحة ينفذها البرنامج بنفسه، بدون موديل: الموديل الخفيف يغلط بيها.
 * تحليل نص فقط — التنفيذ بـ aiClient.
 */
import { endOfDay, toDateInput } from '@/lib/deadline';
import { normalizeArabic, parseTasksFromText } from '@/lib/taskTextParser';

export type LocalCommand =
  | { kind: 'urgent' }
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

export function parseCommand(raw: string, now = Date.now()): LocalCommand | null {
  const text = raw.trim();
  // نفس طول النص تقريباً، بس بحروف موحدة — للمطابقة فقط
  const norm = normalizeArabic(text).replace(/[؟?!.]+$/, '').trim();
  if (URGENT.test(norm)) return { kind: 'urgent' };

  const add = text.match(/^(?:ممكن\s+)?(?:ضيف|ضيفلي|أضف|اضف|زيد|زيدلي|سجل|سجّل|سجللي|add)\s+(?:لي\s+)?(?:(?:ال)?مهام|(?:ال)?مهمة|(?:ال)?مهمه|مهمتين|tasks?|a task)?\s*:?\s*(.+)$/isu);
  if (add) {
    const tasks = tasksOf(add[1]);
    if (tasks.length) return { kind: 'add', tasks };
  }
  const project = text.match(/^(?:سوي|سويلي|سوّي|اعمل|أنشئ|انشئ|افتح|create|make|new)\s+(?:لي\s+)?(?:a\s+|new\s+)*(?:مشروع|بروجكت|project)(?:\s+جديد)?(?:\s+(?:اسمه|إسمه|باسم|بإسم|called|named))?\s*:?\s+(.+)$/iu);
  if (project) return { kind: 'project', name: project[1].replace(/^[«"']|[»"']$/g, '').trim().slice(0, 80) };

  if (/ديدلاين|ددلاين|موعد التسليم|اسلم|التسليم|deadline|due/.test(norm)) {
    const date = parseDate(norm, now);
    if (date) return { kind: 'deadline', date };
  }
  const remember = text.match(/^(?:تذكر|تذكّر|احفظ|remember)\s+(?:(?:إن|ان|أن|that)\s+)?(.+)$/iu);
  if (remember) return { kind: 'remember', note: remember[1].trim() };

  const starts = /^(?:يلا\s+)?(?:ابدا|ابدي|ابلش|بلش|شغل|نبدي|نبلش|start|begin)/.test(norm);
  if (starts && /خمس|5|five/.test(norm)) return { kind: 'start', five: true };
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

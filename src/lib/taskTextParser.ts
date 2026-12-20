/**
 * محلل نصي محلي (بدون إنترنت وبدون خادم) يحوّل كلام الممنتج إلى مهام مصنفة.
 * يُستخدم كـ Fallback عندما يكون companion_hub مغلقاً، ولتخمين مرحلة أي عنوان مهمة.
 * يفهم اللهجة العراقية الشائعة: "أول شي"، "وبعدين"، "وراها"، "لازم"، "وهمين"...
 */
import type { EditingStage, ParsedVoiceTask } from '@/types/app';

/* ============================================================
 * التطبيع
 * ============================================================ */

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** توحيد الحروف وإزالة التشكيل لتسهيل المطابقة (للمقارنة فقط وليس للعرض) */
export function normalizeArabic(s: string): string {
  return s
    .replace(/[ً-ْٰـ]/g, '') // تشكيل + تطويل
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .toLowerCase();
}

/* ============================================================
 * تصنيف المرحلة
 * ============================================================ */

/** الترتيب مهم: العبارات الأدق أولاً (مثل "مؤثرات صوتية" قبل "مؤثرات") */
const STAGE_KEYWORDS: Array<[EditingStage, string[]]> = [
  ['audio', ['مؤثرات صوتيه', 'صوتيات', 'مكساج', 'مكس', 'صوت', 'موسيقي', 'ميوزك', 'نويز', 'audio', 'music', 'sfx', 'mix', 'voice', 'فويس']],
  ['final_cut', ['تقطيع نهائي', 'قص نهائي', 'نهائي', 'فاينل', 'final', 'fine cut', 'اللمسات الاخيره']],
  ['rough_cut', ['تقطيع اولي', 'قص اولي', 'اولي', 'rough', 'فرز', 'سلكت', 'select', 'مزامنه', 'sync', 'تقطيع', 'قص', 'cut']],
  ['camera', ['تتبع', 'تراكنك', 'تراك', 'tracking', 'track', 'كاميرا', 'camera', 'تثبيت', 'stabiliz', 'warp', 'زووم', 'zoom']],
  ['motion_plan', ['تخطيط', 'ستوري بورد', 'ستوريبورد', 'storyboard', 'سكتش', 'sketch', 'plan', 'بلان']],
  ['intro', ['مقدمه', 'انترو', 'intro', 'opener', 'لوقو', 'لوجو', 'logo', 'تايتل', 'title']],
  ['vfx_ae', ['افتر', 'after', 'مؤثرات', 'افكت', 'vfx', 'كروما', 'chroma', 'green screen', 'روتو', 'roto', 'ماسك', 'mask', 'موشن', 'motion', 'انيميشن', 'animation', 'كابشن', 'caption', 'نصوص', 'lower third']],
  ['color', ['تلوين', 'الوان', 'لون', 'كلر', 'color', 'colour', 'grade', 'grading', 'lut']],
  ['export', ['تصدير', 'اكسبورت', 'export', 'رندر', 'render', 'مراجعه', 'review', 'تسليم', 'رفع', 'upload']],
];

export function guessStage(title: string, fallback: EditingStage = 'rough_cut'): EditingStage {
  const text = normalizeArabic(title);
  let best: EditingStage | null = null;
  let bestScore = 0;
  for (const [stage, words] of STAGE_KEYWORDS) {
    let score = 0;
    for (const w of words) {
      if (text.includes(w)) score += w.length > 5 ? 2 : 1; // العبارات الطويلة أدق
    }
    if (score > bestScore) {
      bestScore = score;
      best = stage;
    }
  }
  return best ?? fallback;
}

/* ============================================================
 * المدة التقديرية
 * ============================================================ */

const DURATION_PATTERNS: Array<[RegExp, (m: RegExpMatchArray) => number]> = [
  [/(?:نص|نصف)\s*ساع[هة]/, () => 30],
  [/ربع\s*ساع[هة]/, () => 15],
  [/ساعتين/, () => 120],
  [/(\d+(?:\.\d+)?)\s*(?:ساع[هة]|ساعات|hours?|h\b)/i, (m) => Math.round(Number(m[1]) * 60)],
  [/(\d+)\s*(?:دقيق[هة]|دقايق|دقائق|دقيقتين|د\b|mins?|minutes?|m\b)/i, (m) => Number(m[1])],
  [/دقيقتين/, () => 2],
  [/ساع[هة]/, () => 60],
];

function extractMinutes(text: string): { minutes?: number; rest: string } {
  const norm = text.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
  for (const [re, toMin] of DURATION_PATTERNS) {
    const m = norm.match(re);
    if (m) {
      const minutes = toMin(m);
      // إزالة عبارة المدة مع حروف الجر المحيطة ("تقريباً"، "خلال"، "ب")
      const rest = norm
        .replace(m[0], ' ')
        .replace(/\s(?:تقريبا|تقريباً|حوالي|خلال|يمكن|بـ?)\s*$/u, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { minutes: minutes > 0 && minutes <= 600 ? minutes : undefined, rest };
    }
  }
  return { rest: norm };
}

/* ============================================================
 * التقسيم والتنظيف
 * ============================================================ */

const CONNECTORS = [
  'وبعدين',
  'بعدين',
  'وبعدها',
  'بعدها',
  'وراها',
  'ووراها',
  'وراه',
  'ووراه',
  'وورا هذا',
  'وبعد هذا',
  'بعد ذلك',
  'وبعد ذلك',
  'ثم',
  'وثم',
  'وهمين',
  'وهم',
  'وكمان',
  'وأخيراً',
  'واخيرا',
  'وآخر شي',
  'واخر شي',
  'then',
  'and then',
];

const LEADING_FILLERS =
  /^(?:و\s*)?(?:اليوم|هسه|هسة|هسا|باجر|بكرة|بكره|أول\s*شي|اول\s*شي|ثاني\s*شي|ثالث\s*شي|أولاً|اولا|أولا|ثانياً|ثانيا|ثالثاً|ثالثا|لازم|راح|رح|أريد|اريد|أبي|ابي|أبغى|ابغى|خلي|خلّي|نسوي|اسوي|أسوي|نشتغل\s+على|اشتغل\s+على|أشتغل\s+على|عندي|المهمة|مهمة)\s+/u;

/**
 * «و» العادية لا تفصل مهام (الصوت والموسيقى = مهمة واحدة)، لكن «و» متبوعة بفعل عمل
 * أو مرحلة مونتاج بدون «ال» تبدأ غالباً مهمة جديدة: «انترو بالافتر وتتبع كاميرا».
 */
const WAW_TASK_STARTERS = new Set(
  [
    'تتبع', 'تراكنك', 'تلوين', 'رندر', 'تصدير', 'كروما', 'روتو', 'انترو', 'مقدمه', 'مونتاج', 'تقطيع',
    'مكس', 'مكساج', 'تثبيت', 'كابشن', 'مراجعه', 'تسليم', 'تخطيط', 'ستوري',
    'اضبط', 'نضبط', 'اسوي', 'نسوي', 'اعدل', 'نعدل', 'اشتغل', 'نشتغل', 'اكمل', 'نكمل', 'اقطع', 'نقطع',
    'الون', 'نلون', 'اصدر', 'نصدر', 'اركب', 'نركب', 'اصلح', 'نصلح',
  ].map(normalizeArabic),
);

function splitOnTaskWaw(piece: string): string[] {
  const parts: string[] = [];
  let start = 0;
  const re = /\s+و(\S+)/gu;
  for (let m = re.exec(piece); m; m = re.exec(piece)) {
    const word = normalizeArabic(m[1]).replace(/[،,.؛;]+$/, '');
    const left = piece.slice(start, m.index).trim();
    if (WAW_TASK_STARTERS.has(word) && left.split(/\s+/).length >= 2) {
      parts.push(left);
      start = m.index + m[0].length - m[1].length; // نبدأ من الكلمة بدون «و»
    }
  }
  parts.push(piece.slice(start).trim());
  return parts.filter(Boolean);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CONNECTOR_RE = new RegExp(`\\s+(?:${CONNECTORS.map(escapeRe).join('|')})\\s+`, 'giu');

function cleanTitle(s: string): string {
  let t = s.trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEADING_FILLERS, '').trim();
  t = t.replace(/^[\s\-–—•*:.،,؛;]+|[\s\-–—•*:.،,؛;]+$/g, '').trim();
  return t.slice(0, 160);
}

/** يقسم النص إلى مهام مصنفة مع المدة التقديرية */
export function parseTasksFromText(text: string): ParsedVoiceTask[] {
  if (!text.trim()) return [];

  const pieces = text
    .replace(/\r/g, '')
    .split(/\n+|[،؛;]|(?<=[^\d])\.(?=\s|$)|\s-\s/u)
    .flatMap((p) => p.split(CONNECTOR_RE))
    .flatMap(splitOnTaskWaw)
    .map((p) => p.replace(/^\s*(?:\d+[).\-]|[-•*])\s*/, '')) // ترقيم القوائم
    .map((p) => p.trim())
    .filter(Boolean);

  const tasks: ParsedVoiceTask[] = [];
  for (const piece of pieces) {
    const { minutes, rest } = extractMinutes(piece);
    const title = cleanTitle(rest);
    if (title.length < 2) continue;
    tasks.push({ title, stage: guessStage(title), estimatedMinutes: minutes, confidence: 0.5 });
  }
  return tasks.slice(0, 40);
}

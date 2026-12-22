/**
 * عربي / English.
 * النص العربي هو المفتاح نفسه، والترجمة في en.ts (scripts/check-i18n.mjs يكشف الناقص).
 * اللغة تُقرأ مرة واحدة عند الإقلاع — التبديل يعيد تحميل الواجهة (lib/switchLang.ts).
 */
import { EN } from './en';
/** نصوص قديمة باللهجة ← فصحى (المفتاح يبقى كما هو حتى لا تنكسر en.ts) */
import FUSHA from './fusha.json';
const AR = FUSHA as Record<string, string>;

export type Lang = 'ar' | 'en';
/** خارج بادئة ft- حتى لا يدخل في ترحيل الحفظ */
export const LANG_KEY = 'frametimer-lang';

function readLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export const lang: Lang = readLang();
export const isRtl = lang === 'ar';
/** أرقام لاتينية باللغتين لوضوح القراءة */
export const locale = isRtl ? 'ar-u-nu-latn' : 'en-GB';

type Arg = string | number | null | undefined;

/** رقم حساب أو هاتف مثل 000-111 ينقلب بعد كلمة عربية؛ نثبّته من اليسار لليمين. للعرض فقط لا للنسخ */
export const keepNumbers = (s: string): string => s.replace(/\+?[0-9][0-9 ./+-]*[0-9]/g, '\u2066$&\u2069');

/** اسم عربي وسط جملة إنجليزية يقلب ترتيب الأرقام بعده؛ نعزله بعلامات الاتجاه */
function isolate(arg: Arg): string {
  const s = String(arg ?? '');
  return lang === 'en' && /[\u0600-\u06ff]/.test(s) ? `\u2068${s}\u2069` : s;
}

export function tr(ar: string, ...args: Arg[]): string {
  const text = lang === 'en' ? (EN[ar] ?? ar) : (AR[ar] ?? ar);
  return args.length ? text.replace(/\{(\d)\}/g, (_, i) => isolate(args[Number(i)])) : text;
}

/** عدد + معدود بصيغة صحيحة: جلسة، جلستين، 3 جلسات، 11 جلسة / 1 session, 2 sessions */
export function plural(n: number, ar: [one: string, two: string, few: string], en: [one: string, many: string]): string {
  if (lang === 'en') return `${n} ${n === 1 ? en[0] : en[1]}`;
  if (n === 1) return ar[0];
  if (n === 2) return ar[1];
  const r = Math.abs(n) % 100;
  return `${n} ${r >= 3 && r <= 10 ? ar[2] : ar[0]}`;
}

export const nSessions = (n: number) => plural(n, ['جلسة', 'جلستين', 'جلسات'], ['session', 'sessions']);
export const nTasks = (n: number) => plural(n, ['مهمة', 'مهمتين', 'مهام'], ['task', 'tasks']);
export const nFiles = (n: number) => plural(n, ['ملف', 'ملفين', 'ملفات'], ['file', 'files']);
export const nDays = (n: number) => plural(n, ['يوم', 'يومين', 'أيام'], ['day', 'days']);
export const nLines = (n: number) => plural(n, ['سطر', 'سطرين', 'أسطر'], ['line', 'lines']);

/** 135 → «ساعتين و15 د» / 2h 15m */
export function duration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (lang === 'en') return h ? `${h}h${rest ? ` ${rest}m` : ''}` : `${m} min`;
  if (!h) return `${m} د`;
  const hours = plural(h, ['ساعة', 'ساعتين', 'ساعات'], ['', '']);
  return rest ? `${hours} و${rest} د` : hours;
}

const clockFmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true });
const dayClockFmt = new Intl.DateTimeFormat(locale, { weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true });
/** 4:35 م — ومع اسم اليوم إذا كان الوقت بيوم ثاني */
export function clockTime(ts: number, now = Date.now()): string {
  return new Date(ts).toDateString() === new Date(now).toDateString() ? clockFmt.format(ts) : dayClockFmt.format(ts);
}

/** نص محفوظ بالعربي ويُترجم وقت العرض بـ tr() — للقوائم الجاهزة التي يعدّلها المستخدم */
export const k = (ar: string): string => ar;

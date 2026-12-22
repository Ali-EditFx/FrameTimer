/**
 * حارس الصدق: الموديل المحلي قد يقول «عدّلت خطتك» دون أن يستعمل أداة.
 * هنا فحوص نصية فقط: هل الرد يدّعي تغييراً؟ وما الذي رفضه المستخدم صراحةً؟ التنفيذ بـ aiClient.
 */
import { tr } from '@/lib/i18n';
import { normalizeArabic } from '@/lib/taskTextParser';

/** أفعال تغيير بصيغة الماضي (بعد توحيد الحروف) */
const DID = 'سجلت|حفظت|ضفت|اضفت|شغلت|طفيت|اطفات|بدلت|غيرت|حدثت|رتبت|خليت|عدلت|حذفت|مسحت|شلت|نقلت|سويت|انشات|وضعت|حطيت|ازلت|الغيت|ادرجت|جدولت|خططت|نظمت|ثبتت|ارجعت|رجعت|بدات|اوقفت|جهزت|انضافت|تعدلت|انحذفت|انحفظت|صارت';
/** وعد بلا تنفيذ يُعامل كالادعاء: «سأضيفها» والأداة لم تُستعمل */
const WILL = '(?:س|راح |رح |حا?)(?:ا|ن)(?:ضيف|عدل|حذف|سجل|نقل|رتب|غير|حفظ|درج|جدول|حط|خلي|سوي|شيل|نشئ|زيل)';
/** «أصبح لديك الآن مهام…»، «سأقوم بإضافتها»: ادعاء أو وعد بلا فعل مباشر */
const STATE = '(?:اصبح|صار)ت?\\s+(?:الان\\s+)?(?:لديك|عندك|جدولك|خطتك|يومك|اليوم|مهامك)|س(?:ا|ن)قوم ب(?:اضاف|تعديل|حذف|تسجيل|نقل|ترتيب|تغيير|حفظ|ادراج|جدول)';
const SUFFIX = '(?:ها|ه|هم|هن|لك|لكم|الك|لكها|تها|ته)?';
const AR_CLAIM = new RegExp(`(?<=^|[\\s«"(\\[،.!؟:*✓✅-])(?:و|ف|لقد |قد )?(?:تم(?:ت)?(?= )|قمت ب|(?:${DID})${SUFFIX}(?=$|[\\s،.!؟:»")*])|${WILL}|${STATE})`, 'u');
/** «ما سجلت أي وجبة» و«المهام التي أضفتها» كلام عن المستخدم، ليس ادعاءً */
const NOT_CLAIM = /(?:^|\s)(?:ما|لم|لا|اذا|لو|كم|هل|متي|التي|الذي|اللي|كلما|بعدما|عندما)\s+(?:قد\s+)?\S+/gu;
const EN_CLAIM = /\b(?:I(?:'ve| have)? (?:just )?(?:saved|added|logged|updated|started|set|changed|removed|deleted|moved|scheduled|created|turned)|I(?:'ll| will) (?:add|update|save|remove|move|schedule|set|create|change|log)|(?:has|have) been (?:saved|added|logged|updated|removed|moved|scheduled|created|changed))\b|^\s*done\b|\[done/i;

/** رد يدّعي أنه غيّر شيئاً في البرنامج (أو يعد بذلك) */
export const claimsAction = (text: string): boolean => EN_CLAIM.test(text) || AR_CLAIM.test(normalizeArabic(text).replace(NOT_CLAIM, ' '));

/** يحذف جمل الادعاء الكاذبة ويقول الحقيقة بدلها */
export function honest(text: string): string {
  const kept = (text.match(/[^.!؟?\n]+[.!؟?\n]*/gu) ?? []).filter((s) => !claimsAction(s)).join('').trim();
  return `${kept ? `${kept}\n\n` : ''}${tr('لم يتغيّر شيء في البرنامج. قل لي ما تريد بجملة واحدة واضحة، مثل: «أضف لعب FIFA 26 إلى المهام» أو «احذف الرياضة من الخطة».')}`;
}

const NEG = "(?:ما (?:ا|ن)?(?:ريد|بغي|بي|حب)\\S*|ما بدي\\S*|لا (?:ا|ن)ريد\\S*|ماريد\\S*|مش عا\\S+|مو|مب|عوف|اترك|لا (?:ت|ي)?(?:حط|ضيف|سوي|خلي|عدل|غير|لمس)\\S*|بدون|بلا|(?:do not|don'?t) (?:want|put|add|touch|change)|not(?: in| on| to)?|without|leave)";
const refuses = (target: string) => new RegExp(`(?:^|[\\s،,.!])${NEG}(?:\\s+[^\\s،,.!؟?:]+){0,4}?\\s*(?:\\S{0,3})(?:${target})`, 'u');
const NO_PLAN = refuses('خطه|خطتي|جدول|plan|schedule');
const NO_TASKS = refuses('مهام|مهمه|تاسك|tasks?|to-?do');

export interface Refused {
  plan: boolean;
  tasks: boolean;
}
/** ما رفضه المستخدم بهذه الرسالة: الأدوات المقابلة تُحجب عن الموديل، فلا يستطيع مخالفته */
export function refusedBy(text: string): Refused {
  const t = normalizeArabic(text);
  return { plan: NO_PLAN.test(t), tasks: NO_TASKS.test(t) };
}

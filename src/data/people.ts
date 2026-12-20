/** كلام لطيف ونصايح تعامل حسب اللي يكتبه المستخدم. مو تحليل ولا حكم على أحد. */
import { k, tr } from '@/lib/i18n';
import type { Mood, Person, Relation } from '@/store/useCalmStore';

export const RELATIONS: Record<Relation, string> = { friend: k('صديق'), family: k('من الأهل'), partner: k('شريك الحياة'), colleague: k('زميل شغل'), client: k('عميل'), other: k('غيره') };
export const MOODS: Record<Mood, string> = { good: k('زينة'), distant: k('باردة شوية'), upset_with_me: k('زعلان مني'), upset_with_them: k('آني زعلان') };

const WORDS: Record<Mood, string[]> = {
  good: [k('علاقة زينة نعمة، وتعيش بالأشياء الصغيرة: سؤال، ضحكة، ووقت.'), k('حلو إنك تكتب عن {0}. اللي ينتبه للناس يبقون يمه.')],
  distant: [k('البعد مو معناه النهاية. أحياناً رسالة وحدة بسيطة ترجع كلشي.'), k('يمكن {0} هم ينتظر إنت تبدي. ما تخسر شي إذا سألت.')],
  upset_with_me: [k('كلنا نغلط. إنك مهتم تراضي {0} هذا لوحده شي زين بيك.'), k('الزعل ويا ناس نحبهم يوجع لأنهم مهمين عدنا.')],
  upset_with_them: [k('حقك تزعل. وحقك هم تحجي اللي بقلبك بهدوء.'), k('تكدر تزعل من اللي سواه {0} وتبقى تحبه. الاثنين يصيرون سوا.')],
};

const TIPS: Record<Mood, string[]> = {
  good: [k('دز رسالة قصيرة بدون مناسبة.'), k('احفظ موعد مهم إله وذكّره بيه.'), k('كوله شي محدد يعجبك بيه، مو بس «إنت طيب».')],
  distant: [k('ابدأ بسؤال خفيف، مو بعتاب: «شلونك؟ صارلنا زمان».'), k('اقترح وقت ومكان محدد بدل «لازم نشوفك».'), k('إذا ما جاوب، انتظر جم يوم وجرب مرة ثانية وبس.')],
  upset_with_me: [k('اعتذر بجملة وحدة بدون «بس»: «آسف لأن…».'), k('اسأل «شنو يريحك؟» واسمع للأخير بدون ما تدافع عن نفسك.'), k('سوي شي واحد يبين إنك تغيرت، وانطيه وقته.')],
  upset_with_them: [k('انتظر لين تهدى، وبعدين احجي عن الموقف مو عن الشخص.'), k('كول «آني حسيت بـ…» بدل «إنت دائماً…».'), k('قرر قبلها شنو تريد: اعتذار، توضيح، لو بس يسمعك.')],
};

const BY_RELATION: Record<Relation, string> = {
  friend: k('ويا الصديق: الصراحة الخفيفة أحسن من السكوت الطويل.'),
  family: k('ويا الأهل: اختار وقت هادي وبدون ناس، والنبرة أهم من الكلام.'),
  partner: k('ويا شريكك: اسمع حتى تفهم، مو حتى ترد. ولا تحلون الزعل وإنتوا تعبانين.'),
  colleague: k('بالشغل: خلي الحجي عن المهمة والوقت، ومكتوب إذا كان مهم.'),
  client: k('ويا العميل: كون واضح بالموعد والسعر وعدد التعديلات، وبنبرة هادية.'),
  other: k('الاحترام والوضوح يكفون ويا أغلب الناس.'),
};

const MESSAGE: Record<Mood, string> = {
  good: k('هلو {0}، خطرت ببالي وحبيت أسلم. شلونك؟'),
  distant: k('هلو {0}، صارلنا زمان ما حجينا. شلون أمورك؟ خل نلتقي هالأسبوع إذا عندك وقت.'),
  upset_with_me: k('{0}، آسف على اللي صار. كان لازم أنتبه أكثر. إذا تحب نحجي، آني موجود.'),
  upset_with_them: k('{0}، أريد أحجي وياك بموضوع مضايقني، لأن تهمني علاقتنا. شوكت يناسبك؟'),
};

export interface PersonCard {
  words: string[];
  tips: string[];
  message: string;
}

export function cardFor(p: Person): PersonCard {
  const words = WORDS[p.mood].map((w) => tr(w, p.name));
  if (p.likes.trim()) words.push(tr('إنت تعرف شنو يفرّح {0}: {1}. هاي مو أي واحد ينتبه إلها.', p.name, p.likes.trim()));
  const tips = [...TIPS[p.mood].map((t) => tr(t)), tr(BY_RELATION[p.relation])];
  if (p.dislikes.trim()) tips.unshift(tr('تجنب هسه: {0}.', p.dislikes.trim()));
  if (p.likes.trim()) tips.unshift(tr('ابدأ بشي يحبه: {0}.', p.likes.trim()));
  return { words, tips, message: tr(MESSAGE[p.mood], p.name) };
}

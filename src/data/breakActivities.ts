/** تمارين الاستراحة الجاهزة — المستخدم يعدّلها ويضيف عليها من الإعدادات. */
import { k } from '@/lib/i18n';

export interface BreakActivity {
  id: string;
  title: string;
  how: string;
  seconds: number;
  /** short = بين الجلسات، long = للراحة الطويلة فقط */
  when: 'short' | 'long';
  enabled: boolean;
}

export const DEFAULT_ACTIVITIES: BreakActivity[] = [
  { id: 'eyes', title: k('ريّح عيونك'), how: k('باوع على شي بعيد، 6 أمتار أو أكثر، وارمش براحتك.'), seconds: 20, when: 'short', enabled: true },
  { id: 'breath', title: k('نفس هادئ'), how: k('شهيق 4 ثواني من الأنف، وزفير 6 ثواني من الفم. كررها براحتك.'), seconds: 60, when: 'short', enabled: true },
  { id: 'wrist', title: k('المعصم والأصابع'), how: k('افتح أصابعك واقبضها 10 مرات، ودوّر المعصمين ببطء.'), seconds: 45, when: 'short', enabled: true },
  { id: 'neck', title: k('الرقبة والكتف'), how: k('ميّل راسك لكل جهة 15 ثانية، وارفع كتافك وانزلهم 10 مرات.'), seconds: 60, when: 'short', enabled: true },
  { id: 'squat', title: k('حرّك رجليك'), how: k('10 سكوات، أو اصعد وانزل الدرج مرة.'), seconds: 60, when: 'short', enabled: true },
  { id: 'water', title: k('اشرب مي'), how: k('قوم من مكانك وجيب كلاص مي.'), seconds: 60, when: 'short', enabled: true },
  { id: 'walk', title: k('تمشّى'), how: k('اطلع من الغرفة وتمشى شوية، بدون تلفون.'), seconds: 600, when: 'long', enabled: true },
  { id: 'lie', title: k('تمدد وغمّض'), how: k('تمدد على ظهرك وغمض عيونك. مو لازم تنام.'), seconds: 600, when: 'long', enabled: true },
];

/** الأدوار الجاهزة للمساحات: أيقونة ولون واقتراحات، وما يُخفى افتراضياً حتى لا تزدحم القائمة. */
import { k } from '@/lib/i18n';
import type { SpaceKind } from '@/types/app';
import type { Page } from '@/store/useAppStore';

export type RoleId = 'school' | 'uni' | 'teacher' | 'everyday' | 'editor' | 'designer' | 'freelance' | 'doctor' | 'engineer' | 'dev' | 'sport' | 'custom';
export interface RoleMeta {
  id: RoleId;
  label: string;
  hint: string;
  icon: string;
  color: string;
  /** edit = مراحل مونتاج وملفات مشاريع */
  kind: SpaceKind;
  hidden: Page[];
  ideas: string[];
}

export const ROLES: RoleMeta[] = [
  { id: 'school', label: k('طالب مدرسة'), hint: k('واجبات وامتحانات'), icon: 'school', color: '#4a9eed', kind: 'life', hidden: ['money', 'album'], ideas: [k('حل الواجب'), k('مراجعة درس اليوم'), k('تحضير حقيبة الغد'), k('حفظ')] },
  { id: 'uni', label: k('طالب جامعة'), hint: k('محاضرات ومشاريع'), icon: 'cap', color: '#6f7dff', kind: 'life', hidden: ['money', 'album'], ideas: [k('مراجعة محاضرة'), k('تلخيص فصل'), k('حل أسئلة سابقة'), k('كتابة التقرير')] },
  { id: 'teacher', label: k('معلم'), hint: k('دروس وتصحيح وتحضير'), icon: 'book', color: '#3fa7a0', kind: 'life', hidden: ['money', 'album'], ideas: [k('تحضير درس'), k('تصحيح الواجبات'), k('وضع أسئلة الامتحان'), k('متابعة طالب')] },
  { id: 'everyday', label: k('يومي العادي'), hint: k('بيت وأهل ومشاوير'), icon: 'house', color: '#5fb98a', kind: 'life', hidden: ['money', 'album'], ideas: [k('ترتيب البيت'), k('مشوار'), k('مكالمة العائلة'), k('تسوّق')] },
  { id: 'editor', label: k('مونتير'), hint: k('مقاطع ومراحل مونتاج'), icon: 'clapperboard', color: '#ff7a45', kind: 'edit', hidden: [], ideas: [k('تقطيع أولي'), k('تلوين'), k('ترتيب الصوت'), k('تصدير ومراجعة')] },
  { id: 'designer', label: k('مصمم'), hint: k('فوتوشوب وهويات'), icon: 'palette', color: '#e8679b', kind: 'life', hidden: [], ideas: [k('جمع المراجع'), k('سكتش أولي'), k('تعديلات العميل'), k('تسليم الملفات')] },
  { id: 'freelance', label: k('عمل حر'), hint: k('عملاء وتسليم وفواتير'), icon: 'handshake', color: '#f2b33d', kind: 'life', hidden: [], ideas: [k('الرد على عميل'), k('إرسال فاتورة'), k('تسليم مشروع'), k('عرض سعر')] },
  { id: 'doctor', label: k('طبيب'), hint: k('دوام ومرضى ودراسة'), icon: 'stethoscope', color: '#2bb3a3', kind: 'life', hidden: ['album'], ideas: [k('متابعة الحالات'), k('كتابة التقارير'), k('قراءة بحث'), k('تحضير المناوبة')] },
  { id: 'engineer', label: k('مهندس'), hint: k('مخططات ومواقع'), icon: 'ruler', color: '#8c9bb0', kind: 'life', hidden: [], ideas: [k('مراجعة المخطط'), k('زيارة الموقع'), k('حساب الكميات'), k('تقرير يومي')] },
  { id: 'dev', label: k('مبرمج'), hint: k('ميزات وأخطاء'), icon: 'code', color: '#a978f0', kind: 'life', hidden: ['album'], ideas: [k('إصلاح خطأ'), k('ميزة جديدة'), k('مراجعة الكود'), k('كتابة اختبار')] },
  { id: 'sport', label: k('رياضي'), hint: k('تمارين وتغذية'), icon: 'dumbbell', color: '#e05252', kind: 'life', hidden: ['money', 'album'], ideas: [k('إحماء'), k('تمرين اليوم'), k('تجهيز الوجبات'), k('تمدد')] },
  { id: 'custom', label: k('شيء خاص بي'), hint: k('سمّه واختر أيقونته'), icon: 'star', color: '#c9a44c', kind: 'life', hidden: ['album'], ideas: [] },
];
export const ROLE: Record<RoleId, RoleMeta> = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<RoleId, RoleMeta>;

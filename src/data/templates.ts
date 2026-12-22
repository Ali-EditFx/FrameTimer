/** قوالب البداية — كلها قابلة للتعديل والحذف، والمستخدم يضيف قوالبه. */
import { k } from '@/lib/i18n';
import type { EditingStage, TaskTemplate } from '@/types/app';

const step = (title: string, stage: EditingStage, sessions: number) => ({ title, stage, sessions });

export const DEFAULT_TEMPLATES: TaskTemplate[] = [
  {
    // خطوات مونتاج شائعة
    id: 'tpl_full_edit',
    name: k('فيديو كامل'),
    kind: 'edit',
    steps: [
      step(k('التقطيع الأولي'), 'rough_cut', 5),
      step(k('التقطيع النهائي'), 'final_cut', 3),
      step(k('تعديل الصوت'), 'audio', 1),
      step(k('مراجعة الفيديو + الكاميرا'), 'camera', 2),
      step(k('تخطيط الموشن'), 'motion_plan', 1),
      step(k('الموشن'), 'vfx_ae', 5),
      step(k('المقدمة'), 'intro', 2),
      step(k('الفواصل'), 'intro', 1),
      step(k('الساوند افكت'), 'audio', 2),
    ],
  },
  {
    id: 'tpl_reels',
    name: k('ريلز / شورتس'),
    kind: 'edit',
    steps: [
      step(k('فرز اللقطات واختيار الأفضل'), 'rough_cut', 1),
      step(k('تقطيع على الإيقاع والهوك بأول 3 ثواني'), 'final_cut', 1),
      step(k('زووم وحركة كاميرا'), 'camera', 1),
      step(k('كابشن متحرك'), 'vfx_ae', 1),
      step(k('موسيقى وساوند افكت'), 'audio', 1),
      step(k('تصدير ومراجعة على التلفون'), 'export', 1),
    ],
  },
  {
    id: 'tpl_interview',
    name: k('مقابلة / يوتيوب طويل'),
    kind: 'edit',
    steps: [
      step(k('مزامنة الكاميرات والصوت'), 'rough_cut', 1),
      step(k('حذف الأخطاء والصمت'), 'rough_cut', 3),
      step(k('تبديل الزوايا والإيقاع النهائي'), 'final_cut', 3),
      step(k('مقدمة وعنوان الحلقة'), 'intro', 1),
      step(k('أسماء الضيوف والعناوين'), 'vfx_ae', 1),
      step(k('تنظيف الصوت وموازنة المستويات'), 'audio', 2),
      step(k('تلوين وتطابق الكاميرات'), 'color', 1),
      step(k('تصدير ومراجعة كاملة'), 'export', 1),
    ],
  },
  {
    id: 'tpl_motion_ad',
    name: k('إعلان موشن'),
    kind: 'edit',
    steps: [
      step(k('ستوري بورد وتقسيم المشاهد'), 'motion_plan', 2),
      step(k('تجهيز الملفات والطبقات'), 'motion_plan', 1),
      step(k('أنيميشن اللوقو والمقدمة'), 'intro', 2),
      step(k('تحريك المشاهد الرئيسية'), 'vfx_ae', 5),
      step(k('انتقالات وحركة كاميرا'), 'camera', 1),
      step(k('تصميم الصوت والموسيقى'), 'audio', 1),
      step(k('رندر بالمقاسات المطلوبة ومراجعة'), 'export', 1),
    ],
  },
  {
    id: 'tpl_day',
    name: k('يوم مرتب'),
    kind: 'life',
    steps: [step(k('ترتيب الغرفة'), 'general', 1), step(k('رياضة'), 'general', 1), step(k('قراءة'), 'general', 1), step(k('شغلة مؤجلة من زمان'), 'general', 1)],
  },
  {
    id: 'tpl_study',
    name: k('جلسة دراسة'),
    kind: 'life',
    steps: [step(k('مراجعة سريعة للي فات'), 'general', 1), step(k('درس جديد'), 'general', 2), step(k('حل أسئلة'), 'general', 2), step(k('تلخيص'), 'general', 1)],
  },
  ...(
    [
      ['tpl_homework', k('واجب مدرسي'), ['school'], [[k('قراءة المطلوب'), 1], [k('حل الواجب'), 2], [k('مراجعة الحل'), 1], [k('تحضير حقيبة الغد'), 1]]],
      ['tpl_exam', k('تحضير لامتحان'), ['school', 'uni', 'doctor'], [[k('جمع المادة وتقسيمها'), 1], [k('مراجعة الفصول الصعبة'), 4], [k('حل أسئلة سنوات سابقة'), 3], [k('مراجعة أخيرة سريعة'), 1]]],
      ['tpl_report', k('بحث أو تقرير'), ['uni', 'doctor', 'engineer'], [[k('اختيار المصادر'), 2], [k('مخطط العناوين'), 1], [k('الكتابة'), 4], [k('التدقيق والمراجع'), 1]]],
      ['tpl_logo', k('هوية أو شعار'), ['designer'], [[k('أسئلة العميل والمراجع'), 1], [k('سكتشات أولية'), 2], [k('تنفيذ ثلاثة اتجاهات'), 4], [k('تعديلات العميل'), 2], [k('تجهيز ملفات التسليم'), 1]]],
      ['tpl_social', k('تصاميم منشورات'), ['designer', 'freelance'], [[k('النصوص والمقاسات'), 1], [k('التصميم'), 3], [k('مراجعة ونشر'), 1]]],
      ['tpl_client', k('عميل جديد'), ['freelance', 'designer', 'dev', 'editor'], [[k('فهم الطلب وكتابته'), 1], [k('عرض السعر والموعد'), 1], [k('التنفيذ'), 5], [k('تعديلات العميل'), 2], [k('التسليم والفاتورة'), 1]]],
      ['tpl_shift', k('مناوبة'), ['doctor'], [[k('استلام الحالات'), 1], [k('الجولة'), 2], [k('كتابة التقارير'), 1], [k('تسليم المناوبة'), 1]]],
      ['tpl_site', k('زيارة موقع'), ['engineer'], [[k('مراجعة المخطط'), 1], [k('قائمة النقاط'), 1], [k('الزيارة والتصوير'), 3], [k('التقرير'), 1]]],
      ['tpl_feature', k('ميزة برمجية'), ['dev'], [[k('كتابة المطلوب'), 1], [k('التنفيذ'), 4], [k('الاختبار'), 2], [k('المراجعة والنشر'), 1]]],
      ['tpl_workout', k('يوم تمرين'), ['sport'], [[k('إحماء'), 1], [k('التمرين الأساسي'), 2], [k('تمدد'), 1], [k('تجهيز الوجبات'), 1]]],
    ] as Array<[string, string, string[], Array<[string, number]>]>
  ).map(([id, name, roles, steps]): TaskTemplate => ({ id, name, kind: 'life', roles, steps: steps.map(([title, n]) => step(title, 'general', n)) })),
];

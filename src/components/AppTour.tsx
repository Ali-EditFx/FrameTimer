/**
 * الجولة التعريفية: شريط أسفل النافذة يأخذ مكانه من التخطيط نفسه، فالصفحة التي نشرحها تبقى ظاهرة كاملة
 * بلا تعتيم ولا شيء فوقها. تُتخطى في أي وقت وتُعاد من الإعدادات.
 */
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useVisiblePages } from '@/components/layout/SideNav';
import { k, lang, tr } from '@/lib/i18n';
import { useAppStore, type Page } from '@/store/useAppStore';
import { useLifeStore } from '@/store/useLifeStore';
import { useUiStore } from '@/store/useUiStore';

/** لكل قسم: ما هو، ثم خطوات قصيرة بالترتيب */
const TEXT: Partial<Record<Page, [what: string, ...how: string[]]>> = {
  timer: [k('هنا تركّز على مهمة واحدة.'), k('اختر مدة التركيز'), k('اضغط «ابدأ» أو زر المسافة'), k('تابع يومك في الشريط الزمني بالأسفل')],
  tasks: [k('هنا كل ما عليك إنجازه.'), k('بدّل المساحة من أعلى النافذة: دراسة، عمل، يومك…'), k('أضف مهمة أو اختر قالباً جاهزاً'), k('افتح «المشاريع» لترى ملف كل مشروع وصورته وتعديلات العميل')],
  daily: [k('هنا مهام يومك العامة.'), k('أضف مهمة أو اختر من المقترح'), k('إن شئت حدّد نوع يومك، وهو اختياري')],
  money: [k('هنا ما وصلك وما تنتظره وما صرفته.'), k('أضف جهة العمل ومتى تدفع'), k('سجّل الدخل أو المصروف'), k('أنشئ فاتورة PDF أو نصاً جاهزاً للنسخ')],
  notes: [k('هنا ما تخاف أن تنساه: رقم أو عنوان أو فكرة.'), k('أضف ملاحظة'), k('انسخها بضغطة واحدة')],
  plan: [k('هنا جدول يومك بالساعات.'), k('أضف ما ستفعله ووقته وأيقونته'), k('ما يتأخر يزيح ما بعده تلقائياً')],
  assistant: [k('هنا تطلب بكلامك، والبرنامج ينفّذ.'), k('نزّل موديلاً يناسب جهازك'), k('اكتب مثلاً: «أضف شراء مايك إلى المهام»'), k('كل ما نُفّذ فعلاً يظهر بعلامة ✓')],
  notebook: [k('هنا لوحك الخاص المفتوح.'), k('اكتب وارسم وأضف صوراً في أي مكان'), k('اسحب المساحة الفارغة للتحريك'), k('Ctrl مع عجلة الماوس للتقريب')],
  transfer: [k('هنا تربط هاتفك بالحاسوب.'), k('امسح الرمز بكاميرا الهاتف'), k('انقل الصور والملفات بينهما')],
  rewards: [k('هنا تصرف ما كسبته بالتركيز.'), k('حدّد جائزة وعدد جلساتها'), k('خزّن الجائزة لوقت لاحق، أو اجعلها تتجدد')],
  games: [k('هنا ألعابك.'), k('أضف لعبة أو دع البرنامج يجدها'), k('اجعلها جائزة تفتح بعد التركيز')],
  achievements: [k('هنا أوسمتك.'), k('كل وسام يفتح من عملك الحقيقي'), k('اضغط الوسام لترى ما بقي له')],
  leaderboard: [k('هنا ترتيبك بين المستخدمين، والمشاركة اختيارية.'), k('أكمل تحديات الأسبوع'), k('ارتقِ من مستوى إلى مستوى')],
  reports: [k('هنا ترى أين ذهب وقتك.'), k('قارن أيام الأسبوع'), k('اعرف أكثر وقت تركّز فيه')],
  album: [k('هنا رفّ كتب: كل مشروع كتاب.'), k('افتح الكتاب وأضف صور قبل وبعد'), k('اكتب ملاحظاتك في صفحاته'), k('اضغط «اكتمل المشروع» عند الانتهاء')],
  paper: [k('هنا تتحول ورقتك المكتوبة إلى مهام.'), k('اختر أين تذهب: اليوم أو الأسبوع أو مشروع'), k('صوّر الورقة'), k('راجع النص ثم أضفه')],
  me: [k('هنا صحتك وعاداتك.'), k('سجّل الماء والطعام والنوم'), k('أضف عاداتك، أو عادة تريد تركها'), k('افتح «التقارير» لترى ما تحسّن')],
  calm: [k('هنا تهدأ حين يضيق الوقت.'), k('اختر شعورك الآن'), k('جرّب تمرين التنفس'), k('اكتب ما يشغلك واحفظه أو امسحه')],
  faith: [k('هنا مواقيت الصلاة والقرآن والأذكار.'), k('اختر مدينتك وصوت الأذان'), k('اختر باب الذكر أو ابحث فيه'), k('افتح المصحف بملء النافذة')],
};

export function AppTour() {
  const onboarded = useLifeStore((s) => s.onboarded);
  const { toured, touring, set } = useUiStore();
  const go = useAppStore((s) => s.go);
  const visible = useVisiblePages();
  const steps: (Page | 'start' | 'end')[] = ['start', ...visible.map((v) => v.id).filter((id) => TEXT[id]), 'end'];
  const [i, setI] = useState(0);
  const open = onboarded && (touring || !toured);
  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;

  useEffect(() => {
    if (!open) return;
    if (step !== 'start' && step !== 'end') go(step);
    document.querySelector(`[data-tour="${step}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, step, go]);
  const close = () => (set({ toured: true, touring: false }), setI(0), go('timer'));
  const move = (n: number) => setI(Math.max(0, Math.min(steps.length - 1, i + n)));
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea, select')) return;
      const forward = lang === 'ar' ? 'ArrowLeft' : 'ArrowRight';
      if (e.key === 'Escape') (e.stopImmediatePropagation(), close());
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') move(e.key === forward ? 1 : -1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  if (!open) return null;

  const [what, ...how] =
    step === 'start'
      ? [tr('جولة قصيرة، أقل من دقيقة.'), tr('سنفتح كل قسم أمامك'), tr('اقرأ الشرح هنا في الأسفل'), tr('تنقّل بالأزرار أو بالأسهم')]
      : step === 'end'
        ? [tr('هذا كل شيء. بالتوفيق!'), tr('تستطيع إعادة الجولة من الإعدادات متى شئت')]
        : TEXT[step]!.map((t) => tr(t));
  const title = step === 'start' ? tr('أهلاً بك في فريم تايمر') : step === 'end' ? tr('انتهت الجولة') : tr(visible.find((v) => v.id === step)?.label ?? '');
  const Back = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;

  return (
    <section className="border-accent bg-elevated z-40 flex shrink-0 items-center gap-5 border-t-2 px-5 py-3" role="region" aria-label={tr('جولة في البرنامج')} aria-live="polite">
      <div className="flex w-56 shrink-0 flex-col">
        <span className="text-faint ft-mono text-[11.5px]" dir="ltr">{i + 1} / {steps.length}</span>
        <h2 className="text-accent text-[17px] font-semibold">{title}</h2>
        <p className="text-[13.5px] leading-snug">{what}</p>
      </div>
      <ol key={step} className="ft-stagger flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-1.5">
        {how.map((t, n) => (
          <li key={t} className="flex items-center gap-2 text-[13.5px]">
            <span className="bg-accent-soft text-accent ft-mono grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px]">{n + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <div className="flex shrink-0 items-center gap-2">
        {!last && (
          <button type="button" className="ft-btn ft-btn-ghost text-muted" onClick={close}>
            <X size={14} />
            {tr('تخطَّ الجولة')}
          </button>
        )}
        <button type="button" className="ft-btn" disabled={i === 0} onClick={() => move(-1)}>
          <Back size={15} />
          {tr('السابق')}
        </button>
        <button type="button" className="ft-btn ft-btn-primary" onClick={() => (last ? close() : move(1))}>
          {last ? tr('ابدأ') : tr('التالي')}
          {!last && <Next size={15} />}
        </button>
      </div>
    </section>
  );
}

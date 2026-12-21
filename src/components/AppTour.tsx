/** الجولة التعريفية: تمرّ على أقسام البرنامج واحداً واحداً، تفتح كل قسم وتؤشر عليه بالقائمة. تُتخطى بأي وقت وتُعاد من الإعدادات. */
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useVisiblePages } from '@/components/layout/SideNav';
import { lang, tr } from '@/lib/i18n';
import { useAppStore, type Page } from '@/store/useAppStore';
import { useLifeStore } from '@/store/useLifeStore';
import { useUiStore } from '@/store/useUiStore';

const k = (ar: string) => ar;
const TEXT: Partial<Record<Page, string>> = {
  timer: k('المؤقت: اختر مدة التركيز من «مدة التركيز» وابدأ بزر التشغيل أو بالمسافة. التايملاين في الأسفل يعرض يومك كاملاً: التركيز والراحات واللعب والنوم.'),
  tasks: k('المهام: أضف مهامك واسحبها لترتيبها، واختر لون كل مهمة من النقطة التي بجانبها فيظهر لونها في التايملاين.'),
  daily: k('يومي: اختر نوع يومك (عمل، دراسة، راحة، نوم…) فتظهر لك مهام تناسبه.'),
  plan: k('خطة اليوم: يحسب لك متى تنتهي من مهامك مع الراحات والنوم.'),
  assistant: k('المساعد: اطلب منه بكلامك أن يرتّب يومك أو يضيف مهاماً أو يلوّنها. يعمل على جهازك بعد تنزيل موديل يناسب جهازك.'),
  me: k('أنت: الماء والنوم والوزن والعادات اليومية.'),
  faith: k('ديني: أوقات الصلاة والأذان، والمصحف مع تظليل الآية التي يتلوها القارئ، والأذكار والتسبيح.'),
  calm: k('الهدوء: تمارين تنفّس وأصوات هادئة ومذكّرات لحظات التعب.'),
  rewards: k('الجوائز: التركيز يعطيك نقاطاً تشتري بها وقت لعب وأصواتاً وأشكالاً للبرنامج.'),
  leaderboard: k('المتصدرون: اختياري تماماً، ولا يُرسل إلا اسمك ودولتك ونقاطك وصورتك (وتستطيع إخفاء الصورة).'),
  reports: k('التقارير: كم ركّزت هذا الأسبوع، وأين ذهب وقتك.'),
  album: k('الألبوم: صور مشاريعك قبل وبعد، مع ملاحظة لكل صورة، وزر «اكتمل المشروع».'),
  notebook: k('دفترك: صفحة لكل يوم تكتب فيها وترسم وتضيف صوراً، ولا تغادر جهازك.'),
  paper: k('الورقة: صوّر ورقة مهامك المكتوبة بيدك فتتحول إلى أهداف تعدّلها وتعلّمها.'),
  transfer: k('النقل: اربط هاتفك بالبرنامج أو انقل بياناتك إلى جهاز آخر.'),
};

export function AppTour() {
  const onboarded = useLifeStore((s) => s.onboarded);
  const { toured, touring, zoom, set } = useUiStore();
  const go = useAppStore((s) => s.go);
  const visible = useVisiblePages();
  const steps: (Page | 'start' | 'end')[] = ['start', ...visible.map((v) => v.id).filter((id) => TEXT[id]), 'end'];
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const open = onboarded && (touring || !toured);
  const step = steps[Math.min(i, steps.length - 1)];
  const label = visible.find((v) => v.id === step)?.label;

  useEffect(() => {
    if (open && step !== 'start' && step !== 'end') go(step);
  }, [open, step, go]);
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => setBox(step === 'start' || step === 'end' ? null : (document.querySelector(`[data-tour="${step}"]`)?.getBoundingClientRect() ?? null));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, step]);
  const close = () => (set({ toured: true, touring: false }), setI(0));
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') setI((n) => (lang === 'ar' ? Math.min(steps.length - 1, n + 1) : Math.max(0, n - 1)));
      if (e.key === 'ArrowRight') setI((n) => (lang === 'ar' ? Math.max(0, n - 1) : Math.min(steps.length - 1, n + 1)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!open) return null;

  // الإحداثيات تأتي مكبّرة بحجم الواجهة، والعناصر الثابتة تتكبّر مرة ثانية
  const z = zoom || 1;
  const ring = box && { left: box.left / z - 4, top: box.top / z - 4, width: box.width / z + 8, height: box.height / z + 8 };
  const last = i >= steps.length - 1;
  const Back = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;

  // على مستوى body حتى تبقى فوق أي نافذة أخرى مفتوحة
  return createPortal(
    <div className="fixed inset-0 z-[300]" role="dialog" aria-modal="true" aria-label={tr('جولة في البرنامج')}>
      {ring ? (
        <div className="ring-accent pointer-events-none fixed rounded-xl ring-2 transition-all duration-300" style={{ ...ring, boxShadow: '0 0 0 9999px rgba(0,0,0,.55)' }} />
      ) : (
        <div className="fixed inset-0 bg-black/55" />
      )}
      <div
        className="ft-glass bg-elevated! fixed flex w-[min(420px,90vw)] flex-col gap-3 p-5 shadow-2xl"
        style={
          ring
            ? { top: Math.max(12, Math.min(ring.top - 8, window.innerHeight / z - 280)), ...(lang === 'ar' ? { right: window.innerWidth / z - ring.left + 16 } : { left: ring.left + ring.width + 16 }) }
            : { top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }
        }
      >
        <div className="flex items-center gap-2">
          <span className="text-faint ft-mono text-[12px]">
            {i + 1} / {steps.length}
          </span>
          <span className="flex-1" />
          <button type="button" className="ft-btn ft-btn-ghost h-7! px-2! text-[12px]" onClick={close}>
            <X size={13} />
            {tr('تخطَّ الجولة')}
          </button>
        </div>
        <h2 className="text-[17px] font-semibold">{step === 'start' ? tr('أهلاً بك في فريم تايمر') : step === 'end' ? tr('انتهت الجولة') : tr(label ?? '')}</h2>
        <p className="text-muted text-[13.5px] leading-relaxed">
          {step === 'start'
            ? tr('جولة قصيرة تعرّفك على أقسام البرنامج، أقل من دقيقة. تستطيع تخطيها في أي وقت، والتنقل بالأسهم.')
            : step === 'end'
              ? tr('هذا كل شيء. تستطيع إعادة الجولة من الإعدادات متى شئت. بالتوفيق!')
              : tr(TEXT[step] ?? '')}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" className="ft-btn" disabled={i === 0} onClick={() => setI(i - 1)}>
            <Back size={15} />
            {tr('السابق')}
          </button>
          <span className="flex-1" />
          <button type="button" className="ft-btn ft-btn-primary" onClick={() => (last ? close() : setI(i + 1))}>
            {last ? tr('ابدأ') : tr('التالي')}
            {!last && <Next size={15} />}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

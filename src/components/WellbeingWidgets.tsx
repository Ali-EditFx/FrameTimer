/**
 * الطبقة الإنسانية للممنتج — أربعة مكونات + طبقة تجمعها:
 *  1) EnergyCheckInModal   فحص الطاقة ببداية اليوم
 *  2) HandoverNoteModal    مذكرة «وين وصلت؟» بنهاية الجلسة (كتابة أو صوت)
 *  3) BreakCoachOverlay    مدرب الاستراحة (20-20-20، معصم ورقبة، تنفس، تحذير الإرهاق)
 *  4) SaveReminderToast    تذكير Ctrl+S صامت يختفي خلال 4 ثوانٍ
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Hand,
  Play,
  Save,
  SkipForward,
  StickyNote,
  Wind,
  X,
} from 'lucide-react';
import type { EnergyLevel, TimerPresetId } from '@/types/app';
import { DictateButton, joinText } from '@/components/DictateButton';
import { formatRelative } from '@/lib/format';
import { formatClock } from '@/lib/timeFormat';
import { useAppStore } from '@/store/useAppStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useTimerStore } from '@/store/useTimerStore';
import { FATIGUE_MINUTES, SAVE_TOAST_MS, selectLatestNote, useWellbeingStore } from '@/store/useWellbeingStore';
import { tr } from '@/lib/i18n';

/* ============================================================
 * إطار نافذة مشترك
 * ============================================================ */

function Dialog({
  label,
  onClose,
  children,
  width = 'max-w-lg',
}: {
  label: string;
  onClose(): void;
  children: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-6"
      style={{ top: 'var(--ft-titlebar-h)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`ft-glass flex max-h-full w-full ${width} flex-col gap-4 overflow-y-auto p-5`}
        style={{ background: 'var(--ft-bg-elevated)' }}
      >
        {children}
      </div>
    </div>
  );
}

function DialogHeader({ title, subtitle, onClose }: { title: string; subtitle?: string; onClose(): void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex flex-col">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {subtitle && <span className="text-faint text-[12.5px]">{subtitle}</span>}
      </div>
      <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('إغلاق')} onClick={onClose}>
        <X size={16} strokeWidth={1.6} />
      </button>
    </div>
  );
}

/* ============================================================
 * 1) فحص الطاقة
 * ============================================================ */

const ENERGY_OPTIONS: Array<{
  level: EnergyLevel;
  title: string;
  hint: string;
  preset: TimerPresetId;
  icon: typeof BatteryFull;
  color: string;
}> = [
  { level: 'high', title: tr('طاقة عالية'), hint: tr('نرشّح 50 دقيقة أفتر إفكت وموشن'), preset: 'motion_ae', icon: BatteryFull, color: 'var(--ft-success)' },
  { level: 'medium', title: tr('طاقة متوسطة'), hint: tr('نرشّح 45 دقيقة تقطيع وصوتيات'), preset: 'deep_edit', icon: BatteryMedium, color: 'var(--ft-accent)' },
  { level: 'low', title: tr('طاقة منخفضة'), hint: tr('نبدأ فوراً بقاعدة الـ 5 دقائق لكسر الكسل'), preset: 'five_min_rule', icon: BatteryLow, color: 'var(--ft-warning)' },
];

export function EnergyCheckInModal() {
  const open = useWellbeingStore((s) => s.energyOpen);
  const current = useWellbeingStore((s) => s.energyLevel);
  const setEnergy = useWellbeingStore((s) => s.setEnergy);
  const closeEnergy = useWellbeingStore((s) => s.closeEnergy);
  const notify = useAppStore((s) => s.notify);

  if (!open) return null;

  const choose = (opt: (typeof ENERGY_OPTIONS)[number]) => {
    setEnergy(opt.level);
    const timer = useTimerStore.getState();
    if (timer.status === 'running') {
      notify(tr('سجّلنا طاقتك: {0} — المؤقت يعمل، لم نغيّر الوضع', opt.title));
      return;
    }
    timer.selectPreset(opt.preset);
    if (opt.level === 'low') {
      timer.start();
      notify(tr('بدأنا 5 دقائق فقط — بدون ضغط. الأهم إنك تبدأ'), 'ok');
    } else {
      notify(tr('جاهز: {0}', opt.hint.replace(tr('نرشّح '), '')), 'ok');
    }
  };

  return (
    <Dialog label={tr('فحص الطاقة')} onClose={closeEnergy}>
      <DialogHeader title={tr('شلون طاقتك اليوم؟')} subtitle={tr('نختار لك جلسة تناسبك — تقدر تغيّرها بأي وقت')} onClose={closeEnergy} />
      <div className="grid grid-cols-3 gap-2.5">
        {ENERGY_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          return (
            <button
              key={opt.level}
              type="button"
              onClick={() => choose(opt)}
              className={`ft-inset hover:bg-hover flex flex-col items-center gap-2 px-3 py-4 text-center transition-colors ${
                current === opt.level ? 'border-line-strong!' : ''
              }`}
            >
              <Icon size={26} strokeWidth={1.4} style={{ color: opt.color }} />
              <span className="text-[14px] font-medium">{opt.title}</span>
              <span className="text-faint text-[11.5px] leading-snug">{opt.hint}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="text-faint hover:text-muted self-center text-[12.5px]" onClick={closeEnergy}>
        {tr('تخطي لليوم')}
      </button>
    </Dialog>
  );
}

/* ============================================================
 * 2) مذكرة «وين وصلت؟»
 * ============================================================ */

export function HandoverNoteModal() {
  const handover = useWellbeingStore((s) => s.handover);
  if (!handover.open || !handover.projectId) return null;
  return <HandoverNoteBody projectId={handover.projectId} fromSession={handover.fromSession} />;
}

function HandoverNoteBody({ projectId, fromSession }: { projectId: string; fromSession: boolean }) {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === projectId));
  const notes = useWellbeingStore((s) => s.handoverNotes);
  const addNote = useWellbeingStore((s) => s.addHandoverNote);
  const closeHandover = useWellbeingStore((s) => s.closeHandover);
  const notify = useAppStore((s) => s.notify);

  const previous = selectLatestNote(notes, projectId);
  const [text, setText] = useState('');
  const [position, setPosition] = useState('');
  const [source, setSource] = useState<'text' | 'voice'>('text');

  // بعد الإغلاق: إن كانت الراحة بانتظار المدرب، نظهره
  const close = () => {
    closeHandover();
    const wb = useWellbeingStore.getState();
    if (wb.pendingBreakCoach) wb.openBreakCoach();
  };

  const save = () => {
    const note = addNote({ projectId, text, timelinePosition: position, source });
    if (note) notify(tr('حُفظت المذكرة — راح تلقاها أول ما تفتح المشروع'), 'ok');
    close();
  };

  return (
    <Dialog label={tr('وين وصلت؟')} onClose={close}>
      <DialogHeader
        title={tr('وين وصلت؟')}
        subtitle={tr('{0} — سجّل نقطة التوقف حتى تكمل باچر بدون ما تدوّر', project?.name ?? tr('المشروع'))}
        onClose={close}
      />

      {fromSession && <p className="text-muted -mt-2 text-[12.5px]">{tr('أحسنت، خلصت الجلسة. سطرين بس قبل الراحة 👇')}</p>}

      {previous && (
        <div className="ft-inset text-muted flex flex-col gap-0.5 px-3 py-2 text-[12px]">
          <span className="text-faint">{tr('المذكرة السابقة ·')} {formatRelative(previous.createdAt)}</span>
          <span className="line-clamp-2">{previous.text}</span>
        </div>
      )}

      <textarea
        autoFocus
        className="ft-input h-28! resize-none py-2 leading-relaxed"
        placeholder={tr('مثال: خلصت تقطيع الجزء الثاني، باقي ضبط الصوت بالدقيقة 3، والانترو يحتاج تعديل اللون')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.ctrlKey && text.trim() && save()}
      />

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2">
          <span className="text-muted shrink-0 text-[12.5px]">{tr('موقع الـ Playhead')}</span>
          <input
            className="ft-input ft-mono w-36! text-center"
            dir="ltr"
            placeholder="00:02:15:12"
            value={position}
            onChange={(e) => setPosition(e.target.value.replace(/[^\d:;.]/g, '').slice(0, 14))}
          />
        </label>
        <div className="flex-1" />
        <DictateButton
          label={tr('بالصوت')}
          onText={(t) => {
            setText((old) => joinText(old, t, '\n'));
            setSource('voice');
          }}
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
        <button type="button" className="ft-btn ft-btn-ghost" onClick={close}>
          {tr('تخطي')}
        </button>
        <button type="button" className="ft-btn ft-btn-primary" disabled={!text.trim()} onClick={save}>
          <StickyNote size={14} strokeWidth={1.7} />
          {tr('حفظ المذكرة')}
        </button>
      </div>
    </Dialog>
  );
}

/* ============================================================
 * 3) مدرب الاستراحة
 * ============================================================ */

/** تمرين واحد بكل استراحة، يتبدل حسب رقم الجولة. المستخدم يعدّل القائمة من الإعدادات. */
function ActivityCard({ long }: { long: boolean }) {
  const all = useWellbeingStore((s) => s.activities);
  const cycle = useTimerStore((s) => s.cycleCount);
  const list = all.filter((a) => a.enabled && (long || a.when === 'short'));
  const [shift, setShift] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const a = list.length ? list[(cycle + shift) % list.length] : null;

  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = setTimeout(() => setLeft((v) => (v === null ? null : v - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);

  if (!a) return null;
  const mm = left !== null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';
  return (
    <div className="ft-inset flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <Hand size={17} strokeWidth={1.6} className="text-accent" />
        <span className="flex-1 text-[16px] font-semibold">{tr(a.title)}</span>
        {list.length > 1 && (
          <button type="button" className="text-muted hover:text-fg text-[12.5px]" onClick={() => (setShift((v) => v + 1), setLeft(null))}>
            {tr('غيّره')}
          </button>
        )}
      </div>
      {a.how && <p className="text-muted text-[13.5px] leading-relaxed">{tr(a.how)}</p>}
      <button type="button" className="ft-btn self-start" onClick={() => setLeft(a.seconds)} disabled={left !== null && left > 0}>
        {left === null ? tr('ابدأ ({0} ثانية)', a.seconds) : left > 0 ? <span className="ft-mono" dir="ltr">{mm}</span> : tr('كفو ✓')}
      </button>
    </div>
  );
}

/** سطر واحد: وين وصلت؟ حتى ترجع للشغل بسرعة */
function QuickNote() {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const add = useWellbeingStore((s) => s.addHandoverNote);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(false);
  if (!projectId) return null;
  const save = () => {
    if (!text.trim()) return;
    add({ projectId, text: text.trim(), source: 'text' });
    setText('');
    setSaved(true);
  };
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-muted text-[12.5px]">{tr('وين وصلت؟ (سطر واحد، حتى ترجع بسرعة)')}</span>
      <div className="flex gap-2">
        <input className="ft-input flex-1" value={text} placeholder={saved ? tr('انحفظت ✓') : tr('مثلاً: خلصت المقدمة، باقي الساوند')} onChange={(e) => (setText(e.target.value), setSaved(false))} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button type="button" className="ft-btn" onClick={save} disabled={!text.trim()}>
          {tr('احفظ')}
        </button>
      </div>
    </label>
  );
}

export function BreakCoachOverlay() {
  const open = useWellbeingStore((s) => s.breakCoachOpen);
  const close = useWellbeingStore((s) => s.closeBreakCoach);
  const continuous = useWellbeingStore((s) => s.continuousMinutes);
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const remaining = useTimerStore((s) => s.remainingMs);
  const long = useTimerStore((s) => !!s.isLongBreak);
  const openModal = useAppStore((s) => s.openModal);

  if (!open) return null;

  const isBreak = mode === 'break';
  const tired = continuous >= FATIGUE_MINUTES;
  const hours = Math.floor(continuous / 60);
  const mins = Math.round(continuous % 60);

  return (
    <Dialog label={tr('وقت الراحة')} onClose={close} width="max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-[18px] font-semibold">{long ? tr('راحة طويلة — استاهلتها') : tr('وقت الراحة')}</h2>
          <span className="text-faint text-[12.5px]">{tr('قوم من الكرسي — جسمك وعيونك يشكرونك')}</span>
        </div>
        {isBreak && (
          <span className="ft-mono text-ok text-[34px] leading-none" dir="ltr">
            {formatClock(remaining)}
          </span>
        )}
      </div>

      {tired && (
        <div
          className="flex items-start gap-2.5 rounded-md border px-3 py-2.5"
          style={{ background: 'color-mix(in srgb, var(--ft-danger) 10%, transparent)', borderColor: 'color-mix(in srgb, var(--ft-danger) 35%, transparent)' }}
          role="alert"
        >
          <AlertTriangle size={17} strokeWidth={1.7} className="text-danger mt-0.5 shrink-0" />
          <div className="flex flex-col gap-0.5 text-[13px]">
            <span className="text-danger font-medium">
              {tr('اشتغلت')} {hours} {tr('ساعات')}{mins ? tr(' و{0} دقيقة', mins) : ''} {tr('متصلة')}
            </span>
            <span className="text-muted leading-relaxed">
              {tr('خذ استراحة طويلة (20–30 دقيقة) بعيد عن الشاشة. الإرهاق يضيّع تفاصيل التايملاين ويزيد الأخطاء.')}
            </span>
          </div>
        </div>
      )}

      <ActivityCard long={long} />
      <QuickNote />

      <div className="flex items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          className="ft-btn"
          onClick={() => {
            close();
            openModal('breathing');
          }}
        >
          <Wind size={15} strokeWidth={1.6} className="text-accent" />
          {tr('تمرين التنفس')}
        </button>
        <div className="flex-1" />
        {isBreak && status !== 'running' && (
          <button type="button" className="ft-btn ft-btn-primary" onClick={() => useTimerStore.getState().start()}>
            <Play size={14} strokeWidth={1.8} />
            {tr('ابدأ الراحة')}
          </button>
        )}
        {isBreak && (
          <button
            type="button"
            className="ft-btn ft-btn-ghost text-muted"
            onClick={() => {
              useTimerStore.getState().skip();
              close();
            }}
          >
            <SkipForward size={14} strokeWidth={1.6} className="ft-rtl-flip" />
            {tr('تخطي الراحة')}
          </button>
        )}
        <button type="button" className="ft-btn" onClick={close}>
          {tr('إخفاء')}
        </button>
      </div>
    </Dialog>
  );
}

/* ============================================================
 * 4) تذكير الحفظ الصامت
 * ============================================================ */

export function SaveReminderToast() {
  const at = useWellbeingStore((s) => s.saveToastAt);
  const clear = useWellbeingStore((s) => s.clearSaveToast);

  useEffect(() => {
    if (at === null) return;
    const t = setTimeout(clear, Math.max(0, SAVE_TOAST_MS - (Date.now() - at)));
    return () => clearTimeout(t);
  }, [at, clear]);

  if (at === null) return null;

  return (
    <div className="pointer-events-none fixed start-4 bottom-4 z-60" role="status" aria-live="polite">
      <div className="ft-glass flex items-center gap-2 px-3 py-1.5 text-[12px]" style={{ animation: 'ft-fade-in 200ms var(--ft-ease)' }}>
        <Save size={13} strokeWidth={1.7} className="text-muted" />
        <span className="text-muted">{tr('تذكير:')}</span>
        <kbd className="ft-mono rounded border border-line bg-well px-1.5 text-[11px]" dir="ltr">
          Ctrl+S
        </kbd>
        <span className="text-muted">{tr('لحفظ مشروعك')}</span>
      </div>
    </div>
  );
}

/* ============================================================
 * الطبقة المجمّعة
 * ============================================================ */

export function WellbeingLayer() {
  return (
    <>
      <EnergyCheckInModal />
      <HandoverNoteModal />
      <BreakCoachOverlay />
      <SaveReminderToast />
    </>
  );
}

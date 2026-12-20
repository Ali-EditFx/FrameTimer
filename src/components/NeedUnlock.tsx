/**
 * «أحتاج شي ضروري»: يفتح القفل 5 أو 10 أو 15 دقيقة لسبب حقيقي ويرجع وحده.
 * بدون خصم — بس لازم تكتب السبب، تنتظر 10 ثواني، والسبب يطلع بالتقارير.
 */
import { useEffect, useState } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import { EMERGENCY_REASON_MIN, NEED_MINUTES, NEED_WAIT_SEC } from '@/data/focusDefaults';
import { Pills } from '@/components/ui';
import { formatClock } from '@/lib/timeFormat';
import { duration, tr } from '@/lib/i18n';
import { useFocusLockStore } from '@/store/useFocusLockStore';

type Minutes = `${(typeof NEED_MINUTES)[number]}`;

export function NeedUnlockModal() {
  const open = useFocusLockStore((s) => s.needOpen && s.sessionActive);
  return open ? <NeedDialog /> : null;
}

function NeedDialog() {
  const { setNeedOpen, startNeed } = useFocusLockStore.getState();
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState<Minutes>('5');
  const [wait, setWait] = useState<number | null>(null);
  const ok = reason.trim().length >= EMERGENCY_REASON_MIN;

  useEffect(() => {
    if (wait === null) return;
    if (wait <= 0) return startNeed(reason, Number(minutes));
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait, reason, minutes, startNeed]);

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="ft-need-title" className="ft-glass flex w-full max-w-[460px] flex-col gap-4 p-5" style={{ background: 'var(--ft-bg-elevated)' }}>
        <h2 id="ft-need-title" className="flex items-center gap-2 text-[16px] font-semibold">
          <KeyRound size={18} strokeWidth={1.7} className="text-accent" />
          {tr('أحتاج شي ضروري')}
        </h2>
        <p className="text-muted text-[13px] leading-relaxed">{tr('اسأل نفسك بصدق: هالشي يخدم شغلي هسه، لو أكدر أسويه بالاستراحة؟')}</p>
        <label className="flex flex-col gap-1.5">
          <span className="ft-section-title">{tr('شنو تحتاج؟')}</span>
          <textarea
            autoFocus
            className="ft-input h-auto! min-h-20 resize-none py-2 leading-relaxed"
            dir="auto"
            maxLength={300}
            value={reason}
            disabled={wait !== null}
            placeholder={tr('مثال: أنزل خط للعنوان')}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <Pills<Minutes>
          label={tr('المدة')}
          value={minutes}
          onChange={(v) => wait === null && setMinutes(v)}
          options={NEED_MINUTES.map((m) => ({ id: `${m}` as Minutes, label: duration(m) }))}
        />
        <button type="button" className="ft-btn h-11!" disabled={!ok || wait !== null} onClick={() => setWait(NEED_WAIT_SEC)} aria-live="polite">
          {wait !== null ? tr('ينفتح بعد {0}…', wait) : tr('افتح القفل مؤقتاً')}
        </button>
        <button type="button" className="ft-btn ft-btn-primary h-10!" onClick={() => setNeedOpen(false)}>
          {tr('تراجع — أكمل التركيز')}
        </button>
      </div>
    </div>
  );
}

/** عدّاد صغير طول ما القفل مفتوح، مع رجوع مبكر */
export function NeedChip() {
  const until = useFocusLockStore((s) => s.needUntil);
  const endNeed = useFocusLockStore((s) => s.endNeed);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!until) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [until]);
  if (!until) return null;
  return (
    <div className="ft-glass fixed bottom-4 left-4 z-[70] flex items-center gap-2 px-3 py-2 text-[12.5px]" style={{ background: 'var(--ft-bg-elevated)' }} role="status">
      <KeyRound size={14} strokeWidth={1.7} className="text-accent" />
      {tr('القفل مفتوح')}
      <span className="ft-mono" dir="ltr">
        {formatClock(Math.max(0, until - now))}
      </span>
      <button type="button" className="ft-btn h-7! text-[12px]!" onClick={endNeed}>
        <Lock size={12} />
        {tr('خلصت، اقفل')}
      </button>
    </div>
  );
}

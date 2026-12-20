/**
 * EmergencyExitModal — الطريقة الوحيدة لفك القفل أثناء جلسة مقفلة.
 *  - سبب مكتوب (5 أحرف على الأقل) ⇒ قرار واعٍ لا ضغطة عابرة.
 *  - تحذير: «سيتم خصم 15 نقطة وكسر سلسلتك».
 *  - Press & Hold لمدة 5 ثوانٍ (فأرة/لمس أو Space/Enter). الإفلات قبل الاكتمال يلغي.
 *  - عند الاكتمال: main يوقف الحارس ويدمّر الستائر فوراً، والواجهة تفك القفل وتخصم النقاط.
 *  - يعمل حتى لو تعطل الاتصال مع main: الفك المحلي يحدث دائماً (لا يُحبس المستخدم أبداً).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, DoorOpen, Hand, X } from 'lucide-react';
import { ft } from '@/lib/bridge';
import { EMERGENCY_EXIT_PENALTY_POINTS, EMERGENCY_HOLD_MS, EMERGENCY_REASON_MIN } from '@/data/focusDefaults';
import { useAppStore } from '@/store/useAppStore';
import { useFocusLockStore } from '@/store/useFocusLockStore';
import { useGamificationStore } from '@/store/useGamificationStore';
import { tr } from '@/lib/i18n';

export function EmergencyExitModal() {
  const exitOpen = useFocusLockStore((s) => s.exitOpen);
  const sessionActive = useFocusLockStore((s) => s.sessionActive);
  const open = exitOpen && sessionActive;
  return open ? <ExitDialog /> : null;
}

function ExitDialog() {
  const closeExit = useFocusLockStore((s) => s.closeExit);
  const [reason, setReason] = useState('');
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const trimmed = reason.trim();
  const reasonOk = trimmed.length >= EMERGENCY_REASON_MIN;

  useEffect(() => {
    textRef.current?.focus();
  }, []);

  const stopRaf = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  };

  const complete = useCallback(async () => {
    setBusy(true);
    const { notify } = useAppStore.getState();
    const lock = useFocusLockStore.getState();
    if (ft) {
      const res = await ft.focusGuard.emergencyExit(trimmed);
      if (!res.ok) {
        // main رفض (سبب قصير مثلاً) ⇒ لا خصم ولا فك
        setBusy(false);
        setProgress(0);
        notify(res.error ?? tr('تعذر تنفيذ مخرج الطوارئ'), 'warn');
        return;
      }
      // main يدمّر الستائر بنفسه؛ هذا تأكيد إضافي
      void ft.secondScreen.setCurtain(false, lock.secondScreenMode);
    }
    lock.recordEmergencyExit(trimmed);
    // −15 + كسر السلسلة (الإشعار من نظام النقاط)
    useGamificationStore.getState().applyEmergencyExit();
  }, [trimmed]);

  const tick = useCallback(() => {
    const p = Math.min(1, (performance.now() - startRef.current) / EMERGENCY_HOLD_MS);
    setProgress(p);
    if (p >= 1) {
      rafRef.current = null;
      setHolding(false);
      void complete();
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [complete]);

  const beginHold = () => {
    if (!reasonOk || busy || holding) return;
    setHolding(true);
    startRef.current = performance.now();
    stopRaf();
    rafRef.current = requestAnimationFrame(tick);
  };

  const cancelHold = useCallback(() => {
    if (busy) return;
    stopRaf();
    setHolding(false);
    setProgress(0);
  }, [busy]);

  // فقدان تركيز النافذة أثناء الضغط ⇒ إلغاء (لا يمكن «تثبيت» الزر والذهاب)
  useEffect(() => {
    window.addEventListener('blur', cancelHold);
    return () => {
      window.removeEventListener('blur', cancelHold);
      stopRaf();
    };
  }, [cancelHold]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !holding && !busy) closeExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [holding, busy, closeExit]);

  const secondsLeft = Math.ceil(((1 - progress) * EMERGENCY_HOLD_MS) / 1000);

  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-6"
      onMouseDown={(e) => e.target === e.currentTarget && !holding && !busy && closeExit()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ft-exit-title"
        className="ft-glass flex w-full max-w-[460px] flex-col gap-4 p-5"
        style={{ background: 'var(--ft-bg-elevated)' }}
      >
        <div className="flex items-center gap-2">
          <DoorOpen size={18} strokeWidth={1.7} className="text-danger" />
          <h2 id="ft-exit-title" className="flex-1 text-[16px] font-semibold">
            {tr('مخرج الطوارئ')}
          </h2>
          <button
            type="button"
            className="ft-btn ft-btn-ghost ft-icon-btn text-muted"
            aria-label={tr('تراجع')}
            onClick={closeExit}
            disabled={holding || busy}
          >
            <X size={16} strokeWidth={1.7} />
          </button>
        </div>

        <div
          className="flex items-start gap-2 rounded-[var(--ft-radius-control)] border px-3 py-2.5 text-[13px]"
          style={{
            borderColor: 'color-mix(in srgb, var(--ft-danger) 40%, transparent)',
            background: 'color-mix(in srgb, var(--ft-danger) 10%, transparent)',
          }}
          role="alert"
        >
          <AlertTriangle size={16} strokeWidth={1.8} className="text-danger mt-0.5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <span className="text-danger font-semibold">{tr('سيتم خصم')} {EMERGENCY_EXIT_PENALTY_POINTS} {tr('نقطة وكسر سلسلتك')}</span>
            <span className="text-muted text-[12px]">{tr('يُلغى القفل والستارة فوراً، والمؤقت يكمل بدون حماية.')}</span>
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="ft-section-title">{tr('لماذا تحتاج الخروج؟')}</span>
          <textarea
            ref={textRef}
            className="ft-input h-auto! min-h-20 resize-none py-2 leading-relaxed"
            placeholder={tr('مثال: اتصال عاجل من العميل')}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={holding || busy}
          />
          <span className={`text-[11.5px] ${reasonOk ? 'text-ok' : 'text-faint'}`}>
            {reasonOk ? tr('السبب كافٍ') : tr('{0} أحرف على الأقل ({1}/{2})', EMERGENCY_REASON_MIN, trimmed.length, EMERGENCY_REASON_MIN)}
          </span>
        </label>

        <button
          type="button"
          className="ft-btn relative h-12! overflow-hidden text-[14px]! select-none"
          style={{
            borderColor: reasonOk ? 'color-mix(in srgb, var(--ft-danger) 55%, transparent)' : undefined,
            touchAction: 'none',
          }}
          disabled={!reasonOk || busy}
          aria-label={tr('اضغط مع الاستمرار {0} ثوانٍ لفك القفل', EMERGENCY_HOLD_MS / 1000)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* بعض أجهزة اللمس/القلم لا تدعم الالتقاط — الإفلات يُلغى عبر pointerup */
            }
            beginHold();
          }}
          onPointerUp={cancelHold}
          onPointerCancel={cancelHold}
          onLostPointerCapture={() => holding && cancelHold()}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              beginHold();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') cancelHold();
          }}
          onBlur={() => holding && cancelHold()}
        >
          {/* شريط التقدم (يمتلئ من اليمين في RTL) */}
          <span
            aria-hidden
            className="absolute inset-y-0 start-0"
            style={{
              width: `${progress * 100}%`,
              background: 'color-mix(in srgb, var(--ft-danger) 32%, transparent)',
              transition: holding ? 'none' : 'width 220ms var(--ft-ease)',
            }}
          />
          <span className="relative flex items-center gap-2">
            <Hand size={16} strokeWidth={1.7} className={reasonOk ? 'text-danger' : ''} />
            {busy
              ? tr('جارٍ فك القفل…')
              : holding
                ? tr('استمر بالضغط… {0}', secondsLeft)
                : tr('اضغط مع الاستمرار {0} ثوانٍ', EMERGENCY_HOLD_MS / 1000)}
          </span>
        </button>

        <button type="button" className="ft-btn ft-btn-primary h-10!" onClick={closeExit} disabled={holding || busy}>
          {tr('تراجع — أكمل التركيز')}
        </button>
      </div>
    </div>
  );
}

/**
 * FocusShieldOverlay — درع التركيز. يظهر فوق كل شيء (النافذة الرئيسية تُرفع alwaysOnTop من main)
 * لحظة فتح برنامج محظور أو موقع ترفيهي أو خمول طويل أثناء جلسة مقفلة:
 *  - السبب بوضوح (YouTube في Chrome، Steam، لعبة…) + عنوان النافذة.
 *  - عدّ تنازلي 5 ثوانٍ قبل خصم النقاط (من deadline القادم من main ⇒ لا انجراف).
 *  - «العودة للمونتاج»: يحضر آخر نافذة برنامج مونتاج، والدرع يُغلق تلقائياً حين يصبح نشطاً.
 *  - «تصريح بحث 3 دقائق»: للمواقع فقط، مرتان لكل جلسة.
 *  - «مخرج الطوارئ»: يفتح EmergencyExitModal.
 * ومعه شارة تصريح البحث النشط بعدّها التنازلي.
 */
import { useEffect, useRef, useState } from 'react';
import { AppWindow, Clapperboard, DoorOpen, Gamepad2, Globe, KeyRound, Moon, Search, ShieldAlert, Timer } from 'lucide-react';
import type { FocusViolation } from '@/types/app';
import { ft } from '@/lib/bridge';
import { formatClock } from '@/lib/timeFormat';
import { RESEARCH_PASS_MS, RETURN_GRACE_MS, VIOLATION_PENALTY_POINTS } from '@/data/focusDefaults';
import { useAppStore } from '@/store/useAppStore';
import { NeedChip } from '@/components/NeedUnlock';
import { selectActiveViolation, useFocusLockStore } from '@/store/useFocusLockStore';
import { tr } from '@/lib/i18n';

/** ساعة محلية تتحدث فقط أثناء الحاجة */
function useTicker(active: boolean, intervalMs = 200): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}

function reasonOf(v: FocusViolation): { title: string; detail: string; Icon: typeof Globe } {
  switch (v.kind) {
    case 'blocked_site':
      return { title: tr('فتحت {0}', v.label), detail: tr('موقع ترفيهي محظور أثناء جلسة التركيز'), Icon: Globe };
    case 'idle':
      return { title: tr('لا يوجد أي نشاط منذ 10 دقائق'), detail: tr('إذا كنت ترندر فعّل «وضع الرندر» حتى لا يُحتسب الخمول'), Icon: Moon };
    default: {
      const isGame = v.label.startsWith(tr('لعبة'));
      return {
        title: tr('فتحت {0}', v.label),
        detail: v.minimized ? tr('برنامج محظور — صغّرنا نافذته تلقائياً') : tr('برنامج محظور أثناء جلسة التركيز'),
        Icon: isGame ? Gamepad2 : AppWindow,
      };
    }
  }
}

/* ============================================================
 * حلقة العد التنازلي
 * ============================================================ */

function CountdownRing({ leftMs, penalized }: { leftMs: number; penalized: boolean }) {
  const R = 34;
  const C = 2 * Math.PI * R;
  const ratio = penalized ? 0 : Math.min(1, leftMs / RETURN_GRACE_MS);
  const color = penalized ? 'var(--ft-danger)' : 'var(--ft-warning)';
  return (
    <div className="relative grid h-[84px] w-[84px] shrink-0 place-items-center">
      <svg viewBox="0 0 84 84" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="42" cy="42" r={R} fill="none" stroke="var(--ft-border)" strokeWidth="5" />
        <circle
          cx="42"
          cy="42"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 200ms linear' }}
        />
      </svg>
      <span className="ft-mono text-[26px] font-medium" style={{ color }} dir="ltr">
        {penalized ? `-${VIOLATION_PENALTY_POINTS}` : Math.ceil(leftMs / 1000)}
      </span>
    </div>
  );
}

/* ============================================================
 * شارة تصريح البحث
 * ============================================================ */

function ResearchPassChip() {
  const research = useFocusLockStore((s) => s.research);
  const sessionActive = useFocusLockStore((s) => s.sessionActive);
  const until = research.activeUntil;
  const now = useTicker(sessionActive && !!until, 500);
  if (!sessionActive || !until) return null;
  const left = Math.max(0, until - now);
  if (left <= 0) return null;
  const ratio = left / RESEARCH_PASS_MS;
  return (
    <div
      className="ft-glass fixed bottom-4 left-4 z-[70] flex items-center gap-2 px-3 py-2 text-[12.5px]"
      style={{ background: 'var(--ft-bg-elevated)' }}
      role="status"
    >
      <Search size={14} strokeWidth={1.7} className="text-accent" />
      {tr('تصريح بحث')}
      <span className="ft-mono text-fg" dir="ltr">
        {formatClock(left)}
      </span>
      <span className="bg-line relative h-1 w-16 overflow-hidden rounded-full">
        <span className="bg-accent absolute inset-y-0 start-0 rounded-full" style={{ width: `${ratio * 100}%` }} />
      </span>
    </div>
  );
}

/* ============================================================
 * الدرع
 * ============================================================ */

export function FocusShieldOverlay() {
  const violation = useFocusLockStore(selectActiveViolation);
  const sessionActive = useFocusLockStore((s) => s.sessionActive);
  const research = useFocusLockStore((s) => s.research);
  const sessionPenalty = useFocusLockStore((s) => s.sessionPenalty);
  const setResearch = useFocusLockStore((s) => s.setResearch);
  const dismiss = useFocusLockStore((s) => s.dismissActiveViolation);
  const openExit = useFocusLockStore((s) => s.openExit);
  const setNeedOpen = useFocusLockStore((s) => s.setNeedOpen);
  const inSession = useFocusLockStore((s) => s.inSession);
  const notify = useAppStore((s) => s.notify);
  const [busy, setBusy] = useState<'back' | 'pass' | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  const visible = sessionActive && !!violation && !violation.resolved;
  const now = useTicker(visible && !violation?.penalized);

  // التركيز على زر العودة عند ظهور مخالفة جديدة
  useEffect(() => {
    if (visible) backRef.current?.focus();
  }, [visible, violation?.id]);

  // الخصم الفعلي يقرره main فقط (penalized)؛ العد هنا للعرض
  if (!visible || !violation)
    return (
      <>
        <ResearchPassChip />
        <NeedChip />
      </>
    );

  const leftMs = Math.max(0, violation.deadline - now);
  const penalized = inSession && (violation.penalized || leftMs <= 0);
  const { title, detail, Icon } = reasonOf(violation);
  const canPass = violation.kind === 'blocked_site';
  const passesLeft = research.remaining;

  const goBack = async () => {
    if (!ft) return dismiss('returned');
    setBusy('back');
    const res = await ft.focusGuard.focusEditor();
    setBusy(null);
    if (!res.ok) notify(res.error ?? tr('تعذر إحضار برنامج المونتاج'), 'warn');
  };

  const takePass = async () => {
    if (!ft) return dismiss('research_pass');
    setBusy('pass');
    const res = await ft.focusGuard.grantResearchPass();
    setBusy(null);
    if (res.ok && res.data) {
      setResearch(res.data);
      notify(tr('تصريح بحث 3 دقائق — بعدها يرجع الحظر تلقائياً'), 'info');
    } else notify(res.error ?? tr('تعذر منح تصريح البحث'), 'warn');
  };

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center p-6"
      style={{
        background:
          'radial-gradient(120% 80% at 50% 0%, color-mix(in srgb, var(--ft-danger) 14%, transparent), transparent 60%), rgba(6,6,8,0.86)',
        backdropFilter: 'blur(10px)',
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ft-shield-title"
      aria-describedby="ft-shield-detail"
    >
      <div
        className="ft-glass flex w-full max-w-[520px] flex-col gap-5 p-6"
        style={{ background: 'var(--ft-bg-elevated)', borderColor: 'color-mix(in srgb, var(--ft-danger) 35%, var(--ft-border))' }}
      >
        {/* الرأس */}
        <div className="flex items-center gap-2 text-[12px]">
          <ShieldAlert size={16} strokeWidth={1.8} className="text-danger" />
          <span className="text-danger font-semibold">{tr('درع التركيز')}</span>
          <span className="text-faint">{tr('· أنت في جلسة مقفلة')}</span>
          {sessionPenalty > 0 && (
            <span className="ft-chip text-danger! ms-auto h-6!">
              {tr('خصم الجلسة')} <span className="ft-mono">-{sessionPenalty}</span>
            </span>
          )}
        </div>

        {/* السبب + العد */}
        <div className="flex items-center gap-4">
          {inSession && <CountdownRing leftMs={leftMs} penalized={penalized} />}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h2 id="ft-shield-title" className="flex items-center gap-2 text-[19px] font-semibold">
              <Icon size={18} strokeWidth={1.7} className="text-warn shrink-0" />
              <span className="truncate">{title}</span>
            </h2>
            <p id="ft-shield-detail" className="text-muted text-[13px]">
              {detail}
            </p>
            {violation.windowTitle && violation.kind !== 'idle' && (
              <p className="text-faint truncate text-[11.5px]" dir="auto" title={violation.windowTitle}>
                {violation.windowTitle}
              </p>
            )}
          </div>
        </div>

        {inSession && (
          <div
            className={`ft-inset flex items-center gap-2 px-3 py-2 text-[13px] ${penalized ? 'text-danger' : 'text-warn'}`}
            role="status"
            aria-live="polite"
          >
            <Timer size={14} strokeWidth={1.7} className="shrink-0" />
            {penalized
              ? tr('خُصمت {0} نقطة — ارجع للمونتاج الآن لتوقف الخسارة', VIOLATION_PENALTY_POINTS)
              : tr('ارجع خلال {0} ثوانٍ قبل خصم {1} نقطة', Math.ceil(leftMs / 1000), VIOLATION_PENALTY_POINTS)}
          </div>
        )}

        {/* الأزرار */}
        <div className="flex flex-col gap-2">
          <button
            ref={backRef}
            type="button"
            className="ft-btn ft-btn-primary h-11! text-[14px]!"
            onClick={goBack}
            disabled={busy !== null}
          >
            <Clapperboard size={16} strokeWidth={1.8} />
            {tr('العودة للمونتاج')}
          </button>

          <div className="flex gap-2">
            {canPass && (
              <button
                type="button"
                className="ft-btn h-9! flex-1"
                onClick={takePass}
                disabled={busy !== null || passesLeft <= 0}
                title={tr('للبحث عن شرح أو مرجع — يُسمح بالمواقع 3 دقائق')}
              >
                <Search size={14} strokeWidth={1.7} />
                {tr('تصريح بحث 3 دقائق')}
                <span className="text-faint text-[11.5px]">{tr('(متبقي')} {passesLeft})</span>
              </button>
            )}
            <button type="button" className="ft-btn h-9! flex-1" onClick={() => setNeedOpen(true)} disabled={busy !== null}>
              <KeyRound size={14} strokeWidth={1.7} />
              {tr('أحتاج شي ضروري')}
            </button>
            <button type="button" className="ft-btn ft-btn-ghost ft-btn-danger h-9! flex-1" onClick={openExit} disabled={busy !== null}>
              <DoorOpen size={14} strokeWidth={1.7} />
              {tr('مخرج الطوارئ')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

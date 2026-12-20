/**
 * BreathingModal — تمرين تنفس هادئ:
 *  - مدد جاهزة: 1 / 3 / 5 دقائق (تُقرّب لأقرب عدد دورات كاملة).
 *  - تنفس الصندوق (4-4-4-4) للتركيز السريع، وتنفس التهدئة (4-7-8) لتخفيف ضغط العمل.
 *  - دائرة تتوسع وتنكمش بانتقال CSS مدته = مدة المرحلة (سلس وبدون JS لكل إطار).
 *  - التوقيت من performance.now() ⇒ لا انجراف حتى لو تأخر المؤقت.
 *  - إشارة صوتية ناعمة جداً (اختيارية) عند تغيّر المرحلة.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, Volume2, VolumeX, Wind, X } from 'lucide-react';
import type { BreathingPattern, BreathingPhase } from '@/types/app';
import { playSoftCue } from '@/audio/alarmEngine';
import { useAudioStore, type BreathingMinutes } from '@/store/useAudioStore';
import { tr } from '@/lib/i18n';

interface PhaseStep {
  phase: BreathingPhase;
  seconds: number;
}

interface PatternMeta {
  label: string;
  rhythm: string;
  hint: string;
  steps: PhaseStep[];
}

const PATTERNS: Record<BreathingPattern, PatternMeta> = {
  box: {
    label: tr('تنفس الصندوق'),
    rhythm: '4-4-4-4',
    hint: tr('للتركيز السريع'),
    steps: [
      { phase: 'inhale', seconds: 4 },
      { phase: 'hold', seconds: 4 },
      { phase: 'exhale', seconds: 4 },
      { phase: 'hold_out', seconds: 4 },
    ],
  },
  calm_478: {
    label: tr('تنفس التهدئة'),
    rhythm: '4-7-8',
    hint: tr('لتخفيف ضغط العمل'),
    steps: [
      { phase: 'inhale', seconds: 4 },
      { phase: 'hold', seconds: 7 },
      { phase: 'exhale', seconds: 8 },
    ],
  },
};

const PHASE_TEXT: Record<BreathingPhase, string> = {
  inhale: tr('شهيق بهدوء…'),
  hold: tr('احبس النفس…'),
  exhale: tr('زفير ببطء…'),
  hold_out: tr('اثبت بهدوء…'),
};

const MINUTE_OPTIONS: BreathingMinutes[] = [1, 3, 5];
const SCALE_SMALL = 0.52;
const SCALE_LARGE = 1;
const EASE = 'cubic-bezier(0.45, 0, 0.55, 1)';

interface Session {
  pattern: BreathingPattern;
  cycles: number;
  cycleSeconds: number;
  startedAt: number;
}

interface Position {
  done: boolean;
  cycle: number;
  stepIndex: number;
  phaseRemaining: number;
  totalRemaining: number;
  progress: number;
}

function locate(session: Session, now: number): Position {
  const { steps } = PATTERNS[session.pattern];
  const total = session.cycles * session.cycleSeconds;
  const elapsed = Math.max(0, (now - session.startedAt) / 1000);
  if (elapsed >= total) {
    return { done: true, cycle: session.cycles, stepIndex: 0, phaseRemaining: 0, totalRemaining: 0, progress: 1 };
  }
  const cycle = Math.floor(elapsed / session.cycleSeconds);
  let within = elapsed - cycle * session.cycleSeconds;
  let stepIndex = 0;
  while (stepIndex < steps.length - 1 && within >= steps[stepIndex].seconds) {
    within -= steps[stepIndex].seconds;
    stepIndex++;
  }
  return {
    done: false,
    cycle,
    stepIndex,
    phaseRemaining: steps[stepIndex].seconds - within,
    totalRemaining: total - elapsed,
    progress: elapsed / total,
  };
}

/** جمع عربي صحيح للعدد: دورة واحدة، دورتان، 3–10 دورات، 11+ دورة */
const cyclesLabel = (n: number) => (n === 1 ? tr('دورة واحدة') : n === 2 ? tr('دورتان') : n <= 10 ? tr('{0} دورات', n) : tr('{0} دورة', n));

const formatMmSs = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/* ============================================================
 * الدائرة
 * ============================================================ */

function BreathCircle({ session, pos }: { session: Session | null; pos: Position | null }) {
  const steps = session ? PATTERNS[session.pattern].steps : null;
  const step = steps && pos && !pos.done ? steps[pos.stepIndex] : null;

  // الهدف والانتقال: الشهيق يكبر خلال مدته، الزفير يصغر خلال مدته، الحبس يثبت
  let scale = SCALE_SMALL;
  let duration = 0.6;
  if (step) {
    if (step.phase === 'inhale') {
      scale = SCALE_LARGE;
      duration = step.seconds;
    } else if (step.phase === 'exhale') {
      scale = SCALE_SMALL;
      duration = step.seconds;
    } else {
      scale = step.phase === 'hold' ? SCALE_LARGE : SCALE_SMALL;
    }
  } else if (pos?.done) {
    scale = 0.7;
  }

  const R = 108;
  const C = 2 * Math.PI * R;

  return (
    <div className="relative mx-auto grid h-[236px] w-[236px] place-items-center">
      {/* تقدم الجلسة الكلي */}
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 236 236" aria-hidden>
        <circle cx="118" cy="118" r={R} fill="none" stroke="var(--ft-border)" strokeWidth="2" />
        <circle
          cx="118"
          cy="118"
          r={R}
          fill="none"
          stroke="var(--ft-accent)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - (pos?.progress ?? 0))}
          style={{ transition: 'stroke-dashoffset 0.3s linear', opacity: 0.8 }}
        />
      </svg>

      {/* الدائرة التنفسية */}
      <div
        className="absolute h-[190px] w-[190px] rounded-full"
        style={{
          transform: `scale(${scale})`,
          transition: `transform ${duration}s ${EASE}`,
          background:
            'radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--ft-accent) 30%, transparent), color-mix(in srgb, var(--ft-accent) 10%, transparent) 70%)',
          border: '1px solid color-mix(in srgb, var(--ft-accent) 45%, transparent)',
          willChange: 'transform',
        }}
      />

      {/* النص (لا يتأثر بالتكبير) */}
      <div className="relative flex flex-col items-center gap-1 text-center" aria-live="polite">
        {step && pos ? (
          <>
            <span className="text-[17px] font-medium">{PHASE_TEXT[step.phase]}</span>
            <span className="ft-mono text-muted text-[22px] leading-none">{Math.ceil(pos.phaseRemaining)}</span>
          </>
        ) : pos?.done ? (
          <>
            <Check size={26} strokeWidth={1.8} className="text-ok" />
            <span className="text-[15px] font-medium">{tr('أحسنت')}</span>
          </>
        ) : (
          <>
            <Wind size={24} strokeWidth={1.5} className="text-accent" />
            <span className="text-muted text-[13px]">{tr('جاهز؟')}</span>
          </>
        )}
      </div>
    </div>
  );
}

/* ============================================================
 * النافذة
 * ============================================================ */

export function BreathingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pattern = useAudioStore((s) => s.breathPattern);
  const minutes = useAudioStore((s) => s.breathMinutes);
  const cueOn = useAudioStore((s) => s.breathCue);
  const setPrefs = useAudioStore((s) => s.setBreathPrefs);
  const setCue = useAudioStore((s) => s.setBreathCue);

  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const lastPhaseKey = useRef('');

  // إعادة الضبط عند الإغلاق
  useEffect(() => {
    if (!open) {
      setSession(null);
      lastPhaseKey.current = '';
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const pos = useMemo(() => (session ? locate(session, now) : null), [session, now]);
  const running = !!session && !!pos && !pos.done;

  // نبض واجهة 10 مرات بالثانية فقط أثناء الجلسة
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(id);
  }, [running]);

  // الإشارة الصوتية عند تغيّر المرحلة
  useEffect(() => {
    if (!session || !pos || pos.done) return;
    const key = `${pos.cycle}:${pos.stepIndex}`;
    if (key === lastPhaseKey.current) return;
    lastPhaseKey.current = key;
    if (!cueOn) return;
    const phase = PATTERNS[session.pattern].steps[pos.stepIndex].phase;
    playSoftCue(phase === 'inhale' ? 'inhale' : phase === 'exhale' ? 'exhale' : 'hold');
  }, [session, pos, cueOn]);

  if (!open) return null;

  const meta = PATTERNS[pattern];
  const cycleSeconds = meta.steps.reduce((sum, s) => sum + s.seconds, 0);
  const plannedCycles = Math.max(1, Math.round((minutes * 60) / cycleSeconds));

  const start = () => {
    lastPhaseKey.current = '';
    const t = performance.now();
    setNow(t);
    setSession({ pattern, cycles: plannedCycles, cycleSeconds, startedAt: t });
  };

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/55 p-6"
      style={{ top: 'var(--ft-titlebar-h)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('تمرين التنفس')}
        className="ft-glass flex max-h-full w-full max-w-md flex-col gap-4 overflow-y-auto p-5"
        style={{ background: 'var(--ft-bg-elevated)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold">{tr('تمرين التنفس')}</h2>
            <p className="text-muted text-[12.5px]">
              {session ? `${PATTERNS[session.pattern].label} · ${PATTERNS[session.pattern].rhythm}` : tr('دقيقة تهدّي الأعصاب وترجّع التركيز')}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={`ft-btn ft-btn-ghost ft-icon-btn ${cueOn ? '' : 'text-faint!'}`}
              onClick={() => setCue(!cueOn)}
              aria-pressed={cueOn}
              title={cueOn ? tr('إيقاف الإشارة الصوتية') : tr('تشغيل إشارة صوتية ناعمة عند تغيّر المرحلة')}
              aria-label={tr('الإشارة الصوتية')}
            >
              {cueOn ? <Volume2 size={16} strokeWidth={1.6} /> : <VolumeX size={16} strokeWidth={1.6} />}
            </button>
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('إغلاق')} onClick={onClose}>
              <X size={16} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        <BreathCircle session={session} pos={pos} />

        {running && pos && (
          <div className="flex items-center justify-center gap-3 text-[12.5px]">
            <span className="text-muted">
              {tr('دورة')} <span className="ft-mono">{pos.cycle + 1}</span> {tr('من')} <span className="ft-mono">{session.cycles}</span>
            </span>
            <span className="text-faint">·</span>
            <span className="text-muted">
              {tr('متبقي')} <span className="ft-mono" dir="ltr">{formatMmSs(pos.totalRemaining)}</span>
            </span>
          </div>
        )}

        {!session && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(PATTERNS) as BreathingPattern[]).map((id) => {
                const p = PATTERNS[id];
                const active = id === pattern;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPrefs(id, minutes)}
                    aria-pressed={active}
                    className={`ft-inset flex flex-col items-start gap-0.5 px-3 py-2.5 text-start transition-colors ${
                      active ? 'border-accent! bg-accent-soft!' : 'hover:bg-hover'
                    }`}
                  >
                    <span className="flex w-full items-center justify-between gap-2 text-[13px]">
                      {p.label}
                      <span className="ft-mono text-faint text-[11.5px]" dir="ltr">
                        {p.rhythm}
                      </span>
                    </span>
                    <span className="text-faint text-[11.5px]">{p.hint}</span>
                  </button>
                );
              })}
            </div>

            <div className="ft-segmented" role="radiogroup" aria-label={tr('مدة التمرين')}>
              {MINUTE_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={m === minutes}
                  data-active={m === minutes}
                  onClick={() => setPrefs(pattern, m)}
                >
                  {m === 1 ? tr('دقيقة') : tr('{0} دقائق', m)}
                </button>
              ))}
            </div>

            <button type="button" className="ft-btn ft-btn-primary h-10!" onClick={start}>
              <Wind size={16} strokeWidth={1.7} />
              {tr('ابدأ التمرين')}
              <span className="text-[11.5px] opacity-75">({cyclesLabel(plannedCycles)})</span>
            </button>
          </>
        )}

        {running && (
          <div className="flex justify-center gap-2">
            <button type="button" className="ft-btn" onClick={start}>
              <RotateCcw size={14} strokeWidth={1.7} />
              {tr('من البداية')}
            </button>
            <button type="button" className="ft-btn ft-btn-ghost" onClick={() => setSession(null)}>
              {tr('إنهاء')}
            </button>
          </div>
        )}

        {session && pos?.done && (
          <div className="flex flex-col items-center gap-3">
            <p className="text-muted text-center text-[13px]">
              {tr('خلّصت')} {cyclesLabel(session.cycles)} {tr('تنفس. خذ نفس أخير طبيعي وارجع لشغلك براحة.')}
            </p>
            <div className="flex gap-2">
              <button type="button" className="ft-btn" onClick={start}>
                <RotateCcw size={14} strokeWidth={1.7} />
                {tr('مرة ثانية')}
              </button>
              <button type="button" className="ft-btn ft-btn-primary" onClick={onClose}>
                {tr('رجوع للعمل')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

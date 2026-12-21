/**
 * TimerDial — واجهة المؤقت بثلاثة أنماط قابلة للتبديل (timerStyleId):
 *  classic  : حلقة تقدم SVG ناعمة
 *  smpte    : Timecode سينمائي HH:MM:SS:FF
 *  playhead : تايملاين احترافي يتحرك عليه Playhead
 */
import { useEffect, useState } from 'react';
import { Clapperboard, Lock, Pause, Play, Plus, RotateCcw, SkipForward, Square } from 'lucide-react';
import type { SmpteFps, TimerMode } from '@/types/app';
import { formatClock, formatHms, formatSmpte } from '@/lib/timeFormat';
import { useFocusLockStore } from '@/store/useFocusLockStore';
import {
  CUSTOM_MAX_MINUTES,
  CUSTOM_MIN_MINUTES,
  EXTEND_MINUTES,
  PRESET_ORDER,
  TIMER_PRESETS,
  clampMinutes,
  elapsedRatio,
  useTimerStore,
} from '@/store/useTimerStore';
import { tr } from '@/lib/i18n';

/* ============================================================
 * Hooks
 * ============================================================ */

/** وقت متبقٍ دقيق بالإطار (requestAnimationFrame) — فقط للأنماط التي تحتاجه */
function usePreciseRemaining(enabled: boolean): number {
  const status = useTimerStore((s) => s.status);
  const endTimestamp = useTimerStore((s) => s.endTimestamp);
  const storeRemaining = useTimerStore((s) => s.remainingMs);
  const [precise, setPrecise] = useState(storeRemaining);

  const live = enabled && status === 'running' && endTimestamp !== null;

  useEffect(() => {
    if (!live || endTimestamp === null) return;
    let raf = 0;
    const loop = () => {
      setPrecise(Math.max(0, endTimestamp - Date.now()));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [live, endTimestamp]);

  return live ? precise : storeRemaining;
}

/** ساعة تتحدث كل ثانية عند الحاجة (لعدّاد وضع الرندر) */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

const modeLabel = (mode: TimerMode) => (mode === 'focus' ? tr('وقت التركيز') : tr('وقت الراحة'));
const modeColor = (mode: TimerMode) => (mode === 'focus' ? 'var(--ft-accent)' : 'var(--ft-success)');

/* ============================================================
 * النمط 1: الحلقة الكلاسيكية
 * ============================================================ */

const RING = 248;
const RING_STROKE = 6;
const RING_R = (RING - RING_STROKE) / 2 - 10;
const RING_C = 2 * Math.PI * RING_R;

function ClassicRing() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const totalMs = useTimerStore((s) => s.totalMs);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const presetId = useTimerStore((s) => s.presetId);

  const remainingRatio = 1 - elapsedRatio(remainingMs, totalMs);
  const running = status === 'running';
  const c = RING / 2;

  return (
    <div className="relative" style={{ width: RING, height: RING }}>
      <svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} aria-hidden="true">
        {/* علامات الدقائق */}
        <g opacity={0.5}>
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0;
            const a = (i / 60) * Math.PI * 2;
            const r1 = RING / 2 - 2;
            const r2 = r1 - (major ? 6 : 3);
            return (
              <line
                key={i}
                x1={c + r1 * Math.sin(a)}
                y1={c - r1 * Math.cos(a)}
                x2={c + r2 * Math.sin(a)}
                y2={c - r2 * Math.cos(a)}
                stroke={major ? 'var(--ft-text-faint)' : 'var(--ft-border-strong)'}
                strokeWidth={1}
              />
            );
          })}
        </g>
        <g transform={`rotate(-90 ${c} ${c})`}>
          <circle cx={c} cy={c} r={RING_R} fill="none" stroke="var(--ft-border)" strokeWidth={RING_STROKE} />
          <circle
            cx={c}
            cy={c}
            r={RING_R}
            fill="none"
            stroke={modeColor(mode)}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - remainingRatio)}
            style={{ transition: running ? 'stroke-dashoffset 250ms linear' : 'stroke-dashoffset 400ms var(--ft-ease)' }}
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
        <span className="text-muted text-[12px]">{modeLabel(mode)}</span>
        <span className="ft-mono text-[52px] leading-none font-medium" dir="ltr">
          {formatClock(remainingMs)}
        </span>
        <span className="text-faint text-[12px]">
          {TIMER_PRESETS[presetId].label}
          {status === 'paused' && tr(' · متوقف مؤقتاً')}
        </span>
      </div>
    </div>
  );
}

/* ============================================================
 * النمط 2: Timecode SMPTE
 * ============================================================ */

const FPS_OPTIONS: SmpteFps[] = [24, 25, 30, 60];

export function SmpteCounter() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const fps = useTimerStore((s) => s.smpteFps);
  const setFps = useTimerStore((s) => s.setSmpteFps);
  const totalMs = useTimerStore((s) => s.totalMs);
  const remaining = usePreciseRemaining(true);
  const tc = formatSmpte(remaining, fps);
  const progress = elapsedRatio(remaining, totalMs);

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="text-muted flex items-center justify-between text-[12px]">
        <span>{modeLabel(mode)}</span>
        <span className="flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: status === 'running' ? modeColor(mode) : 'var(--ft-text-faint)' }}
          />
          {status === 'running' ? tr('يعمل') : status === 'paused' ? tr('متوقف مؤقتاً') : tr('جاهز')}
        </span>
      </div>

      <div className="rounded-md border border-line bg-well px-4 py-5" dir="ltr">
        <div className="text-faint mb-2 flex items-center justify-between font-mono text-[10px] tracking-wider">
          <span>TC · COUNTDOWN</span>
          <span>{fps} fps</span>
        </div>
        <div className="ft-mono flex items-baseline justify-center text-[40px] leading-none font-medium">
          <span>{tc.hms}</span>
          <span className="text-faint">:</span>
          <span style={{ color: modeColor(mode) }}>{tc.frames}</span>
        </div>
        <div className="mt-4 h-[3px] overflow-hidden rounded-full bg-hover">
          <div className="h-full rounded-full" style={{ width: `${progress * 100}%`, background: modeColor(mode) }} />
        </div>
      </div>

      <div className="ft-segmented" dir="ltr" aria-label={tr('معدل الإطارات')}>
        {FPS_OPTIONS.map((f) => (
          <button key={f} type="button" data-active={fps === f} onClick={() => setFps(f)}>
            <span className="ft-mono text-[12px]">{f}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
 * النمط 3: Playhead على تايملاين
 * ============================================================ */

const NICE_STEPS = [1, 2, 5, 10, 15, 30, 60];

export function PlayheadTimeline() {
  const mode = useTimerStore((s) => s.mode);
  const presetId = useTimerStore((s) => s.presetId);
  const totalMs = useTimerStore((s) => s.totalMs);
  const remaining = usePreciseRemaining(true);

  const progress = elapsedRatio(remaining, totalMs);
  const totalMin = totalMs / 60_000;
  const step = NICE_STEPS.find((s) => totalMin / s <= 6) ?? 60;
  const labels: number[] = [];
  for (let m = 0; m <= totalMin + 1e-6; m += step) labels.push(m);
  const minorCount = Math.max(1, Math.round(totalMin));
  const color = modeColor(mode);

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex items-end justify-between">
        <div className="flex flex-col">
          <span className="text-muted text-[12px]">{modeLabel(mode)}</span>
          <span className="ft-mono text-[44px] leading-none font-medium" dir="ltr">
            {formatClock(remaining)}
          </span>
        </div>
        <div className="text-faint ft-mono flex flex-col items-end text-[11px]" dir="ltr">
          <span>IN {formatHms(totalMs - remaining)}</span>
          <span>OUT -{formatHms(remaining)}</span>
        </div>
      </div>

      {/* التايملاين: الاتجاه دائماً من اليسار لليمين مثل برامج المونتاج */}
      <div className="relative rounded-md border border-line bg-well pt-1 pb-2 select-none" dir="ltr">
        {/* المسطرة */}
        <div className="relative mx-3 h-6">
          {Array.from({ length: minorCount + 1 }, (_, i) => (
            <span
              key={i}
              className="absolute bottom-0 w-px bg-line-strong"
              style={{ left: `${(i / minorCount) * 100}%`, height: 4 }}
            />
          ))}
          {labels.map((m) => (
            <span
              key={m}
              className={`absolute bottom-0 flex flex-col ${
                m === 0 ? 'items-start' : m >= totalMin - 1e-6 ? '-translate-x-full items-end' : '-translate-x-1/2 items-center'
              }`}
              style={{ left: `${(m / totalMin) * 100}%` }}
            >
              <span className="ft-mono text-faint text-[9px]">{String(m).padStart(2, '0')}:00</span>
              <span className="h-2 w-px bg-line-strong" />
            </span>
          ))}
        </div>

        {/* المسارات */}
        <div className="relative mx-3 mt-1 flex flex-col gap-1">
          <div className="flex h-7 items-center overflow-hidden rounded-[3px] border px-2 text-[11px]"
            style={{ background: `color-mix(in srgb, ${color} 22%, transparent)`, borderColor: `color-mix(in srgb, ${color} 45%, transparent)` }}>
            <span className="ft-mono text-faint me-2 text-[9px]">V1</span>
            <span className="truncate text-fg/80" dir="rtl">
              {TIMER_PRESETS[presetId].label}
            </span>
          </div>
          <div
            className="h-4 rounded-[3px] border border-line"
            style={{
              background:
                'repeating-linear-gradient(90deg, rgba(95,185,138,0.28) 0 2px, rgba(95,185,138,0.12) 2px 3px, rgba(95,185,138,0.22) 3px 5px, transparent 5px 6px)',
            }}
          />

          {/* المنطقة المنقضية */}
          <div className="pointer-events-none absolute inset-y-0 left-0 bg-well" style={{ width: `${progress * 100}%` }} />

          {/* Playhead */}
          <div className="pointer-events-none absolute -top-8 bottom-[-4px]" style={{ left: `${progress * 100}%` }}>
            <div className="absolute top-0 -translate-x-1/2">
              <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true">
                <path d="M0 0h12v8l-6 6-6-6z" fill="#2d8ceb" />
              </svg>
            </div>
            <div className="absolute top-3 bottom-0 w-px -translate-x-1/2 bg-white/85" />
          </div>
        </div>
      </div>

      <div className="text-faint flex justify-between text-[11px]">
        <span>{tr('المنقضي')} {Math.round(progress * 100)}%</span>
        <span>{TIMER_PRESETS[presetId].description}</span>
      </div>
    </div>
  );
}

/* ============================================================
 * النمط 4: أرقام كبيرة — النمط 5: شريط فلم
 * ============================================================ */

export function BigDigits() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  return (
    <div className="flex flex-col items-center gap-2 py-[4vh]">
      <span className="ft-mono text-[clamp(88px,20vh,180px)] leading-none font-semibold" dir="ltr" role="timer" style={{ color: status === 'running' ? modeColor(mode) : undefined }}>
        {formatClock(remainingMs)}
      </span>
      <span className="text-muted text-[14px]">{status === 'paused' ? tr('متوقف مؤقتاً') : modeLabel(mode)}</span>
    </div>
  );
}

const FRAMES = 12;

export function FilmStrip() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const totalMs = useTimerStore((s) => s.totalMs);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const passed = elapsedRatio(remainingMs, totalMs) * FRAMES;
  const holes = 'repeating-linear-gradient(90deg, transparent 0 7px, var(--ft-border-strong) 7px 15px, transparent 15px 22px)';
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <span className="ft-mono text-[clamp(56px,11vh,96px)] leading-none font-medium" dir="ltr" role="timer">
        {formatClock(remainingMs)}
      </span>
      <div className="bg-well w-full rounded-md border border-line px-2 py-2" dir="ltr" aria-hidden>
        <div className="h-2" style={{ background: holes }} />
        <div className="my-2 grid grid-cols-12 gap-1.5">
          {Array.from({ length: FRAMES }, (_, i) => {
            // الإطار الحالي ينطفي تدريجياً
            const lit = 1 - Math.min(1, Math.max(0, passed - i));
            return <span key={i} className="aspect-[4/5] rounded-[3px] border border-line" style={{ background: `color-mix(in srgb, ${modeColor(mode)} ${Math.round(lit * 85)}%, transparent)` }} />;
          })}
        </div>
        <div className="h-2" style={{ background: holes }} />
      </div>
      <span className="text-muted text-[13px]">{status === 'paused' ? tr('متوقف مؤقتاً') : modeLabel(mode)}</span>
    </div>
  );
}

/* ============================================================
 * شريط الأوضاع + الوضع المخصص
 * ============================================================ */

export function PresetBar() {
  const presetId = useTimerStore((s) => s.presetId);
  const status = useTimerStore((s) => s.status);
  const selectPreset = useTimerStore((s) => s.selectPreset);
  const locked = status === 'running';

  return (
    <div className="ft-segmented w-full" role="radiogroup" aria-label={tr('وضع المؤقت')}>
      {PRESET_ORDER.map((id) => {
        const p = TIMER_PRESETS[id];
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={presetId === id}
            data-active={presetId === id}
            disabled={locked && presetId !== id}
            title={`${p.label} — ${p.description}${locked ? tr(' (أوقف المؤقت للتبديل)') : ''}`}
            onClick={() => selectPreset(id)}
            className="min-w-0 px-1 disabled:opacity-40"
          >
            <span className="truncate text-[12px]">
              {id === 'five_min_rule' ? tr('قاعدة الـ 5') : id === 'quick_reels' ? tr('ريلز سريع') : id === 'motion_ae' ? tr('موشن وأفتر') : p.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** مدد جاهزة تُختار من صفحة المؤقت مباشرة: تحوّل إلى الوضع المخصص وتغيّر مدة التركيز */
const QUICK_MINUTES = [5, 10, 20, 25, 40, 60, 120, 180];
export function QuickDurations() {
  const presetId = useTimerStore((s) => s.presetId);
  const focus = useTimerStore((s) => s.customFocusMinutes);
  const brk = useTimerStore((s) => s.customBreakMinutes);
  const status = useTimerStore((s) => s.status);
  const running = status !== 'idle';
  const pick = (m: number) => {
    const st = useTimerStore.getState();
    if (st.presetId !== 'custom' && !st.selectPreset('custom')) return;
    st.setCustomDurations(m, brk);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="ft-section-title">{tr('مدة التركيز')}</span>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={tr('مدة التركيز')}>
        {QUICK_MINUTES.map((m) => {
          const on = presetId === 'custom' && focus === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={running}
              title={running ? tr('أعد ضبط المؤقت للتبديل') : undefined}
              onClick={() => pick(m)}
              className={`ft-mono rounded-lg border px-1 py-1.5 text-[12px] transition disabled:opacity-40 ${on ? 'border-accent bg-accent/15 text-accent' : 'border-line hover:border-accent/50'}`}
            >
              {m < 60 ? `${m} ${tr('د')}` : `${m / 60} ${tr('س')}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CustomDurations() {
  const focus = useTimerStore((s) => s.customFocusMinutes);
  const brk = useTimerStore((s) => s.customBreakMinutes);
  const status = useTimerStore((s) => s.status);
  const setCustom = useTimerStore((s) => s.setCustomDurations);
  const [draft, setDraft] = useState({ focus: String(focus), brk: String(brk) });

  useEffect(() => setDraft({ focus: String(focus), brk: String(brk) }), [focus, brk]);

  const commit = () => setCustom(clampMinutes(Number(draft.focus)), clampMinutes(Number(draft.brk)));
  const disabled = status === 'running';

  return (
    <div className="grid w-full grid-cols-2 gap-2">
      {(
        [
          ['focus', tr('العمل (دقيقة)')],
          ['brk', tr('الراحة (دقيقة)')],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex flex-col gap-1">
          <span className="ft-section-title">{label}</span>
          <input
            type="number"
            inputMode="numeric"
            min={CUSTOM_MIN_MINUTES}
            max={CUSTOM_MAX_MINUTES}
            disabled={disabled}
            className="ft-input ft-mono text-center"
            value={draft[key]}
            onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
          />
        </label>
      ))}
    </div>
  );
}

/* ============================================================
 * المؤشرات: القفل الصارم + وضع الرندر
 * ============================================================ */

export function StatusIndicators() {
  const armed = useFocusLockStore((s) => s.armed);
  const sessionActive = useFocusLockStore((s) => s.sessionActive);
  const curtainDisplays = useFocusLockStore((s) => s.curtainDisplays);
  const sessionPenalty = useFocusLockStore((s) => s.sessionPenalty);
  const isRenderMode = useTimerStore((s) => s.isRenderMode);
  const renderUntil = useTimerStore((s) => s.renderModeUntil);
  const startRender = useTimerStore((s) => s.startRenderMode);
  const stopRender = useTimerStore((s) => s.stopRenderMode);
  const [choosing, setChoosing] = useState(false);
  const now = useNow(isRenderMode);

  const renderLeft = isRenderMode && renderUntil ? Math.max(0, renderUntil - now) : 0;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {sessionActive ? (
        <span className="ft-chip text-warn!" title={tr('الحارس يراقب المشتتات — الفك فقط عبر مخرج الطوارئ')}>
          <Lock size={12} strokeWidth={1.8} />
          {tr('جلسة مقفلة')}
          {curtainDisplays > 0 && <span className="text-faint">{tr('· الشاشة الثانية')}</span>}
          {sessionPenalty > 0 && <span className="ft-mono text-danger">-{sessionPenalty}</span>}
        </span>
      ) : (
        armed && (
          <span className="ft-chip" title={tr('سيبدأ القفل الصارم تلقائياً مع جلسة التركيز')}>
            <Lock size={12} strokeWidth={1.8} />
            {tr('القفل جاهز')}
          </span>
        )
      )}

      {isRenderMode ? (
        <button
          type="button"
          className="ft-chip text-ok! hover:bg-hover"
          title={tr('إيقاف وضع الرندر')}
          onClick={stopRender}
        >
          <Clapperboard size={12} strokeWidth={1.8} />
          {tr('وضع الرندر')}
          <span className="ft-mono" dir="ltr">
            {formatClock(renderLeft)}
          </span>
          <Square size={10} strokeWidth={2} />
        </button>
      ) : choosing ? (
        <div className="ft-chip gap-1! pe-1!">
          <Clapperboard size={12} strokeWidth={1.8} />
          {tr('مدة الرندر:')}
          {[5, 10, 15].map((m) => (
            <button
              key={m}
              type="button"
              className="ft-mono hover:bg-hover rounded px-1.5 text-fg"
              onClick={() => {
                startRender(m);
                setChoosing(false);
              }}
            >
              {m}{tr('د')}
            </button>
          ))}
          <button type="button" className="text-faint hover:text-fg px-1" onClick={() => setChoosing(false)} aria-label={tr('إلغاء')}>
            ×
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="ft-chip hover:bg-hover hover:text-fg"
          title={tr('إيقاف احتساب التشتت أثناء التصدير دون إنهاء الجلسة')}
          onClick={() => setChoosing(true)}
        >
          <Clapperboard size={12} strokeWidth={1.8} />
          {tr('وضع الرندر')}
        </button>
      )}
    </div>
  );
}

/* ============================================================
 * أزرار التحكم
 * ============================================================ */

function Controls() {
  const status = useTimerStore((s) => s.status);
  const mode = useTimerStore((s) => s.mode);
  const toggle = useTimerStore((s) => s.toggle);
  const reset = useTimerStore((s) => s.reset);
  const extend = useTimerStore((s) => s.extend);
  const skip = useTimerStore((s) => s.skip);
  // داخل جلسة مقفلة: لا إعادة ضبط ولا تخطٍ — الإنهاء المبكر فقط عبر مخرج الطوارئ
  const sessionLocked = useFocusLockStore((s) => s.sessionActive);
  const lockedTitle = tr('معطّل أثناء الجلسة المقفلة');

  const primary =
    status === 'running'
      ? { label: tr('إيقاف مؤقت'), icon: <Pause size={16} strokeWidth={1.8} /> }
      : status === 'paused'
        ? { label: tr('استئناف'), icon: <Play size={16} strokeWidth={1.8} /> }
        : { label: mode === 'focus' ? tr('ابدأ التركيز') : tr('ابدأ الراحة'), icon: <Play size={16} strokeWidth={1.8} /> };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="ft-btn ft-icon-btn"
        title={sessionLocked ? lockedTitle : tr('إعادة ضبط')}
        aria-label={tr('إعادة ضبط')}
        onClick={reset}
        disabled={(status === 'idle' && mode === 'focus') || sessionLocked}
      >
        <RotateCcw size={15} strokeWidth={1.6} />
      </button>
      <button type="button" className="ft-btn ft-btn-primary h-10! min-w-36 text-[14px]!" onClick={toggle}>
        {primary.icon}
        {primary.label}
      </button>
      <button type="button" className="ft-btn" title={tr('تمديد {0} دقائق', EXTEND_MINUTES)} onClick={() => extend(EXTEND_MINUTES)}>
        <Plus size={14} strokeWidth={1.6} />
        <span className="ft-mono">{EXTEND_MINUTES}</span> {tr('د')}
      </button>
      <button
        type="button"
        className="ft-btn ft-icon-btn"
        title={sessionLocked ? lockedTitle : mode === 'focus' ? tr('تخطي إلى الراحة') : tr('تخطي الراحة')}
        aria-label={tr('تخطي')}
        onClick={skip}
        disabled={sessionLocked}
      >
        <SkipForward size={15} strokeWidth={1.6} className="ft-rtl-flip" />
      </button>
    </div>
  );
}

/* ============================================================
 * المكون الرئيسي
 * ============================================================ */

export function TimerDial() {
  const timerStyleId = useTimerStore((s) => s.timerStyleId);
  const presetId = useTimerStore((s) => s.presetId);

  return (
    <div className="flex flex-col items-center gap-4">
      <PresetBar />
      {presetId === 'custom' && <CustomDurations />}

      {timerStyleId === 'smpte' ? <SmpteCounter /> : timerStyleId === 'playhead' ? <PlayheadTimeline /> : <ClassicRing />}

      <StatusIndicators />
      <Controls />
    </div>
  );
}

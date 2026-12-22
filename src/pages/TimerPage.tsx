/**
 * صفحة المؤقت: حلقة كبيرة، الأطوار الثلاثة، الجولة، «5 دقائق بس»،
 * المهمة الحالية، أقرب جائزة، وتايملاين اليوم (متى تخلص كل مهمة).
 */
import { useEffect, useState } from 'react';
import { Battery, Gift, Headphones, Layers, Pause, Play, Plus, RotateCcw, SkipForward, SlidersHorizontal, Wind, Zap } from 'lucide-react';
import { BigDigits, CustomDurations, FilmStrip, PlayheadTimeline, PresetBar, QuickDurations, SmpteCounter, StatusIndicators } from '@/components/TimerDial';
import { Card, imageUrl, Pills } from '@/components/ui';
import { DayTimeline } from '@/components/DayTimeline';
import { ForecastOptions } from '@/components/ForecastOptions';
import { MediaMode } from '@/components/MediaMode';
import { DeadlineLine } from '@/components/Deadline';
import { useForecast } from '@/hooks/useForecast';
import { clockTime, duration, nSessions, tr } from '@/lib/i18n';
import { formatClock } from '@/lib/timeFormat';
import { useAppStore } from '@/store/useAppStore';
import { selectLocked, useFocusLockStore } from '@/store/useFocusLockStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useSpaceStore } from '@/store/useSpaceStore';
import { spaceName } from '@/lib/spaces';
import { SpaceBadge } from '@/components/Spaces';
import { playMinutes, rewardProgress, useRewardStore } from '@/store/useRewardStore';
import { useTaskStore } from '@/store/useTaskStore';
import { useUiStore } from '@/store/useUiStore';
import { EXTEND_MINUTES, TIMER_PRESETS, elapsedRatio, useTimerStore } from '@/store/useTimerStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import type { TimerPhase } from '@/types/app';

function PhasePills() {
  const mode = useTimerStore((s) => s.mode);
  const isLong = useTimerStore((s) => s.isLongBreak);
  const status = useTimerStore((s) => s.status);
  const selectPhase = useTimerStore((s) => s.selectPhase);
  const phase: TimerPhase = mode === 'focus' ? 'focus' : isLong ? 'long' : 'short';
  const running = status === 'running';
  return (
    <Pills<TimerPhase>
      label={tr('الطور')}
      value={phase}
      onChange={selectPhase}
      options={[
        { id: 'focus', label: tr('تركيز'), disabled: running && phase !== 'focus' },
        { id: 'short', label: tr('راحة قصيرة'), disabled: running && phase !== 'short' },
        { id: 'long', label: tr('راحة طويلة'), disabled: running && phase !== 'long' },
      ]}
    />
  );
}

/** حلقة تتكيّف مع ارتفاع النافذة */
export function BigRing() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const totalMs = useTimerStore((s) => s.totalMs);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const presetId = useTimerStore((s) => s.presetId);
  const touring = useUiStore((s) => s.touring);
  const size = 290;
  const stroke = 10;
  const r = (size - stroke) / 2 - 4;
  const c = 2 * Math.PI * r;
  const left = 1 - elapsedRatio(remainingMs, totalMs);
  const color = mode === 'focus' ? 'var(--ft-accent)' : 'var(--ft-success)';

  return (
    <div className="relative" style={{ width: touring ? '19vh' : 'min(280px, 27vh)', aspectRatio: '1' }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ft-border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - left)}
          style={{ transition: status === 'running' ? 'stroke-dashoffset 250ms linear' : 'stroke-dashoffset 400ms var(--ft-ease)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
        <span className="ft-mono text-[clamp(32px,7vh,68px)] leading-none font-medium" dir="ltr" role="timer">
          {formatClock(remainingMs)}
        </span>
        <span className="text-muted text-[13px]">
          {status === 'paused' ? tr('متوقف') : TIMER_PRESETS[presetId].noPressure ? tr('5 دقائق بس') : mode === 'focus' ? tr('تركيز') : tr('راحة')}
        </span>
      </div>
    </div>
  );
}

function RoundDots() {
  const count = useTimerStore((s) => s.cycleCount);
  const every = useTimerStore((s) => s.sessionsBeforeLong);
  const mode = useTimerStore((s) => s.mode);
  const inCycle = count % every;
  const round = Math.floor(count / every) + 1;
  return (
    <div className="flex items-center gap-2.5 text-[13px]">
      <span className="text-muted">{tr('الجولة {0}', round)}</span>
      <span className="flex gap-1.5" aria-label={tr('{0} من {1} قبل الراحة الطويلة', inCycle, every)}>
        {Array.from({ length: every }, (_, i) => (
          <span
            key={i}
            className="h-2.5 w-2.5 rounded-full border"
            style={{
              background: i < inCycle ? 'var(--ft-accent)' : 'transparent',
              borderColor: i < inCycle || (i === inCycle && mode === 'focus') ? 'var(--ft-accent)' : 'var(--ft-border-strong)',
            }}
          />
        ))}
      </span>
    </div>
  );
}

export function Controls() {
  const status = useTimerStore((s) => s.status);
  const mode = useTimerStore((s) => s.mode);
  const presetId = useTimerStore((s) => s.presetId);
  const t = useTimerStore.getState();
  const locked = useFocusLockStore(selectLocked);
  const lockedTitle = tr('معطّل أثناء الجلسة المقفلة');
  const label = status === 'running' ? tr('إيقاف مؤقت') : status === 'paused' ? tr('كمّل') : mode === 'focus' ? tr('ابدأ') : tr('ابدأ الراحة');

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3">
        <button type="button" className="ft-btn ft-icon-btn h-12! w-12! rounded-full!" title={locked ? lockedTitle : tr('إعادة')} aria-label={tr('إعادة')} disabled={locked || (status === 'idle' && mode === 'focus')} onClick={t.reset}>
          <RotateCcw size={18} strokeWidth={1.7} />
        </button>
        <button type="button" className="ft-btn ft-btn-primary h-14! min-w-44 rounded-full! text-[17px]! font-semibold!" onClick={t.toggle}>
          {status === 'running' ? <Pause size={20} strokeWidth={2} /> : <Play size={20} strokeWidth={2} />}
          {label}
        </button>
        <button type="button" className="ft-btn ft-icon-btn h-12! w-12! rounded-full!" title={locked ? lockedTitle : tr('تخطي')} aria-label={tr('تخطي')} disabled={locked} onClick={t.skip}>
          <SkipForward size={18} strokeWidth={1.7} className="ft-rtl-flip" />
        </button>
      </div>
      <div className="flex h-8 items-center gap-2">
        {status === 'idle' && mode === 'focus' && !TIMER_PRESETS[presetId].noPressure ? (
          <button type="button" className="ft-chip hover:text-fg hover:bg-hover h-8! px-3! text-[13px]!" onClick={t.startFiveMinutes} title={tr('أصعب شي البداية — 5 دقائق بس وبعدها كيفك')}>
            <Zap size={14} className="text-accent" />
            {tr('ما عندي خلق؟ ابدأ 5 دقائق بس')}
          </button>
        ) : (
          status !== 'idle' && (
            <button type="button" className="ft-chip hover:text-fg hover:bg-hover h-8! px-3!" onClick={() => t.extend(EXTEND_MINUTES)}>
              <Plus size={13} />
              {tr('{0} دقائق', EXTEND_MINUTES)}
            </button>
          )
        )}
      </div>
    </div>
  );
}

function CurrentTask() {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const tasks = useTaskStore((s) => s.tasks);
  const activeId = useTaskStore((s) => s.activeTaskId);
  const setActive = useTaskStore((s) => s.setActiveTask);
  const go = useAppStore((s) => s.go);
  const open = tasks.filter((t) => t.projectId === projectId && t.status !== 'done').sort((a, b) => a.order - b.order);

  if (!open.length) {
    return (
      <button type="button" className="ft-btn ft-btn-ghost text-muted text-[13.5px]!" onClick={() => go('tasks')}>
        <Plus size={15} />
        {tr('ضيف مهمة حتى نحسب متى تخلص')}
      </button>
    );
  }
  return (
    <label className="flex max-w-full items-center gap-2 text-[13.5px]">
      <span className="text-muted shrink-0">{tr('شغّال على')}</span>
      <select className="ft-input w-auto! max-w-72 truncate" value={activeId ?? ''} onChange={(e) => setActive(e.target.value || null)}>
        <option value="">{tr('— اختر مهمة —')}</option>
        {open.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </select>
    </label>
  );
}

function NextUp() {
  const f = useForecast();
  const go = useAppStore((s) => s.go);
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <span className="ft-section-title">{tr('متى تخلص؟')}</span>
        <button type="button" className="text-accent text-[12.5px] hover:underline" onClick={() => go('tasks')}>
          {tr('كل المهام')}
        </button>
      </div>
      {f.open.length === 0 ? (
        <p className="text-muted text-[13px]">{tr('ماكو مهام مفتوحة.')}</p>
      ) : (
        <>
          <div className="flex items-end justify-between">
            <span className="ft-mono text-[26px] leading-none font-semibold">{clockTime(f.end, f.now)}</span>
            <span className="text-muted text-[12.5px]">
              {nSessions(f.sessions)} · {duration((f.end - f.now) / 60_000)}
            </span>
          </div>
          {f.range && (
            <p className="text-muted text-[12px]">
              {tr('حسب سرعتك الفعلية: بين {0} و{1}', clockTime(f.range.from, f.now), clockTime(f.range.to, f.now))}
            </p>
          )}
          <ForecastOptions />
          <ul className="flex flex-col gap-1.5">
            {f.open.slice(0, 4).map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="text-muted ft-mono shrink-0 text-[12px]">{clockTime(f.taskEnds[t.id], f.now)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <DeadlineLine />
    </Card>
  );
}

export function RewardTeaser() {
  const rewards = useRewardStore((s) => s.rewards);
  const games = useRewardStore((s) => s.games);
  const tasks = useTaskStore((s) => s.tasks);
  const go = useAppStore((s) => s.go);
  const ready = rewards.find((r) => r.unlockedAt && !r.claimedAt);
  const next = ready ?? rewards.filter((r) => !r.unlockedAt).sort((a, b) => rewardProgress(b, tasks).ratio - rewardProgress(a, tasks).ratio)[0];
  if (!next)
    return (
      <button type="button" onClick={() => go('rewards')} className="ft-glass ft-lift flex items-center gap-3 p-3 text-start">
        <span className="bg-accent-soft text-accent grid h-14 w-14 shrink-0 place-items-center rounded-lg">
          <Gift size={24} />
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-[15px] font-semibold">{tr('اختر جائزتك القادمة')}</span>
          <span className="text-muted text-[12.5px]">{tr('لعبة أو أكلة أو فيلم أو قيلولة، تفتحها بعد جلساتك.')}</span>
        </span>
      </button>
    );
  const game = games.find((g) => g.id === next.gameId);
  const { ratio, left } = rewardProgress(next, tasks);
  return (
    <button type="button" onClick={() => go('rewards')} className={`ft-glass ft-lift flex items-center gap-3 overflow-hidden p-3 text-start ${ready ? 'border-accent!' : ''}`}>
      {game?.cover ? (
        <img src={imageUrl(game.cover)} alt="" className="h-24 w-[68px] shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="bg-accent-soft text-accent grid h-24 w-[68px] shrink-0 place-items-center rounded-lg">
          <Gift size={28} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-accent text-[12.5px] font-medium">{ready ? tr('جائزتك جاهزة!') : tr('جائزتك الجاية')}</span>
        <span className="line-clamp-2 text-[16px] font-semibold">
          {tr(next.title)} · {duration(playMinutes(next))}
        </span>
        <span className="bg-hover h-2 overflow-hidden rounded-full">
          <span className="bg-accent block h-full rounded-full transition-[width] duration-700" style={{ width: `${ratio * 100}%` }} />
        </span>
        <span className="text-faint text-[12px]">
          {ready ? tr('اضغط حتى تلعب') : next.goal.type === 'sessions' ? tr('باقي {0}', nSessions(left)) : tr('باقي {0} مهام بالمشروع', left)}
        </span>
      </span>
    </button>
  );
}

function Tools() {
  const openModal = useAppStore((s) => s.openModal);
  const openEnergy = useWellbeingStore((s) => s.openEnergy);
  const [presets, setPresets] = useState(false);
  const presetId = useTimerStore((s) => s.presetId);
  const p = TIMER_PRESETS[presetId];
  return (
    <Card>
      <span className="ft-section-title">{tr('أدوات')}</span>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="ft-btn justify-start!" onClick={() => setPresets((v) => !v)} aria-expanded={presets}>
          <SlidersHorizontal size={15} className="text-accent" />
          <span className="truncate">{p.noPressure ? tr('5 دقائق') : `${p.label}`}</span>
        </button>
        <button type="button" className="ft-btn justify-start!" onClick={() => openModal('sounds')}>
          <Headphones size={15} className="text-accent" />
          {tr('أصوات')}
        </button>
        <button type="button" className="ft-btn justify-start!" onClick={() => openModal('breathing')}>
          <Wind size={15} className="text-accent" />
          {tr('تنفس')}
        </button>
        <button type="button" className="ft-btn justify-start!" onClick={openEnergy}>
          <Battery size={15} className="text-accent" />
          {tr('طاقتي')}
        </button>
      </div>
      <QuickDurations />
      {presets && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <PresetBar />
          {presetId === 'custom' && <CustomDurations />}
        </div>
      )}
      <StatusIndicators />
    </Card>
  );
}

export function TimerPage() {
  const style = useTimerStore((s) => s.timerStyleId);
  const mode = useTimerStore((s) => s.mode);
  const spaces = useSpaceStore((s) => s.spaces);
  const current = useSpaceStore((s) => s.current);
  const space = spaces.find((s) => s.id === current);

  // اختصارات: مسافة = تشغيل/إيقاف (خارج حقول الكتابة)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== 'Space' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(el.tagName) || document.querySelector('[role=dialog]')) return;
      e.preventDefault();
      useTimerStore.getState().toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="ft-page grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-4 p-4">
      {/* بجانب القائمة (يميناً بالعربي): الجائزة القادمة أولاً حتى تراها دائماً، ثم عملك، ثم الأدوات */}
      <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto *:shrink-0">
        <RewardTeaser />
        <NextUp />
        <Tools />
      </aside>

      <section className="ft-glass flex min-h-0 flex-col items-center justify-center-safe gap-[clamp(8px,1.8vh,20px)] overflow-y-auto p-4" aria-label={tr('المؤقت')}>
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-faint flex items-center gap-1.5 text-[12px]">
            {space ? <SpaceBadge space={space} size={20} /> : <Layers size={14} />}
            {space ? spaceName(space) : tr('الكل')}
          </span>
          <MediaMode />
        </div>
        <PhasePills />
        {style === 'smpte' ? (
          <div className="w-full max-w-md">
            <SmpteCounter />
          </div>
        ) : style === 'playhead' ? (
          <div className="w-full max-w-xl">
            <PlayheadTimeline />
          </div>
        ) : style === 'digits' ? (
          <BigDigits />
        ) : style === 'film' ? (
          <div className="w-full max-w-xl">
            <FilmStrip />
          </div>
        ) : (
          <BigRing />
        )}
        {mode === 'focus' && <RoundDots />}
        <Controls />
        <CurrentTask />
      </section>

      <div className="col-span-2">
        <DayTimeline />
      </div>
    </div>
  );
}

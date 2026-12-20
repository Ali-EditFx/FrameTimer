/**
 * تايملاين اليوم — مثل تايملاين المونتاج: كل جلسة مقطع على المسار، الراحات فراغات،
 * والمسطرة بالساعات. الاتجاه دائماً من اليسار لليمين مثل برامج المونتاج.
 */
import { useState } from 'react';
import { useForecast } from '@/hooks/useForecast';
import type { Segment } from '@/lib/forecast';
import { clockTime, duration, lang, tr } from '@/lib/i18n';
import { useRewardStore } from '@/store/useRewardStore';
import { useTaskStore } from '@/store/useTaskStore';

const HOUR = 3_600_000;
const LABELS: Record<Segment['type'], string> = {
  focus: tr('تركيز'),
  lead: tr('الطور الحالي'),
  short: tr('راحة قصيرة'),
  long: tr('راحة طويلة'),
  rest: tr('استراحة اليوم'),
  play: tr('وقت اللعب'),
  sleep: tr('نوم'),
};
const FILL: Partial<Record<Segment['type'], string>> = {
  long: 'color-mix(in srgb, var(--ft-success) 18%, transparent)',
  rest: 'color-mix(in srgb, var(--ft-success) 18%, transparent)',
  play: 'color-mix(in srgb, var(--ft-warning) 20%, transparent)',
  sleep: 'color-mix(in srgb, #79a9c9 16%, transparent)',
};
const COLORS = ['#f0603a', '#e2a750', '#8cbf7f', '#79a9c9', '#b48bd6', '#d98aa5'];

export function DayTimeline() {
  const f = useForecast();
  const activeTaskId = useTaskStore((s) => s.activeTaskId);
  const reward = useRewardStore((s) => s.rewards.find((r) => !r.unlockedAt));
  const [hover, setHover] = useState<number | null>(null);

  if (!f.segments.length) return null;
  const start = f.now;
  const span = Math.max(HOUR, f.end - start);
  const x = (t: number) => ((t - start) / span) * 100;
  const color = new Map(f.open.map((t, i) => [t.id, COLORS[i % COLORS.length]]));
  const ticks: number[] = [];
  const step = Math.max(1, Math.ceil(span / (8 * HOUR))) * HOUR;
  for (let t = Math.ceil(start / step) * step; t < f.end; t += step) ticks.push(t);
  const seg = hover !== null ? f.segments[hover] : null;
  const task = seg?.taskId ? f.open.find((t) => t.id === seg.taskId) : null;

  return (
    <section className="ft-glass flex flex-col gap-2 px-4 pt-3 pb-3.5" aria-label={tr('تايملاين اليوم')}>
      <div className="flex items-center gap-3 text-[12.5px]">
        <span className="ft-section-title">{tr('تايملاين اليوم')}</span>
        <span className="text-muted min-w-0 flex-1 truncate">
          {seg
            ? `${task ? task.title : LABELS[seg.type]} · ${clockTime(seg.start, f.now)} – ${clockTime(seg.end, f.now)}`
            : tr('{0} تركيز + {1} راحة', duration(f.focusMs / 60_000), duration(f.breakMs / 60_000))}
        </span>
        <span className="font-medium">
          {tr('تخلص الساعة')} <span className="ft-mono text-accent">{clockTime(f.end, f.now)}</span>
        </span>
      </div>

      <div className="relative" dir="ltr" onMouseLeave={() => setHover(null)}>
        <div className="relative h-9 rounded-md" style={{ background: 'var(--ft-bg-well)' }}>
          {f.segments.map((s, i) => {
            const isFocus = s.type === 'focus';
            const c = isFocus ? color.get(s.taskId!) : undefined;
            return (
              <div
                key={i}
                className="ft-clip"
                onMouseEnter={() => setHover(i)}
                style={{
                  left: `calc(${x(s.start)}% + 1px)`,
                  width: `calc(${x(s.end) - x(s.start)}% - 2px)`,
                  background: isFocus ? `color-mix(in srgb, ${c} 26%, transparent)` : (FILL[s.type] ?? 'transparent'),
                  borderTop: isFocus ? `2px solid ${c}` : 'none',
                  outline: isFocus && s.taskId === activeTaskId && i === f.segments.findIndex((z) => z.type === 'focus') ? `1px solid ${c}` : 'none',
                  opacity: hover === null || hover === i ? 1 : 0.55,
                }}
              >
                {!isFocus && s.end - s.start >= HOUR && x(s.end) - x(s.start) > 5 && <span className="text-faint truncate text-[11px]">{LABELS[s.type]}</span>}
                {isFocus && x(s.end) - x(s.start) > 9 && (
                  <span className="truncate" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                    {f.open.find((t) => t.id === s.taskId)?.title}
                  </span>
                )}
              </div>
            );
          })}
          {/* الجائزة بنهاية التايملاين */}
          {reward && <span className="bg-accent absolute top-1/2 right-0 h-3 w-3 translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px]" title={tr(reward.title)} />}
        </div>
        <div className="relative mt-1 h-4">
          <span className="text-faint ft-mono absolute left-0 text-[11px]">{clockTime(start, f.now)}</span>
          {ticks.map((t) => (
            <span key={t} className="text-faint ft-mono absolute -translate-x-1/2 text-[11px]" style={{ left: `${x(t)}%` }}>
              {x(t) > 6 && x(t) < 92 ? clockTime(t, f.now) : ''}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

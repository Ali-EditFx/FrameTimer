/**
 * تايملاين اليوم — مثل تايملاين المونتاج: كل جلسة مقطع ملوّن بلون مهمتها، ولكل نوع شكله:
 * الراحة القصيرة نقاط، الطويلة خضراء بفنجان، اللعب مخطط ذهبي، النوم أزرق بقمر، والنهاية علم.
 * الاتجاه دائماً من اليسار لليمين مثل برامج المونتاج.
 */
import { useState } from 'react';
import { Coffee, Flag, Gamepad2, Moon, Sofa, type LucideIcon } from 'lucide-react';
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
/** شكل كل نوع غير التركيز */
const LOOK: Partial<Record<Segment['type'], { bg: string; icon?: LucideIcon; color: string }>> = {
  short: { bg: 'radial-gradient(circle, rgba(160,160,160,.45) 1px, transparent 1.5px) 0 0 / 6px 6px', color: '#9a9a9a' },
  long: { bg: 'linear-gradient(180deg, rgba(48,164,108,.35), rgba(48,164,108,.15))', icon: Coffee, color: '#30a46c' },
  rest: { bg: 'linear-gradient(180deg, rgba(48,164,108,.30), rgba(48,164,108,.12))', icon: Sofa, color: '#30a46c' },
  play: { bg: 'repeating-linear-gradient(135deg, rgba(245,165,36,.35) 0 6px, rgba(245,165,36,.15) 6px 12px)', icon: Gamepad2, color: '#f5a524' },
  sleep: { bg: 'linear-gradient(180deg, rgba(62,99,221,.35), rgba(62,99,221,.15))', icon: Moon, color: '#7b9cf0' },
};
const COLORS = ['#f0603a', '#e2a750', '#8cbf7f', '#79a9c9', '#b48bd6', '#d98aa5', '#4fb6b0', '#c9a14a'];
/** لون ثابت لكل مهمة (نفسه بصفحة المهام والتايملاين) حتى يختار المستخدم لوناً */
export const taskColor = (id: string): string => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
};

export function DayTimeline() {
  const f = useForecast();
  const activeTaskId = useTaskStore((s) => s.activeTaskId);
  const reward = useRewardStore((s) => s.rewards.find((r) => !r.unlockedAt));
  const [hover, setHover] = useState<number | null>(null);

  if (!f.segments.length) return null;
  const start = f.now;
  const span = Math.max(HOUR, f.end - start);
  const x = (t: number) => ((t - start) / span) * 100;
  const color = new Map(f.open.map((t) => [t.id, t.color ?? taskColor(t.id)]));
  const ticks: number[] = [];
  const step = Math.max(1, Math.ceil(span / (8 * HOUR))) * HOUR;
  for (let t = Math.ceil(start / step) * step; t < f.end; t += step) ticks.push(t);
  const seg = hover !== null ? f.segments[hover] : null;
  const task = seg?.taskId ? f.open.find((t) => t.id === seg.taskId) : null;
  const firstFocus = f.segments.findIndex((z) => z.type === 'focus');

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
          {tr('تنتهي الساعة')} <span className="ft-mono text-accent">{clockTime(f.end, f.now)}</span>
        </span>
      </div>

      <div className="relative" dir="ltr" onMouseLeave={() => setHover(null)}>
        <div className="relative h-11 overflow-hidden rounded-lg" style={{ background: 'var(--ft-bg-well)' }}>
          {f.segments.map((s, i) => {
            const isFocus = s.type === 'focus' || s.type === 'lead';
            const c = (s.taskId && color.get(s.taskId)) || 'var(--ft-accent)';
            const look = LOOK[s.type];
            const w = x(s.end) - x(s.start);
            const Icon = look?.icon;
            return (
              <div
                key={i}
                className="absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded-md px-1.5 text-[11.5px] transition-[opacity,transform] duration-200"
                onMouseEnter={() => setHover(i)}
                style={{
                  left: `calc(${x(s.start)}% + 1px)`,
                  width: `calc(${w}% - 2px)`,
                  background: isFocus ? `linear-gradient(180deg, color-mix(in srgb, ${c} 55%, transparent), color-mix(in srgb, ${c} 25%, transparent))` : (look?.bg ?? 'transparent'),
                  borderInlineStart: isFocus ? `3px solid ${c}` : undefined,
                  boxShadow: isFocus && s.taskId === activeTaskId && i === firstFocus ? `0 0 0 1.5px ${c}, 0 0 12px color-mix(in srgb, ${c} 50%, transparent)` : undefined,
                  opacity: hover === null || hover === i ? 1 : 0.5,
                  transform: hover === i ? 'translateY(-1px)' : undefined,
                }}
              >
                {Icon && w > 2.5 && <Icon size={13} style={{ color: look.color }} className="shrink-0" />}
                {!isFocus && w > 8 && <span className="truncate" style={{ color: look?.color }}>{LABELS[s.type]}</span>}
                {isFocus && w > 7 && (
                  <span className="truncate font-medium" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                    {f.open.find((t) => t.id === s.taskId)?.title ?? LABELS[s.type]}
                  </span>
                )}
              </div>
            );
          })}
          {/* مؤشر الآن */}
          <span className="bg-accent absolute inset-y-0 left-0 w-0.5 shadow-[0_0_6px_var(--ft-accent)]" aria-hidden />
          {/* النهاية: علم، والجائزة القادمة بجانبه */}
          <span className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-1" title={reward ? tr(reward.title) : tr('النهاية')}>
            <Flag size={14} className="text-accent" />
          </span>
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

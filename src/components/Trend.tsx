/** رسم أعمدة صغير للتقارير: قيمة كل يوم أو شهر، وخط الهدف، والقيمة عند المرور. */
import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { locale, tr } from '@/lib/i18n';
import type { Point } from '@/lib/trends';

const label = (key: string) => (key.length === 7 ? new Date(`${key}-15`).toLocaleDateString(locale, { month: 'short' }) : new Date(`${key}T12:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' }));

/** zoom: يبدأ المحور قرب أصغر قيمة (للوزن، حيث الفرق صغير) */
export function Trend({ points, color, format, goal, zoom }: { points: Point[]; color: string; format(v: number): string; goal?: number; zoom?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  if (!values.length) return <p className="text-muted grid h-36 place-items-center text-[13px]">{tr('لا تسجيل في هذه المدة بعد')}</p>;
  const top = Math.max(...values, goal ?? 0) * (zoom ? 1 : 1.05) || 1;
  const low = zoom ? Math.min(...values, goal ?? Infinity) - 2 : 0;
  const pos = (v: number) => Math.max(2, ((v - low) / (top - low || 1)) * 100);
  const shown = at === null ? null : points[at];
  const step = Math.ceil(points.length / 7);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-muted h-5 text-[12.5px]">{shown && `${label(shown.key)}: ${shown.value === null ? tr('لا تسجيل') : format(shown.value)}`}</span>
      <div className="relative flex h-32 items-end gap-[3px]" onMouseLeave={() => setAt(null)}>
        {goal !== undefined && <span className="border-line-strong pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: `${pos(goal)}%` }} title={tr('الهدف')} />}
        {points.map((p, i) => (
          <span key={p.key} className="flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setAt(i)}>
            <span className="ft-grow w-full rounded-t-[4px] transition-opacity" style={{ height: p.value === null ? 2 : `${pos(p.value)}%`, background: p.value === null ? 'var(--ft-border)' : color, opacity: at === null || at === i ? 1 : 0.45, animationDelay: `${Math.min(i, 30) * 14}ms` }} />
          </span>
        ))}
      </div>
      <div className="text-faint flex gap-[3px] text-[11px]" aria-hidden>
        {points.map((p, i) => <span key={p.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">{i % step === 0 ? label(p.key) : ''}</span>)}
      </div>
    </div>
  );
}

/** الفرق عن المدة السابقة. good: أي اتجاه هو الأحسن */
export function Change({ now, before, format, good = 'up' }: { now: number | null; before: number | null; format(v: number): string; good?: 'up' | 'down' | 'none' }) {
  if (now === null || before === null || Math.abs(now - before) < 1e-6) return null;
  const up = now > before;
  return (
    <span className={`inline-flex items-center gap-1 text-[12.5px] ${good === 'none' ? 'text-muted' : up === (good === 'up') ? 'text-ok' : 'text-warn'}`}>
      {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
      {up ? tr('أكثر من قبل بـ{0}', format(now - before)) : tr('أقل من قبل بـ{0}', format(before - now))}
    </span>
  );
}

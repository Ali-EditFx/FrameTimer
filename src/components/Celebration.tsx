/** شاشة الاحتفال: ميدالية تدور وقصاصات تتساقط، وتُغلق بضغطة أو بعد ثوانٍ. */
import { useEffect } from 'react';
import { Ico } from '@/components/Icons';
import { tr } from '@/lib/i18n';
import { useCelebrate } from '@/lib/celebrate';

const COLORS = ['#ff7a45', '#f2b33d', '#5fb98a', '#4a9eed', '#e8679b', '#a978f0'];
// مواضع ثابتة من رقم القصاصة، حتى لا تقفز مع كل رسم
const rnd = (i: number, n: number) => ((i * 7919 + n * 104729) % 1000) / 1000;

export function Celebration() {
  const party = useCelebrate((s) => s.party);
  const close = () => useCelebrate.setState({ party: null });
  useEffect(() => {
    if (!party) return;
    const id = setTimeout(close, 4500);
    return () => clearTimeout(id);
  }, [party]);
  if (!party) return null;
  return (
    <div className="ft-party" key={party.id} style={{ '--c': party.color ?? 'var(--ft-accent)' } as React.CSSProperties} role="status" onClick={close}>
      {Array.from({ length: 46 }, (_, i) => (
        <i key={i} aria-hidden style={{ left: `${rnd(i, 1) * 100}%`, background: COLORS[i % COLORS.length], width: 6 + rnd(i, 2) * 7, height: 10 + rnd(i, 3) * 10, animationDelay: `${rnd(i, 4) * 900}ms`, animationDuration: `${2200 + rnd(i, 5) * 1600}ms`, '--dx': `${(rnd(i, 6) - 0.5) * 220}px`, '--r': `${360 + rnd(i, 7) * 900}deg` } as React.CSSProperties} />
      ))}
      <div className="ft-party-card">
        <span className="ft-medal ft-party-medal"><Ico name={party.icon ?? 'star'} size={52} /></span>
        <span className="text-[15px] opacity-80">{tr('أحسنت!')}</span>
        <strong className="max-w-xl text-[28px] leading-tight" dir="auto">{party.title}</strong>
        {!!party.points && <span className="text-[17px] font-semibold" style={{ color: 'var(--c)' }}>{tr('+{0} نقطة', party.points)}</span>}
      </div>
    </div>
  );
}

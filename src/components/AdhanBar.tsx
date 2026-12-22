/** شريط الأذان: يظهر فوق كل الصفحات ما دام المؤذن يؤذن، ويوقفه بضغطة أو بـ Esc. */
import { useEffect } from 'react';
import { MoonStar, Square } from 'lucide-react';
import { stopAdhan, useAdhan } from '@/hooks/useLifeBridge';
import { tr } from '@/lib/i18n';

export function AdhanBar() {
  const playing = useAdhan((s) => s.playing);
  const title = useAdhan((s) => s.title);
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      stopAdhan();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [playing]);
  if (!playing) return null;
  return (
    <div className="fixed inset-x-0 z-[80] flex justify-center px-4" style={{ top: 'calc(var(--ft-titlebar-h) + 10px)', animation: 'ft-fade-in var(--ft-dur) var(--ft-ease)' }} role="alert">
      <div className="ft-glass flex items-center gap-3 py-2 ps-4 pe-2" style={{ background: 'var(--ft-bg-elevated)' }}>
        <MoonStar size={17} className="text-accent" />
        <span className="text-[14px]">{title}</span>
        <button type="button" className="ft-btn ft-btn-primary h-9!" onClick={stopAdhan}>
          <Square size={12} strokeWidth={2} />
          {tr('أوقف الأذان')}
        </button>
      </div>
    </div>
  );
}

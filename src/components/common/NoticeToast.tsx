import { useEffect } from 'react';
import { Undo2 } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';

const TONE_COLOR = {
  info: 'var(--ft-accent)',
  warn: 'var(--ft-warning)',
  ok: 'var(--ft-success)',
} as const;

/** إشعار صغير أسفل الشاشة. إذا معه «تراجع» يبقى 7 ثواني حتى تلحق تضغطه. */
export function NoticeToast() {
  const notice = useAppStore((s) => s.notice);
  const clearNotice = useAppStore((s) => s.clearNotice);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(clearNotice, notice.undo ? 7000 : 3500);
    return () => window.clearTimeout(t);
  }, [notice, clearNotice]);

  if (!notice) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[95] flex justify-center" role="status" aria-live="polite">
      <div className="ft-glass pointer-events-auto flex items-center gap-3 px-4 py-2.5 text-[13.5px]" style={{ background: 'var(--ft-bg-elevated)' }}>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TONE_COLOR[notice.tone] }} />
        {notice.text}
        {notice.undo && (
          <button
            type="button"
            className="ft-btn h-8! gap-1.5! px-3!"
            onClick={() => {
              notice.undo?.();
              clearNotice();
            }}
          >
            <Undo2 size={14} />
            {tr('تراجع')}
          </button>
        )}
      </div>
    </div>
  );
}

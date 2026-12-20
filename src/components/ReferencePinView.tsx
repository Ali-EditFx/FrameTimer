/**
 * ReferencePinView — محتوى نافذة المرجع العائم (صورة ورقة تخطيط أو مرجع من كاميرا الهاتف).
 * الشريط العلوي للسحب + الشفافية + الإغلاق؛ يختفي تلقائياً حتى يمر الماوس فوق النافذة.
 */
import { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import type { ReferencePinPayload } from '@/types/app';
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';

export function ReferencePinView() {
  const [payload, setPayload] = useState<ReferencePinPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(1);

  useEffect(() => {
    if (!ft) {
      setError(tr('متاحة داخل التطبيق فقط'));
      return;
    }
    void ft.reference.getPayload().then((res) => {
      if (res.ok && res.data) {
        setPayload(res.data);
        document.title = tr('مرجع — {0}', res.data.title);
      } else setError(res.error ?? tr('تعذر تحميل المرجع'));
    });
  }, []);

  const changeOpacity = (v: number) => {
    setOpacity(v);
    ft?.reference.setOpacity(v);
  };

  return (
    <div className="group relative h-full w-full overflow-hidden bg-[#141416]">
      {payload && (
        <img
          src={payload.imageUrl}
          alt={payload.title}
          draggable={false}
          className="absolute inset-0 h-full w-full object-contain"
          onError={() => setError(tr('تعذر عرض الصورة'))}
        />
      )}
      {error && <div className="text-muted absolute inset-0 grid place-items-center text-[13px]">{error}</div>}

      {/* شريط التحكم — منطقة السحب */}
      <div className="ft-drag absolute inset-x-0 top-0 flex h-9 items-center gap-2 bg-gradient-to-b from-black/75 to-transparent px-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <span className="min-w-0 flex-1 truncate text-[12px] text-white/85">{payload?.title ?? tr('مرجع')}</span>
        <label className="ft-no-drag flex items-center gap-1.5 text-white/70" title={tr('الشفافية')}>
          <Eye size={13} strokeWidth={1.8} />
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => changeOpacity(Number(e.target.value))}
            className="w-20 accent-[var(--ft-accent)]"
            aria-label={tr('الشفافية')}
          />
        </label>
        <button
          type="button"
          className="ft-no-drag grid h-6 w-6 place-items-center rounded text-white/70 hover:bg-white/10 hover:text-white"
          aria-label={tr('إغلاق المرجع')}
          title={tr('إغلاق')}
          onClick={() => ft?.window.close()}
        >
          <X size={14} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}

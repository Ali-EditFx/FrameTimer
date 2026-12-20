import { useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';

/** أزرار التحكم بالنافذة (frameless) — في الواجهة العربية تأتي في الطرف الأيسر مثل Windows العربي */
export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!ft) return;
    void ft.window.isMaximized().then(setMaximized);
    return ft.window.onMaximizeChange(setMaximized);
  }, []);

  // في معاينة المتصفح لا توجد نافذة Electron للتحكم بها
  if (!ft) return <div className="w-3" />;

  return (
    <div className="ft-no-drag flex h-full items-stretch" dir="ltr">
      <button type="button" className="ft-winctl" aria-label={tr('تصغير')} title={tr('تصغير')} onClick={() => ft?.window.minimize()}>
        <Minus size={15} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        className="ft-winctl"
        aria-label={maximized ? tr('استعادة') : tr('تكبير')}
        title={maximized ? tr('استعادة') : tr('تكبير')}
        onClick={() => ft?.window.toggleMaximize()}
      >
        {maximized ? <Copy size={13} strokeWidth={1.5} /> : <Square size={12} strokeWidth={1.5} />}
      </button>
      <button
        type="button"
        className="ft-winctl"
        data-kind="close"
        aria-label={tr('إغلاق')}
        title={tr('إغلاق')}
        onClick={() => ft?.window.close()}
      >
        <X size={16} strokeWidth={1.5} />
      </button>
    </div>
  );
}

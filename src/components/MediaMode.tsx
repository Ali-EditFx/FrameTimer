/** مسلسل أو فلم أو لعبة وإنت تشتغل: القفل يسمحلها، والنقاط تنحسب بالنسبة اللي تختارها. */
import { useState } from 'react';
import { Clapperboard, Gamepad2, MonitorPlay, Tv } from 'lucide-react';
import { Modal, Pills } from '@/components/ui';
import { k, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { selectLocked, useFocusLockStore, type MediaKind } from '@/store/useFocusLockStore';

const KINDS: Array<{ id: MediaKind; label: string; Icon: typeof Tv }> = [
  { id: 'none', label: k('شغل صافي'), Icon: Clapperboard },
  { id: 'series', label: k('مسلسل'), Icon: Tv },
  { id: 'movie', label: k('فلم'), Icon: MonitorPlay },
  { id: 'game', label: k('لعبة'), Icon: Gamepad2 },
];

export function MediaMode() {
  const media = useFocusLockStore((s) => s.media);
  const setMedia = useFocusLockStore((s) => s.setMedia);
  const locked = useFocusLockStore(selectLocked);
  const notify = useAppStore((s) => s.notify);
  const [open, setOpen] = useState(false);
  const cur = KINDS.find((x) => x.id === media.kind)!;
  const on = media.kind !== 'none';
  const change = (next: typeof media) => {
    const before = media;
    setMedia(next);
    notify(next.kind === 'none' ? tr('رجعنا للشغل الصافي') : tr('شغّل براحتك وإنت تمنتج، النقاط ×{0}', next.rate), 'ok', () => useFocusLockStore.getState().setMedia(before));
  };
  return (
    <>
      <button type="button" className={`ft-chip hover:text-fg hover:bg-hover h-8! px-3! ${on ? 'border-accent! text-fg!' : ''}`} onClick={() => setOpen(true)}>
        <cur.Icon size={14} className={on ? 'text-accent' : ''} />
        {on ? `${tr(cur.label)} ×${media.rate}` : tr('تشغّل شي وياك؟')}
      </button>
      {open && (
        <Modal label={tr('شنو يشتغل بالخلفية؟')} onClose={() => setOpen(false)}>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={tr('شنو يشتغل بالخلفية؟')}>
            {KINDS.map(({ id, label, Icon }) => (
              <button key={id} type="button" role="radio" aria-checked={media.kind === id} disabled={locked && id !== 'none'} className={`ft-inset ft-lift flex flex-col items-center gap-2 p-4 text-[13.5px] disabled:opacity-40 ${media.kind === id ? 'border-accent! bg-accent-soft!' : ''}`} onClick={() => change({ ...media, kind: id })}>
                <Icon size={22} strokeWidth={1.6} />
                {tr(label)}
              </button>
            ))}
          </div>
          {locked && <p className="text-muted text-[12.5px]">{tr('جلسة مقفلة شغّالة. تكدر ترجع للشغل الصافي بس.')}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="text-[14px]">{tr('النقاط بهالوضع')}</span>
              <span className="text-muted text-[12.5px]">{tr('الوقت ينحسب كامل بالتقارير بكل الأحوال.')}</span>
            </span>
            <Pills label={tr('النقاط بهالوضع')} value={String(media.rate)} onChange={(v) => change({ ...media, rate: +v as 0 | 0.5 | 1 })} options={[{ id: '0', label: tr('بدون'), disabled: locked }, { id: '0.5', label: tr('نص'), disabled: locked }, { id: '1', label: tr('كاملة'), disabled: locked }]} />
          </div>
          <p className="text-faint text-[12.5px] leading-relaxed">{tr('نصيحة: المشاهدة تناسب الشغل المتكرر مثل الترتيب والرندر. القص والصوت يريدون انتباهك كله.')}</p>
        </Modal>
      )}
    </>
  );
}

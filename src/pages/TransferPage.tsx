/**
 * النقل بين الحاسبة والتلفون — بالواي فاي المحلي أو هوتسبوت الحاسبة، بدون إنترنت.
 * من الحاسبة: الملف ما ينسخ، الخادم يقدمه مباشرة من مكانه.
 */
import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, FileUp, Timer as TimerIcon, Trash2, Wifi } from 'lucide-react';
import { Switch } from '@/components/FocusLockMenu';
import { Card, PageHeader, Pills } from '@/components/ui';
import { PhoneConnectPanel } from '@/components/PhoneBridgeModal';
import { PhoneInboxPanel } from '@/components/PhoneInboxPanel';
import { ft } from '@/lib/bridge';
import { formatBytes } from '@/lib/format';
import { duration, nFiles, tr } from '@/lib/i18n';
import { companionSocket, unshareFile, useCompanionStore } from '@/services/companionClient';
import { useAppStore } from '@/store/useAppStore';
import { useSettingsStore } from '@/store/useSettingsStore';

function SendToPhone() {
  const status = useCompanionStore((s) => s.status);
  const outbox = useCompanionStore((s) => s.outbox);
  const notify = useAppStore((s) => s.notify);
  const [over, setOver] = useState(false);
  const online = status === 'online' && !!ft;

  const share = async (paths: string[]) => {
    if (!ft || !paths.length) return;
    const res = await ft.companion.shareFiles(paths);
    if (!res.ok) return notify(res.error ?? tr('ما انرسلت'), 'warn');
    useCompanionStore.setState({ outbox: [...(res.data ?? []), ...useCompanionStore.getState().outbox.filter((f) => !res.data?.some((d) => d.id === f.id))] });
    notify(tr('{0} جاهزة بالتلفون', nFiles(paths.length)), 'ok');
  };

  const unshare = async (id: string) => {
    try {
      await unshareFile(id);
      useCompanionStore.setState({ outbox: useCompanionStore.getState().outbox.filter((f) => id !== 'all' && f.id !== id) });
    } catch {
      notify(tr('الخادم مطفي'), 'warn');
    }
  };

  return (
    <Card>
      <div className="flex items-center gap-2">
        <ArrowUpFromLine size={16} className="text-accent" />
        <span className="flex-1 text-[14px] font-semibold">{tr('من الحاسبة للتلفون')}</span>
        {outbox.length > 0 && (
          <button type="button" className="text-faint hover:text-danger text-[12px]" onClick={() => void unshare('all')}>
            {tr('شيل الكل')}
          </button>
        )}
      </div>
      <button
        type="button"
        disabled={!online}
        onClick={async () => share((await ft?.files.pickAny()) ?? [])}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void share([...e.dataTransfer.files].map((f) => ft?.files.getPathForFile(f) ?? '').filter(Boolean));
        }}
        className={`flex flex-col items-center gap-1.5 rounded-[var(--ft-radius-card)] border border-dashed px-4 py-6 text-center transition-colors ${over ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-hover'} disabled:opacity-50`}
      >
        <FileUp size={24} className="text-accent" />
        <span className="text-[13.5px]">{online ? tr('اسحب ملفات هنا، أو اضغط واختار') : tr('شغّل الخادم أول')}</span>
        <span className="text-faint text-[12px]">{tr('أي ملف لحد 1 تيرا — يطلع بالتلفون تحت «وصلك من الحاسبة»')}</span>
      </button>
      {outbox.length > 0 && (
        <ul className="flex flex-col gap-1">
          {outbox.map((f) => (
            <li key={f.id} className="flex items-center gap-2 text-[13px]">
              <span className="min-w-0 flex-1 truncate" dir="auto">
                {f.name}
              </span>
              <span className="text-faint ft-mono shrink-0 text-[11.5px]">{formatBytes(f.sizeBytes)}</span>
              {f.downloads > 0 && <span className="text-ok shrink-0 text-[11.5px]">{tr('نزل ✓')}</span>}
              <button type="button" className="text-faint hover:text-danger" aria-label={tr('شيل')} onClick={() => void unshare(f.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** ملف كبير دا يوصل هسه: النسبة والسرعة والوقت الباقي */
function Incoming() {
  const [up, setUp] = useState<{ id: string; name: string; done: number; total: number; since: number; from: number } | null>(null);
  useEffect(
    () =>
      companionSocket.onEvent((e) => {
        if (e.type !== 'upload_progress') return;
        setUp((old) => (old?.id === e.id ? { ...old, done: e.done } : { ...e, since: Date.now(), from: e.done }));
      }),
    [],
  );
  useEffect(() => {
    if (!up) return;
    // خلص، أو انقطع التلفون
    const id = setTimeout(() => setUp(null), up.done >= up.total ? 2500 : 60_000);
    return () => clearTimeout(id);
  }, [up]);
  if (!up) return null;
  const seconds = (Date.now() - up.since) / 1000;
  const speed = seconds > 0.5 ? (up.done - up.from) / seconds : 0;
  return (
    <div className="ft-inset flex flex-col gap-2 p-3" role="status">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="truncate" dir="auto">{up.name}</span>
        <span className="text-muted ft-mono shrink-0 text-[12px]" dir="ltr">
          {Math.round((up.done / up.total) * 100)}%{speed > 0 && ` · ${formatBytes(speed)}/s`}
        </span>
      </div>
      <span className="bg-hover h-1.5 overflow-hidden rounded-full">
        <span className="bg-accent block h-full rounded-full transition-[width]" style={{ width: `${(up.done / up.total) * 100}%` }} />
      </span>
      {speed > 0 && up.done < up.total && <span className="text-faint text-[12px]">{tr('باقي تقريباً {0}', duration((up.total - up.done) / speed / 60))}</span>}
    </div>
  );
}

function PhoneRemote() {
  const on = useSettingsStore((s) => s.companion.phoneRemote);
  const setCompanion = useSettingsStore((s) => s.setCompanion);
  return (
    <Card>
      <div className="flex items-center gap-3">
        <TimerIcon size={16} className="text-accent shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[14px] font-semibold">{tr('المؤقت والمهام بالتلفون')}</span>
          <span className="text-muted text-[12.5px] leading-relaxed">{tr('شغّل ووقّف المؤقت، الاستراحة، والمهام من الآيفون. امسح الرمز، وبعدها: مشاركة ← إضافة إلى الشاشة الرئيسية.')}</span>
        </div>
        <Switch checked={on} onChange={(phoneRemote) => setCompanion({ phoneRemote })} label={tr('المؤقت والمهام بالتلفون')} />
      </div>
    </Card>
  );
}

function NoRouter() {
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Wifi size={16} className="text-accent" />
        <span className="text-[14px] font-semibold">{tr('ماكو راوتر؟')}</span>
      </div>
      <ol className="text-muted flex list-decimal flex-col gap-1 ps-5 text-[12.5px] leading-relaxed">
        <li>{tr('شغّل «نقطة الاتصال المحمولة» بالحاسبة (Mobile hotspot).')}</li>
        <li>{tr('اربط التلفون على شبكتها.')}</li>
        <li>{tr('امسح رمز QR من جديد — ما يحتاج إنترنت.')}</li>
      </ol>
      <button type="button" className="ft-btn self-start" disabled={!ft} onClick={() => void ft?.companion.openHotspotSettings()}>
        {tr('افتح إعدادات الهوتسبوت')}
      </button>
    </Card>
  );
}

export function TransferPage() {
  const phone = useCompanionStore((s) => s.phoneOnline);
  const known = useCompanionStore((s) => !!s.phoneSeenAt);
  const [picked, setPicked] = useState<'files' | 'link' | null>(null);
  // من ربط هاتفه سابقاً يفتح على الملفات مباشرة
  const view = picked ?? (phone || known ? 'files' : 'link');
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('النقل مع التلفون')} subtitle={tr('بالاتجاهين، بالشبكة المحلية — بدون إنترنت وبدون تطبيق')}>
        <span className={`ft-chip ${phone ? 'text-ok!' : ''}`}>
          <span className={`h-2 w-2 rounded-full ${phone ? 'bg-ok' : 'bg-line-strong'}`} />
          {phone ? tr('الهاتف متصل الآن') : tr('الهاتف غير متصل')}
        </span>
        <Pills<'files' | 'link'> label={tr('العرض')} value={view} onChange={setPicked} options={[{ id: 'files', label: tr('إرسال واستقبال') }, { id: 'link', label: tr('ربط الهاتف') }]} />
      </PageHeader>
      {view === 'link' ? (
      <div className="ft-stagger grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start gap-4 max-[1000px]:grid-cols-1">
        <section className="ft-glass p-5" aria-label={tr('ربط التلفون')}>
          <PhoneConnectPanel />
        </section>
        <div className="flex flex-col gap-4">
          <PhoneRemote />
          <NoRouter />
        </div>
      </div>
      ) : (
      <div className="ft-stagger grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-start gap-4 max-[1000px]:grid-cols-1">
        <SendToPhone />
      <section className="ft-glass flex flex-col gap-3 p-5" aria-label={tr('من التلفون للحاسبة')}>
        <div className="flex items-center gap-2">
          <ArrowDownToLine size={16} className="text-accent" />
          <span className="text-[14px] font-semibold">{tr('من التلفون للحاسبة')}</span>
        </div>
        <Incoming />
        <PhoneInboxPanel />
      </section>
      </div>
      )}
    </div>
  );
}

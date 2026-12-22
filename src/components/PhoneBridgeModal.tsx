/**
 * PhoneBridgeModal — «ربط الهاتف»
 * رمز QR يفتح صفحة الهاتف (كاميرا + نقل ملفات) عبر الواي فاي المحلي، مع رابط الجلسة،
 * حالة اتصال الهاتف، وجهة الملفات، وتعليمات قصيرة لحل مشاكل الشبكة والجدار الناري.
 */
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  ChevronDown,
  Copy,
  Cpu,
  FolderInput,
  Inbox,
  Loader2,
  Play,
  RefreshCw,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { CompanionConnectionInfo } from '@/types/app';
import { ft } from '@/lib/bridge';
import { formatRelative } from '@/lib/format';
import {
  CompanionOfflineError,
  companionSocket,
  describeWhisper,
  getConnectionInfo,
  launchCompanionServer,
  useCompanionStore,
} from '@/services/companionClient';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore, PHONE_INBOX_PROJECT_NAME } from '@/store/useProjectStore';
import { tr } from '@/lib/i18n';

const firewallCmd = (port: number) =>
  `netsh advfirewall firewall add rule name="FrameTimer companion_hub ${port}" dir=in action=allow protocol=TCP localport=${port} profile=private`;

/** لوحة الربط داخل صفحة النقل */
export function PhoneConnectPanel() {
  return <PhoneBridgeBody />;
}

function PhoneBridgeBody() {
  const status = useCompanionStore((s) => s.status);
  const launch = useCompanionStore((s) => s.launch);
  const health = useCompanionStore((s) => s.health);
  const phoneOnline = useCompanionStore((s) => s.phoneOnline);
  const phoneSeenAt = useCompanionStore((s) => s.phoneSeenAt);
  const project = useProjectStore(selectActiveProject);

  const [info, setInfo] = useState<CompanionConnectionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);


  // معلومات الاتصال: عند الفتح، عند عودة الخادم، وكل 5 ثوانٍ (اتصال الهاتف/الشبكة)
  useEffect(() => {
    if (status !== 'online') {
      setInfo(null);
      return;
    }
    let alive = true;
    const load = () =>
      getConnectionInfo()
        .then((data) => {
          if (!alive) return;
          setInfo(data);
          setError(null);
        })
        .catch((err: unknown) => {
          if (!alive) return;
          setError(err instanceof CompanionOfflineError ? null : err instanceof Error ? err.message : String(err));
        });
    void load();
    const timer = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [status]);



  const newCode = async () => {
    const res = await ft?.companion.resetPairing();
    useAppStore.getState().notify(res?.ok ? tr('رمز جديد — امسحه من التلفون مرة ثانية') : (res?.error ?? tr('الخادم مطفي')), res?.ok ? 'ok' : 'warn');
    if (res?.ok) setInfo(await getConnectionInfo());
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        {/* الرأس */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Smartphone size={18} strokeWidth={1.6} className="text-accent" />
            <div className="flex flex-col">
              <h2 className="text-[16px] font-semibold">{tr('ربط الهاتف')}</h2>
              <span className="text-faint text-[12px]">{tr('تصوير الأوراق ونقل الملفات من الهاتف عبر الواي فاي المحلي — بدون إنترنت وبدون تطبيق')}</span>
            </div>
          </div>
        </div>

        {status !== 'online' || !info ? (
          <ServerOffline status={status} launch={launch} error={error} />
        ) : (
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-5">
            {/* رمز QR */}
            <div className="flex flex-col items-center gap-2">
              <div className="rounded-xl bg-white p-3 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
                <QRCodeSVG value={info.phoneUrl} size={208} level="M" marginSize={1} bgColor="#ffffff" fgColor="#111114" title={tr('رمز ربط الهاتف')} />
              </div>
              <span className={`ft-chip ${phoneOnline ? 'text-ok!' : ''}`}>
                <span className={`h-2 w-2 rounded-full ${phoneOnline ? 'bg-ok' : 'bg-line-strong'}`} />
                {phoneOnline
                  ? tr('الهاتف متصل الآن')
                  : info.phoneLastSeenAt || phoneSeenAt
                    ? tr('آخر اتصال {0}', formatRelative(Math.max(info.phoneLastSeenAt ?? 0, phoneSeenAt ?? 0)))
                    : tr('بانتظار مسح الرمز')}
              </span>
            </div>

            {/* التعليمات والحالة */}
            <div className="flex min-w-0 flex-col gap-3">
              <ol className="flex flex-col gap-2 text-[13px]">
                <Step n={1}>{tr('تأكد أن الهاتف والحاسبة على نفس شبكة الواي فاي')}</Step>
                <Step n={2}>{tr('افتح كاميرا الهاتف ووجّهها على الرمز، ثم افتح الرابط')}</Step>
                <Step n={3}>{tr('صوّر الورقة أو اختر الملفات — تظهر فوراً في «صندوق الهاتف»')}</Step>
              </ol>

              <CopyField value={info.phoneUrl} />

              <details className="flex flex-col gap-3">
              <summary className="text-muted hover:text-fg cursor-pointer text-[12.5px]">{tr('تفاصيل الاتصال وحل المشاكل')}</summary>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
                <InfoTile icon={<FolderInput size={14} strokeWidth={1.6} />} label={tr('وجهة الملفات')}>
                  {project ? project.name : tr('لا يوجد مشروع نشط — «{0}»', PHONE_INBOX_PROJECT_NAME)}
                </InfoTile>
                <InfoTile icon={info.lanAvailable ? <Wifi size={14} strokeWidth={1.6} /> : <WifiOff size={14} strokeWidth={1.6} />} label={tr('الشبكة المحلية')}>
                  {info.lanAvailable ? (
                    <span className="ft-mono" dir="ltr">
                      {info.lanIp}:{info.port}
                    </span>
                  ) : (
                    <span className="text-warn">{tr('الحاسبة غير متصلة بشبكة')}</span>
                  )}
                </InfoTile>
                <InfoTile icon={<Cpu size={14} strokeWidth={1.6} />} label={tr('التفريغ الصوتي')}>
                  {describeWhisper(health ?? info) ?? '—'}
                </InfoTile>
                <InfoTile icon={<Inbox size={14} strokeWidth={1.6} />} label={tr('مجلد الملفات')}>
                  <button
                    type="button"
                    className="hover:text-accent truncate text-start"
                    dir="ltr"
                    title={info.uploadDir}
                    disabled={!ft}
                    onClick={() => void ft?.files.openPath(info.uploadDir)}
                  >
                    {info.uploadDir.split(/[\\/]/).slice(-2).join('\\')}
                  </button>
                </InfoTile>
              </div>

              <div className="mt-3">
                <FirewallHelp port={info.port} />
              </div>
              </details>

              <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-faint text-[11.5px]">{tr('الرمز ثابت حتى يبقى التلفون مربوط — لا تشاركه ويا أحد')}</span>
                <button type="button" className="ft-btn h-8! shrink-0 text-[12px]!" disabled={!ft} onClick={() => void newCode()}>
                  <RefreshCw size={13} />
                  {tr('رمز جديد')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
 * الخادم مغلق
 * ============================================================ */

function ServerOffline({
  status,
  launch,
  error,
}: {
  status: string;
  launch: { state: 'idle' | 'launching' | 'failed'; error?: string };
  error: string | null;
}) {
  const launching = launch.state === 'launching';
  const connecting = status === 'connecting' || status === 'online';

  return (
    <div className="ft-inset flex flex-col items-center gap-3 px-6 py-8 text-center">
      {launching || connecting ? (
        <Loader2 size={28} strokeWidth={1.5} className="text-accent animate-spin" />
      ) : (
        <WifiOff size={28} strokeWidth={1.5} className="text-muted" />
      )}
      <div className="flex flex-col gap-1">
        <span className="text-[14.5px] font-semibold">
          {launching ? tr('جاري تشغيل الخادم المحلي…') : connecting ? tr('جاري الاتصال بالخادم…') : tr('الخادم المحلي companion_hub مغلق')}
        </span>
        <span className="text-muted max-w-md text-[12.5px] leading-relaxed">
          {tr('الخادم يربط الهاتف بالبرنامج ويفرّغ الصوت على كرت الشاشة. يعمل على هذه الحاسبة فقط ولا يحتاج إنترنت.')}
        </span>
      </div>

      {(launch.state === 'failed' && launch.error) || error ? (
        <p className="text-warn max-w-lg text-[12.5px] leading-relaxed">{error ?? launch.error}</p>
      ) : null}

      <div className="flex items-center gap-2">
        {ft && (
          <button type="button" className="ft-btn ft-btn-primary" disabled={launching} onClick={() => void launchCompanionServer()}>
            {launching ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} strokeWidth={1.8} />}
            {tr('تشغيل الخادم')}
          </button>
        )}
        <button type="button" className="ft-btn" disabled={launching} onClick={() => companionSocket.reconnectNow()}>
          <RefreshCw size={14} strokeWidth={1.7} />
          {tr('إعادة المحاولة')}
        </button>
      </div>

      <p className="text-faint text-[11.5px] leading-relaxed">
        {tr('أول مرة: شغّل')} <span className="ft-mono">FrameTimer.cmd</span> {tr('من مجلد المشروع — يثبّت الخادم ومكتبات كرت الشاشة ويشغّل كل شيء تلقائياً. سجل الأخطاء في')}{' '}
        <span className="ft-mono" dir="ltr">
          %APPDATA%\FrameTimer\logs\companion_hub.log
        </span>
      </p>
    </div>
  );
}

/* ============================================================
 * عناصر مساعدة
 * ============================================================ */

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="bg-accent-soft text-accent grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold">{n}</span>
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}

function InfoTile({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="ft-inset flex min-w-0 flex-col gap-0.5 px-3 py-2">
      <span className="text-faint flex items-center gap-1.5 text-[11px]">
        {icon}
        {label}
      </span>
      <span className="line-clamp-2 break-words leading-snug">{children}</span>
    </div>
  );
}

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* الحافظة غير متاحة */
    }
  };
  return (
    <div className="ft-inset flex items-center gap-2 py-1 ps-3 pe-1">
      <span className="ft-mono text-muted min-w-0 flex-1 truncate text-[12px]" dir="ltr" title={value}>
        {value}
      </span>
      <button type="button" className="ft-btn ft-btn-ghost h-7! px-2! text-[12px]!" onClick={() => void copy()}>
        {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
        {copied ? tr('نُسخ') : tr('نسخ')}
      </button>
    </div>
  );
}

function FirewallHelp({ port }: { port: number }) {
  const [open, setOpen] = useState(false);
  const cmd = firewallCmd(port);
  return (
    <div className="ft-inset text-[12.5px]">
      <button type="button" className="hover:bg-hover flex w-full items-center justify-between px-3 py-2" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>{tr('الهاتف لا يفتح الرابط؟')}</span>
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="text-muted flex flex-col gap-2 border-t border-line px-3 py-2.5 leading-relaxed">
          <span>{tr('1. تأكد أن الهاتف ليس على بيانات الجوال، وأن الشبكة ليست «شبكة ضيوف» تعزل الأجهزة.')}</span>
          <span>{tr('2. اجعل شبكة الواي فاي في Windows «خاصة» (الإعدادات ← الشبكة ← خصائص ← Private).')}</span>
          <span>
            {tr('3. اسمح بالمنفذ')} {port} {tr('في جدار حماية Windows: شغّل')} <span className="ft-mono">FrameTimer.cmd</span> {tr('من مجلد المشروع ووافق على نافذة الصلاحيات — أو في PowerShell كمسؤول:')}
          </span>
          <CopyField value={cmd} />
        </div>
      )}
    </div>
  );
}

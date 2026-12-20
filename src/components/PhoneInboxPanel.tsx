/**
 * PhoneInboxPanel — صندوق وارد الهاتف للمشروع النشط.
 * صور الأوراق والملفات القادمة من الهاتف (تصل فوراً عبر WebSocket)، ولكل عنصر:
 *   • تثبيت كمرجع عائم (للصور) — نافذة فوق After Effects / Premiere أثناء العمل.
 *   • فتح في المجلد — لسحب الملف مباشرة لداخل برنامج المونتاج.
 *   • حذف — من الصندوق ومن قرص الحاسبة (الهاتف يحتفظ بنسخته الأصلية).
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  FileAudio,
  FileText,
  FileVideo,
  FolderOpen,
  ImageIcon,
  Pin,
  QrCode,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { InboxFile, InboxFileType } from '@/types/app';
import { ft } from '@/lib/bridge';
import { formatBytes, formatRelative } from '@/lib/format';
import { deleteInboxFile, resolveInboxUrl, useCompanionStore } from '@/services/companionClient';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { tr } from '@/lib/i18n';

type Filter = 'all' | InboxFileType;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: tr('الكل') },
  { id: 'image', label: tr('صور') },
  { id: 'video', label: tr('فيديو') },
  { id: 'audio', label: tr('صوت') },
  { id: 'file', label: tr('ملفات') },
];

/** الصيغ التي تفتحها نافذة المرجع العائم (overlayWindow.ts) */
const PINNABLE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;

const TYPE_ICON: Record<InboxFileType, typeof ImageIcon> = {
  image: ImageIcon,
  video: FileVideo,
  audio: FileAudio,
  file: FileText,
};

export function PhoneInboxPanel() {
  const project = useProjectStore(selectActiveProject);
  const status = useCompanionStore((s) => s.status);
  const phoneOnline = useCompanionStore((s) => s.phoneOnline);
  const go = useAppStore((s) => s.go);
  const [filter, setFilter] = useState<Filter>('all');

  const files = useMemo(() => project?.inboxFiles ?? [], [project?.inboxFiles]);
  const shown = filter === 'all' ? files : files.filter((f) => f.type === filter);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: files.length, image: 0, video: 0, audio: 0, file: 0 };
    for (const f of files) c[f.type]++;
    return c;
  }, [files]);

  return (
    <div className="flex flex-col gap-3">
      {/* الرأس */}
      <div className="flex items-center gap-2">
        <span className="ft-section-title">{tr('صندوق وارد الهاتف')}</span>
        <ConnectionChip status={status} phoneOnline={phoneOnline} />
        <div className="flex-1" />
        <button type="button" className="ft-btn h-8! text-[12.5px]!" onClick={() => go('transfer')}>
          <QrCode size={14} strokeWidth={1.7} className="text-accent" />
          {tr('ربط الهاتف')}
        </button>
      </div>

      {!project ? (
        <EmptyState
          title={tr('لا يوجد مشروع نشط')}
          text={tr('افتح مشروعاً أو اختره أعلاه — صور الهاتف وملفاته تذهب للمشروع النشط. إذا وصلت ملفات بدون مشروع يُنشأ «وارد الهاتف» تلقائياً.')}
          onConnect={() => go('transfer')}
        />
      ) : files.length === 0 ? (
        <EmptyState
          title={tr('لا توجد ملفات في «{0}» بعد', project.name)}
          text={tr('امسح رمز QR بكاميرا الهاتف، ثم صوّر ورقة تخطيط الموشن أو انقل فيديوهات وصور — تظهر هنا خلال أقل من ثانية.')}
          onConnect={() => go('transfer')}
        />
      ) : (
        <>
          {counts.all > 3 && (
            <div className="ft-segmented self-start" role="tablist" aria-label={tr('تصفية الملفات')}>
              {FILTERS.filter((f) => f.id === 'all' || counts[f.id] > 0).map((f) => (
                <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} data-active={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label}
                  <span className="text-faint ft-mono text-[11px]">{counts[f.id]}</span>
                </button>
              ))}
            </div>
          )}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2.5">
            {shown.map((file) => (
              <InboxCard key={file.id} file={file} serverOnline={status === 'online'} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/* ============================================================
 * بطاقة ملف
 * ============================================================ */

function InboxCard({ file, serverOnline }: { file: InboxFile; serverOnline: boolean }) {
  const notify = useAppStore((s) => s.notify);
  const removeInboxFile = useProjectStore((s) => s.removeInboxFile);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = setTimeout(() => setConfirmDelete(false), 3500);
    return () => clearTimeout(t);
  }, [confirmDelete]);

  const Icon = TYPE_ICON[file.type];
  const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toUpperCase();
  const pinnable = file.type === 'image' && PINNABLE.test(file.name);
  // بدون الامتداد: «المشهد 3.jpg» ينقلب اتجاهه داخل نص عربي — الامتداد يظهر في سطر التفاصيل
  const title = file.note || file.name.replace(/\.[a-z0-9]+$/i, '');

  const pin = async () => {
    if (!ft) {
      window.open(resolveInboxUrl(file), '_blank', 'noopener');
      return;
    }
    const res = await ft.reference.open(file.localPath || resolveInboxUrl(file), title);
    if (!res.ok) notify(res.error ?? tr('تعذر فتح المرجع العائم'), 'warn');
  };

  const showInFolder = async () => {
    if (!ft || !file.localPath) return;
    const res = await ft.files.showInFolder(file.localPath);
    if (!res.ok) notify(tr('الملف غير موجود على القرص — ربما حُذف أو نُقل'), 'warn');
  };

  const openFile = async () => {
    if (!ft || !file.localPath) return;
    const res = await ft.files.openPath(file.localPath);
    if (!res.ok) notify(tr('تعذر فتح الملف'), 'warn');
  };

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    if (!serverOnline) return notify(tr('شغّل الخادم المحلي أولاً لحذف الملف من الحاسبة'), 'warn');
    setBusy(true);
    try {
      await deleteInboxFile(file);
      removeInboxFile(file.id);
      notify(tr('حُذف «{0}»', title), 'info');
    } catch (err) {
      notify(tr('تعذر الحذف: {0}', err instanceof Error ? err.message : String(err)), 'warn');
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <li className="ft-inset group flex min-w-0 flex-col overflow-hidden">
      {/* المعاينة */}
      <button
        type="button"
        className="relative grid aspect-video place-items-center overflow-hidden bg-well"
        onClick={() => void (pinnable ? pin() : openFile())}
        title={pinnable ? tr('تثبيت كمرجع عائم فوق برنامج المونتاج') : tr('فتح الملف')}
      >
        {file.type === 'image' && !thumbFailed ? (
          <img
            src={resolveInboxUrl(file)}
            alt={title}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            onError={() => setThumbFailed(true)}
          />
        ) : (
          <span className="text-faint flex flex-col items-center gap-1">
            <Icon size={26} strokeWidth={1.4} />
            {ext && <span className="ft-mono text-[10.5px]">{ext}</span>}
          </span>
        )}
        <span className="absolute top-1.5 inline-flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[10.5px] text-white/85 start-1.5">
          {file.source === 'phone_camera' ? <Camera size={11} /> : <Upload size={11} />}
          {file.source === 'phone_camera' ? tr('كاميرا') : tr('ملف')}
        </span>
      </button>

      {/* المعلومات */}
      <div className="flex min-w-0 flex-col gap-0.5 px-2.5 pt-2">
        <span className="truncate text-[12.5px]" title={file.name}>
          {title}
        </span>
        <span className="text-faint truncate text-[11px]">
          {ext ? `${ext} · ` : ''}
          {file.sizeBytes ? `${formatBytes(file.sizeBytes)} · ` : ''}
          {formatRelative(file.createdAt)}
          {file.note && file.note !== title ? ` · ${file.note}` : ''}
        </span>
      </div>

      {/* الأزرار */}
      <div className="mt-auto grid grid-cols-3 gap-1 p-1.5 pt-2">
        <ActionButton
          label={tr('تثبيت كمرجع')}
          disabled={!pinnable}
          hint={pinnable ? tr('نافذة عائمة فوق برنامج المونتاج') : tr('التثبيت للصور فقط')}
          onClick={() => void pin()}
        >
          <Pin size={13} strokeWidth={1.7} />
        </ActionButton>
        <ActionButton
          label={tr('في المجلد')}
          disabled={!ft || !file.localPath}
          hint={ft ? tr('افتح المجلد واسحب الملف لبرنامج المونتاج') : tr('متاح في تطبيق سطح المكتب')}
          onClick={() => void showInFolder()}
        >
          <FolderOpen size={13} strokeWidth={1.7} />
        </ActionButton>
        <ActionButton
          label={confirmDelete ? tr('تأكيد؟') : tr('حذف')}
          danger
          active={confirmDelete}
          disabled={busy}
          hint={confirmDelete ? tr('اضغط مرة ثانية للحذف من الحاسبة') : tr('حذف من الحاسبة (يبقى على الهاتف)')}
          onClick={() => void remove()}
        >
          <Trash2 size={13} strokeWidth={1.7} />
        </ActionButton>
      </div>
    </li>
  );
}

function ActionButton({
  label,
  hint,
  disabled,
  danger,
  active,
  onClick,
  children,
}: {
  label: string;
  hint: string;
  disabled?: boolean;
  danger?: boolean;
  active?: boolean;
  onClick(): void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={hint}
      aria-label={`${label} — ${hint}`}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 items-center justify-center gap-1 rounded-md text-[11.5px] transition-colors disabled:opacity-35 ${
        active ? 'bg-danger/20 text-danger' : danger ? 'text-muted hover:bg-danger/10 hover:text-danger' : 'text-muted hover:bg-hover hover:text-fg'
      }`}
    >
      {children}
      <span className="truncate">{label}</span>
    </button>
  );
}

/* ============================================================
 * الحالات الفارغة والاتصال
 * ============================================================ */

function ConnectionChip({ status, phoneOnline }: { status: string; phoneOnline: boolean }) {
  const online = status === 'online';
  const text = online ? (phoneOnline ? tr('الهاتف متصل') : tr('الخادم يعمل')) : status === 'connecting' ? tr('جاري الاتصال…') : tr('الخادم مغلق');
  return (
    <span className={`ft-chip text-[11px]! ${online && phoneOnline ? 'text-ok!' : ''}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${online ? (phoneOnline ? 'bg-ok' : 'bg-accent') : status === 'connecting' ? 'bg-warn' : 'bg-line-strong'}`} />
      {text}
    </span>
  );
}

function EmptyState({ title, text, onConnect }: { title: string; text: string; onConnect(): void }) {
  return (
    <div className="ft-inset flex flex-col items-center gap-2.5 px-6 py-7 text-center">
      <Smartphone size={26} strokeWidth={1.4} className="text-muted" />
      <span className="text-[13.5px] font-medium">{title}</span>
      <span className="text-muted max-w-md text-[12.5px] leading-relaxed">{text}</span>
      <div className="mt-1 grid w-full max-w-sm grid-cols-2 gap-2">
        <button type="button" className="ft-btn h-14! flex-col gap-1!" onClick={onConnect}>
          <Camera size={17} strokeWidth={1.5} className="text-muted" />
          <span className="text-[12px]">{tr('تصوير ورقة بالهاتف')}</span>
        </button>
        <button type="button" className="ft-btn h-14! flex-col gap-1!" onClick={onConnect}>
          <Upload size={17} strokeWidth={1.5} className="text-muted" />
          <span className="text-[12px]">{tr('نقل ملفات من الهاتف')}</span>
        </button>
      </div>
    </div>
  );
}

/**
 * ActiveEditorBadge — شارة هادئة في الشريط العلوي:
 * البرنامج (Ae / Pr / Dv / Cc) + اسم المشروع + نقطة حالة المراقبة.
 * الضغط يفتح لوحة صغيرة بالتفاصيل وتشغيل/إيقاف المراقبة وخيار الإظهار التلقائي للنافذة المصغرة.
 */
import { useEffect, useRef, useState } from 'react';
import { FolderPlus, Radar } from 'lucide-react';
import type { EditorAppType } from '@/types/app';
import { EDITOR_APPS } from '@/data/editorApps';
import { ft } from '@/lib/bridge';
import { formatRelative } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import { selectEditorIsForeground, useEditorStore } from '@/store/useEditorStore';
import { findProjectByName, useProjectStore } from '@/store/useProjectStore';
import { tr } from '@/lib/i18n';

export function AppMark({ app, size = 'sm' }: { app: EditorAppType; size?: 'sm' | 'md' }) {
  const meta = EDITOR_APPS[app];
  return (
    <span
      className={`ft-mono grid shrink-0 place-items-center rounded-[3px] font-medium ${
        size === 'md' ? 'h-7 w-7 text-[12px]' : 'h-4 min-w-6 px-1 text-[10px]'
      }`}
      style={{ color: meta.color, border: `1px solid ${meta.color}`, background: 'rgba(0,0,0,0.25)' }}
      dir="ltr"
      aria-hidden="true"
    >
      {meta.short}
    </span>
  );
}

type MonitorState = 'on' | 'off' | 'error' | 'unsupported';

function useMonitorState(): MonitorState {
  const status = useEditorStore((s) => s.status);
  if (!ft || (status && !status.supported)) return 'unsupported';
  if (!status) return 'off';
  if (status.running && !status.error) return 'on';
  return status.error ? 'error' : 'off';
}

const MONITOR_LABEL: Record<MonitorState, string> = {
  on: tr('المراقبة تعمل'),
  off: tr('المراقبة متوقفة'),
  error: tr('خطأ في المراقبة'),
  unsupported: tr('المراقبة غير متاحة'),
};

const MONITOR_COLOR: Record<MonitorState, string> = {
  on: 'var(--ft-success)',
  off: 'var(--ft-text-faint)',
  error: 'var(--ft-warning)',
  unsupported: 'var(--ft-text-faint)',
};

export function ActiveEditorBadge() {
  const lastEditor = useEditorStore((s) => s.lastEditor);
  const isForeground = useEditorStore(selectEditorIsForeground);
  const status = useEditorStore((s) => s.status);
  const autoShow = useEditorStore((s) => s.autoShowOverlay);
  const setAutoShow = useEditorStore((s) => s.setAutoShowOverlay);
  const projects = useProjectStore((s) => s.projects);
  const createProject = useProjectStore((s) => s.createProject);
  const setActiveProject = useProjectStore((s) => s.setActiveProject);
  const notify = useAppStore((s) => s.notify);
  const monitor = useMonitorState();

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // إغلاق عند النقر خارج اللوحة أو Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const app: EditorAppType = lastEditor?.app ?? 'unknown';
  const meta = EDITOR_APPS[app];
  const projectName = lastEditor?.projectName;
  const matched = projectName ? findProjectByName(projects, projectName, app) : undefined;

  const toggleMonitoring = async () => {
    if (!ft) return;
    const res = monitor === 'on' ? await ft.editorDetector.stop() : await ft.editorDetector.start();
    if (!res.ok) notify(res.error ?? tr('تعذر تغيير حالة المراقبة'), 'warn');
  };

  const adoptProject = () => {
    if (!projectName) return;
    if (matched) setActiveProject(matched.id);
    else createProject(projectName, app);
    notify(tr('المشروع النشط: {0}', projectName), 'ok');
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="ft-no-drag relative">
      <button
        type="button"
        className="ft-chip hover:bg-hover max-w-72 transition-colors"
        title={`${lastEditor ? meta.name : tr('لا يوجد برنامج مونتاج')} — ${MONITOR_LABEL[monitor]}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <AppMark app={app} />
        <span className={`truncate ${isForeground ? 'text-fg' : ''}`}>
          {lastEditor ? (projectName ?? meta.name) : tr('لا يوجد برنامج مونتاج نشط')}
        </span>
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: MONITOR_COLOR[monitor] }}
          aria-label={MONITOR_LABEL[monitor]}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={tr('برنامج المونتاج النشط')}
          className="ft-glass absolute top-[calc(100%+8px)] start-0 z-50 flex w-80 flex-col gap-3 p-3.5"
          style={{ background: 'var(--ft-bg-elevated)' }}
        >
          <div className="flex items-center gap-2.5">
            <AppMark app={app} size="md" />
            <div className="flex min-w-0 flex-col">
              <span className="text-[13px] font-medium">{lastEditor ? meta.name : tr('لم يُكتشف برنامج بعد')}</span>
              <span className="text-faint truncate text-[11.5px]">
                {lastEditor
                  ? `${isForeground ? tr('نشط الآن') : tr('آخر ظهور {0}', formatRelative(lastEditor.timestamp))} · ${lastEditor.processName}`
                  : tr('افتح After Effects أو Premiere أو DaVinci أو CapCut')}
              </span>
            </div>
          </div>

          {projectName && (
            <div className="ft-inset flex items-center gap-2 px-2.5 py-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="ft-section-title">{tr('المشروع من عنوان النافذة')}</span>
                <span className="truncate text-[13px]">{projectName}</span>
              </div>
              <button type="button" className="ft-btn h-7! px-2! text-[12px]!" onClick={adoptProject}>
                <FolderPlus size={13} strokeWidth={1.6} />
                {matched ? tr('تفعيل') : tr('إضافة')}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-muted flex items-center gap-1.5 text-[12px]">
              <Radar size={13} strokeWidth={1.6} style={{ color: MONITOR_COLOR[monitor] }} />
              {MONITOR_LABEL[monitor]}
              {monitor === 'on' && status && (
                <span className="text-faint">{tr('· كل')} {(status.intervalMs / 1000).toFixed(1)} {tr('ث')}</span>
              )}
            </span>
            {monitor !== 'unsupported' && (
              <button type="button" className="ft-btn h-7! px-2.5! text-[12px]!" onClick={toggleMonitoring}>
                {monitor === 'on' ? tr('إيقاف') : tr('تشغيل')}
              </button>
            )}
          </div>
          {status?.error && <p className="text-warn text-[11.5px] leading-snug">{status.error}</p>}

          <label className="text-muted flex cursor-default items-center gap-2 text-[12px]">
            <input
              type="checkbox"
              className="accent-[var(--ft-accent)]"
              checked={autoShow}
              onChange={(e) => setAutoShow(e.target.checked)}
            />
            {tr('إظهار النافذة المصغرة تلقائياً عند فتح برنامج مونتاج')}
          </label>
        </div>
      )}
    </div>
  );
}

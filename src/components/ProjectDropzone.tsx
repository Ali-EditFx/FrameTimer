/**
 * ProjectDropzone — سحب وإفلات ملفات المشاريع (.aep, .prproj, .drp, draft_content.json)
 * + قائمة المشاريع الأخيرة + عرض الـ Sequences كاقتراحات فورية للمهام.
 */
import { useState, type DragEvent } from 'react';
import { AlertTriangle, Check, FileUp, FolderOpen, Layers, Loader2, Plus, Trash2 } from 'lucide-react';
import type { EditorProject } from '@/types/app';
import { AppMark } from '@/components/ActiveEditorBadge';
import { EDITOR_APPS } from '@/data/editorApps';
import { ft } from '@/lib/bridge';
import { formatBytes, formatDateTime, formatDuration, formatRelative } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { tr } from '@/lib/i18n';

const ACCEPTED_EXT = ['.aep', '.aepx', '.prproj', '.drp', '.json'];

function hasAcceptedExt(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED_EXT.some((ext) => lower.endsWith(ext));
}

interface ProjectDropzoneProps {
  /** إضافة Sequence كمهمة (يُربط بمتجر المهام في الخطوة 4) */
  onSuggestTask?: (title: string, project: EditorProject) => void;
}

export function ProjectDropzone({ onSuggestTask }: ProjectDropzoneProps) {
  const projects = useProjectStore((s) => s.projects);
  const active = useProjectStore(selectActiveProject);
  const upsertFromParsed = useProjectStore((s) => s.upsertFromParsed);
  const setActiveProject = useProjectStore((s) => s.setActiveProject);
  const removeProject = useProjectStore((s) => s.removeProject);
  const notify = useAppStore((s) => s.notify);

  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [added, setAdded] = useState<Set<string>>(new Set());

  /* ---------- قراءة الملفات ---------- */

  const parsePaths = async (paths: string[]) => {
    if (!ft || paths.length === 0) return;
    setBusy(true);
    setWarnings([]);
    const collected: string[] = [];
    let lastName = '';
    for (const filePath of paths) {
      const res = await ft.files.parseProject(filePath);
      if (!res.ok || !res.data) {
        collected.push(`${filePath.split(/[\\/]/).pop()}: ${res.error ?? tr('تعذر القراءة')}`);
        continue;
      }
      if (res.data.kind === 'unknown') {
        collected.push(`${res.data.projectName}: ${res.data.warnings?.[0] ?? tr('نوع غير مدعوم')}`);
        continue;
      }
      upsertFromParsed(res.data);
      lastName = res.data.projectName;
      res.data.warnings?.forEach((w) => collected.push(`${res.data?.projectName}: ${w}`));
    }
    setBusy(false);
    setWarnings(collected);
    setAdded(new Set());
    if (lastName) notify(tr('تمت قراءة المشروع: {0}', lastName), 'ok');
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!ft) return notify(tr('السحب والإفلات متاح داخل تطبيق سطح المكتب فقط'), 'warn');

    const files = Array.from(e.dataTransfer.files);
    const accepted = files.filter((f) => hasAcceptedExt(f.name));
    if (accepted.length < files.length) notify(tr('تم تجاهل ملفات غير مدعومة'), 'warn');
    const paths = accepted.map((f) => ft?.files.getPathForFile(f) ?? '').filter(Boolean);
    void parsePaths(paths);
  };

  const pickFiles = async () => {
    if (!ft) return notify(tr('اختيار الملفات متاح داخل تطبيق سطح المكتب فقط'), 'warn');
    void parsePaths(await ft.files.openProjectDialog());
  };

  const suggest = (title: string) => {
    if (!active) return;
    if (onSuggestTask) onSuggestTask(title, active);
    else notify(tr('ستُضاف كمهمة عند بناء لوحة المهام (الخطوة 4)'));
    setAdded((s) => new Set(s).add(title));
  };

  const recent = projects
    .filter((p) => p.id !== active?.id)
    .sort((a, b) => (b.lastOpenedAt ?? b.updatedAt) - (a.lastOpenedAt ?? a.updatedAt))
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-4">
      {/* منطقة الإفلات */}
      <div
        role="button"
        tabIndex={0}
        aria-label={tr('اسحب ملف مشروع هنا أو اضغط للاختيار')}
        onClick={pickFiles}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pickFiles()}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
        }}
        onDrop={onDrop}
        className={`flex cursor-default flex-col items-center gap-2 rounded-md border border-dashed px-4 py-6 text-center transition-colors ${
          dragging ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-hover'
        }`}
      >
        {busy ? (
          <Loader2 size={22} strokeWidth={1.5} className="text-accent animate-spin" />
        ) : (
          <FileUp size={22} strokeWidth={1.5} className={dragging ? 'text-accent' : 'text-muted'} />
        )}
        <span className="text-[13px]">{busy ? tr('جاري قراءة المشروع…') : tr('اسحب ملف المشروع هنا أو اضغط للاختيار')}</span>
        <span className="text-faint ft-mono text-[11px]" dir="ltr">
          .aep · .prproj · .drp · draft_content.json
        </span>
      </div>

      {warnings.length > 0 && (
        <ul className="ft-inset flex flex-col gap-1 px-3 py-2 text-[12px]">
          {warnings.map((w, i) => (
            <li key={i} className="text-warn flex items-start gap-1.5">
              <AlertTriangle size={12} strokeWidth={1.8} className="mt-1 shrink-0" />
              <span className="min-w-0 break-words">{w}</span>
            </li>
          ))}
        </ul>
      )}

      {/* المشروع النشط */}
      {active && (
        <div className="ft-inset flex flex-col gap-3 p-3">
          <div className="flex items-start gap-2.5">
            <AppMark app={active.editorApp} size="md" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[14px] font-medium">{active.name}</span>
              <span className="text-faint text-[11.5px]">
                {EDITOR_APPS[active.editorApp].name}
                {active.fileInfo && tr(' · {0} · عُدّل {1}', formatBytes(active.fileInfo.sizeBytes), formatDateTime(active.fileInfo.modifiedAt))}
              </span>
              {active.fileInfo?.trackCount !== undefined && (
                <span className="text-faint text-[11.5px]">
                  {active.fileInfo.trackCount} {tr('مسارات')}
                  {active.fileInfo.durationSeconds !== undefined && tr(' · المدة {0}', formatDuration(active.fileInfo.durationSeconds))}
                </span>
              )}
            </div>
            {active.filePath && (
              <button
                type="button"
                className="ft-btn ft-btn-ghost ft-icon-btn text-muted"
                title={tr('فتح في المجلد')}
                aria-label={tr('فتح في المجلد')}
                onClick={() => active.filePath && void ft?.files.showInFolder(active.filePath)}
              >
                <FolderOpen size={15} strokeWidth={1.6} />
              </button>
            )}
          </div>

          {active.sequences && active.sequences.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="ft-section-title flex items-center gap-1.5">
                <Layers size={12} strokeWidth={1.8} />
                {tr('الـ Sequences — اضغط لإضافتها كمهمة')}
              </span>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {active.sequences.map((seq) => {
                  const done = added.has(seq);
                  return (
                    <button
                      key={seq}
                      type="button"
                      disabled={done}
                      onClick={() => suggest(seq)}
                      className={`ft-chip transition-colors ${done ? 'text-ok!' : 'hover:bg-hover hover:text-fg'}`}
                      title={done ? tr('أضيفت') : tr('إضافة «{0}» كمهمة', seq)}
                    >
                      {done ? <Check size={11} strokeWidth={2} /> : <Plus size={11} strokeWidth={2} />}
                      <span className="max-w-48 truncate" dir="auto">
                        {seq}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* المشاريع الأخيرة */}
      {recent.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="ft-section-title">{tr('المشاريع الأخيرة')}</span>
          <ul className="flex flex-col">
            {recent.map((p) => (
              <li key={p.id} className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-start"
                  onClick={() => setActiveProject(p.id)}
                  title={p.filePath ?? p.name}
                >
                  <AppMark app={p.editorApp} />
                  <span className="truncate text-[13px]">{p.name}</span>
                  <span className="text-faint ms-auto shrink-0 text-[11px]">
                    {p.lastOpenedAt ? formatRelative(p.lastOpenedAt) : ''}
                  </span>
                </button>
                <button
                  type="button"
                  className="text-faint hover:text-danger opacity-0 transition-opacity group-hover:opacity-100"
                  title={tr('إزالة من القائمة')}
                  aria-label={tr('إزالة {0} من القائمة', p.name)}
                  onClick={() => removeProject(p.id)}
                >
                  <Trash2 size={13} strokeWidth={1.6} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

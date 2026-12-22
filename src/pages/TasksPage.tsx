/**
 * المهام: قائمة واحدة مرتبة، لكل مهمة عدد جلسات (عدّات) ووقت انتهاء متوقع.
 * القوالب، المشاريع، الصوت، وكل حذف يتراجع عنه.
 */
import { lazy, Suspense, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, Check, ChevronDown, Copy, FolderOpen, FolderPlus, ImagePlus, Info, LayoutTemplate, Mic, PackageCheck, Pencil, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { Card, Empty, imageUrl, Modal, PageHeader, Pills, Stepper } from '@/components/ui';
import { Ico, IconPicker } from '@/components/Icons';
import { SpaceBadge } from '@/components/Spaces';
import { isList, listOf, spaceName } from '@/lib/spaces';
import { pickImage, saveImage } from '@/lib/pickImage';
import { kindOf, shownSpaces, spaceIdOf, useSpaceStore, type Space } from '@/store/useSpaceStore';
import { StageBadge, StageSelect } from '@/components/StageBadge';
import { taskColor } from '@/components/DayTimeline';
import { DictateButton, joinText } from '@/components/DictateButton';
import { ProjectDropzone } from '@/components/ProjectDropzone';
import { DeadlineLine, DeadlinePicker } from '@/components/Deadline';
import { useForecast } from '@/hooks/useForecast';
import { guessStage } from '@/lib/taskTextParser';
import { clockTime, duration, locale, nSessions, nTasks, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, selectSpace, useProjectStore } from '@/store/useProjectStore';
import { sortTasks, useTaskStore } from '@/store/useTaskStore';
import { applyTemplate, newTemplateId, useTemplateStore } from '@/store/useTemplateStore';
import { useTimerStore } from '@/store/useTimerStore';
import type { EditingStage, EditorProject, EditorTask, SpaceKind, TaskTemplate, TemplateStep } from '@/types/app';

const ProjectSheet = lazy(() => import('@/components/ProjectSheet').then((m) => ({ default: m.ProjectSheet })));
/** المساحات المعروضة الآن (واحدة أو ما يجمعه «الكل») */
const useShown = (): Space[] => {
  const { spaces, current } = useSpaceStore();
  return useMemo(() => shownSpaces({ spaces, current }), [spaces, current]);
};
const inSpace = (s: Space) => (p: EditorProject) => !p.archived && spaceIdOf(p) === s.id;

/* ------------------------------------------------------------ المشروع */

function ProjectBar({ onInfo }: { onInfo(id: string): void }) {
  const shown = useShown();
  const projects = useProjectStore((s) => s.projects);
  const active = useProjectStore(selectActiveProject);
  const { setActiveProject, createProject, renameProject, removeProject, restoreProject } = useProjectStore.getState();
  const notify = useAppStore((s) => s.notify);
  const [editing, setEditing] = useState<'new' | 'rename' | null>(null);
  const [name, setName] = useState('');
  const [into, setInto] = useState('');
  // المشروع الجديد يذهب إلى مساحة المفتوح، إلا إذا اخترت غيرها
  const target = shown.find((s) => s.id === into) ?? shown.find((s) => active && s.id === spaceIdOf(active)) ?? shown[0];

  const submit = () => {
    const n = name.trim();
    if (!n) return;
    if (editing === 'rename' && active) renameProject(active.id, n);
    else createProject(n, 'unknown', kindOf(target), target?.id);
    setEditing(null);
  };

  const remove = () => {
    if (!active) return;
    const project = active;
    const tasks = useTaskStore.getState().tasks.filter((t) => t.projectId === project.id);
    useTaskStore.getState().removeProjectTasks(project.id);
    removeProject(project.id);
    notify(tr('انحذف «{0}»', project.name), 'info', () => {
      restoreProject(project);
      useTaskStore.getState().restoreTasks(tasks);
    });
  };

  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <input
          autoFocus
          className="ft-input w-64!"
          value={name}
          placeholder={tr('اسم المشروع أو القائمة')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => (e.key === 'Enter' ? submit() : e.key === 'Escape' && setEditing(null))}
        />
        <button type="button" className="ft-btn ft-btn-primary" onClick={submit} disabled={!name.trim()}>
          <Check size={15} />
          {tr('حفظ')}
        </button>
        {editing === 'new' && shown.length > 1 && (
          <select className="ft-input w-auto!" value={target?.id} aria-label={tr('المساحة')} onChange={(e) => setInto(e.target.value)}>
            {shown.map((s) => <option key={s.id} value={s.id}>{spaceName(s)}</option>)}
          </select>
        )}
        <button type="button" className="ft-btn ft-btn-ghost" onClick={() => setEditing(null)}>
          {tr('إلغاء')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className="ft-input w-56!" value={active?.id ?? ''} aria-label={tr('المشروع')} onChange={(e) => setActiveProject(e.target.value || null)}>
        {!active && <option value="">{tr('— اختر —')}</option>}
        {shown.map((s) => {
          const options = projects.filter(inSpace(s)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>);
          return shown.length > 1 ? options.length > 0 && <optgroup key={s.id} label={spaceName(s)}>{options}</optgroup> : options;
        })}
      </select>
      <button type="button" className="ft-btn ft-icon-btn" title={tr('جديد')} aria-label={tr('جديد')} onClick={() => (setName(''), setEditing('new'))}>
        <FolderPlus size={16} />
      </button>
      {active && (
        <>
          <button type="button" className="ft-btn ft-icon-btn" title={tr('تغيير الاسم')} aria-label={tr('تغيير الاسم')} onClick={() => (setName(active.name), setEditing('rename'))}>
            <Pencil size={15} />
          </button>
          <button type="button" className="ft-btn ft-icon-btn hover:text-danger" title={tr('حذف')} aria-label={tr('حذف')} onClick={remove}>
            <Trash2 size={15} />
          </button>
          {!isList(active) && (
            <button type="button" className="ft-btn" onClick={() => onInfo(active.id)}>
              <Info size={15} className="text-accent" />
              {tr('التفاصيل والتعديلات')}
            </button>
          )}
        </>
      )}
      <DeadlinePicker />
    </div>
  );
}

/* ------------------------------------------------------------ إضافة مهمة */

function AddTask({ projectId, space }: { projectId: string; space: SpaceKind }) {
  const [title, setTitle] = useState('');
  const [sessions, setSessions] = useState(1);
  const addTask = useTaskStore((s) => s.addTask);
  const add = () => {
    const t = title.trim();
    if (!t) return;
    addTask({ projectId, title: t, stage: space === 'life' ? 'general' : guessStage(t, 'final_cut'), estimatedSessions: sessions, source: 'manual' });
    setTitle('');
    setSessions(1);
  };
  return (
    <div className="flex items-center gap-2">
      <input
        className="ft-input h-11! flex-1 text-[14.5px]!"
        value={title}
        placeholder={tr('شنو المهمة؟')}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && add()}
        aria-label={tr('مهمة جديدة')}
      />
      <DictateButton className="h-11! w-11!" onText={(t) => setTitle((old) => joinText(old, t))} />
      <Stepper value={sessions} onChange={setSessions} label={tr('عدد الجلسات')} />
      <button type="button" className="ft-btn ft-btn-primary h-11!" onClick={add} disabled={!title.trim()}>
        <Plus size={16} />
        {tr('إضافة')}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------ سطر المهمة */

function SessionDots({ done, total }: { done: number; total: number }) {
  const shown = Math.min(total, 12);
  return (
    <span className="flex items-center gap-1" aria-label={tr('{0} من {1}', done, nSessions(total))}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="h-2 w-2 rounded-full border" style={{ background: i < done ? 'var(--ft-accent)' : 'transparent', borderColor: i < done ? 'var(--ft-accent)' : 'var(--ft-border-strong)' }} />
      ))}
      {total > shown && <span className="text-faint text-[11px]">+{total - shown}</span>}
    </span>
  );
}

function TaskRow({ task, end, prev, next, space, slim }: { task: EditorTask; end?: number; prev?: string; next?: string; space: SpaceKind; slim?: boolean }) {
  const { updateTask, toggleDone, removeTask, moveTask, restoreTasks, setActiveTask } = useTaskStore.getState();
  const activeId = useTaskStore((s) => s.activeTaskId);
  const notify = useAppStore((s) => s.notify);
  const go = useAppStore((s) => s.go);
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState(task.title);
  const done = task.status === 'done';
  const total = task.estimatedSessions ?? 1;
  const isActive = activeId === task.id;

  const remove = () => {
    removeTask(task.id);
    notify(tr('انحذفت «{0}»', task.title), 'info', () => restoreTasks([task]));
  };
  const save = () => {
    const t = title.trim();
    if (t) updateTask(task.id, { title: t });
    setEdit(false);
  };
  const image = async () => {
    const f = await pickImage();
    const res = f && (await saveImage(f));
    if (res?.path) updateTask(task.id, { image: res.path });
    else if (res) notify(res.error, 'warn');
  };
  const start = () => {
    useProjectStore.getState().setActiveProject(task.projectId);
    setActiveTask(task.id);
    const t = useTimerStore.getState();
    if (t.status !== 'running') {
      if (t.mode !== 'focus') t.selectPhase('focus');
      t.start();
    }
    go('timer');
  };

  return (
    <li className={`group flex items-center gap-3 rounded-[var(--ft-radius-control)] border px-3 py-2.5 ${isActive ? 'border-accent/50 bg-accent-soft' : 'border-line bg-well'} ${done ? 'opacity-60' : ''}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={tr('خلصت')}
        onClick={() => toggleDone(task.id)}
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${done ? 'bg-accent border-accent text-accent-fg' : 'border-line-strong hover:border-accent'}`}
      >
        {done && <Check size={14} strokeWidth={2.5} />}
      </button>

      {task.image ? <img src={imageUrl(task.image)} alt="" className="h-11 w-16 shrink-0 rounded-md object-cover" /> : task.icon && <Ico name={task.icon} size={18} className="text-accent" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {edit ? (
          <div className="flex items-center gap-2">
            <input autoFocus className="ft-input h-8! flex-1" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={(e) => !e.currentTarget.parentElement?.contains(e.relatedTarget) && save()} onKeyDown={(e) => e.key === 'Enter' && save()} aria-label={tr('اسم المهمة')} />
            <IconPicker value={task.icon} onChange={(icon) => updateTask(task.id, { icon })} />
            <button type="button" className="ft-btn ft-icon-btn h-8! w-8!" title={tr('صورة للمهمة')} aria-label={tr('صورة للمهمة')} onClick={() => void image()}><ImagePlus size={14} /></button>
            {task.image && <button type="button" className="ft-btn ft-icon-btn h-8! w-8!" aria-label={tr('أزل الصورة')} onClick={() => updateTask(task.id, { image: undefined })}><X size={14} /></button>}
            {space === 'edit' && <StageSelect className="h-8!" value={task.stage} onChange={(stage: EditingStage) => updateTask(task.id, { stage })} />}
          </div>
        ) : (
          <button type="button" className={`truncate text-start text-[14px] ${done ? 'line-through' : ''}`} onClick={() => (setTitle(task.title), setEdit(true))} title={tr('اضغط حتى تعدّل')}>
            {task.title}
          </button>
        )}
        <div className="flex items-center gap-2.5 text-[12px]">
          <label className="relative grid h-4 w-4 cursor-pointer place-items-center" title={tr('لون المهمة في التايملاين')}>
            <span className="h-3 w-3 rounded-full ring-1 ring-black/20" style={{ background: task.color ?? taskColor(task.id) }} />
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={task.color ?? taskColor(task.id)} aria-label={tr('لون المهمة في التايملاين')} onChange={(e) => updateTask(task.id, { color: e.target.value })} />
          </label>
          {space === 'edit' && <StageBadge stage={task.stage} compact />}
          <SessionDots done={task.doneSessions ?? 0} total={total} />
          {(task.spentMinutes ?? 0) >= 1 && <span className="text-faint">{tr('عملت عليها {0}', duration(task.spentMinutes))}</span>}
          {end && !done && <span className="text-muted">{tr('تخلص {0}', clockTime(end))}</span>}
        </div>
      </div>

      {!done && (
        <>
          {!slim && <Stepper value={total} min={1} max={40} onChange={(v) => updateTask(task.id, { estimatedSessions: v })} label={tr('عدد الجلسات')} />}
          <span className="flex flex-col opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            <button type="button" className="text-muted hover:text-fg h-4" aria-label={tr('لفوق')} disabled={!prev} onClick={() => prev && moveTask(task.id, prev)}>
              <ArrowUp size={14} />
            </button>
            <button type="button" className="text-muted hover:text-fg h-4" aria-label={tr('لجوة')} disabled={!next} onClick={() => next && moveTask(task.id, next)}>
              <ArrowDown size={14} />
            </button>
          </span>
          <button type="button" className={`ft-btn ft-icon-btn ${isActive ? 'text-accent' : ''}`} title={tr('ابدأ عليها')} aria-label={tr('ابدأ عليها')} onClick={start}>
            <Play size={15} />
          </button>
        </>
      )}
      <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn hover:text-danger opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" aria-label={tr('حذف')} onClick={remove}>
        <Trash2 size={15} />
      </button>
    </li>
  );
}

/* ------------------------------------------------------------ القوالب */

function TemplateEditor({ initial, onDone }: { initial: TaskTemplate; onDone(): void }) {
  const save = useTemplateStore((s) => s.save);
  const [tpl, setTpl] = useState<TaskTemplate>(() => ({ ...initial, name: tr(initial.name), steps: initial.steps.map((s) => ({ ...s, title: tr(s.title) })) }));
  const setStep = (i: number, p: Partial<TemplateStep>) => setTpl((t) => ({ ...t, steps: t.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) }));
  const swap = (i: number, j: number) =>
    setTpl((t) => {
      const steps = [...t.steps];
      [steps[i], steps[j]] = [steps[j], steps[i]];
      return { ...t, steps };
    });
  const valid = tpl.name.trim() && tpl.steps.some((s) => s.title.trim());
  const total = tpl.steps.reduce((a, s) => a + s.sessions, 0);

  return (
    <div className="flex flex-col gap-3">
      <input className="ft-input" value={tpl.name} placeholder={tr('اسم القالب')} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} aria-label={tr('اسم القالب')} />
      <ol className="flex max-h-[45vh] flex-col gap-1.5 overflow-y-auto">
        {tpl.steps.map((s, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="text-faint ft-mono w-5 text-center text-[12px]">{i + 1}</span>
            <input className="ft-input h-9! flex-1" value={s.title} onChange={(e) => setStep(i, { title: e.target.value })} aria-label={tr('اسم الخطوة')} />
            {tpl.kind === 'edit' && <StageSelect className="h-9!" value={s.stage} onChange={(stage) => setStep(i, { stage })} />}
            <Stepper value={s.sessions} onChange={(v) => setStep(i, { sessions: v })} label={tr('عدد الجلسات')} />
            <button type="button" className="text-muted hover:text-fg" aria-label={tr('لفوق')} disabled={i === 0} onClick={() => swap(i, i - 1)}>
              <ArrowUp size={14} />
            </button>
            <button type="button" className="text-muted hover:text-danger" aria-label={tr('حذف')} onClick={() => setTpl({ ...tpl, steps: tpl.steps.filter((_, j) => j !== i) })}>
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="ft-btn ft-btn-ghost self-start" onClick={() => setTpl({ ...tpl, steps: [...tpl.steps, { title: '', stage: tpl.kind === 'life' ? 'general' : 'final_cut', sessions: 1 }] })}>
        <Plus size={15} />
        {tr('خطوة')}
      </button>
      <div className="flex items-center gap-2 border-t border-line pt-3">
        <span className="text-muted flex-1 text-[12.5px]">{nSessions(total)}</span>
        <button type="button" className="ft-btn ft-btn-ghost" onClick={onDone}>
          {tr('رجوع')}
        </button>
        <button
          type="button"
          className="ft-btn ft-btn-primary"
          disabled={!valid}
          onClick={() => {
            save({ ...tpl, name: tpl.name.trim(), steps: tpl.steps.filter((s) => s.title.trim()) });
            onDone();
          }}
        >
          <Check size={15} />
          {tr('حفظ القالب')}
        </button>
      </div>
    </div>
  );
}

function TemplatesModal({ projectId, space, role, onClose }: { projectId: string; space: SpaceKind; role?: string; onClose(): void }) {
  const templates = useTemplateStore((s) => s.templates);
  const { remove, restoreDefaults } = useTemplateStore.getState();
  const tasks = useTaskStore((s) => s.tasks);
  const notify = useAppStore((s) => s.notify);
  const [editing, setEditing] = useState<TaskTemplate | null>(null);
  const [every, setEvery] = useState(false);
  const fits = templates.filter((t) => t.kind === space && (!t.roles || (role && t.roles.includes(role))));
  const list = every ? templates : fits;
  const current = sortTasks(tasks.filter((t) => t.projectId === projectId));

  const fromCurrent = (): TaskTemplate => ({
    id: newTemplateId(),
    name: '',
    kind: space,
    steps: current.map((t) => ({ title: t.title, stage: t.stage, sessions: t.estimatedSessions ?? 1 })),
  });

  return (
    <Modal label={tr('القوالب')} onClose={onClose} width="max-w-2xl">
      {editing ? (
        <TemplateEditor initial={editing} onDone={() => setEditing(null)} />
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
            {list.map((t) => (
              <li key={t.id} className="ft-inset flex items-center gap-3 px-3 py-2.5">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium">{tr(t.name)}</span>
                  <span className="text-muted truncate text-[12px]">
                    {t.steps.map((s) => tr(s.title)).join(' · ')}
                  </span>
                </div>
                <span className="text-faint shrink-0 text-[12px]">{nSessions(t.steps.reduce((a, s) => a + s.sessions, 0))}</span>
                <button type="button" className="ft-btn ft-icon-btn" aria-label={tr('تعديل')} onClick={() => setEditing(t)}>
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="ft-btn ft-icon-btn hover:text-danger"
                  aria-label={tr('حذف')}
                  onClick={() => {
                    remove(t.id);
                    notify(tr('انحذف القالب'), 'info', () => useTemplateStore.getState().save(t));
                  }}
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  className="ft-btn ft-btn-primary"
                  onClick={() => {
                    const added = applyTemplate(projectId, t);
                    notify(tr('انضافت {0}', nTasks(added.length)), 'ok', () => added.forEach((a) => useTaskStore.getState().removeTask(a.id)));
                    onClose();
                  }}
                >
                  {tr('استخدم')}
                </button>
              </li>
            ))}
            {!list.length && <p className="text-muted text-[13px]">{tr('ماكو قوالب بعد.')}</p>}
          </ul>
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <button type="button" className="ft-btn" onClick={() => setEditing({ id: newTemplateId(), name: '', kind: space, steps: [{ title: '', stage: space === 'life' ? 'general' : 'rough_cut', sessions: 1 }] })}>
              <Plus size={15} />
              {tr('قالب جديد')}
            </button>
            <button type="button" className="ft-btn" disabled={!current.length} onClick={() => setEditing(fromCurrent())}>
              <Copy size={15} />
              {tr('احفظ المهام الحالية كقالب')}
            </button>
            {fits.length < templates.length && <button type="button" className="ft-btn ft-btn-ghost" aria-pressed={every} onClick={() => setEvery(!every)}>{every ? tr('قوالب هذه المساحة') : tr('كل القوالب')}</button>}
            <button type="button" className="ft-btn ft-btn-ghost ms-auto" onClick={restoreDefaults}>
              <RotateCcw size={14} />
              {tr('رجّع القوالب الجاهزة')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------ «الكل» والمشاريع */

/** مهام كل المساحات المضمومة، مجموعة تحت مساحتها ومشروعها */
function AllTasks({ shown, onOpen }: { shown: Space[]; onOpen(id: string): void }) {
  const projects = useProjectStore((s) => s.projects);
  const tasks = useTaskStore((s) => s.tasks);
  const [folded, setFolded] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [into, setInto] = useState(shown[0]?.id ?? '');
  const target = shown.find((s) => s.id === into) ?? shown[0];
  const add = () => {
    if (!text.trim() || !target) return;
    useTaskStore.getState().addTask({ projectId: listOf(target).id, title: text, stage: kindOf(target) === 'life' ? 'general' : guessStage(text, 'final_cut'), source: 'manual' });
    setText('');
  };
  return (
    <>
      <div className="flex items-center gap-2">
        <input className="ft-input h-11! flex-1 text-[14.5px]!" dir="auto" value={text} placeholder={tr('مهمة سريعة…')} aria-label={tr('مهمة جديدة')} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <select className="ft-input h-11! w-40!" value={target?.id} aria-label={tr('المساحة')} onChange={(e) => setInto(e.target.value)}>
          {shown.map((s) => <option key={s.id} value={s.id}>{spaceName(s)}</option>)}
        </select>
        <button type="button" className="ft-btn ft-btn-primary h-11!" disabled={!text.trim()} onClick={add}><Plus size={16} />{tr('إضافة')}</button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        {shown.map((s) => {
          const groups = projects.filter(inSpace(s)).map((p) => ({ p, open: sortTasks(tasks.filter((t) => t.projectId === p.id && t.status !== 'done')) })).filter((g) => g.open.length);
          const count = groups.reduce((a, g) => a + g.open.length, 0);
          const fold = folded.includes(s.id);
          return (
            <section key={s.id} className="flex flex-col gap-2">
              <button type="button" className="flex items-center gap-2.5 text-start" aria-expanded={!fold} onClick={() => setFolded(fold ? folded.filter((x) => x !== s.id) : [...folded, s.id])}>
                <SpaceBadge space={s} />
                <span className="text-[15px] font-semibold">{spaceName(s)}</span>
                <span className="text-muted text-[12.5px]">{count ? nTasks(count) : tr('لا مهام')}</span>
                <ChevronDown size={15} className={`text-faint transition-transform ${fold ? 'ltr:-rotate-90 rtl:rotate-90' : ''}`} />
              </button>
              {!fold && groups.map(({ p, open }) => (
                <div key={p.id} className="flex flex-col gap-1.5 border-s-2 ps-3" style={{ borderColor: s.color }}>
                  {!isList(p) && <button type="button" className="text-muted hover:text-accent self-start text-[13px]" onClick={() => onOpen(p.id)}>{p.name}</button>}
                  <ul className="flex flex-col gap-1.5">
                    {open.slice(0, 5).map((t) => <TaskRow key={t.id} task={t} space={kindOf(s)} slim />)}
                  </ul>
                  {open.length > 5 && <button type="button" className="text-accent self-start text-[12.5px] hover:underline" onClick={() => onOpen(p.id)}>{tr('و{0} أخرى', nTasks(open.length - 5))}</button>}
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

/** المشاريع كملفات على الطاولة: غلاف، موعد، وكم أُنجز */
function ProjectFolders({ shown, onOpen, onInfo }: { shown: Space[]; onOpen(id: string): void; onInfo(id: string): void }) {
  const projects = useProjectStore((s) => s.projects);
  const tasks = useTaskStore((s) => s.tasks);
  const list = projects.filter((p) => !p.archived && !isList(p) && shown.some((s) => s.id === spaceIdOf(p))).sort((a, b) => Number(!!a.deliveredAt) - Number(!!b.deliveredAt) || (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
  if (!list.length) return <Empty icon={<FolderOpen size={28} />} title={tr('لا مشاريع بعد')} text={tr('المشروع يجمع مهامه وصوره ومواعيده وتعديلات العميل في مكان واحد. أنشئ أول مشروع من زر المجلد أعلاه.')} />;
  return (
    <div className="ft-stagger grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(210px,1fr))] content-start gap-x-5 gap-y-6 overflow-y-auto p-2">
      {list.map((p) => {
        const s = shown.find((x) => x.id === spaceIdOf(p))!;
        const mine = tasks.filter((t) => t.projectId === p.id);
        const done = mine.filter((t) => t.status === 'done').length;
        return (
          <article key={p.id} className="ft-folder group" style={{ '--c': p.color ?? s.color } as React.CSSProperties}>
            <button type="button" className="ft-folder-body" onClick={() => onOpen(p.id)}>
              <span className="ft-folder-paper">{p.cover ? <img src={imageUrl(p.cover)} alt="" /> : <Ico name={s.icon} size={34} />}</span>
              <span className="ft-folder-front">
                <span className="line-clamp-2 text-[14.5px] leading-snug font-semibold" dir="auto">{p.name}</span>
                <span className="flex items-center gap-2 text-[12px] opacity-85">
                  {p.deliveredAt ? <><PackageCheck size={13} />{tr('سُلّم')}</> : p.deadline ? <><CalendarClock size={13} />{new Date(p.deadline).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</> : null}
                  {mine.length > 0 && <span className="ms-auto">{tr('{0} من {1}', done, mine.length)}</span>}
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-black/20"><span className="block h-full rounded-full bg-white/90 transition-[width] duration-500" style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%` }} /></span>
              </span>
            </button>
            <button type="button" className="ft-btn ft-icon-btn absolute end-2 top-5 z-10 h-8! w-8! opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" title={tr('التفاصيل والتعديلات')} aria-label={tr('التفاصيل والتعديلات')} onClick={() => onInfo(p.id)}><Info size={15} /></button>
          </article>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------ الصفحة */

type View = 'all' | 'list' | 'projects';
export function TasksPage() {
  const shown = useShown();
  const all = useSpaceStore((s) => s.current === 'all') && shown.length > 1;
  const [picked, setView] = useState<View | null>(null);
  const view: View = picked === 'all' && !all ? 'list' : (picked ?? (all ? 'all' : 'list'));
  const [info, setInfo] = useState<string | null>(null);
  const openProject = (id: string) => (useProjectStore.getState().setActiveProject(id), setView('list'));
  const space = useProjectStore(selectSpace);
  const project = useProjectStore(selectActiveProject);
  const tasks = useTaskStore((s) => s.tasks);
  const openModal = useAppStore((s) => s.openModal);
  const notify = useAppStore((s) => s.notify);
  const f = useForecast();
  const [templates, setTemplates] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const mine = useMemo(() => sortTasks(tasks.filter((t) => t.projectId === project?.id)), [tasks, project?.id]);
  const open = mine.filter((t) => t.status !== 'done');
  const done = mine.filter((t) => t.status === 'done');

  const clearDone = () => {
    if (!project) return;
    useTaskStore.getState().clearCompleted(project.id);
    notify(tr('انمسحت {0} مخلصة', nTasks(done.length)), 'info', () => useTaskStore.getState().restoreTasks(done));
  };

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 p-4">
      <PageHeader
        title={tr('المهام')}
        subtitle={
          view === 'list' && open.length ? (
            <>
              {tr('{0} · {1} · تخلص الساعة', nTasks(open.length), nSessions(f.sessions))} <span className="ft-mono text-accent">{clockTime(f.end, f.now)}</span>
              <span className="text-faint"> ({duration((f.end - f.now) / 60_000)})</span>
            </>
          ) : undefined
        }
      >
        <Pills<View> label={tr('طريقة العرض')} value={view} onChange={setView} options={[...(all ? [{ id: 'all' as const, label: tr('كل المهام') }] : []), { id: 'list', label: tr('قائمة واحدة') }, { id: 'projects', label: tr('المشاريع') }]} />
        <button type="button" className="ft-btn" onClick={() => openModal('voice')}>
          <Mic size={15} className="text-accent" />
          {tr('احجي مهامك')}
        </button>
        <button type="button" className="ft-btn" onClick={() => setTemplates(true)} disabled={!project}>
          <LayoutTemplate size={15} className="text-accent" />
          {tr('القوالب')}
        </button>
      </PageHeader>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px] gap-4">
        <section className="ft-glass flex min-h-0 flex-col gap-3 p-4" aria-label={tr('قائمة المهام')}>
          <ProjectBar key={view} onInfo={setInfo} />
          {view === 'list' && <DeadlineLine />}
          {view === 'all' ? (
            <AllTasks shown={shown} onOpen={openProject} />
          ) : view === 'projects' ? (
            <ProjectFolders shown={shown} onOpen={openProject} onInfo={setInfo} />
          ) : project ? (
            <>
              <AddTask projectId={project.id} space={space} />
              <div className="min-h-0 flex-1 overflow-y-auto">
                {open.length === 0 && !done.length ? (
                  <Empty icon={<LayoutTemplate size={26} />} title={tr('القائمة فاضية')} text={tr('اكتب أول مهمة فوك، أو ابدأ من قالب جاهز.')}>
                    <button type="button" className="ft-btn ft-btn-primary" onClick={() => setTemplates(true)}>
                      {tr('اختر قالب')}
                    </button>
                  </Empty>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {open.map((t, i) => (
                      <TaskRow key={t.id} task={t} space={space} end={f.taskEnds[t.id]} prev={open[i - 1]?.id} next={open[i + 1]?.id} />
                    ))}
                  </ul>
                )}
                {done.length > 0 && (
                  <div className="mt-4 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <button type="button" className="text-muted hover:text-fg flex items-center gap-1 text-[13px]" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
                        <ChevronDown size={14} className={showDone ? '' : 'ltr:-rotate-90 rtl:rotate-90'} />
                        {tr('مخلصة ({0})', done.length)}
                      </button>
                      <button type="button" className="text-faint hover:text-danger ms-auto text-[12px]" onClick={clearDone}>
                        {tr('امسح المخلصة')}
                      </button>
                    </div>
                    {showDone && (
                      <ul className="flex flex-col gap-1.5">
                        {done.map((t) => (
                          <TaskRow key={t.id} task={t} space={space} />
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <Empty icon={<FolderPlus size={26} />} title={tr('ماكو مشروع')} text={tr('سوّي مشروع جديد من الزر فوك، أو اسحب ملف مشروع مونتاج.')} />
          )}
        </section>

        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          <Card>
            <span className="ft-section-title">{tr('شلون نحسبها؟')}</span>
            <p className="text-muted text-[12.5px] leading-relaxed">
              {tr('كل جلسة تركيز تتبعها راحة قصيرة، وبعد كل {0} جلسات راحة طويلة. الوقت المتوقع يحسب الراحات وياها.', useTimerStore.getState().sessionsBeforeLong)}
            </p>
          </Card>
          {space === 'edit' && (
            <ProjectDropzone
              onSuggestTask={(title, p) => {
                useTaskStore.getState().addTask({ projectId: p.id, title, stage: guessStage(title, 'final_cut'), source: 'sequence' });
                notify(tr('انضافت «{0}» للمهام', title), 'ok');
              }}
            />
          )}
        </aside>
      </div>

      {templates && project && <TemplatesModal projectId={project.id} space={space} role={shown.find((s) => s.id === spaceIdOf(project))?.role} onClose={() => setTemplates(false)} />}
      {info && (
        <Suspense fallback={null}>
          <ProjectSheet key={info} id={info} onClose={() => setInfo(null)} />
        </Suspense>
      )}
    </div>
  );
}

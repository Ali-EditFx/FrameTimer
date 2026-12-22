/** بطاقة المشروع: غلافه ووصفه ومواعيده ووقته الفعلي وسعره، وتعديلات العميل عليه. */
import { useState } from 'react';
import { Check, ImagePlus, ListPlus, PackageCheck, Plus, ReceiptText, Trash2, X } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { imageUrl, Modal } from '@/components/ui';
import { blankEntry, EntryEditor } from '@/pages/MoneyPage';
import { endOfDay, toDateInput } from '@/lib/deadline';
import { duration, locale, tr } from '@/lib/i18n';
import { pickImage, saveImage } from '@/lib/pickImage';
import { guessStage } from '@/lib/taskTextParser';
import { spaceName } from '@/lib/spaces';
import { useAppStore } from '@/store/useAppStore';
import { money, useMoneyStore, type Entry } from '@/store/useMoneyStore';
import { useProjectStore } from '@/store/useProjectStore';
import { kindOf, spaceIdOf, useSpaceStore } from '@/store/useSpaceStore';
import { useTaskStore } from '@/store/useTaskStore';
import type { EditorProject, Revision } from '@/types/app';

const date = (t: number) => new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="ft-inset flex min-w-0 flex-col gap-1 px-3 py-2.5">
    <span className="text-muted text-[12px]">{label}</span>
    <span className="text-[14.5px] font-medium">{children}</span>
  </div>
);

function Revisions({ project }: { project: EditorProject }) {
  const patch = useProjectStore((s) => s.patchProject);
  const tasks = useTaskStore((s) => s.tasks).filter((t) => t.projectId === project.id);
  const notify = useAppStore((s) => s.notify);
  const [text, setText] = useState('');
  const [taskId, setTaskId] = useState('');
  const list = project.revisions ?? [];
  const save = (revisions: Revision[]) => patch(project.id, { revisions });
  const add = () => {
    // كل سطر تعديل، والوقت في أوله (1:25) يُقرأ وحده
    const fresh = text
      .split('\n')
      .map((l) => l.replace(/^\s*[-•*\d]+[.)-]\s+/, '').trim())
      .filter(Boolean)
      .map((l, i): Revision => {
        const m = /^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–:،]?\s*(.*)$/.exec(l);
        return { id: `rv_${Date.now().toString(36)}${i}`, text: (m?.[2] || l).slice(0, 500), time: m?.[2] ? m[1] : undefined, taskId: taskId || undefined, at: Date.now() };
      });
    if (fresh.length) save([...list, ...fresh]);
    setText('');
  };
  const image = async (r: Revision) => {
    const f = await pickImage();
    const res = f && (await saveImage(f));
    if (res?.path) save(list.map((x) => (x.id === r.id ? { ...x, image: res.path } : x)));
    else if (res) notify(res.error, 'warn');
  };
  const toTasks = () => {
    const open = list.filter((r) => !r.done);
    useTaskStore.getState().addTasks(open.map((r) => ({ projectId: project.id, title: r.time ? `${r.time} — ${r.text}` : r.text, stage: project.kind === 'life' ? ('general' as const) : guessStage(r.text, 'final_cut'), source: 'manual' as const })));
    notify(tr('أُضيفت التعديلات إلى المهام'), 'ok');
  };
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <span className="ft-section-title flex-1">{tr('تعديلات العميل')}{list.length > 0 && ` · ${tr('{0} من {1} أُنجزت', list.filter((r) => r.done).length, list.length)}`}</span>
        {list.some((r) => !r.done) && <button type="button" className="ft-btn h-8!" onClick={toTasks}><ListPlus size={14} />{tr('أضفها إلى المهام')}</button>}
      </div>
      {list.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {list.map((r) => (
            <li key={r.id} className={`ft-inset group flex items-start gap-3 px-3 py-2.5 ${r.done ? 'opacity-55' : ''}`}>
              <button type="button" role="checkbox" aria-checked={!!r.done} aria-label={r.text} onClick={() => save(list.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)))} className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${r.done ? 'bg-accent border-accent text-accent-fg' : 'border-line-strong hover:border-accent'}`}>{r.done && <Check size={12} strokeWidth={3} />}</button>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className={`text-[14px] leading-relaxed ${r.done ? 'line-through' : ''}`} dir="auto">{r.text}</span>
                {(r.time || r.taskId) && <span className="text-muted flex gap-2 text-[12px]">{r.time && <span className="ft-mono text-accent" dir="ltr">{r.time}</span>}{tasks.find((t) => t.id === r.taskId)?.title}</span>}
                {r.image && <img src={imageUrl(r.image)} alt="" className="max-h-40 self-start rounded-lg" />}
              </span>
              <button type="button" className="text-muted hover:text-fg" aria-label={tr('أرفق صورة')} title={tr('أرفق صورة')} onClick={() => void image(r)}><ImagePlus size={15} /></button>
              <button type="button" className="text-muted hover:text-danger" aria-label={tr('حذف')} onClick={() => (save(list.filter((x) => x.id !== r.id)), notify(tr('حُذف التعديل'), 'info', () => save(list)))}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <textarea className="ft-input min-h-16 flex-1 py-2!" dir="auto" value={text} placeholder={tr('الصق رسالة العميل: كل سطر تعديل. مثال: 1:25 كبّر العنوان')} aria-label={tr('تعديلات العميل')} onChange={(e) => setText(e.target.value)} />
        <DictateButton onText={(t) => setText((o) => joinText(o, t, '\n'))} />
        <span className="flex w-44 flex-col gap-1.5">
          <select className="ft-input h-8!" value={taskId} aria-label={tr('على أي مقطع؟')} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">{tr('على المشروع كله')}</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <button type="button" className="ft-btn h-8!" disabled={!text.trim()} onClick={add}><Plus size={14} />{tr('أضف')}</button>
        </span>
      </div>
    </section>
  );
}

export function ProjectSheet({ id, onClose }: { id: string; onClose(): void }) {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === id));
  const { patchProject, renameProject, setDeadline, setCompleted } = useProjectStore.getState();
  const spaces = useSpaceStore((s) => s.spaces);
  const entries = useMoneyStore((s) => s.entries).filter((e) => e.projectId === id);
  const currency = useMoneyStore((s) => s.currency);
  const tasks = useTaskStore((s) => s.tasks).filter((t) => t.projectId === id);
  const notify = useAppStore((s) => s.notify);
  const [entry, setEntry] = useState<Entry | null>(null);
  if (!project) return null;
  const kind = project.kind ?? 'edit';
  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const cover = async () => {
    const f = await pickImage();
    const res = f && (await saveImage(f, 1600));
    if (res?.path) patchProject(id, { cover: res.path });
    else if (res) notify(res.error, 'warn');
  };
  const deliver = () => {
    const at = project.deliveredAt ? undefined : Date.now();
    patchProject(id, { deliveredAt: at });
    setCompleted(id, !!at);
  };
  if (entry) return <EntryEditor entry={entry} onClose={() => setEntry(null)} />;
  return (
    <Modal label={tr('المشروع')} onClose={onClose} width="max-w-3xl">
      <div className="group relative h-44 shrink-0 overflow-hidden rounded-xl" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${spaces.find((s) => s.id === spaceIdOf(project))?.color ?? 'var(--ft-accent)'} 45%, #1b1815), #1b1815)` }}>
        {project.cover && <img src={imageUrl(project.cover)} alt="" className="h-full w-full object-cover" />}
        <span className="absolute end-3 top-3 flex gap-1.5">
          <button type="button" className="ft-btn h-8! bg-black/55! text-white!" onClick={() => void cover()}><ImagePlus size={14} />{project.cover ? tr('غيّر الصورة') : tr('أضف صورة للمشروع')}</button>
          {project.cover && <button type="button" className="ft-btn ft-icon-btn h-8! w-8! bg-black/55! text-white!" aria-label={tr('أزل الصورة')} onClick={() => patchProject(id, { cover: undefined })}><X size={14} /></button>}
        </span>
      </div>
      <input className="ft-input h-11! text-[18px]! font-semibold" dir="auto" defaultValue={project.name} aria-label={tr('اسم المشروع')} onBlur={(e) => renameProject(id, e.target.value)} />
      <textarea className="ft-input min-h-16 py-2.5! leading-relaxed" dir="auto" value={project.description ?? ''} maxLength={2000} placeholder={tr('ما هذا المشروع؟ لمن؟ وما المطلوب؟')} aria-label={tr('وصف المشروع')} onChange={(e) => patchProject(id, { description: e.target.value || undefined })} />
      <div className="grid grid-cols-3 gap-2.5">
        <Fact label={tr('بدأ')}>
          <input type="date" className="w-full bg-transparent outline-none" aria-label={tr('بدأ')} value={toDateInput(project.startedAt ?? project.createdAt)} onChange={(e) => e.target.value && patchProject(id, { startedAt: new Date(`${e.target.value}T12:00`).getTime() })} />
        </Fact>
        <Fact label={tr('التسليم')}>
          <input type="date" className="w-full bg-transparent outline-none" aria-label={tr('التسليم')} value={project.deadline ? toDateInput(project.deadline) : ''} onChange={(e) => setDeadline(id, e.target.value ? endOfDay(e.target.value) : undefined)} />
        </Fact>
        <Fact label={tr('وقت العمل الفعلي')}>{project.totalFocusMinutes ? duration(project.totalFocusMinutes) : tr('لم يبدأ بعد')}</Fact>
        <Fact label={tr('المهام')}>{tr('{0} من {1}', doneCount, tasks.length)}</Fact>
        <Fact label={tr('المساحة')}>
          <select className="w-full bg-transparent outline-none" value={spaceIdOf(project)} aria-label={tr('المساحة')} onChange={(e) => patchProject(id, { spaceId: e.target.value })}>
            {spaces.filter((s) => kindOf(s) === kind || s.id === spaceIdOf(project)).map((s) => <option key={s.id} value={s.id}>{spaceName(s)}</option>)}
          </select>
        </Fact>
        <Fact label={tr('السعر')}>
          <span className="flex flex-wrap items-center gap-1.5">
            {entries.filter((e) => e.type === 'in').map((e) => (
              <button key={e.id} type="button" className={`hover:underline ${e.paidAt ? 'text-ok' : 'text-warn'}`} title={e.paidAt ? tr('وصل') : tr('منتظر')} onClick={() => setEntry(e)}>{money(e.amount, e.currency)}</button>
            ))}
            <button type="button" className="text-accent text-[13px] hover:underline" onClick={() => setEntry({ ...blankEntry('in', currency), projectId: id, title: project.name, date: project.deadline ?? Date.now() })}><ReceiptText size={13} className="me-1 inline" />{tr('أضف')}</button>
          </span>
        </Fact>
      </div>
      <Revisions project={project} />
      <div className="border-line flex items-center gap-2 border-t pt-3">
        <span className="text-muted flex-1 text-[13px]">{project.deliveredAt && tr('سُلّم في {0}', date(project.deliveredAt))}</span>
        <button type="button" className={`ft-btn ${project.deliveredAt ? '' : 'ft-btn-primary'}`} onClick={deliver}><PackageCheck size={15} />{project.deliveredAt ? tr('أرجعه: لم يُسلَّم') : tr('سلّمته')}</button>
      </div>
    </Modal>
  );
}

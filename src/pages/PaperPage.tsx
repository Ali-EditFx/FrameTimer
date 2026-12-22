/**
 * الورقة ← نص: صورة خطة مكتوبة باليد (من الحاسبة أو التلفون) تتحول لأسطر تتعدل،
 * تتأشر (خلصت/ملغية)، وتتحول لمهام. التصحيح ينحفظ كمثال حتى القراءة الجاية تتحسن.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Check, FileImage, GraduationCap, ListPlus, Plus, Smartphone, Trash2, X } from 'lucide-react';
import { Card, Empty, imageUrl, PageHeader, Pills } from '@/components/ui';
import { DictateButton } from '@/components/DictateButton';
import { ft } from '@/lib/bridge';
import { readLocal } from '@/lib/localPaper';
import { homeSpace, isList, listOf, weekOf } from '@/lib/spaces';
import { toJpeg, toTiles } from '@/lib/toJpeg';
import { isRtl, locale, nLines, nTasks, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { usePaperStore } from '@/store/usePaperStore';
import { kindOf, useSpaceStore } from '@/store/useSpaceStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { useTaskStore } from '@/store/useTaskStore';
import type { PaperDoc, PaperLineKind, PaperLineStatus } from '@/types/app';

const newId = () => `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const paperError = (code?: string): string =>
  code === 'timeout' ? tr('استغرقت القراءة وقتاً طويلاً. جرّب صورة أصغر أو أوضح.') : code === 'login' ? tr('انتهى تسجيل الدخول في Claude Code. سجّل الدخول فيه ثم أعد المحاولة.') : code === 'bad_image' ? tr('ما انفتحت الصورة') : tr('ما قدرت أقرا الصورة');

const STATUS_NEXT: Record<PaperLineStatus, PaperLineStatus> = { todo: 'doing', doing: 'done', done: 'cancelled', cancelled: 'todo' };
const STATUS_LABEL: Record<PaperLineStatus, string> = { todo: tr('ما بديت'), doing: tr('دا أشتغل'), done: tr('خلصت'), cancelled: tr('ملغية') };
const KIND_LABEL: Record<PaperLineKind, string> = { heading: tr('عنوان'), task: tr('مهمة'), cue: tr('ملاحظة مونتاج'), shot: tr('لقطة'), text: tr('نص') };

function StatusButton({ status, onClick }: { status: PaperLineStatus; onClick(): void }) {
  const style =
    status === 'done'
      ? 'bg-accent border-accent text-accent-fg'
      : status === 'cancelled'
        ? 'border-line-strong text-faint'
        : status === 'doing'
          ? 'border-accent text-accent'
          : 'border-line-strong';
  return (
    <button type="button" onClick={onClick} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]} className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border ${style}`}>
      {status === 'done' && <Check size={14} strokeWidth={2.5} />}
      {status === 'cancelled' && <X size={14} />}
      {status === 'doing' && <span className="bg-accent h-2 w-2 rounded-full" />}
    </button>
  );
}

/* ------------------------------------------------------------ عرض ورقة */

function DocView({ doc, fresh }: { doc: PaperDoc; fresh: boolean }) {
  const { update, remove, add, open } = usePaperStore.getState();
  const projects = useProjectStore((s) => s.projects);
  const project = projects.find((p) => p.id === doc.projectId);
  const notify = useAppStore((s) => s.notify);
  const go = useAppStore((s) => s.go);
  const [showImage, setShowImage] = useState(true);
  const lines = doc.lines;
  const setLines = (next: PaperDoc['lines']) => update(doc.id, { lines: next, learned: false });
  const patch = (id: string, p: Partial<PaperDoc['lines'][number]>) => setLines(lines.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const move = (i: number, j: number) => {
    const next = [...lines];
    [next[i], next[j]] = [next[j], next[i]];
    setLines(next);
  };

  const toTasks = () => {
    const todo = lines.filter((l) => (l.kind === 'task' || l.kind === 'shot' || l.kind === 'cue') && l.status !== 'done' && l.status !== 'cancelled' && l.text.trim());
    if (!todo.length) return notify(tr('ماكو أسطر مهام مفتوحة'), 'info');
    // ورقة بلا مشروع: مهامها إلى قائمة اليوم
    const target = project ?? listOf(homeSpace());
    const added = useTaskStore.getState().addTasks(todo.map((l) => ({ projectId: target.id, title: l.text.trim(), stage: target.kind === 'life' ? 'general' : 'final_cut', estimatedSessions: 1, source: 'manual' as const })));
    notify(tr('انضافت {0} لـ«{1}»', nTasks(added.length), target.name), 'ok', () => added.forEach((t) => useTaskStore.getState().removeTask(t.id)));
    useProjectStore.getState().setActiveProject(target.id);
    go('tasks');
  };

  const learn = async () => {
    const res = await ft?.paper.learn(doc);
    if (res?.ok) {
      update(doc.id, { learned: true });
      notify(tr('تمام، حفظت التصحيح. القراءة الجاية تصير أدق.'), 'ok');
    } else notify(res?.error ?? tr('ما انحفظ'), 'warn');
  };

  const del = () => {
    remove(doc.id);
    notify(tr('انحذفت الورقة'), 'info', () => (add(doc), open(doc.id)));
  };

  return (
    <div className="grid min-h-0 flex-1 gap-4" style={{ gridTemplateColumns: showImage && doc.image ? 'minmax(0,1fr) minmax(0,1.2fr)' : 'minmax(0,1fr)' }}>
      {showImage && doc.image && (
        <div className="ft-glass relative min-h-0 overflow-auto p-2">
          <img src={imageUrl(doc.image)} alt={tr('صورة الورقة')} className="w-full rounded-lg" />
        </div>
      )}
      <section className="ft-glass flex min-h-0 flex-col gap-3 p-4" aria-label={tr('النص')}>
        <div className="flex items-center gap-2">
          <input className="ft-input h-9! flex-1 text-[15px]! font-semibold" value={doc.title} placeholder={tr('العنوان')} onChange={(e) => update(doc.id, { title: e.target.value })} aria-label={tr('العنوان')} />
          <input className="ft-input h-9! w-32!" value={doc.date} placeholder={tr('التاريخ')} onChange={(e) => update(doc.id, { date: e.target.value })} aria-label={tr('التاريخ')} />
          <select className="ft-input h-9! w-40!" value={projects.some((p) => p.id === doc.projectId) ? doc.projectId : ''} aria-label={tr('المشروع')} onChange={(e) => update(doc.id, { projectId: e.target.value || undefined })}>
            <option value="">{tr('بدون بروجكت')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {doc.image && (
            <button type="button" className="ft-btn ft-icon-btn" aria-pressed={showImage} title={tr('الصورة')} aria-label={tr('الصورة')} onClick={() => setShowImage((v) => !v)}>
              <FileImage size={15} />
            </button>
          )}
        </div>
        {doc.mode === 'general' && lines.some((l) => l.unsure) && (
          <p className="text-warn text-[12.5px] leading-relaxed">{tr('إذا كانت الورقة وصفة طبية فلا تعتمد على القراءة وحدها: تأكد من اسم الدواء والجرعة من الصيدلي أو الطبيب.')}</p>
        )}
        <ol className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {lines.map((l, i) => (
            <li
              key={l.id}
              className={`group flex items-center gap-2 rounded-md px-1 py-0.5 ${fresh ? 'ft-ink' : ''} ${l.unsure ? 'bg-[color-mix(in_srgb,var(--ft-warning)_10%,transparent)]' : ''}`}
              style={fresh ? { animationDelay: `${i * 90}ms`, animationName: isRtl ? 'ft-ink' : 'ft-ink-ltr' } : undefined}
            >
              {l.kind === 'heading' ? <span className="w-6 shrink-0" /> : <StatusButton status={l.status} onClick={() => patch(l.id, { status: STATUS_NEXT[l.status] })} />}
              <input
                className={`min-w-0 flex-1 rounded bg-transparent px-1.5 py-1 outline-none focus:bg-[var(--ft-bg-well)] ${l.kind === 'heading' ? 'text-[14.5px] font-semibold' : 'text-[13.5px]'} ${l.status === 'cancelled' ? 'text-faint line-through' : l.status === 'done' ? 'text-muted line-through' : ''}`}
                value={l.text}
                dir="auto"
                onChange={(e) => patch(l.id, { text: e.target.value, unsure: false })}
                aria-label={tr('السطر {0}', i + 1)}
              />
              <input className="ft-mono w-16 rounded bg-transparent px-1 text-center text-[12px] outline-none focus:bg-[var(--ft-bg-well)]" dir="ltr" value={l.time ?? ''} placeholder="--:--" onChange={(e) => patch(l.id, { time: e.target.value || undefined })} aria-label={tr('الوقت')} />
              <select className="text-faint bg-transparent text-[11.5px] outline-none" value={l.kind} onChange={(e) => patch(l.id, { kind: e.target.value as PaperLineKind })} aria-label={tr('النوع')}>
                {(Object.keys(KIND_LABEL) as PaperLineKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
              <span className="flex opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                <button type="button" className="text-muted hover:text-fg p-0.5" aria-label={tr('لفوق')} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <ArrowUp size={13} />
                </button>
                <button type="button" className="text-muted hover:text-fg p-0.5" aria-label={tr('لجوة')} disabled={i === lines.length - 1} onClick={() => move(i, i + 1)}>
                  <ArrowDown size={13} />
                </button>
                <button type="button" className="text-muted hover:text-danger p-0.5" aria-label={tr('حذف')} onClick={() => setLines(lines.filter((x) => x.id !== l.id))}>
                  <Trash2 size={13} />
                </button>
              </span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <button type="button" className="ft-btn ft-btn-ghost" onClick={() => setLines([...lines, { id: newId(), kind: 'task', text: '', status: 'todo', unsure: false }])}>
            <Plus size={15} />
            {tr('سطر')}
          </button>
          <DictateButton onText={(text) => setLines([...lines.filter((l) => l.text.trim()), { id: newId(), kind: 'task', text, status: 'todo', unsure: false }])} />
          <span className="text-faint text-[12px]">
            {nLines(lines.length)}
            {lines.some((l) => l.unsure) && ` · ${tr('الأصفر = مو متأكد منه، راجعه')}`}
          </span>
          <button type="button" className="ft-btn ft-btn-ghost hover:text-danger ms-auto" onClick={del}>
            <Trash2 size={14} />
          </button>
          <button type="button" className="ft-btn" onClick={() => void learn()} disabled={!ft || doc.learned || !doc.image} title={tr('احفظ التصحيح حتى يتعلم خطك')}>
            <GraduationCap size={15} className="text-accent" />
            {doc.learned ? tr('تعلّمها ✓') : tr('تعلّم من تصحيحي')}
          </button>
          <button type="button" className="ft-btn ft-btn-primary" onClick={toTasks}>
            <ListPlus size={15} />
            {tr('أضفها إلى «{0}»', project?.name ?? tr('مهام اليوم'))}
          </button>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ قراءة */

function Reading({ url }: { url: string }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center gap-8">
      <div className="relative max-h-full overflow-hidden rounded-xl shadow-2xl">
        <img src={url} alt="" className="max-h-[60vh] w-auto" />
        <div className="ft-scan" />
      </div>
      <div className="flex max-w-xs flex-col gap-2">
        <span className="text-[18px] font-semibold">{tr('دا أقرا خطك…')}</span>
        <span className="text-muted text-[13px]">{tr('الصفحة تاخذ تقريباً 15 لـ 60 ثانية.')}</span>
        <span className="ft-mono text-accent text-[22px]">{sec}s</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ الصفحة */

export function PaperPage() {
  const docs = usePaperStore((s) => s.docs);
  const openId = usePaperStore((s) => s.openId);
  const glossary = usePaperStore((s) => s.glossary);
  const { add, open, setGlossary } = usePaperStore.getState();
  const projects = useProjectStore((s) => s.projects);
  const notify = useAppStore((s) => s.notify);
  const fileRef = useRef<HTMLInputElement>(null);
  const [available, setAvailable] = useState<'claude' | 'ocr' | false | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [showGlossary, setShowGlossary] = useState(false);
  const activeProject = useProjectStore(selectActiveProject);
  // '' = الكل، '-' = بدون بروجكت
  const [filter, setFilter] = useState('');
  const shown = docs.filter((d) => !filter || (filter === '-' ? !projects.some((p) => p.id === d.projectId) : d.projectId === filter));
  // وجهة الورقة تُختار قبل القراءة، والمشروع يُنشأ بعد نجاحها فقط
  const [dest, setDest] = useState<'today' | 'week' | 'project' | 'none'>('today');
  const [destProject, setDestProject] = useState('');
  const real = projects.filter((p) => !isList(p) && !p.archived);
  const chosen = real.find((p) => p.id === destProject) ?? real.find((p) => p.id === activeProject?.id) ?? real[0];
  const projectForNew = () => (dest === 'today' ? listOf(homeSpace()).id : dest === 'week' ? weekOf(homeSpace()).id : dest === 'project' ? chosen?.id : undefined);
  const spaces = useSpaceStore((s) => s.spaces);
  const edits = spaces.some((s) => kindOf(s) === 'edit');
  const [mode, setMode] = useState<'edit' | 'general'>(() => (kindOf(homeSpace()) === 'edit' ? 'edit' : 'general'));

  const blank = () => {
    const id = newId();
    add({ id, title: '', date: new Date().toLocaleDateString(locale), lines: [{ id: newId(), kind: 'task', text: '', status: 'todo', unsure: false }], createdAt: Date.now(), projectId: projectForNew(), mode });
    open(id);
  };

  useEffect(() => {
    if (!ft) return setAvailable(false);
    void ft.paper.available().then(setAvailable);
  }, []);

  const phoneImages = projects
    .flatMap((p) => p.inboxFiles ?? [])
    .filter((f) => f.type === 'image')
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 8);

  const read = async (src: string) => {
    if (!ft || reading) return;
    try {
      const { base64, url } = await toJpeg(src);
      setReading(url);
      const local = available === 'ocr' ? await readLocal(base64, glossary, mode) : null;
      const res = local ? { ok: true, data: local, error: undefined } : await ft.paper.read(base64, glossary, mode, available === 'claude' ? await toTiles(src) : []);
      if (!res.ok || !res.data) throw new Error(paperError(res.error));
      if (!res.data.lines.length) throw new Error(tr('لم أجد كتابة في هذه الصورة. جرّب صورة أقرب وبإضاءة أوضح.'));
      const id = newId();
      const saved = await ft.paper.saveImage(id, base64);
      const doc: PaperDoc = {
        id,
        title: res.data.title || tr('ورقة'),
        date: res.data.date,
        lines: res.data.lines.map((l) => ({ ...l, id: newId() })),
        image: saved.ok ? saved.data : undefined,
        createdAt: Date.now(),
        projectId: projectForNew(),
        mode,
      };
      add(doc);
      open(id);
      setFreshId(id);
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'warn');
    } finally {
      setReading(null);
    }
  };

  const fromFile = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    void read(url).finally(() => URL.revokeObjectURL(url));
  };

  const fromPhone = async (localPath: string) => {
    const res = await ft?.paper.loadImage(localPath);
    if (res?.ok && res.data) void read(res.data);
    else notify(res?.error ?? tr('ما انفتحت الصورة'), 'warn');
  };

  const doc = docs.find((d) => d.id === openId);

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 p-4">
      <PageHeader title={doc ? doc.title || tr('ورقة') : tr('الورقة ← نص')} subtitle={doc ? undefined : tr('صوّر خطتك المكتوبة باليد، وتتحول لنص تعدله وتأشر عليه')}>
        {doc && (
          <button type="button" className="ft-btn" onClick={() => open(null)}>
            {tr('كل الأوراق')}
          </button>
        )}
        {!doc && (
          <>
            <select className="ft-input w-48!" value={filter} aria-label={tr('المشروع')} onChange={(e) => setFilter(e.target.value)}>
              <option value="">{tr('كل البروجكتات')}</option>
              <option value="-">{tr('بدون بروجكت')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" className="ft-btn" onClick={blank}>
              <Plus size={15} />
              {tr('ورقة فاضية')}
            </button>
          </>
        )}
        <button type="button" className="ft-btn ft-btn-primary" disabled={!available || !!reading} onClick={() => fileRef.current?.click()}>
          <FileImage size={15} />
          {tr('صورة من الحاسبة')}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => (fromFile(e.target.files?.[0]), (e.target.value = ''))} />
      </PageHeader>

      {reading ? (
        <Reading url={reading} />
      ) : doc ? (
        <DocView key={doc.id} doc={doc} fresh={freshId === doc.id} />
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_320px] gap-4">
          <section className="ft-glass min-h-0 overflow-y-auto p-4" aria-label={tr('أوراقك')}>
            {available === false && (
              <p className="text-warn mb-3 text-[13px]">{tr('القراءة تعمل داخل البرنامج على ويندوز فقط.')}</p>
            )}
            {available === 'ocr' && <p className="text-muted mb-3 text-[12.5px] leading-relaxed">{tr('تُقرأ أوراقك على حاسبتك دون إنترنت: بالنموذج المحلي إذا كان يرى الصور، وإلا بقارئ ويندوز. الخط الإنجليزي يُقرأ جيداً، أما العربي بخط اليد فأضعف وفيه أخطاء، فراجع الأسطر دائماً.')}</p>}
            {shown.length ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                {shown.map((d) => (
                  <li key={d.id}>
                    <button type="button" className="ft-inset hover:border-accent flex w-full flex-col gap-2 overflow-hidden p-2 text-start" onClick={() => open(d.id)}>
                      {d.image ? <img src={imageUrl(d.image)} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-md object-cover object-top" /> : <span className="bg-well aspect-[3/4] w-full rounded-md" />}
                      <span className="truncate text-[13px] font-medium">{d.title || tr('ورقة')}</span>
                      <span className="text-faint text-[11.5px]">
                        {projects.find((p) => p.id === d.projectId)?.name ?? tr('بدون بروجكت')}
                        <br />
                        {d.date} · {tr('{0} خلصت', d.lines.filter((l) => l.status === 'done').length)} / {d.lines.filter((l) => l.kind !== 'heading').length}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={<BookOpen size={26} />} title={tr('ماكو أوراق بعد')} text={tr('صوّر صفحة من دفترك بالتلفون (صفحة النقل) أو اختار صورة من الحاسبة.')} />
            )}
          </section>
          <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto">
            <Card>
              <span className="ft-section-title">{tr('إلى أين تذهب الورقة؟')}</span>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr('إلى أين تذهب الورقة؟')}>
                {([
                  ['today', tr('مهام اليوم')],
                  ['week', tr('مهام الأسبوع')],
                  ['project', tr('مشروع')],
                  ['none', tr('بلا مشروع')],
                ] as const).map(([id, label]) => (
                  <button key={id} type="button" role="radio" aria-checked={dest === id} disabled={id === 'project' && !real.length} className={`ft-btn ${dest === id ? 'border-accent! bg-accent-soft! text-accent' : ''}`} onClick={() => setDest(id)}>
                    {label}
                  </button>
                ))}
              </div>
              {dest === 'project' && (
                <select className="ft-input" value={chosen?.id ?? ''} aria-label={tr('المشروع')} onChange={(e) => setDestProject(e.target.value)}>
                  {real.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              {edits && (
                <>
                  <span className="text-muted text-[12.5px]">{tr('نوع الورقة')}</span>
                  <Pills label={tr('نوع الورقة')} value={mode} onChange={(v) => setMode(v as typeof mode)} options={[{ id: 'edit', label: tr('دفتر مونتاج') }, { id: 'general', label: tr('أي خط آخر') }]} />
                </>
              )}
              <p className="text-muted text-[12px] leading-relaxed">{tr('تراجع الأسطر وتصحّحها أولاً، ثم تضيفها إلى المهام بضغطة.')}</p>
            </Card>
            <Card>
              <span className="ft-section-title flex items-center gap-1.5">
                <Smartphone size={13} />
                {tr('صور من التلفون')}
              </span>
              {phoneImages.length ? (
                <div className="grid grid-cols-4 gap-1.5">
                  {phoneImages.map((f) => (
                    <button key={f.id} type="button" disabled={!available} onClick={() => void fromPhone(f.localPath)} className="hover:ring-accent overflow-hidden rounded-md hover:ring-2" title={tr('اقرا هاي')}>
                      <img src={f.url} alt={f.name} loading="lazy" className="aspect-square w-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-muted text-[12.5px]">{tr('صوّر من التلفون من صفحة النقل، وتطلع هنا.')}</p>
              )}
            </Card>
            {mode === 'edit' && <Card>
              <button type="button" className="flex items-center justify-between text-start" onClick={() => setShowGlossary((v) => !v)} aria-expanded={showGlossary}>
                <span className="ft-section-title">{tr('اختصاراتك')}</span>
                <span className="text-faint text-[12px]">{showGlossary ? tr('إخفاء') : tr('تعديل')}</span>
              </button>
              <p className="text-muted text-[12px]">{tr('كل سطر: الاختصار = معناه. يساعد القراءة تفهم خطك.')}</p>
              {showGlossary && <textarea className="ft-input ft-mono min-h-48 py-2! text-[12px]!" dir="auto" value={glossary} onChange={(e) => setGlossary(e.target.value)} aria-label={tr('اختصاراتك')} />}
            </Card>}
          </aside>
        </div>
      )}
    </div>
  );
}

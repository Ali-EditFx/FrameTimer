/** المود اليومي: نوع يومك، تكتب أو تحجي مهامك وتنضاف مرتبة، ومؤقت واحد. بدون مراحل مونتاج. */
import { useState } from 'react';
import { BedDouble, BookOpen, Briefcase, Check, Coffee, Flame, Handshake, ArrowLeft, ArrowRight, ListPlus, Play, Plus, Trash2 } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Empty } from '@/components/ui';
import { k, lang, nSessions, nTasks, tr } from '@/lib/i18n';
import { parseTasksFromText } from '@/lib/taskTextParser';
import { BigRing, Controls } from '@/pages/TimerPage';
import { useAppStore } from '@/store/useAppStore';
import { dayExpired, useDailyStore, type DayType } from '@/store/useDailyStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { sortTasks, useTaskStore } from '@/store/useTaskStore';
import { useTimerStore } from '@/store/useTimerStore';

const TYPES: Array<{ id: DayType; label: string; hint: string; Icon: typeof Coffee; ideas: string[] }> = [
  { id: 'work', label: k('يوم شغل'), hint: k('أريد أخلص أشياء'), Icon: Briefcase, ideas: [k('رد على الرسائل'), k('ترتيب المكتب'), k('مشوار لازم'), k('حسابات وفواتير')] },
  { id: 'rest', label: k('يوم راحة'), hint: k('شوية أشياء بسيطة وبس'), Icon: Coffee, ideas: [k('تمشية'), k('أكل زين'), k('مكالمة ويا الأهل'), k('فلم أو كتاب')] },
  { id: 'sleep', label: k('يوم نوم'), hint: k('جسمي يريد يعوض'), Icon: BedDouble, ideas: [k('قيلولة'), k('حمام دافي'), k('تجهيز الفراش'), k('التلفون بعيد')] },
  { id: 'study', label: k('يوم دراسة'), hint: k('امتحان أو واجب'), Icon: BookOpen, ideas: [k('مراجعة درس'), k('حل أسئلة'), k('تلخيص'), k('واجب')] },
  { id: 'busy', label: k('يوم مزحوم'), hint: k('المهم بس، والباقي ينتظر'), Icon: Flame, ideas: [k('أهم شي اليوم'), k('مكالمة لازم'), k('أكلة سريعة'), k('تأجيل الباقي')] },
  { id: 'freelance', label: k('يوم فريلانس'), hint: k('عملاء وتسليم'), Icon: Handshake, ideas: [k('رد على عميل'), k('إرسال فاتورة'), k('تعديلات العميل'), k('تسليم مشروع')] },
];

function ChooseDay() {
  const { choose, saved, forget } = useDailyStore();
  const [custom, setCustom] = useState('');
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col items-center justify-center gap-8 p-6">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-[28px] font-semibold">{tr('شنو نوع يومك؟')}</h1>
        <p className="text-muted text-[14px]">{tr('ماكو جواب غلط، وتكدر تغيره بأي وقت.')}</p>
      </div>
      <div className="grid w-full max-w-3xl grid-cols-3 gap-4">
        {TYPES.map(({ id, label, hint, Icon }) => (
          <button key={id} type="button" className="ft-glass hover:border-accent flex flex-col items-center gap-3 px-4 py-8" onClick={() => choose(id)}>
            <span className="bg-accent-soft text-accent grid h-14 w-14 place-items-center rounded-full">
              <Icon size={26} strokeWidth={1.6} />
            </span>
            <span className="text-[17px] font-semibold">{tr(label)}</span>
            <span className="text-muted text-[13px]">{tr(hint)}</span>
          </button>
        ))}
      </div>
      {saved.length > 0 && (
        <div className="flex w-full max-w-3xl flex-wrap justify-center gap-2">
          <span className="text-muted w-full text-center text-[13px]">{tr('أيامك المحفوظة')}</span>
          {saved.map((name) => (
            <span key={name} className="ft-glass flex items-center gap-1 ps-3">
              <button type="button" className="py-2 text-[14.5px] font-medium" dir="auto" onClick={() => choose('custom', name)}>
                {name}
              </button>
              <button type="button" className="text-faint hover:text-danger p-2" aria-label={tr('احذف «{0}»', name)} onClick={() => forget(name)}>
                <Trash2 size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
      <form className="flex w-full max-w-md gap-2" onSubmit={(e) => (e.preventDefault(), custom.trim() && choose('custom', custom))}>
        <input className="ft-input h-11! flex-1" dir="auto" value={custom} placeholder={tr('أو سمّيه بنفسك: يوم سفر، يوم دراسة…')} aria-label={tr('يوم مخصص')} onChange={(e) => setCustom(e.target.value)} />
        <button type="submit" className="ft-btn h-11!" disabled={!custom.trim()}>
          <Check size={15} />
          {tr('هذا')}
        </button>
      </form>
    </div>
  );
}

export function DailyPage() {
  const { type, custom, setAt, choose, ideas: myIdeas, setIdeas } = useDailyStore();
  const active = useProjectStore(selectActiveProject);
  const lifeList = useProjectStore((s) => s.projects.find((p) => p.kind === 'life'));
  // اليومي يعرض قائمة «يومي» دائماً، لا مهام مشروع المونتاج المفتوح
  const project = active?.kind === 'life' ? active : lifeList;
  const tasks = useTaskStore((s) => s.tasks);
  const activeId = useTaskStore((s) => s.activeTaskId);
  const { addTasks, toggleDone, removeTask, restoreTasks, setActiveTask } = useTaskStore.getState();
  const notify = useAppStore((s) => s.notify);
  const go = useAppStore((s) => s.go);
  const [text, setText] = useState('');
  const [idea, setIdea] = useState('');

  if (!type || dayExpired(setAt)) return <ChooseDay />;
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;

  const day = TYPES.find((t) => t.id === type);
  const ideaKey = type === 'custom' ? `custom:${custom}` : type;
  const mine = sortTasks(tasks.filter((t) => t.projectId === project?.id));
  const open = mine.filter((t) => t.status !== 'done');

  const add = (raw: string) => {
    const { createProject } = useProjectStore.getState();
    // الصفحة انفتحت بدون قائمة يومية (انحذفت مثلاً) ⇒ نسوي وحدة
    const target = project?.kind === 'life' ? project : createProject(tr('يومي'), 'unknown', 'life');
    const list = parseTasksFromText(raw);
    if (!list.length) return;
    const added = addTasks(list.map((t) => ({ projectId: target.id, title: t.title, stage: 'general' as const, estimatedSessions: t.estimatedMinutes ? Math.max(1, Math.round(t.estimatedMinutes / 45)) : 1, source: 'manual' as const })));
    notify(tr('انضافت {0}', nTasks(added.length)), 'ok', () => added.forEach((t) => removeTask(t.id)));
  };

  const startOn = (id: string) => {
    setActiveTask(id);
    const t = useTimerStore.getState();
    if (t.status === 'running') return;
    if (t.mode !== 'focus') t.selectPhase('focus');
    t.start();
  };

  return (
    <div className="ft-page grid min-h-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 p-4">
      <section className="ft-glass flex min-h-0 flex-col gap-4 p-5" aria-label={tr('مهام اليوم')}>
        <div className="flex items-center gap-2">
          <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn text-muted" title={tr('رجوع: غيّر نوع اليوم')} aria-label={tr('رجوع: غيّر نوع اليوم')} onClick={() => choose(null)}>
            <Back size={17} />
          </button>
          <h1 className="text-[22px] font-semibold">{day ? tr(day.label) : custom}</h1>
          <span className="text-muted ms-auto text-[13px]">{mine.length > 0 && tr('{0} من {1} خلصت', mine.length - open.length, mine.length)}</span>
        </div>

        <div className="ft-inset flex flex-col gap-2 p-3">
          <textarea
            className="ft-input min-h-16 resize-none py-2.5! text-[15px]! leading-relaxed"
            dir="auto"
            rows={2}
            value={text}
            placeholder={tr('شنو عندك اليوم؟ اكتبهم سوا وافصل بفارزة أو «وبعدين»')}
            aria-label={tr('مهام اليوم')}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey) return;
              e.preventDefault();
              add(text);
              setText('');
            }}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {(myIdeas[ideaKey] ?? day?.ideas.map((i) => tr(i)) ?? []).map((i) => (
              <span key={i} className="ft-chip group hover:bg-hover gap-1">
                <button type="button" className="hover:text-fg inline-flex items-center gap-1" onClick={() => add(i)}>
                  <Plus size={12} />
                  {i}
                </button>
                <button type="button" className="text-faint hover:text-danger hidden group-hover:inline" aria-label={tr('احذف الاقتراح')} onClick={() => setIdeas(ideaKey, (myIdeas[ideaKey] ?? day?.ideas.map((x) => tr(x)) ?? []).filter((x) => x !== i))}>
                  ×
                </button>
              </span>
            ))}
            <form className="inline-flex" onSubmit={(e) => {
              e.preventDefault();
              if (idea.trim()) setIdeas(ideaKey, [...(myIdeas[ideaKey] ?? day?.ideas.map((x) => tr(x)) ?? []), idea]);
              setIdea('');
            }}>
              <input className="ft-input h-7! w-36! text-[12px]!" dir="auto" maxLength={60} value={idea} placeholder={tr('اقتراح دائم جديد…')} aria-label={tr('أضف اقتراحاً دائماً لهذا النوع من الأيام')} onChange={(e) => setIdea(e.target.value)} />
            </form>
            <span className="flex-1" />
            <DictateButton label={tr('بالصوت')} onText={(t) => setText((old) => joinText(old, t, '\n'))} />
            <button type="button" className="ft-btn ft-btn-primary" disabled={!text.trim()} onClick={() => (add(text), setText(''))}>
              <ListPlus size={15} />
              {tr('رتبها')}
            </button>
          </div>
        </div>

        {mine.length ? (
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
            {mine.map((t) => {
              const done = t.status === 'done';
              return (
                <li key={t.id} className={`group flex items-center gap-3 rounded-[var(--ft-radius-control)] border px-3 py-3 ${activeId === t.id && !done ? 'border-accent/50 bg-accent-soft' : 'border-line bg-well'} ${done ? 'opacity-55' : ''}`}>
                  <button type="button" role="checkbox" aria-checked={done} aria-label={t.title} onClick={() => toggleDone(t.id)} className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${done ? 'bg-accent border-accent text-accent-fg' : 'border-line-strong hover:border-accent'}`}>
                    {done && <Check size={15} strokeWidth={2.5} />}
                  </button>
                  <span className={`min-w-0 flex-1 text-[15px] ${done ? 'line-through' : ''}`} dir="auto">
                    {t.title}
                  </span>
                  {!done && (t.estimatedSessions ?? 1) > 1 && <span className="text-faint text-[12px]">{nSessions(t.estimatedSessions ?? 1)}</span>}
                  {!done && (
                    <button type="button" className="ft-btn ft-icon-btn" title={tr('ابدأ عليها')} aria-label={tr('ابدأ عليها')} onClick={() => startOn(t.id)}>
                      <Play size={15} />
                    </button>
                  )}
                  <button type="button" className="text-muted hover:text-danger opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" aria-label={tr('حذف')} onClick={() => (removeTask(t.id), notify(tr('انحذفت «{0}»', t.title), 'info', () => restoreTasks([t])))}>
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="grid flex-1 place-items-center">
            <Empty icon={<ListPlus size={26} />} title={tr('يومك فاضي')} text={tr('اكتب أو احجي شنو عندك، أو اضغط فكرة من فوك.')} />
          </div>
        )}
      </section>

      <section className="ft-glass flex min-h-0 flex-col items-center justify-center-safe gap-6 overflow-y-auto p-5" aria-label={tr('المؤقت')}>
        <BigRing />
        <Controls />
        <span className="text-muted max-w-full truncate text-[14px]" dir="auto">{open.find((t) => t.id === activeId)?.title ?? ''}</span>
        {type === 'sleep' && (
          <button type="button" className="ft-btn" onClick={() => go('calm')}>
            <BedDouble size={15} className="text-accent" />
            {tr('أدعية وطرق للنوم')}
          </button>
        )}
      </section>
    </div>
  );
}

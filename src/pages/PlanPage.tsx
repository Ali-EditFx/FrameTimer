/** خطة اليوم: خط وقت تعدّله، «طلعلي شي» يأخر الباقي، وبناء تلقائي من مهامك. */
import { useEffect, useState } from 'react';
import { BedDouble, BookOpen, Briefcase, Check, Coffee, Dumbbell, Footprints, MoonStar, PartyPopper, Plus, Trash2, Utensils, Wand2 } from 'lucide-react';
import { Ico, IconPicker } from '@/components/Icons';
import { Card, Empty, PageHeader, Pills } from '@/components/ui';
import { type RoleId } from '@/data/spaces';
import { runTool } from '@/lib/aiTools';
import { clockTime, duration, k, tr } from '@/lib/i18n';
import { PRAYER_LABEL, prayerTimes } from '@/lib/prayer';
import { useAppStore } from '@/store/useAppStore';
import { PRAYERS, useFaithStore } from '@/store/useFaithStore';
import { bedtimeAfter, buildPlan, endOf, insertNow, layout, newBlockId, todayBlocks, usePlanStore, type BlockKind, type PlanBlock } from '@/store/usePlanStore';
import { useLifeStore } from '@/store/useLifeStore';
import { shownSpaces, spaceIdOf, useSpaceStore } from '@/store/useSpaceStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { sessionsOf, sortTasks, useTaskStore } from '@/store/useTaskStore';
import { cycleTimes, useTimerStore } from '@/store/useTimerStore';

const MIN = 60_000;
export const KIND_META: Record<BlockKind, { label: string; Icon: typeof Coffee; hue: string }> = {
  work: { label: k('شغل'), Icon: Briefcase, hue: 'var(--ft-accent)' },
  study: { label: k('دراسة'), Icon: BookOpen, hue: '#6ea8fe' },
  break: { label: k('راحة'), Icon: Coffee, hue: 'var(--ft-text-faint)' },
  food: { label: k('أكل'), Icon: Utensils, hue: '#e2a750' },
  prayer: { label: k('صلاة'), Icon: MoonStar, hue: '#5fb98a' },
  sport: { label: k('رياضة'), Icon: Dumbbell, hue: '#e07a9a' },
  out: { label: k('طلعة'), Icon: Footprints, hue: '#b48bff' },
  fun: { label: k('ونسة'), Icon: PartyPopper, hue: '#f08a5d' },
  sleep: { label: k('نوم'), Icon: BedDouble, hue: '#7f8cff' },
};
const QUICK: Array<{ title: string; kind: BlockKind; minutes: number }> = [
  { title: k('رياضة'), kind: 'sport', minutes: 60 },
  { title: k('أكل'), kind: 'food', minutes: 30 },
  { title: k('مشوار'), kind: 'out', minutes: 60 },
  { title: k('قيلولة'), kind: 'sleep', minutes: 20 },
];
const MAX_WORK_SESSIONS = 8;
/** نوع المقطع واقتراحات الخطة حسب المساحات الظاهرة */
const ROLE_KIND: Partial<Record<RoleId, BlockKind>> = { school: 'study', uni: 'study', everyday: 'out', sport: 'sport' };
const ROLE_PLAN: Partial<Record<RoleId, Array<{ title: string; icon: string; minutes: number }>>> = {
  school: [{ title: k('المدرسة'), icon: 'school', minutes: 300 }, { title: k('حل الواجب'), icon: 'pen', minutes: 45 }],
  uni: [{ title: k('محاضرة'), icon: 'cap', minutes: 90 }, { title: k('مراجعة محاضرة'), icon: 'book', minutes: 45 }, { title: k('مختبر'), icon: 'flask', minutes: 120 }],
  teacher: [{ title: k('حصة'), icon: 'school', minutes: 45 }, { title: k('تحضير درس'), icon: 'book', minutes: 45 }, { title: k('تصحيح الواجبات'), icon: 'list', minutes: 60 }],
  editor: [{ title: k('تقطيع أولي'), icon: 'scissors', minutes: 90 }, { title: k('موشن'), icon: 'sparkles', minutes: 60 }, { title: k('تصوير'), icon: 'camera', minutes: 120 }],
  designer: [{ title: k('تصميم'), icon: 'palette', minutes: 90 }],
  freelance: [{ title: k('مكالمة عميل'), icon: 'phone', minutes: 30 }],
  doctor: [{ title: k('مناوبة'), icon: 'stethoscope', minutes: 360 }],
  engineer: [{ title: k('زيارة الموقع'), icon: 'hammer', minutes: 120 }],
  dev: [{ title: k('برمجة'), icon: 'code', minutes: 90 }],
  sport: [{ title: k('تمرين اليوم'), icon: 'dumbbell', minutes: 60 }],
};
const timeInput = (ts: number) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function PlanPage() {
  const plan = usePlanStore();
  const notify = useAppStore((s) => s.notify);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<BlockKind>('work');
  const [minutes, setMinutes] = useState(45);
  const [at, setAt] = useState('');
  const [icon, setIcon] = useState<string | undefined>();
  const spaces = shownSpaces(useSpaceStore());
  const blocks = todayBlocks(plan, now);

  const commit = (next: PlanBlock[], text: string) => {
    const { blocks: old, date } = usePlanStore.getState();
    plan.setBlocks(next);
    notify(text, 'ok', () => usePlanStore.getState().setBlocks(old, date));
  };

  const auto = () => {
    const faith = useFaithStore.getState();
    const t = faith.enabled && faith.prayersOn ? prayerTimes(faith) : null;
    const fixed: PlanBlock[] = [
      ...blocks.filter((b) => b.done || endOf(b) <= now || (b.fixed && b.kind !== 'prayer')),
      ...(t ? PRAYERS.filter((p) => t[p].getTime() > now).map((p) => ({ id: newBlockId(), title: tr(PRAYER_LABEL[p]), kind: 'prayer' as const, minutes: 15, start: t[p].getTime(), fixed: true })) : []),
    ];
    const focusMs = cycleTimes(useTimerStore.getState()).focusMs;
    const per = Math.round(focusMs / MIN);
    const active = selectActiveProject(useProjectStore.getState());
    const all = useTaskStore.getState().tasks.filter((x) => x.status !== 'done');
    const { projects } = useProjectStore.getState();
    const roleOf = (projectId: string) => spaces.find((s) => projects.some((p) => p.id === projectId && !p.archived && spaceIdOf(p) === s.id))?.role;
    const kindFor = (projectId: string): BlockKind => ROLE_KIND[roleOf(projectId) ?? 'custom'] ?? 'work';
    const look = (x: (typeof all)[number]) => ({ title: x.title, kind: kindFor(x.projectId), taskId: x.id, icon: x.image ?? x.icon });
    // المشروع المفتوح أولاً، ثم أقدم مهام المساحات الظاهرة
    const items = [
      ...sortTasks(all.filter((x) => x.projectId === active?.id)).flatMap((x) => Array.from({ length: Math.max(1, sessionsOf(x, focusMs) - (x.doneSessions ?? 0)) }, () => ({ ...look(x), minutes: per }))).slice(0, MAX_WORK_SESSIONS),
      ...all.filter((x) => x.projectId !== active?.id && roleOf(x.projectId)).slice(0, 5).map((x) => ({ ...look(x), minutes: kindFor(x.projectId) === 'out' ? 20 : per })),
    ];
    if (!items.length) return notify(tr('ماكو مهام مفتوحة أرتبها. ضيف مهام أول.'), 'warn');
    const { sleep, wake } = useLifeStore.getState().profile;
    const plan = buildPlan(items, Math.ceil(now / (5 * MIN)) * 5 * MIN, fixed, 10, bedtimeAfter(sleep, wake, now));
    if (!plan.some((b) => !b.fixed && !b.done && b.kind !== 'break')) return notify(tr('قرب وقت نومك وما بقى وقت للشغل اليوم. الخطة الجاية باچر.'), 'warn');
    commit(plan, tr('رتبت يومك من مهامك'));
  };

  const add = () => {
    if (!title.trim()) return;
    let start = now;
    if (at) {
      const d = new Date(now);
      d.setHours(+at.slice(0, 2), +at.slice(3, 5), 0, 0);
      start = d.getTime();
    } else start = Math.max(Math.ceil(now / (5 * MIN)) * 5 * MIN, ...blocks.map(endOf));
    commit(layout([...blocks, { id: newBlockId(), title: title.trim().slice(0, 120), kind, icon, minutes, start, fixed: !!at }], Math.min(now, start)), tr('انضافت «{0}»', title.trim()));
    setTitle('');
    setIcon(undefined);
  };

  const ideas = spaces.flatMap((s) => (ROLE_PLAN[s.role] ?? []).map((x) => ({ ...x, kind: ROLE_KIND[s.role] ?? ('work' as BlockKind) }))).slice(0, 6);
  const first = blocks.length ? Math.min(blocks[0].start, now) : now;
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('خطة اليوم')} subtitle={blocks.length ? tr('تخلص {0}', clockTime(Math.max(...blocks.map(endOf)), now)) : tr('رتب يومك بضغطة، وعدّله براحتك')}>
        <button type="button" className="ft-btn ft-btn-primary" onClick={auto}>
          <Wand2 size={15} />
          {tr('رتبلي يومي')}
        </button>
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-4 max-[1150px]:grid-cols-1">
        <section className="ft-glass flex flex-col p-4" aria-label={tr('خطة اليوم')}>
          {blocks.length ? (
            <ol className="ft-stagger flex flex-col gap-2">
              {blocks.map((b) => {
                const meta = KIND_META[b.kind];
                const live = b.start <= now && endOf(b) > now && !b.done;
                const past = endOf(b) <= now && !b.done;
                return (
                  <li key={b.id} className={`ft-inset group relative flex items-center gap-3 px-3 py-2.5 focus-within:z-10 ${live ? 'border-accent!' : ''} ${b.done || past ? 'opacity-55' : ''}`} style={{ minHeight: Math.min(96, 44 + b.minutes / 3) }}>
                    {live && <span className="bg-accent-soft absolute inset-y-0 start-0 rounded-[inherit] transition-[width] duration-1000" style={{ width: `${((now - b.start) / (b.minutes * MIN)) * 100}%` }} />}
                    <input type="time" className="ft-mono relative w-[104px] shrink-0 bg-transparent text-[13px] outline-none" value={timeInput(b.start)} aria-label={tr('وقت «{0}»', b.title || tr(meta.label))} onChange={(e) => {
                      if (!e.target.value) return;
                      const d = new Date(b.start);
                      d.setHours(+e.target.value.slice(0, 2), +e.target.value.slice(3, 5));
                      plan.setBlocks(layout(blocks.map((x) => (x.id === b.id ? { ...x, start: d.getTime(), fixed: true } : x)), first));
                    }} />
                    <IconPicker value={b.icon} color={meta.hue} fallback={<meta.Icon size={17} strokeWidth={1.8} />} onChange={(v) => plan.patch(b.id, { icon: v })} />
                    <span className={`relative min-w-0 flex-1 truncate text-[14.5px] ${b.done ? 'line-through' : ''}`} dir="auto">
                      {b.title || tr(meta.label)}
                    </span>
                    <span className="text-muted relative text-[12.5px]">{duration(b.minutes)}</span>
                    <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn relative h-8! w-8!" aria-label={tr('خلصت')} aria-pressed={!!b.done} title={tr('خلصت')} onClick={() => plan.patch(b.id, { done: !b.done })}>
                      <Check size={15} className={b.done ? 'text-ok' : ''} />
                    </button>
                    <button type="button" className="text-faint hover:text-danger relative" aria-label={tr('حذف')} onClick={() => commit(blocks.filter((x) => x.id !== b.id), tr('انحذفت «{0}»', b.title || tr(meta.label)))}>
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <Empty icon={<Wand2 size={28} />} title={tr('ماكو خطة لليوم')} text={tr('اضغط «رتبلي يومي» حتى نبنيها من مهامك المفتوحة، أو ضيف شي بنفسك.')} />
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <Card>
            <span className="ft-section-title">{tr('طلعلي شي هسه')}</span>
            <p className="text-muted text-[12.5px] leading-relaxed">{tr('نوقف المؤقت ونأخر الباقي وحده.')}</p>
            <div className="flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button key={q.title} type="button" className="ft-btn" onClick={() => void runTool('going_out', { title: tr(q.title), kind: q.kind, minutes: q.minutes })}>
                  {tr(q.title)} · {duration(q.minutes)}
                </button>
              ))}
            </div>
            <button type="button" className="ft-btn ft-btn-ghost self-start" disabled={!blocks.some((b) => endOf(b) > now && !b.done)} onClick={() => commit(insertNow(blocks, { id: newBlockId(), title: '', kind: 'break', minutes: 15, start: now }), tr('أخرت الباقي ربع ساعة'))}>
              {tr('أخر كلشي ربع ساعة')}
            </button>
          </Card>
          <Card>
            <span className="ft-section-title">{tr('ضيف للخطة')}</span>
            <form className="flex flex-col gap-2.5" onSubmit={(e) => (e.preventDefault(), add())}>
              {ideas.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {ideas.map((x) => (
                    <button key={x.title} type="button" className="ft-chip hover:border-accent" onClick={() => (setTitle(tr(x.title)), setIcon(x.icon), setKind(x.kind), setMinutes(x.minutes))}>
                      <Ico name={x.icon} size={14} />
                      {tr(x.title)}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <IconPicker value={icon} onChange={setIcon} />
                <input className="ft-input min-w-0 flex-1" dir="auto" value={title} placeholder={tr('شنو؟')} aria-label={tr('شنو؟')} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <select className="ft-input" value={kind} aria-label={tr('النوع')} onChange={(e) => setKind(e.target.value as BlockKind)}>
                {(Object.keys(KIND_META) as BlockKind[]).map((x) => (
                  <option key={x} value={x}>
                    {tr(KIND_META[x].label)}
                  </option>
                ))}
              </select>
              <Pills label={tr('المدة')} value={String(minutes)} onChange={(v) => setMinutes(+v)} options={[...new Set([15, 30, 45, 60, 90, minutes])].sort((a, b) => a - b).map((m) => ({ id: String(m), label: String(m) }))} />
              <label className="flex items-center gap-2 text-[13px]">
                <span className="text-muted flex-1">{tr('بوقت ثابت؟ (اختياري)')}</span>
                <input type="time" className="ft-input w-32!" value={at} onChange={(e) => setAt(e.target.value)} />
              </label>
              <button type="submit" className="ft-btn" disabled={!title.trim()}>
                <Plus size={15} />
                {tr('إضافة')}
              </button>
            </form>
          </Card>
        </aside>
      </div>
    </div>
  );
}

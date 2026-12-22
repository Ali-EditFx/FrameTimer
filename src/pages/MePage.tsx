/** صحتك وعاداتك: الماء والنوم والوزن والأكل، العادات والأهداف، التقارير، وملفك. التقديرات مكتوب مصدرها، ومو نصيحة طبية. */
import { useState } from 'react';
import { Check, Droplets, ExternalLink, Flame, Minus, Plus, Trash2, Utensils } from 'lucide-react';
import { Card, PageHeader, Pills, Stepper } from '@/components/ui';
import { CountUp } from '@/components/CountUp';
import { k, lang, locale, tr } from '@/lib/i18n';
import { todayKey } from '@/store/storage';
import { dailyCalories, habitsFor, HABIT_IDEAS, newLifeId, useLifeStore, waterGoal, type Activity, type Sex, type WeightGoal } from '@/store/useLifeStore';
import { GoalsCard, HealthReports, QuitCard, SleepCard, WeightCard } from '@/components/Health';
import { useFaithStore } from '@/store/useFaithStore';

const ACTIVITY: Array<{ id: string; label: string }> = [
  { id: '1.2', label: k('أغلب يومي جلوس') },
  { id: '1.375', label: k('حركة خفيفة') },
  { id: '1.55', label: k('رياضة 3-5 أيام') },
  { id: '1.725', label: k('رياضة كل يوم') },
];
const WEIGHT_GOALS: Array<{ id: WeightGoal; label: string }> = [
  { id: 'keep', label: k('الحفاظ على وزني') },
  { id: 'lose', label: k('إنقاص الوزن (−700 سعرة)') },
  { id: 'gain', label: k('زيادة الوزن (+300 سعرة)') },
];
const SOURCES = [
  { label: k('المي: هيئة سلامة الغذاء الأوروبية EFSA'), url: 'https://www.efsa.europa.eu/en/press/news/nda100326' },
  { label: k('السعرات: معادلة Mifflin-St Jeor (1990)'), url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
  { label: k('النوم: 7 ساعات فأكثر للبالغين (AASM)'), url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4434546/' },
];
export const lastDays = (n: number): string[] => Array.from({ length: n }, (_, i) => todayKey(new Date(Date.now() - (n - 1 - i) * 86_400_000)));
const dayLetter = (d: string) => new Intl.DateTimeFormat(locale, { weekday: lang === 'ar' ? 'long' : 'short' }).format(new Date(`${d}T12:00`)).replace(/^ال/, '');

/** شربت بدون كلاص: كمية تقريبية باللتر */
function WaterAmount({ onAdd }: { onAdd(ml: number): void }) {
  const [liters, setLiters] = useState('');
  return (
    <form className="flex flex-wrap items-center gap-1.5" onSubmit={(e) => (e.preventDefault(), +liters > 0 && (onAdd(Math.round(Math.min(5, +liters) * 1000)), setLiters('')))}>
      <span className="text-muted text-[12.5px]">{tr('شربت تقريباً:')}</span>
      {[0.5, 1, 1.5, 2].map((l) => (
        <button key={l} type="button" className="ft-chip hover:bg-hover" onClick={() => onAdd(l * 1000)}>
          {tr('{0} لتر', l)}
        </button>
      ))}
      <input className="ft-input h-8! w-20!" type="number" min={0.1} max={5} step={0.1} value={liters} placeholder={tr('لتر')} aria-label={tr('كمية الماء باللتر')} onChange={(e) => setLiters(e.target.value)} />
      <button type="submit" className="ft-btn h-8!" disabled={!(+liters > 0)}>
        <Plus size={14} />
      </button>
    </form>
  );
}

function WaterCard() {
  const { water, cupMl, addWater, setCup, profile } = useLifeStore();
  const today = water[todayKey()] ?? 0;
  const goal = waterGoal(profile);
  const ratio = Math.min(1, today / goal);
  return (
    <Card className="ft-lift">
      <div className="flex items-center gap-2">
        <Droplets size={18} className="text-[#5aa9e6]" />
        <span className="text-[16px] font-semibold">{tr('المي')}</span>
        <span className="text-muted ms-auto text-[13px]">
          <span className="ft-mono"><CountUp value={today} /></span> / {goal} {tr('مل')}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <div className="relative h-36 w-24 shrink-0 overflow-hidden rounded-b-[26px] rounded-t-lg border-2 border-[#5aa9e6]/40" role="img" aria-label={tr('{0}% من هدف المي', Math.round(ratio * 100))}>
          <span className="ft-water absolute inset-x-0 bottom-0" style={{ height: `${ratio * 100}%` }} />
          <span className="ft-mono absolute inset-0 grid place-items-center text-[17px] font-semibold">{Math.round(ratio * 100)}%</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <button type="button" className="ft-btn ft-btn-primary h-11!" onClick={() => addWater(cupMl)}>
            <Plus size={16} />
            {tr('شربت كلاص')}
          </button>
          <button type="button" className="ft-btn" disabled={!today} onClick={() => addWater(-Math.min(cupMl, today))}>
            <Minus size={15} />
            {tr('نقّص كلاص')}
          </button>
          <label className="text-muted flex items-center gap-2 text-[12.5px]">
            {tr('حجم الكلاص')}
            <select className="ft-input h-8! flex-1" value={cupMl} onChange={(e) => setCup(+e.target.value)}>
              {[150, 200, 250, 330, 500, 750].map((v) => (
                <option key={v} value={v}>
                  {v} {tr('مل')}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <WaterAmount onAdd={addWater} />
      <div className="flex h-12 items-end gap-1.5" aria-hidden>
        {lastDays(7).map((d) => (
          <span key={d} className="flex flex-1 flex-col items-center gap-1">
            <span className="ft-grow w-full rounded-sm bg-[#5aa9e6]" style={{ height: Math.max(2, Math.min(1, (water[d] ?? 0) / goal) * 28), opacity: (water[d] ?? 0) >= goal ? 1 : 0.45 }} />
            <span className="text-faint text-[10px]">{dayLetter(d)}</span>
          </span>
        ))}
      </div>
    </Card>
  );
}

function FoodCard() {
  const { meals, addMeal, removeMeal, profile } = useLifeStore();
  const list = meals[todayKey()] ?? [];
  const total = list.reduce((a, m) => a + m.kcal, 0);
  const need = dailyCalories(profile);
  const [name, setName] = useState('');
  const recent = [...new Map(Object.keys(meals).sort().slice(-30).flatMap((d) => meals[d]).filter((m) => m.kcal).map((m) => [m.name, m])).values()].slice(-6).reverse();
  const [kcal, setKcal] = useState('');
  return (
    <Card className="ft-lift">
      <div className="flex items-center gap-2">
        <Utensils size={17} className="text-[#e2a750]" />
        <span className="text-[16px] font-semibold">{tr('الأكل')}</span>
        <span className="text-muted ms-auto text-[13px]">
          <span className="ft-mono"><CountUp value={total} /></span>
          {need ? ` / ${need}` : ''} {tr('سعرة')}
        </span>
      </div>
      {need !== null && profile.weightGoal && profile.weightGoal !== 'keep' && (
        <p className="text-muted text-[12.5px]">{profile.weightGoal === 'lose' ? tr('هدفك إنقاص الوزن، فاحتياجك محسوب بنقص 700 سعرة يومياً.') : tr('هدفك زيادة الوزن، فاحتياجك محسوب بزيادة 300 سعرة يومياً.')}</p>
      )}
      {need === null && <p className="text-faint text-[12.5px]">{tr('كمّل العمر والوزن والطول والجنس جوه حتى نحسبلك احتياجك التقديري.')}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          addMeal(name, +kcal);
          setName('');
          setKcal('');
        }}
      >
        <input className="ft-input flex-1" dir="auto" value={name} placeholder={tr('شنو أكلت؟')} aria-label={tr('شنو أكلت؟')} onChange={(e) => setName(e.target.value)} />
        <input className="ft-input w-24!" type="number" min={0} max={5000} value={kcal} placeholder={tr('سعرات')} aria-label={tr('سعرات')} onChange={(e) => setKcal(e.target.value)} />
        <button type="submit" className="ft-btn ft-icon-btn" aria-label={tr('إضافة')} disabled={!name.trim()}>
          <Plus size={16} />
        </button>
      </form>
      {recent.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {recent.map((m) => <button key={m.name} type="button" className="ft-chip hover:bg-hover hover:text-fg" onClick={() => addMeal(m.name, m.kcal)}><Plus size={12} />{m.name} · {m.kcal}</button>)}
        </div>
      )}
      <ul className="flex flex-col gap-1">
        {list.map((m) => (
          <li key={m.id} className="ft-inset flex items-center gap-2 px-2.5 py-1.5 text-[13px]">
            <span className="min-w-0 flex-1 truncate" dir="auto">{m.name}</span>
            <span className="ft-mono text-muted">{m.kcal || '—'}</span>
            <button type="button" className="text-faint hover:text-danger" aria-label={tr('حذف')} onClick={() => removeMeal(m.id)}>
              <Trash2 size={13} />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** كم يوم ورا بعض (اليوم مو شرط يكون مكتمل) */
export function habitStreak(log: Record<string, string[]>, id: string): number {
  let n = 0;
  for (let i = 0; ; i++) {
    const done = log[todayKey(new Date(Date.now() - i * 86_400_000))]?.includes(id);
    if (done) n++;
    else if (i > 0) return n;
  }
}

function HabitsCard() {
  const { habits, habitLog, toggleHabit, saveHabit, removeHabit, roles } = useLifeStore();
  const muslim = useFaithStore((s) => s.enabled);
  const [title, setTitle] = useState('');
  const [points, setPoints] = useState(5);
  const today = habitLog[todayKey()] ?? [];
  const ideas = HABIT_IDEAS.filter((i) => (!i.need || (i.need === 'muslim' ? muslim : roles.includes(i.need))) && !habits.some((h) => h.title === i.title));
  const add = (t: string, p: number) => saveHabit({ id: newLifeId(), title: t, points: p, days: [] });
  return (
    <Card>
      <div className="flex items-baseline gap-2">
        <span className="text-[16px] font-semibold">{tr('عاداتي اليومية')}</span>
        <span className="text-muted text-[13px]">{habits.length > 0 && tr('{0} من {1} خلصت', today.filter((id) => habits.some((h) => h.id === id)).length, habitsFor(habits).length)}</span>
      </div>
      <ul className="ft-stagger flex flex-col gap-2">
        {habitsFor(habits).map((h) => {
          const done = today.includes(h.id);
          const streak = habitStreak(habitLog, h.id);
          return (
            <li key={h.id} className="ft-inset flex items-center gap-3 px-3 py-2">
              <button type="button" role="checkbox" aria-checked={done} aria-label={tr(h.title)} onClick={() => toggleHabit(h.id)} className={`ft-check grid h-7 w-7 shrink-0 place-items-center rounded-full border ${done ? 'bg-accent border-accent text-accent-fg' : 'border-line-strong hover:border-accent'}`}>
                {done && <Check size={15} strokeWidth={2.6} />}
              </button>
              <span className={`min-w-0 flex-1 truncate text-[14px] ${done ? 'text-muted line-through' : ''}`} dir="auto">{tr(h.title)}</span>
              {streak > 1 && (
                <span className="text-warn flex items-center gap-0.5 text-[12px]" title={tr('أيام ورا بعض')}>
                  <Flame size={13} />
                  {streak}
                </span>
              )}
              <span className="flex gap-0.5" aria-hidden>
                {lastDays(7).map((d) => (
                  <span key={d} className={`h-3.5 w-1.5 rounded-sm ${habitLog[d]?.includes(h.id) ? 'bg-accent' : 'bg-hover'}`} />
                ))}
              </span>
              <span className="text-faint ft-mono w-7 text-end text-[12px]">{h.points ? `+${h.points}` : ''}</span>
              <button type="button" className="text-faint hover:text-danger" aria-label={tr('حذف')} onClick={() => removeHabit(h.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          );
        })}
      </ul>
      <form className="flex items-center gap-2" onSubmit={(e) => (e.preventDefault(), title.trim() && (add(title, points), setTitle('')))}>
        <input className="ft-input flex-1" dir="auto" value={title} placeholder={tr('عادة جديدة، مثلاً: أقرا 10 صفحات')} aria-label={tr('عادة جديدة')} onChange={(e) => setTitle(e.target.value)} />
        <Stepper label={tr('النقاط')} value={points} min={0} max={10} onChange={setPoints} />
        <button type="submit" className="ft-btn" disabled={!title.trim()}>
          <Plus size={15} />
          {tr('إضافة')}
        </button>
      </form>
      {ideas.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {ideas.map((i) => (
            <button key={i.title} type="button" className="ft-chip hover:text-fg hover:bg-hover" onClick={() => add(i.title, i.points)}>
              <Plus size={12} />
              {tr(i.title)}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-1 text-[12.5px]">
    <span className="text-muted">{label}</span>
    {children}
  </label>
);

export function ProfileForm() {
  const { profile: p, setProfile } = useLifeStore();
  const number = (key: 'age' | 'weight' | 'height', min: number, max: number) => (
    <input className="ft-input" type="number" min={min} max={max} defaultValue={p[key] ?? ''} key={String(p[key])} onBlur={(e) => {
      const v = +e.target.value;
      setProfile({ [key]: v >= min && v <= max ? v : undefined });
    }} />
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-4 gap-3 max-[1200px]:grid-cols-2">
        <Field label={tr('اسمك')}>
          <input className="ft-input" dir="auto" value={p.name} maxLength={60} onChange={(e) => setProfile({ name: e.target.value })} />
        </Field>
        <Field label={tr('العمر')}>{number('age', 5, 110)}</Field>
        <Field label={tr('الوزن (كغم)')}>{number('weight', 20, 400)}</Field>
        <Field label={tr('الطول (سم)')}>{number('height', 80, 250)}</Field>
        <Field label={tr('نومك')}>
          <select className="ft-input" value={p.sleepIrregular ? 'irregular' : 'regular'} onChange={(e) => setProfile({ sleepIrregular: e.target.value === 'irregular' })}>
            <option value="regular">{tr('منتظم')}</option>
            <option value="irregular">{tr('غير منتظم / أسهر كثيراً')}</option>
          </select>
        </Field>
        {!p.sleepIrregular && (
          <>
            <Field label={tr('تستيقظ عادةً')}>
              <input className="ft-input" type="time" value={p.wake} onChange={(e) => e.target.value && setProfile({ wake: e.target.value })} />
            </Field>
            <Field label={tr('تنام عادةً')}>
              <input className="ft-input" type="time" value={p.sleep} onChange={(e) => e.target.value && setProfile({ sleep: e.target.value })} />
            </Field>
          </>
        )}
        <Field label={tr('الجنس (لحساب السعرات)')}>
          <select className="ft-input" value={p.sex ?? ''} onChange={(e) => setProfile({ sex: (e.target.value || undefined) as Sex | undefined })}>
            <option value="">—</option>
            <option value="male">{tr('ذكر')}</option>
            <option value="female">{tr('أنثى')}</option>
          </select>
        </Field>
        <Field label={tr('حركتك')}>
          <select className="ft-input" value={String(p.activity)} onChange={(e) => setProfile({ activity: +e.target.value as Activity })}>
            {ACTIVITY.map((a) => (
              <option key={a.id} value={a.id}>
                {tr(a.label)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={tr('هدفك من الوزن')}>
          <select className="ft-input" value={p.weightGoal ?? 'keep'} onChange={(e) => setProfile({ weightGoal: e.target.value as WeightGoal })}>
            {WEIGHT_GOALS.map((g) => (
              <option key={g.id} value={g.id}>
                {tr(g.label)}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </div>
  );
}

type Tab = 'today' | 'habits' | 'reports' | 'profile';
export function MePage() {
  const name = useLifeStore((s) => s.profile.name);
  const goal = useLifeStore((s) => s.profile.goal);
  const setProfile = useLifeStore((s) => s.setProfile);
  const [tab, setTab] = useState<Tab>('today');
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('صحتك وعاداتك')} subtitle={name ? tr('أهلاً {0}. كل ما تسجله يبقى على جهازك.', name) : tr('كل ما تسجله يبقى على جهازك.')}>
        <Pills<Tab> label={tr('القسم')} value={tab} onChange={setTab} options={[{ id: 'today', label: tr('اليوم') }, { id: 'habits', label: tr('العادات والأهداف') }, { id: 'reports', label: tr('التقارير') }, { id: 'profile', label: tr('ملفي') }]} />
      </PageHeader>
      {tab === 'today' ? (
        <div key={tab} className="ft-stagger grid grid-cols-2 items-start gap-4 max-[1150px]:grid-cols-1">
          <WaterCard />
          <div className="flex flex-col gap-4">
            <SleepCard />
            <WeightCard />
          </div>
          <HabitsCard />
          <FoodCard />
        </div>
      ) : tab === 'habits' ? (
        <div key={tab} className="ft-stagger grid grid-cols-2 items-start gap-4 max-[1150px]:grid-cols-1">
          <GoalsCard />
          <div className="flex flex-col gap-4">
            <QuitCard />
            <HabitsCard />
          </div>
        </div>
      ) : tab === 'reports' ? (
        <HealthReports />
      ) : (
        <>
          <Card>
            <ProfileForm />
            <Field label={tr('شنو تريد توصله؟ (المساعد يعرف بيه)')}>
              <textarea className="ft-input min-h-20 py-2!" dir="auto" value={goal} maxLength={300} onChange={(e) => setProfile({ goal: e.target.value })} />
            </Field>
          </Card>
          <Card>
            <span className="ft-section-title">{tr('من وين الأرقام؟')}</span>
            <p className="text-muted text-[12.5px] leading-relaxed">{tr('هذه تقديرات عامة للبالغين الأصحاء ومو نصيحة طبية. إذا عندك مرض أو حمل أو دوا، رأي طبيبك هو الأصح.')}</p>
            {SOURCES.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-accent inline-flex items-center gap-1.5 text-[12.5px] hover:underline">
                <ExternalLink size={12} />
                {tr(s.label)}
              </a>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}

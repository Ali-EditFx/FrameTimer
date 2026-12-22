/** بطاقات الصحة: النوم، الوزن، تقارير المدة، ترك عادة، والأهداف الخاصة. */
import { useState } from 'react';
import { BedDouble, Check, Minus, Pencil, Plus, RotateCcw, Scale, ShieldCheck, Target, Trash2 } from 'lucide-react';
import { Card, Empty, Modal, Pills } from '@/components/ui';
import { Ico, IconPicker } from '@/components/Icons';
import { Change, Trend } from '@/components/Trend';
import { celebrate } from '@/lib/celebrate';
import { duration, k, locale, nDays, tr } from '@/lib/i18n';
import { compare, habitRate, rangeDays, series, type Range } from '@/lib/trends';
import { todayKey } from '@/store/storage';
import { useAppStore } from '@/store/useAppStore';
import { goalValue, newHealthId, quitDays, useHealthStore, type Goal, type Quit } from '@/store/useHealthStore';
import { dailyCalories, useLifeStore, waterGoal } from '@/store/useLifeStore';
import { CURRENCIES, money, useMoneyStore } from '@/store/useMoneyStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';

const kg = (v: number) => tr('{0} كغم', Math.round(v * 10) / 10);
const liters = (v: number) => tr('{0} لتر', Math.round(v / 100) / 10);
const kcal = (v: number) => tr('{0} سعرة', Math.round(v));
const hours = (v: number) => duration(Math.round(v * 60));

export function useSleepByDay(): (day: string) => number | undefined {
  const log = useWellbeingStore((s) => s.sleepLog);
  const map = new Map<string, number>();
  for (const r of log) {
    const d = todayKey(new Date(r.wokeAt));
    map.set(d, (map.get(d) ?? 0) + (r.wokeAt - r.sleptAt) / 3_600_000);
  }
  return (d) => map.get(d);
}

export function SleepCard() {
  const log = useWellbeingStore((s) => s.sleepLog);
  const openSleep = useWellbeingStore((s) => s.openSleep);
  const byDay = useSleepByDay();
  const last = log[0];
  const week = compare('week', byDay);
  const clock = (t: number) => new Date(t).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return (
    <Card className="ft-lift">
      <div className="flex items-center gap-2">
        <BedDouble size={18} className="text-[#8f7fe8]" />
        <span className="flex-1 text-[16px] font-semibold">{tr('النوم')}</span>
        <button type="button" className="ft-btn h-8!" onClick={openSleep}><Plus size={14} />{tr('سجّل نومك')}</button>
      </div>
      {last ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[26px] font-semibold">{hours((last.wokeAt - last.sleptAt) / 3_600_000)}</span>
          <span className="text-muted text-[13px]">{tr('من {0} إلى {1}', clock(last.sleptAt), clock(last.wokeAt))}</span>
          {week.now !== null && <span className="text-muted w-full text-[13px]">{tr('معدل الأسبوع: {0}', hours(week.now))}{week.now < 7 && ` · ${tr('أقل من 7 ساعات الموصى بها للبالغين')}`}</span>}
        </div>
      ) : <p className="text-muted text-[13px]">{tr('سجّل متى نمت ومتى استيقظت، ونحسب لك المعدل كل أسبوع وشهر وسنة.')}</p>}
    </Card>
  );
}

export function WeightCard() {
  const { weights, setWeight, targetWeight, setTargetWeight } = useHealthStore();
  const profile = useLifeStore((s) => s.profile);
  const [value, setValue] = useState('');
  const days = Object.keys(weights).sort();
  const last = days.length ? weights[days[days.length - 1]] : profile.weight;
  const first = days.length ? weights[days[0]] : undefined;
  const bmi = last && profile.height ? last / (profile.height / 100) ** 2 : null;
  const save = () => (setWeight(+value), setValue(''));
  return (
    <Card className="ft-lift">
      <div className="flex items-center gap-2">
        <Scale size={18} className="text-[#5fb98a]" />
        <span className="flex-1 text-[16px] font-semibold">{tr('الوزن')}</span>
        <label className="text-muted flex items-center gap-1.5 text-[12.5px]">
          {tr('الهدف')}
          <input className="ft-input h-8! w-20!" type="number" min={20} max={400} step={0.5} defaultValue={targetWeight ?? ''} aria-label={tr('الوزن الذي تريد الوصول إليه')} onBlur={(e) => setTargetWeight(+e.target.value >= 20 && +e.target.value <= 400 ? +e.target.value : undefined)} />
        </label>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[26px] font-semibold">{last ? kg(last) : '—'}</span>
        {last && first && Math.abs(last - first) >= 0.1 && <span className="text-muted text-[13px]">{last < first ? tr('نزلت {0} منذ البداية', kg(first - last)) : tr('زدت {0} منذ البداية', kg(last - first))}</span>}
        {last && targetWeight && <span className="text-accent text-[13px]">{Math.abs(last - targetWeight) < 0.3 ? tr('وصلت إلى هدفك') : tr('باقي {0}', kg(Math.abs(last - targetWeight)))}</span>}
        {bmi && <span className="text-faint w-full text-[12.5px]" title={tr('كتلة الجسم = الوزن ÷ مربع الطول. النطاق المعتاد للبالغين 18.5 إلى 24.9، ولا ينطبق على الأطفال والحوامل وأصحاب العضلات.')}>{tr('مؤشر كتلة الجسم: {0}', bmi.toFixed(1))}</span>}
      </div>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), save())}>
        <input className="ft-input flex-1" type="number" min={20} max={400} step={0.1} value={value} placeholder={tr('وزنك اليوم')} aria-label={tr('وزنك اليوم')} onChange={(e) => setValue(e.target.value)} />
        <button type="submit" className="ft-btn" disabled={!(+value >= 20 && +value <= 400)}><Check size={15} />{tr('سجّل')}</button>
      </form>
    </Card>
  );
}

function Report({ title, color, get, format, goal, range, good, zoom }: { title: string; color: string; get(d: string): number | undefined; format(v: number): string; goal?: number; range: Range; good?: 'up' | 'down' | 'none'; zoom?: boolean }) {
  const c = compare(range, get);
  return (
    <Card>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[15px] font-semibold">{title}</span>
        {c.now !== null && <span className="text-muted text-[13px]">{tr('المعدل {0}', format(c.now))}</span>}
        <span className="ms-auto"><Change now={c.now} before={c.before} format={format} good={good} /></span>
      </div>
      <Trend points={series(range, get)} color={color} format={format} goal={goal} zoom={zoom} />
    </Card>
  );
}

const RANGES: Array<{ id: Range; label: string }> = [{ id: 'week', label: k('أسبوع') }, { id: 'month', label: k('شهر') }, { id: 'year', label: k('سنة') }];
export function HealthReports() {
  const [range, setRange] = useState<Range>('week');
  const { water, meals, profile, habits, habitLog } = useLifeStore();
  const { weights, targetWeight } = useHealthStore();
  const sleep = useSleepByDay();
  const rates = habits.map((h) => ({ h, ...habitRate(habitLog, h.id, h.days, range) })).sort((a, b) => b.now - b.before - (a.now - a.before));
  const total = rangeDays(range).reduce((a, d) => a + (water[d] ?? 0), 0);
  return (
    <div className="flex flex-col gap-4">
      <Pills<Range> label={tr('المدة')} value={range} onChange={setRange} options={RANGES.map((r) => ({ ...r, label: tr(r.label) }))} />
      <div key={range} className="ft-stagger grid grid-cols-2 items-start gap-4 max-[1100px]:grid-cols-1">
        <Report range={range} title={tr('ساعات النوم')} color="#8f7fe8" get={sleep} format={hours} goal={7} />
        <Report range={range} title={total ? tr('الماء · المجموع {0}', liters(total)) : tr('الماء')} color="#5aa9e6" get={(d) => water[d] || undefined} format={liters} goal={waterGoal(profile)} />
        <Report range={range} title={tr('الوزن')} color="#5fb98a" get={(d) => weights[d]} format={kg} goal={targetWeight} good={targetWeight === undefined ? 'none' : (compare(range, (d) => weights[d]).before ?? 0) > targetWeight ? 'down' : 'up'} zoom />
        <Report range={range} title={tr('السعرات')} color="#e2a750" get={(d) => meals[d]?.reduce((a, m) => a + m.kcal, 0) || undefined} format={kcal} goal={dailyCalories(profile) ?? undefined} good="none" />
      </div>
      <Card>
        <span className="ft-section-title">{tr('عاداتك: ما ارتفع وما انخفض')}</span>
        {rates.length ? (
          <ul className="flex flex-col gap-2.5">
            {rates.map(({ h, now, before }) => (
              <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_170px] items-center gap-3 text-[13.5px]">
                <span className="truncate" dir="auto">{tr(h.title)}</span>
                <span className="bg-hover relative h-2.5 overflow-hidden rounded-full"><span className="bg-accent block h-full rounded-full transition-[width] duration-700" style={{ width: `${now * 100}%` }} /></span>
                <span className="flex items-center gap-2"><span className="w-10">{Math.round(now * 100)}%</span>{Math.abs(now - before) >= 0.01 ? <Change now={now * 100} before={before * 100} format={(v) => `${Math.round(v)}%`} /> : null}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted text-[13px]">{tr('أضف عادة من صفحة اليوم، وترى تقدمها هنا.')}</p>}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------ ترك عادة */

const QUIT_IDEAS: Array<{ title: string; icon: string }> = [{ title: k('التدخين'), icon: 'smoke' }, { title: k('السهر'), icon: 'moon' }, { title: k('المشروبات الغازية'), icon: 'coffee' }, { title: k('الهاتف قبل النوم'), icon: 'phone' }];
export function QuitCard() {
  const { quits, saveQuit, removeQuit, slip } = useHealthStore();
  const currency = useMoneyStore((s) => s.currency);
  const notify = useAppStore((s) => s.notify);
  const [edit, setEdit] = useState<Quit | null>(null);
  const blank = (title = '', icon = 'ban'): Quit => ({ id: newHealthId(), title, icon, startedAt: Date.now(), slips: [], currency });
  return (
    <Card>
      <div className="flex items-center gap-2">
        <ShieldCheck size={18} className="text-[#2bb3a3]" />
        <span className="flex-1 text-[16px] font-semibold">{tr('أريد ترك…')}</span>
        <button type="button" className="ft-btn h-8!" onClick={() => setEdit(blank())}><Plus size={14} />{tr('أضف')}</button>
      </div>
      {quits.map((q) => {
        const d = quitDays(q);
        const next = [1, 3, 7, 14, 30, 60, 90, 180, 365].find((x) => x > d.current) ?? d.current + 365;
        return (
          <div key={q.id} className="ft-inset flex items-center gap-4 p-3.5">
            <span className="relative grid h-[68px] w-[68px] shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(#2bb3a3 ${(d.current / next) * 360}deg, var(--ft-bg-hover) 0)` }}>
              <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--ft-bg-elevated)] text-[20px] font-semibold">{d.current}</span>
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 truncate text-[15px] font-semibold" dir="auto"><Ico name={q.icon} size={15} />{tr(q.title)}</span>
              <span className="text-muted text-[12.5px]">{tr('بدونها منذ {0} · الخطوة التالية {1}', nDays(d.current), nDays(next))}</span>
              {(d.best > d.current || !!q.perDay) && <span className="text-faint text-[12.5px]">{[d.best > d.current && tr('أطول مدة: {0}', nDays(d.best)), !!q.perDay && d.current > 0 && tr('وفّرت {0}', money(q.perDay * d.current, q.currency ?? currency))].filter(Boolean).join(' · ')}</span>}
            </div>
            <button type="button" className="ft-btn h-8!" title={tr('يبدأ العد من جديد، وأطول مدة تبقى محفوظة')} onClick={() => notify(tr('لا بأس، ابدأ من جديد الآن. أطول مدة لك محفوظة.'), 'info', slip(q.id))}><RotateCcw size={14} />{tr('رجعت إليها')}</button>
            <button type="button" className="text-muted hover:text-fg" aria-label={tr('تعديل')} onClick={() => setEdit(q)}><Pencil size={14} /></button>
          </div>
        );
      })}
      {!quits.length && (
        <>
          <p className="text-muted text-[13px]">{tr('اكتب ما تريد تركه، ونعدّ لك الأيام بدونه وما وفّرته.')}</p>
          <div className="flex flex-wrap gap-1.5">{QUIT_IDEAS.map((i) => <button key={i.title} type="button" className="ft-chip hover:bg-hover hover:text-fg" onClick={() => setEdit(blank(tr(i.title), i.icon))}><Plus size={12} />{tr(i.title)}</button>)}</div>
        </>
      )}
      {edit && (
        <Modal label={tr('أريد ترك…')} onClose={() => setEdit(null)}>
          <form className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), edit.title.trim() && (saveQuit({ ...edit, title: edit.title.trim().slice(0, 80) }), setEdit(null)))}>
            <div className="flex gap-2">
              <IconPicker value={edit.icon ?? 'ban'} onChange={(icon) => setEdit({ ...edit, icon })} />
              <input autoFocus className="ft-input flex-1" dir="auto" value={edit.title} placeholder={tr('ماذا تريد أن تترك؟')} aria-label={tr('ماذا تريد أن تترك؟')} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            </div>
            <label className="flex flex-col gap-1 text-[12.5px]"><span className="text-muted">{tr('تركتها منذ')}</span><input type="date" className="ft-input" max={todayKey()} value={todayKey(new Date(edit.startedAt))} disabled={edit.slips.length > 0} onChange={(e) => e.target.value && setEdit({ ...edit, startedAt: Math.min(Date.now(), new Date(`${e.target.value}T00:00`).getTime()) })} /></label>
            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
              <label className="flex flex-col gap-1 text-[12.5px]"><span className="text-muted">{tr('كم كانت تكلّفك في اليوم؟ (اختياري)')}</span><input type="number" min={0} step="any" className="ft-input" value={edit.perDay ?? ''} onChange={(e) => setEdit({ ...edit, perDay: +e.target.value || undefined })} /></label>
              <label className="flex flex-col gap-1 text-[12.5px]"><span className="text-muted">{tr('العملة')}</span><select className="ft-input" value={edit.currency ?? currency} onChange={(e) => setEdit({ ...edit, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            </div>
            <div className="flex gap-2">
              {quits.some((q) => q.id === edit.id) && <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (notify(tr('حُذفت'), 'info', removeQuit(edit.id)), setEdit(null))}><Trash2 size={14} />{tr('حذف')}</button>}
              <span className="flex-1" />
              <button type="submit" className="ft-btn ft-btn-primary" disabled={!edit.title.trim()}><Check size={15} />{tr('حفظ')}</button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ الأهداف */

const GOAL_COLORS = ['#ff7a45', '#4a9eed', '#5fb98a', '#a978f0', '#f2b33d', '#e8679b'];
const GOAL_IDEAS: Array<{ title: string; target: number; unit: string; icon: string }> = [
  { title: k('قراءة كتب'), target: 12, unit: k('كتاب'), icon: 'book' },
  { title: k('توفير مبلغ'), target: 500, unit: '$', icon: 'coins' },
  { title: k('المشي'), target: 100, unit: k('كم'), icon: 'walk' },
  { title: k('تعلّم لغة'), target: 60, unit: k('درس'), icon: 'globe' },
];
export function GoalsCard() {
  const { goals, saveGoal, removeGoal, progress } = useHealthStore();
  const notify = useAppStore((s) => s.notify);
  const [edit, setEdit] = useState<Goal | null>(null);
  const [step, setStep] = useState<Record<string, string>>({});
  const blank = (p: Partial<Goal> = {}): Goal => ({ id: newHealthId(), title: '', color: GOAL_COLORS[goals.length % GOAL_COLORS.length], target: 10, unit: '', log: [], ...p });
  const move = (g: Goal, n: number) => {
    if (progress(g.id, n)) celebrate(tr('وصلت إلى هدفك: {0}', g.title), g.icon);
  };
  const sorted = [...goals].sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt));
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Target size={18} className="text-accent" />
        <span className="flex-1 text-[16px] font-semibold">{tr('حدّد هدفك الخاص')}</span>
        <button type="button" className="ft-btn h-8!" onClick={() => setEdit(blank())}><Plus size={14} />{tr('هدف جديد')}</button>
      </div>
      {sorted.length ? (
        <ul className="ft-stagger flex flex-col gap-2.5">
          {sorted.map((g) => {
            const v = goalValue(g);
            const n = +(step[g.id] ?? 1) || 1;
            const left = g.due ? Math.ceil((g.due - Date.now()) / 86_400_000) : null;
            return (
              <li key={g.id} className={`ft-inset flex flex-col gap-2.5 p-3.5 ${g.doneAt ? 'opacity-75' : ''}`}>
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ color: g.color, background: `color-mix(in srgb, ${g.color} 18%, transparent)` }}>{g.doneAt ? <Check size={19} strokeWidth={2.6} /> : <Ico name={g.icon ?? 'target'} size={18} />}</span>
                  <button type="button" className="flex min-w-0 flex-1 flex-col text-start" onClick={() => setEdit(g)}>
                    <span className="truncate text-[14.5px] font-semibold" dir="auto">{g.title}</span>
                    <span className="text-muted text-[12.5px]">{tr('{0} من {1}', v, g.target)} {tr(g.unit)}{left !== null && !g.doneAt && ` · ${left > 0 ? tr('باقي {0}', nDays(left)) : tr('انتهى الموعد')}`}</span>
                  </button>
                  <button type="button" className="ft-btn ft-icon-btn h-8! w-8!" aria-label={tr('أنقص')} disabled={!v} onClick={() => move(g, -Math.min(n, v))}><Minus size={14} /></button>
                  <input className="ft-input h-8! w-16! text-center" type="number" min={0} step="any" value={step[g.id] ?? '1'} aria-label={tr('كم أنجزت؟')} onChange={(e) => setStep({ ...step, [g.id]: e.target.value })} />
                  <button type="button" className="ft-btn ft-btn-primary ft-icon-btn h-8! w-8!" aria-label={tr('أضف')} onClick={() => move(g, n)}><Plus size={15} /></button>
                </div>
                <span className="bg-hover h-2 overflow-hidden rounded-full"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, (v / g.target) * 100)}%`, background: g.color }} /></span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon={<Target size={26} />} title={tr('ما الذي تريد الوصول إليه؟')} text={tr('أي هدف بأي رقم: كتب، مبلغ، كيلومترات، دروس. أضف تقدمك متى أردت.')}>
          {GOAL_IDEAS.map((i) => <button key={i.title} type="button" className="ft-btn" onClick={() => setEdit(blank({ ...i, title: tr(i.title), unit: tr(i.unit) }))}><Ico name={i.icon} size={15} className="text-accent" />{tr(i.title)}</button>)}
        </Empty>
      )}
      {edit && (
        <Modal label={tr('هدف')} onClose={() => setEdit(null)}>
          <form className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), edit.title.trim() && edit.target > 0 && (saveGoal({ ...edit, title: edit.title.trim().slice(0, 100), doneAt: goalValue(edit) >= edit.target ? (edit.doneAt ?? Date.now()) : undefined }), setEdit(null)))}>
            <div className="flex gap-2">
              <IconPicker value={edit.icon ?? 'target'} color={edit.color} onChange={(icon) => setEdit({ ...edit, icon })} />
              <input autoFocus className="ft-input flex-1" dir="auto" value={edit.title} placeholder={tr('هدفك')} aria-label={tr('هدفك')} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
              <input type="color" className="h-9 w-10 cursor-pointer bg-transparent" value={edit.color} aria-label={tr('اللون')} onChange={(e) => setEdit({ ...edit, color: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-[12.5px]"><span className="text-muted">{tr('الرقم')}</span><input type="number" min={0} step="any" className="ft-input" value={edit.target || ''} onChange={(e) => setEdit({ ...edit, target: +e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-[12.5px]"><span className="text-muted">{tr('الوحدة')}</span><input className="ft-input" dir="auto" maxLength={20} value={edit.unit} placeholder={tr('كتاب، كم، ساعة…')} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} /></label>
              <label className="flex flex-col gap-1 text-[12.5px]"><span className="text-muted">{tr('الموعد (اختياري)')}</span><input type="date" className="ft-input" value={edit.due ? todayKey(new Date(edit.due)) : ''} onChange={(e) => setEdit({ ...edit, due: e.target.value ? new Date(`${e.target.value}T23:59`).getTime() : undefined })} /></label>
            </div>
            <div className="flex gap-2">
              {goals.some((g) => g.id === edit.id) && <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (notify(tr('حُذف الهدف'), 'info', removeGoal(edit.id)), setEdit(null))}><Trash2 size={14} />{tr('حذف')}</button>}
              <span className="flex-1" />
              <button type="submit" className="ft-btn ft-btn-primary" disabled={!edit.title.trim() || !(edit.target > 0)}><Check size={15} />{tr('حفظ')}</button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}

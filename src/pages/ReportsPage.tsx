/** التقارير: المجموع والأيام، أحسن ساعاتك، المراحل، التقدير مقابل الفعلي، النوم، أسباب فتح القفل، و PDF. */
import { useMemo, useState } from 'react';
import { FileDown, Flame, Plus, Sparkles } from 'lucide-react';
import { STAGE_BY_ID } from '@/data/editorPresets';
import { ft } from '@/lib/bridge';
import { formatDateTime } from '@/lib/format';
import { accuracy, bestWindow, byHour, byStage, sleepVsFocus, type SleepBand } from '@/lib/insights';
import { reportHtml } from '@/lib/reportHtml';
import { CountUp } from '@/components/CountUp';
import { Ico } from '@/components/Icons';
import { spaceName } from '@/lib/spaces';
import { groupSum, money, summarize, useMoneyStore } from '@/store/useMoneyStore';
import { spaceIdOf, useSpaceStore } from '@/store/useSpaceStore';
import { Card, Modal, PageHeader, Pills, Stepper } from '@/components/ui';
import { duration, isRtl, locale, nDays, nSessions, nTasks, tr } from '@/lib/i18n';
import { todayKey, useFocusStatsStore } from '@/store/storage';
import { useAppStore } from '@/store/useAppStore';
import { useFocusLockStore } from '@/store/useFocusLockStore';
import { useSessionLogStore } from '@/store/useSessionLogStore';
import { useTaskStore } from '@/store/useTaskStore';
import { useFaithStore } from '@/store/useFaithStore';
import { useLifeStore, waterGoal } from '@/store/useLifeStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import { useProjectStore } from '@/store/useProjectStore';
import type { DailyFocusStat } from '@/types/app';

type Range = 'day' | 'week' | 'month' | 'quarter' | 'year';
const DAYS: Record<Range, number> = { day: 1, week: 7, month: 30, quarter: 91, year: 365 };
const DAY_MS = 86_400_000;

const keyAt = (daysAgo: number) => todayKey(new Date(Date.now() - daysAgo * DAY_MS));
const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** أيام متتالية فيها تركيز، تنتهي اليوم أو البارحة */
export function streakOf(daily: DailyFocusStat[]): number {
  const days = new Set(daily.filter((s) => s.focusMinutes > 0).map((s) => s.date));
  let i = days.has(keyAt(0)) ? 0 : 1;
  let n = 0;
  while (days.has(keyAt(i))) (n++, i++);
  return n;
}

interface Bar {
  label: string;
  hint: string;
  minutes: number;
}

function bars(daily: DailyFocusStat[], range: Range): Bar[] {
  const sum = (from: number, to: number) => {
    const keys = new Set(Array.from({ length: to - from }, (_, i) => keyAt(from + i)));
    return daily.filter((s) => keys.has(s.date)).reduce((a, s) => a + s.focusMinutes, 0);
  };
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(locale, o);
  if (range === 'quarter') {
    return Array.from({ length: 13 }, (_, i) => {
      const w = 12 - i;
      const start = parseKey(keyAt(w * 7 + 6));
      return { label: fmt(start, { day: 'numeric', month: 'numeric' }), hint: tr('أسبوع {0}', fmt(start, { day: 'numeric', month: 'short' })), minutes: sum(w * 7, w * 7 + 7) };
    });
  }
  if (range === 'year') {
    const now = new Date();
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const month = todayKey(d).slice(0, 7);
      return { label: fmt(d, { month: 'short' }), hint: fmt(d, { month: 'long', year: 'numeric' }), minutes: daily.filter((s) => s.date.startsWith(month)).reduce((a, s) => a + s.focusMinutes, 0) };
    });
  }
  const n = range === 'day' ? 7 : DAYS[range];
  return Array.from({ length: n }, (_, i) => {
    const ago = n - 1 - i;
    const d = parseKey(keyAt(ago));
    return {
      label: n <= 7 ? fmt(d, { weekday: 'short' }) : String(d.getDate()),
      hint: fmt(d, { weekday: 'long', day: 'numeric', month: 'short' }),
      minutes: sum(ago, ago + 1),
    };
  });
}

function BarChart({ data }: { data: Bar[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(60, ...data.map((d) => d.minutes));
  const h = hover !== null ? data[hover] : null;
  const step = max > 600 ? 240 : max > 240 ? 120 : 60;
  const ticks = Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step);
  return (
    <div className="flex flex-col gap-2">
      <div className="text-muted h-5 text-[12.5px]" aria-live="polite">
        {h ? (
          <>
            {h.hint}: <span className="text-fg font-medium">{duration(h.minutes)}</span>
          </>
        ) : (
          tr('مرّر على العمود حتى تشوف الرقم')
        )}
      </div>
      <div className="relative h-48" dir="ltr">
        {ticks.map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="text-faint ft-mono absolute -top-2 right-full pe-1.5 text-[10.5px]">{t / 60}h</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
          {data.map((d, i) => (
            <div key={i} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)} title={`${d.hint} — ${duration(d.minutes)}`}>
              <div
                className="ft-grow w-full rounded-t-[4px] transition-[height,opacity] duration-500"
                style={{
                  animationDelay: `${Math.min(i, 30) * 22}ms`,
                  height: d.minutes ? `max(2px, ${(d.minutes / max) * 100}%)` : 0,
                  background: 'var(--ft-accent)',
                  opacity: hover === null || hover === i ? 1 : 0.45,
                }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-[2px]" dir="ltr">
        {data.map((d, i) => (
          <span key={i} className="text-faint flex-1 truncate text-center text-[10.5px]">
            {data.length > 14 && i % 3 ? '' : d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** 13 أسبوع: كل مربع يوم، وكل ما زاد التركيز زاد اللون */
function Heatmap({ daily }: { daily: DailyFocusStat[] }) {
  const byDay = new Map<string, number>();
  for (const s of daily) byDay.set(s.date, (byDay.get(s.date) ?? 0) + s.focusMinutes);
  const days = Array.from({ length: 91 }, (_, i) => keyAt(90 - i));
  const level = (m: number) => (m === 0 ? 0 : m < 45 ? 28 : m < 120 ? 50 : m < 240 ? 75 : 100);
  return (
    <div className="grid w-max max-w-full grid-flow-col grid-rows-7 gap-[3px] self-center" dir="ltr" role="img" aria-label={tr('تركيزك آخر 13 أسبوع')}>
      {days.map((d, i) => {
        const m = byDay.get(d) ?? 0;
        return <span key={d} title={`${parseKey(d).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })} — ${duration(m)}`} className="ft-pop h-3.5 w-3.5 rounded-[3px]" style={{ background: m ? `color-mix(in srgb, var(--ft-accent) ${level(m)}%, transparent)` : 'var(--ft-bg-hover)', animationDelay: `${Math.floor(i / 7) * 22}ms`, animationFillMode: 'backwards' }} />;
      })}
    </div>
  );
}

function Stat({ label, value, icon, minutes }: { label: string; value?: string; icon?: React.ReactNode; minutes?: number }) {
  return (
    <div className="ft-inset flex flex-col gap-1 px-4 py-3">
      <span className="text-muted flex items-center gap-1.5 text-[12px]">
        {icon}
        {label}
      </span>
      <span className="text-[22px] leading-tight font-semibold">{value ?? <CountUp value={minutes ?? 0} />}</span>
    </div>
  );
}

function AddTime({ onClose }: { onClose(): void }) {
  const projects = useProjectStore((s) => s.projects);
  const active = useProjectStore((s) => s.activeProjectId);
  const record = useFocusStatsStore((s) => s.recordFocus);
  const notify = useAppStore((s) => s.notify);
  const [date, setDate] = useState(todayKey());
  const [minutes, setMinutes] = useState(30);
  const [projectId, setProjectId] = useState(active ?? '');
  return (
    <Modal label={tr('أضف وقت اشتغلته')} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-muted text-[12.5px]">{tr('اشتغلت بدون المؤقت؟ سجّله هنا حتى تبقى التقارير صحيحة.')}</p>
        <label className="flex items-center justify-between gap-3 text-[13.5px]">
          {tr('التاريخ')}
          <input type="date" className="ft-input w-44!" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="flex items-center justify-between gap-3 text-[13.5px]">
          {tr('الدقائق')}
          <Stepper value={minutes} min={5} max={600} onChange={setMinutes} label={tr('الدقائق')} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[25, 50, 90, 120].map((m) => (
            <button key={m} type="button" className={`ft-chip ${minutes === m ? 'border-accent! text-fg' : ''}`} onClick={() => setMinutes(m)}>
              {duration(m)}
            </button>
          ))}
        </div>
        <label className="flex items-center justify-between gap-3 text-[13.5px]">
          {tr('المشروع')}
          <select className="ft-input w-56!" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{tr('— بدون —')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="ft-btn ft-btn-ghost" onClick={onClose}>
            {tr('إلغاء')}
          </button>
          <button
            type="button"
            className="ft-btn ft-btn-primary"
            disabled={!date}
            onClick={() => {
              const { daily } = useFocusStatsStore.getState();
              record(projectId || null, minutes, parseKey(date), 0);
              notify(tr('انضاف {0}', duration(minutes)), 'ok', () => useFocusStatsStore.setState({ daily }));
              onClose();
            }}
          >
            <Plus size={15} />
            {tr('أضف')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** 23 ← «11 م» */
const hourLabel = (h: number) => new Date(2026, 0, 1, h).toLocaleTimeString(locale, { hour: 'numeric', hour12: true });

const BAND_LABEL: Record<SleepBand, string> = { short: tr('نمت أقل من 6 ساعات'), ok: tr('نمت 6 لـ 8 ساعات ونص'), long: tr('نمت أكثر من 8 ساعات ونص') };

function Meter({ rows }: { rows: Array<{ key: string; label: string; value: number; text: string; color?: string }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="truncate">{r.label}</span>
            <span className="text-muted ft-mono shrink-0 text-[12px]">{r.text}</span>
          </div>
          <span className="bg-hover h-1.5 overflow-hidden rounded-full">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? 'var(--ft-accent)' }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const NotYet = ({ text }: { text: string }) => <p className="text-muted text-[13px] leading-relaxed">{text}</p>;

/** كل الأرقام المتقدمة للمدة المختارة */
function useInsights(range: Range) {
  const entries = useSessionLogStore((s) => s.entries);
  const tasks = useTaskStore((s) => s.tasks);
  const sleep = useWellbeingStore((s) => s.sleepLog);
  const needLog = useFocusLockStore((s) => s.needLog);
  return useMemo(() => {
    const since = parseKey(keyAt(DAYS[range] - 1)).getTime();
    const mine = entries.filter((e) => e.at >= since);
    const hours = byHour(mine);
    return {
      hours,
      best: bestWindow(hours),
      stages: byStage(mine),
      acc: accuracy(tasks, since),
      sleep: sleepVsFocus(sleep.filter((s) => s.wokeAt >= since), mine),
      needs: needLog.filter((n) => n.at >= since),
    };
  }, [entries, tasks, sleep, needLog, range]);
}

const accuracyText = (ratio: number): string =>
  ratio > 1.1 ? tr('شغلك ياخذ أكثر من توقعك بـ{0}%. زيد التقدير شوية.', Math.round((ratio - 1) * 100)) : ratio < 0.9 ? tr('تخلص أسرع من توقعك بـ{0}%.', Math.round((1 - ratio) * 100)) : tr('تقديرك قريب من الواقع.');

function Insights({ range }: { range: Range }) {
  const i = useInsights(range);
  const maxHour = Math.max(1, ...i.hours);
  return (
    <div className="grid grid-cols-3 gap-4">
      <Card>
        <span className="ft-section-title">{tr('أحسن ساعاتك')}</span>
        {i.best ? (
          <>
            <span className="text-[19px] font-semibold">{tr('{0} لـ {1}', hourLabel(i.best.from), hourLabel(i.best.to))}</span>
            <div className="flex h-20 items-end gap-[2px]" dir="ltr">
              {i.hours.map((m, h) => (
                <span key={h} title={`${hourLabel(h)} — ${duration(m)}`} className="flex-1 rounded-t-[3px]" style={{ height: `max(2px, ${(m / maxHour) * 100}%)`, background: m ? 'var(--ft-accent)' : 'var(--ft-border)' }} />
              ))}
            </div>
            <div className="text-faint flex justify-between text-[11px]" dir="ltr">
              {[0, 6, 12, 18, 23].map((h) => (
                <span key={h}>{hourLabel(h)}</span>
              ))}
            </div>
          </>
        ) : (
          <NotYet text={tr('يحتاج ساعتين تركيز بالأقل بهالمدة. يبدأ يحسب من هالنسخة.')} />
        )}
      </Card>
      <Card>
        <span className="ft-section-title">{tr('وقت كل مرحلة')}</span>
        {i.stages.length ? <Meter rows={i.stages.map(([s, m]) => ({ key: s, label: STAGE_BY_ID[s].label, value: m, text: duration(m), color: STAGE_BY_ID[s].color }))} /> : <NotYet text={tr('اختار مهمة قبل ما تبدي الجلسة، ويطلع وقت كل مرحلة هنا.')} />}
      </Card>
      <Card>
        <span className="ft-section-title">{tr('توقعك مقابل الواقع')}</span>
        {i.acc ? (
          <>
            <p className="text-[14px] leading-relaxed">{accuracyText(i.acc.ratio)}</p>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {i.acc.tasks.slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-baseline justify-between gap-2">
                  <span className="truncate">{t.title}</span>
                  <span className={`ft-mono shrink-0 text-[12px] ${t.actual > t.planned ? 'text-warn' : 'text-ok'}`} dir="ltr">
                    {t.planned} → {t.actual}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <NotYet text={tr('خلّص مهام بالمؤقت ويبين هنا شكد توقعت وشكد أخذت فعلاً.')} />
        )}
      </Card>
      <Card>
        <span className="ft-section-title">{tr('النوم والتركيز')}</span>
        {i.sleep.length ? (
          <>
            <Meter rows={i.sleep.map((b) => ({ key: b.band, label: `${BAND_LABEL[b.band]} (${nDays(b.days)})`, value: b.minutes, text: duration(b.minutes) }))} />
            <span className="text-faint text-[12px]">{tr('معدل التركيز بعد كل نوع نوم. أيام قليلة ما تثبت شي.')}</span>
          </>
        ) : (
          <NotYet text={tr('جاوب سؤال النوم جم يوم، وبعدها نشوف شلون نومك يأثر على تركيزك.')} />
        )}
      </Card>
      <Card className="col-span-2">
        <span className="ft-section-title">{tr('ليش انفتح القفل')}</span>
        {i.needs.length ? (
          <ul className="flex max-h-44 flex-col gap-1.5 overflow-y-auto text-[13px]">
            {i.needs.map((n) => (
              <li key={n.at} className="flex items-baseline gap-3">
                <span className="text-faint shrink-0 text-[12px]">{formatDateTime(n.at)}</span>
                <span className="min-w-0 flex-1 truncate" dir="auto">{n.reason}</span>
                <span className="text-muted shrink-0 text-[12px]">{duration(n.minutes)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <NotYet text={tr('ما فتحت القفل بهالمدة.')} />
        )}
      </Card>
    </div>
  );
}

/** المي والعادات والصلاة بنفس المدة: نسبة الأيام اللي كملت بيها */
function LifeWeek({ days }: { days: number }) {
  const life = useLifeStore();
  const faith = useFaithStore();
  const keys = Array.from({ length: days }, (_, i) => keyAt(i));
  const pct = (n: number) => Math.round((n / days) * 100);
  const water = keys.filter((d) => (life.water[d] ?? 0) >= waterGoal(life.profile)).length;
  const habits = life.habits.length ? keys.filter((d) => life.habits.some((h) => life.habitLog[d]?.includes(h.id))).length : 0;
  const prayers = keys.reduce((a, d) => a + (faith.prayed[d]?.length ?? 0), 0);
  const rows = [
    { key: 'w', label: tr('أيام كملت هدف المي'), value: pct(water), text: nDays(water), color: '#5aa9e6' },
    { key: 'h', label: tr('أيام سويت بيها عادة'), value: pct(habits), text: nDays(habits) },
    ...(faith.enabled ? [{ key: 'p', label: tr('الصلوات'), value: Math.round((prayers / (days * 5)) * 100), text: `${prayers} / ${days * 5}`, color: '#5fb98a' }] : []),
  ];
  return (
    <Card>
      <span className="ft-section-title">{tr('خارج الشغل')}</span>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between text-[13px]">
              <span>{r.label}</span>
              <span className="text-muted ft-mono text-[12px]" dir="auto">{r.text}</span>
            </div>
            <span className="bg-hover h-1.5 overflow-hidden rounded-full">
              <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${r.value}%`, background: r.color ?? 'var(--ft-accent)' }} />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ReportsPage() {
  const daily = useFocusStatsStore((s) => s.daily);
  const projects = useProjectStore((s) => s.projects);
  const [range, setRange] = useState<Range>('week');
  const [adding, setAdding] = useState(false);

  const { inRange, total, sessions, activeDays, byProject, before } = useMemo(() => {
    const cutoff = keyAt(DAYS[range] - 1);
    const inRange = daily.filter((s) => s.date >= cutoff);
    const total = inRange.reduce((a, s) => a + s.focusMinutes, 0);
    const sessions = inRange.reduce((a, s) => a + s.sessions, 0);
    const activeDays = new Set(inRange.filter((s) => s.focusMinutes > 0).map((s) => s.date)).size;
    const map = new Map<string, number>();
    for (const s of inRange) map.set(s.projectId ?? '', (map.get(s.projectId ?? '') ?? 0) + s.focusMinutes);
    const byProject = [...map].sort((a, b) => b[1] - a[1]);
    // نفس المدة قبلها للمقارنة
    const prev = keyAt(DAYS[range] * 2 - 1);
    const before = daily.filter((s) => s.date >= prev && s.date < cutoff).reduce((a, s) => a + s.focusMinutes, 0);
    return { inRange, total, sessions, activeDays, byProject, before };
  }, [daily, range]);

  const insights = useInsights(range);
  const spaces = useSpaceStore((s) => s.spaces);
  const tasks = useTaskStore((s) => s.tasks);
  const { entries, currency } = useMoneyStore();
  const since = parseKey(keyAt(DAYS[range] - 1)).getTime();
  const finished = tasks.filter((t) => t.status === 'done' && (t.completedAt ?? 0) >= since);
  const delivered = projects.filter((p) => (p.deliveredAt ?? 0) >= since);
  const cash = summarize(entries, currency, since, Date.now());
  const spent = groupSum(entries.filter((e) => e.type === 'out' && e.currency === currency && (e.paidAt ?? e.date) >= since), (e) => tr(e.category));
  const bySpace = spaces
    .map((s) => ({ s, minutes: byProject.filter(([id]) => projects.some((p) => p.id === id && spaceIdOf(p) === s.id)).reduce((a, [, m]) => a + m, 0) }))
    .filter((x) => x.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  /** جُمل من الأرقام نفسها، بلا تخمين */
  const summary = useMemo(() => {
    const out: string[] = [];
    if (!total && !finished.length) return out;
    const days = new Map<string, number>();
    for (const s of inRange) days.set(s.date, (days.get(s.date) ?? 0) + s.focusMinutes);
    const top = [...days].sort((a, b) => b[1] - a[1])[0];
    if (before > 0 && total) out.push(total >= before ? tr('ركّزت أكثر من المدة السابقة بنسبة {0}٪.', Math.round((total / before - 1) * 100)) : tr('ركّزت أقل من المدة السابقة بنسبة {0}٪.', Math.round((1 - total / before) * 100)));
    if (range !== 'day' && top?.[1]) out.push(tr('أفضل يوم: {0}، بتركيز {1}.', parseKey(top[0]).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }), duration(top[1])));
    const main = byProject[0];
    const name = main && projects.find((p) => p.id === main[0])?.name;
    if (name && total) out.push(tr('أكثر وقتك ذهب إلى «{0}»: {1}٪ من المجموع.', name, Math.round((main[1] / total) * 100)));
    if (finished.length) out.push(tr('أنهيت {0}.', nTasks(finished.length)));
    if (delivered.length) out.push(tr('سلّمت: {0}.', delivered.map((p) => p.name).join(isRtl ? '، ' : ', ')));
    if (insights.best) out.push(tr('أفضل ساعاتك من {0} إلى {1}.', hourLabel(insights.best.from), hourLabel(insights.best.to)));
    return out;
  }, [inRange, total, before, byProject, finished.length, delivered.length, insights, range, projects]);
  const notify = useAppStore((s) => s.notify);
  const exportPdf = async () => {
    const i = insights;
    const from = parseKey(keyAt(DAYS[range] - 1)).toLocaleDateString(locale);
    const to = new Date().toLocaleDateString(locale);
    const html = reportHtml({
      title: tr('تقرير الشغل'),
      period: range === 'day' ? to : `${from} — ${to}`,
      stats: [
        [tr('مجموع التركيز'), duration(total)],
        [tr('الجلسات'), String(sessions)],
        [tr('أيام الشغل'), nDays(activeDays)],
        [tr('أحسن ساعاتك'), i.best ? tr('{0} لـ {1}', hourLabel(i.best.from), hourLabel(i.best.to)) : '—'],
      ],
      summary,
      chart: bars(daily, range).map((b) => ({ label: b.label, value: b.minutes, text: duration(b.minutes) })),
      tables: [
        { title: tr('حسب المساحة'), rows: bySpace.map((x) => [spaceName(x.s), duration(x.minutes)]) },
        { title: tr('حسب المشروع'), rows: byProject.map(([id, m]) => [projects.find((p) => p.id === id)?.name ?? tr('بدون مشروع'), duration(m)]) },
        { title: tr('وقت كل مرحلة'), rows: i.stages.map(([s, m]) => [STAGE_BY_ID[s].label, duration(m)]) },
        { title: tr('توقعك مقابل الواقع'), note: i.acc ? accuracyText(i.acc.ratio) : undefined, rows: (i.acc?.tasks ?? []).map((t) => [t.title, tr('توقعت {0}، أخذت {1}', nSessions(t.planned), nSessions(t.actual))]) },
        { title: tr('المال'), rows: cash.received || cash.spent || cash.waiting ? [[tr('وصل'), money(cash.received, currency)], [tr('صُرف'), money(cash.spent, currency)], ...spent.map(([c, n]) => [`— ${c}`, money(n, currency)]), [tr('منتظر'), money(cash.waiting, currency)]] : [] },
        { title: tr('المهام المنتهية'), rows: finished.slice(0, 40).map((t) => [t.title, projects.find((p) => p.id === t.projectId)?.name ?? '']) },
        { title: tr('النوم والتركيز'), rows: i.sleep.map((b) => [BAND_LABEL[b.band], duration(b.minutes)]) },
      ],
    });
    const res = await ft!.reports.savePdf(html, `FrameTimer ${todayKey()}`);
    if (res.ok) notify(tr('انحفظ التقرير'), 'ok');
    else if (res.error) notify(res.error, 'warn');
  };

  const streak = streakOf(daily);
  const allTotal = daily.reduce((a, s) => a + s.focusMinutes, 0);
  const maxProject = byProject[0]?.[1] ?? 1;

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('التقارير')}>
        <Pills<Range>
          label={tr('المدة')}
          value={range}
          onChange={setRange}
          options={[
            { id: 'day', label: tr('اليوم') },
            { id: 'week', label: tr('أسبوع') },
            { id: 'month', label: tr('شهر') },
            { id: 'quarter', label: tr('3 أشهر') },
            { id: 'year', label: tr('سنة') },
          ]}
        />
        <button type="button" className="ft-btn" onClick={() => setAdding(true)}>
          <Plus size={15} />
          {tr('أضف وقت')}
        </button>
        <button type="button" className="ft-btn" disabled={!ft} onClick={() => void exportPdf()}>
          <FileDown size={15} />
          PDF
        </button>
      </PageHeader>

      <div className="ft-stagger grid grid-cols-4 gap-3" key={range}>
        <Stat label={range === 'day' ? tr('تركيز اليوم') : tr('تركيز بالمدة')} value={duration(total)} icon={before > 0 ? <span className={total >= before ? 'text-ok' : 'text-warn'} dir="ltr" title={tr('مقارنة بنفس المدة قبلها')}>{total >= before ? '▲' : '▼'} {Math.abs(Math.round((total / before - 1) * 100))}%</span> : undefined} />
        <Stat label={tr('الجلسات')} minutes={sessions} />
        <Stat label={tr('سلسلة الأيام')} value={nDays(streak)} icon={<Flame size={13} className="text-accent" />} />
        <Stat label={tr('من البداية')} value={duration(allTotal)} />
      </div>

      {summary.length > 0 && (
        <section key={`s-${range}`} className="ft-glass ft-stagger flex shrink-0 flex-col gap-2 p-5" aria-label={tr('الخلاصة')}>
          <span className="flex items-center gap-2 text-[15px] font-semibold">
            <Sparkles size={16} className="text-accent" />
            {tr('الخلاصة')}
          </span>
          <ul className="grid grid-cols-2 gap-x-8 gap-y-2 text-[14px] leading-relaxed max-[900px]:grid-cols-1">
            {summary.map((s) => (
              <li key={s} className="flex gap-2.5">
                <span className="bg-accent mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full" />
                {s}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(bySpace.length > 1 || cash.received > 0 || cash.spent > 0) && (
        <div className="grid grid-cols-2 items-start gap-4 max-[900px]:grid-cols-1">
          {bySpace.length > 1 && (
            <Card>
              <span className="ft-section-title">{tr('حسب المساحة')}</span>
              <span className="flex h-3 gap-[2px] overflow-hidden rounded-full">
                {bySpace.map(({ s, minutes }) => (
                  <span key={s.id} title={`${spaceName(s)} — ${duration(minutes)}`} style={{ flex: minutes, background: s.color }} />
                ))}
              </span>
              <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
                {bySpace.map(({ s, minutes }) => (
                  <li key={s.id} className="flex items-center gap-1.5">
                    <span style={{ color: s.color }}><Ico name={s.icon} size={15} /></span>
                    {spaceName(s)} <span className="text-muted">{duration(minutes)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {(cash.received > 0 || cash.spent > 0) && (
            <Card>
              <span className="ft-section-title">{tr('المال')}</span>
              <div className="grid grid-cols-2 gap-2">
                <Stat label={tr('وصل')} value={money(cash.received, currency)} />
                <Stat label={tr('صُرف')} value={money(cash.spent, currency)} />
              </div>
              {spent.length > 0 && <Meter rows={spent.slice(0, 5).map(([c, n]) => ({ key: c, label: c, value: n, text: money(n, currency) }))} />}
            </Card>
          )}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
        <Card>
          <span className="ft-section-title">{range === 'year' ? tr('كل شهر') : range === 'quarter' ? tr('كل أسبوع') : tr('كل يوم')}</span>
          <BarChart key={range} data={bars(daily, range)} />
          {range !== 'day' && activeDays > 0 && (
            <span className="text-muted text-[12.5px]">
              {tr('اشتغلت {0} من {1} · المعدل {2} باليوم اللي تشتغل بيه', nDays(activeDays), nDays(DAYS[range]), duration(total / activeDays))}
            </span>
          )}
        </Card>
        <Card>
          <span className="ft-section-title">{tr('حسب المشروع')}</span>
          {byProject.length ? (
            <ul className="flex flex-col gap-2.5">
              {byProject.map(([id, m]) => (
                <li key={id} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="truncate">{projects.find((p) => p.id === id)?.name ?? tr('بدون مشروع')}</span>
                    <span className="text-muted ft-mono shrink-0 text-[12px]">{duration(m)}</span>
                  </div>
                  <span className="bg-hover h-1.5 overflow-hidden rounded-full">
                    <span className="bg-accent block h-full rounded-full" style={{ width: `${(m / maxProject) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted text-[13px]">{inRange.length ? '' : tr('ماكو تركيز بهالمدة بعد. أول جلسة تبين هنا.')}</p>
          )}
          {sessions > 0 && <span className="text-faint text-[12px]">{nSessions(sessions)}</span>}
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
        <Card>
          <span className="ft-section-title">{tr('آخر 13 أسبوع')}</span>
          <Heatmap daily={daily} />
        </Card>
        <LifeWeek days={DAYS[range] === 1 ? 7 : DAYS[range]} />
      </div>

      <Insights range={range} />

      {adding && <AddTime onClose={() => setAdding(false)} />}
    </div>
  );
}

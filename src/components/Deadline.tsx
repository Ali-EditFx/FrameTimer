/** الديدلاين: اختياري لكل مشروع (لا للقوائم العامة). يطلع العداد وهل يكفي الوقت. */
import { useState } from 'react';
import { CalendarClock, HeartHandshake, X } from 'lucide-react';
import { useForecast } from '@/hooks/useForecast';
import { deadlineInfo, endOfDay, toDateInput, type DeadlineInfo } from '@/lib/deadline';
import { duration, nDays, tr } from '@/lib/i18n';
import { isList } from '@/lib/spaces';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';

/** معلومات ديدلاين المشروع النشط (null إذا قائمة عامة أو بدون ديدلاين) */
export function useDeadline(): (DeadlineInfo & { deadline: number }) | null {
  const project = useProjectStore(selectActiveProject);
  const hours = useProjectStore((s) => s.workHoursPerDay);
  const f = useForecast();
  if (!project?.deadline || isList(project)) return null;
  return { ...deadlineInfo(project.deadline, f.open.length ? f.workMs : 0, hours, f.now), deadline: project.deadline };
}

export const timeLeft = (hoursLeft: number) => (hoursLeft >= 24 ? nDays(Math.floor(hoursLeft / 24)) : duration(Math.max(0, hoursLeft) * 60));

const TONE = { ok: 'var(--ft-success)', tight: 'var(--ft-warning)', late: 'var(--ft-danger)', passed: 'var(--ft-text-faint)' };

export function statusText(d: DeadlineInfo): string {
  if (d.status === 'passed') return tr('الديدلاين فات — حدّد يوم جديد إذا تحتاج');
  if (d.status === 'ok') return tr('مرتاح — تحتاج {0} من {1} شغل متاحة', duration(d.neededHours * 60), duration(d.capacityHours * 60));
  if (d.status === 'tight') return tr('ضيّق شوية — تحتاج {0} من {1}', duration(d.neededHours * 60), duration(d.capacityHours * 60));
  return tr('بهالمعدل ما يكفي — تحتاج {0} وعندك {1}. خفّف مهام أو زيد ساعات اليوم', duration(d.neededHours * 60), duration(d.capacityHours * 60));
}

/** سطر صغير: العداد + الحالة + اقتراح التهدئة إذا قرب */
export function DeadlineLine() {
  const d = useDeadline();
  const go = useAppStore((s) => s.go);
  if (!d) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
      <CalendarClock size={14} style={{ color: TONE[d.status] }} />
      <span className="font-medium" style={{ color: TONE[d.status] }}>
        {d.status === 'passed' ? tr('فات') : tr('باقي {0}', timeLeft(d.hoursLeft))}
      </span>
      <span className="text-muted">{statusText(d)}</span>
      {d.status !== 'passed' && (d.hoursLeft <= 24 || d.status !== 'ok') && (
        <button type="button" className="text-accent inline-flex items-center gap-1 hover:underline" onClick={() => go('calm')}>
          <HeartHandshake size={13} />
          {tr('تحتاج تهدئة؟')}
        </button>
      )}
    </div>
  );
}

/** زر تحديد الديدلاين للمشروع النشط */
export function DeadlinePicker() {
  const project = useProjectStore(selectActiveProject);
  const setDeadline = useProjectStore((s) => s.setDeadline);
  const [open, setOpen] = useState(false);
  if (!project || isList(project)) return null;

  if (!open && !project.deadline) {
    return (
      <button type="button" className="ft-btn ft-btn-ghost" onClick={() => setOpen(true)} title={tr('اختياري')}>
        <CalendarClock size={15} />
        {tr('ديدلاين')}
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1">
      <CalendarClock size={15} className="text-accent" />
      <input
        type="date"
        className="ft-input w-40!"
        aria-label={tr('الديدلاين')}
        min={toDateInput(Date.now())}
        value={project.deadline ? toDateInput(project.deadline) : ''}
        autoFocus={open && !project.deadline}
        onChange={(e) => setDeadline(project.id, e.target.value ? endOfDay(e.target.value) : undefined)}
      />
      <button
        type="button"
        className="ft-btn ft-btn-ghost ft-icon-btn"
        aria-label={tr('شيل الديدلاين')}
        onClick={() => {
          setDeadline(project.id, undefined);
          setOpen(false);
        }}
      >
        <X size={14} />
      </button>
    </span>
  );
}

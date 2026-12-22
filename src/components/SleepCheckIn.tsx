/** سؤال بداية اليوم: شوكت نمت وشوكت كعدت؟ — للنوم المتلخبط، ينحسب من كعدتك مو من الساعة. */
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui';
import { bedtimeOf } from '@/lib/forecast';
import { clockTime, duration, tr } from '@/lib/i18n';
import { dayPart, resolveSleep, toClock, type DayPart } from '@/lib/sleep';
import { onTimerEvent } from '@/store/useTimerStore';
import { useForecastStore } from '@/store/useForecastStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';

const HOUR = 3_600_000;
const PART: Record<DayPart, string> = {
  dawn: tr('فجراً'),
  morning: tr('صباحاً'),
  noon: tr('ظهراً'),
  evening: tr('عصراً'),
  night: tr('ليلاً'),
};

export function SleepCheckIn() {
  const open = useWellbeingStore((s) => s.sleepOpen);
  const energyOpen = useWellbeingStore((s) => s.energyOpen);

  // أول فتح باليوم، أو أول جلسة إذا البرنامج بقى مفتوح من البارحة
  useEffect(() => {
    const ask = () => {
      const w = useWellbeingStore.getState();
      if (w.needsSleepCheck()) w.openSleep();
    };
    const t = setTimeout(ask, 1200);
    const off = onTimerEvent((e) => e.type === 'started' && e.mode === 'focus' && ask());
    return () => (clearTimeout(t), off());
  }, []);

  return open && !energyOpen ? <SleepDialog /> : null;
}

function SleepDialog() {
  const last = useWellbeingStore((s) => s.sleepLog[0]);
  const closeSleep = useWellbeingStore((s) => s.closeSleep);
  const sleepHours = useForecastStore((s) => s.sleepHours);
  const [now] = useState(() => Date.now());
  const recent = last && now - last.wokeAt < 20 * HOUR ? last : null;
  const [slept, setSlept] = useState(() => toClock(recent?.sleptAt ?? now - 9 * HOUR));
  const [woke, setWoke] = useState(() => toClock(recent?.wokeAt ?? now - HOUR));
  const ready = !!slept && !!woke;
  const r = ready ? resolveSleep(slept, woke, now) : null;
  const sleptFor = r ? (r.wokeAt - r.sleptAt) / HOUR : 0;
  const awakeFor = r ? (now - r.wokeAt) / HOUR : 0;

  return (
    <Modal label={tr('صباح الخير، بأي وقت كان')} onClose={() => closeSleep(null)} width="max-w-md">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="ft-section-title">{tr('شوكت نمت؟')}</span>
          <input type="time" className="ft-input h-11! text-[16px]!" value={slept} onChange={(e) => setSlept(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="ft-section-title">{tr('شوكت كعدت؟')}</span>
          <input type="time" className="ft-input h-11! text-[16px]!" value={woke} onChange={(e) => setWoke(e.target.value)} />
        </label>
      </div>
      {r && (
        <div className="ft-inset flex flex-col gap-1 p-3 text-[13.5px] leading-relaxed">
          <span>{tr('نمت {0} · كاعد من {1} · دا تبلش {2}', duration(sleptFor * 60), duration(awakeFor * 60), PART[dayPart(now)])}</span>
          <span className="text-muted text-[12.5px]">{tr('نومك الجاي تقريباً {0}', clockTime(bedtimeOf(r.wokeAt, sleepHours * HOUR), now))}</span>
          {sleptFor < 5 && <span className="text-warn text-[12.5px]">{tr('نومك قليل — خلي الشغل الصعب أول، واستراحاتك أطول.')}</span>}
          {awakeFor > 16 && <span className="text-warn text-[12.5px]">{tr('صارلك هواي كاعد — النوم هسه يفيد الشغل أكثر من جلسة زايدة.')}</span>}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" className="ft-btn ft-btn-primary flex-1" disabled={!r} onClick={() => r && closeSleep(r)}>
          {tr('تمام')}
        </button>
        <button type="button" className="ft-btn ft-btn-ghost" onClick={() => closeSleep(null)}>
          {tr('تخطي')}
        </button>
      </div>
    </Modal>
  );
}

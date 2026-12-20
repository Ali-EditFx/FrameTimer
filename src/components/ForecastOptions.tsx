/** شلون نحسب «متى أخلص؟»: مع الراحات، بدونها، بدون أي توقف، أو يوم واقعي بنوم ولعب. */
import { Moon } from 'lucide-react';
import { bedtimeOf } from '@/lib/forecast';
import { clockTime, duration, tr } from '@/lib/i18n';
import { useForecastStore } from '@/store/useForecastStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import type { ForecastMode } from '@/types/app';

const HOUR = 3_600_000;
const MODES: Array<{ id: ForecastMode; label: string }> = [
  { id: 'breaks', label: tr('شغل مع الراحات') },
  { id: 'no_breaks', label: tr('بدون استراحات (بس نوم)') },
  { id: 'nonstop', label: tr('بدون أي توقف') },
  { id: 'real', label: tr('يوم واقعي: نوم وراحة ولعب') },
];
const SLEEP = [5, 6, 7, 8, 9, 10];
const REST = [0, 10, 30, 60, 120];
const PLAY = [0, 60, 120, 180, 240, 300];

function Choice({ label, value, options, format, onChange }: { label: string; value: number; options: number[]; format(v: number): string; onChange(v: number): void }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-faint text-[11px]">{label}</span>
      <select className="ft-input h-8! px-2! text-[12px]!" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map((o) => (
          <option key={o} value={o}>
            {format(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ForecastOptions() {
  const s = useForecastStore();
  const wokeAt = useWellbeingStore((w) => w.sleepLog[0]?.wokeAt);
  const openSleep = useWellbeingStore((w) => w.openSleep);
  const awake = wokeAt && Date.now() - wokeAt < 24 * HOUR ? wokeAt : null;
  const sleeps = s.mode === 'real' || s.mode === 'no_breaks';
  const off = (m: number) => (m ? duration(m) : tr('بدون'));
  return (
    <div className="flex flex-col gap-2">
      <select className="ft-input h-8! text-[12.5px]!" value={s.mode} aria-label={tr('طريقة حساب الوقت')} onChange={(e) => s.set({ mode: e.target.value as ForecastMode })}>
        {MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
      {sleeps && (
        <div className="flex gap-2">
          <Choice label={tr('نوم')} value={s.sleepHours} options={SLEEP} format={(h) => duration(h * 60)} onChange={(sleepHours) => s.set({ sleepHours })} />
          {s.mode === 'real' && (
            <>
              <Choice label={tr('راحة')} value={s.restMinutes} options={REST} format={off} onChange={(restMinutes) => s.set({ restMinutes })} />
              <Choice label={tr('لعب')} value={s.playMinutes} options={PLAY} format={off} onChange={(playMinutes) => s.set({ playMinutes })} />
            </>
          )}
        </div>
      )}
      <button type="button" className="text-muted hover:text-fg flex items-center gap-1.5 text-start text-[12px]" onClick={openSleep}>
        <Moon size={13} className="text-accent shrink-0" />
        {awake
          ? tr('كاعد من {0} · نومك الجاي تقريباً {1}', clockTime(awake), clockTime(bedtimeOf(awake, s.sleepHours * HOUR)))
          : tr('شوكت كعدت؟ حتى نحسب موعد نومك')}
      </button>
    </div>
  );
}

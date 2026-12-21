/**
 * AmbientMixer — لوحة الخلط الصوتي الزجاجية:
 *  - تسجيلات طبيعة وأماكن حقيقية + ضوضاء تركيز مولّدة، كل قناة بشريط مستوى مستقل.
 *  - لا شيء يعمل تلقائياً: نقرة على القناة أو تحريك شريطها يشغّلها، والشريط على الصفر يوقفها.
 *  - «آخر مزيج» يعيد مجموعتك المفضلة بنقرة. كتم سريع وإيقاف الكل ومستوى عام.
 *  - قسم المنبه: النغمة، شريط مستوى مستقل (بحماية Limiter)، التكرار، تجربة، إيقاف فوري.
 * يُصدّر أيضاً AlarmRingingBar: شريط عائم «إيقاف المنبه» أثناء الرنين.
 */
import { useState, useSyncExternalStore, type CSSProperties } from 'react';
import {
  AirVent,
  Fan,
  Mountain,
  Plane,
  Shell,
  AudioLines,
  AudioWaveform,
  BellRing,
  CassetteTape,
  ChevronDown,
  CloudRain,
  Coffee,
  Droplets,
  Flame,
  History,
  Loader2,
  Lock,
  Play,
  ShieldCheck,
  Square,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AmbientSoundId } from '@/types/app';
import { AMBIENT_BY_ID, AMBIENT_SOUNDS, type AmbientGroup, type AmbientSoundMeta } from '@/audio/noiseEngine';
import {
  ALARM_TONES,
  ALARM_TONE_BY_ID,
  getAlarmState,
  onAlarmStateChange,
  previewAlarm,
  stopAlarm,
} from '@/audio/alarmEngine';
import { isSoundUnlocked, useAudioStore } from '@/store/useAudioStore';
import { useAppStore } from '@/store/useAppStore';
import { tr } from '@/lib/i18n';

const ICONS: Record<AmbientSoundId, LucideIcon> = {
  rain: CloudRain,
  ocean: Waves,
  stream: Droplets,
  forest: Trees,
  wind: Wind,
  fire: Flame,
  cafe: Coffee,
  brown: AudioWaveform,
  pink: AudioLines,
  tape_hiss: CassetteTape,
  room_tone: AirVent,
  fan: Fan,
  airplane: Plane,
  waterfall: Mountain,
  underwater: Shell,
};

const GROUPS: Array<{ id: AmbientGroup; title: string; hint: string }> = [
  { id: 'nature', title: tr('طبيعة وأماكن'), hint: tr('تسجيلات حقيقية') },
  { id: 'noise', title: tr('ضوضاء التركيز'), hint: tr('تعزل ضجيج المكان') },
];

/** حالة المنبه الحية */
export function useAlarmState() {
  return useSyncExternalStore(onAlarmStateChange, getAlarmState);
}

/* ============================================================
 * شريط المستوى
 * ============================================================ */

function LevelSlider({
  value,
  onChange,
  label,
  off = false,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  off?: boolean;
}) {
  const pct = Math.round(value * 100);
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={1}
      value={pct}
      onChange={(e) => onChange(Number(e.target.value) / 100)}
      className="ft-range"
      data-off={off}
      aria-label={label}
      aria-valuetext={`${pct}%`}
      style={{ '--fill': `${pct}%` } as CSSProperties}
    />
  );
}

/* ============================================================
 * قناة
 * ============================================================ */

function ChannelCard({ sound }: { sound: AmbientSoundMeta }) {
  const on = useAudioStore((s) => !!s.playing[sound.id]);
  const loading = useAudioStore((s) => !!s.loading[sound.id]);
  const volume = useAudioStore((s) => s.channelVolumes[sound.id]);
  const muted = useAudioStore((s) => s.muted);
  const toggle = useAudioStore((s) => s.toggleChannel);
  const setVolume = useAudioStore((s) => s.setChannelVolume);
  const Icon = ICONS[sound.id];

  return (
    <div
      className={`ft-inset flex flex-col gap-0.5 px-2.5 pt-2 pb-1 transition-colors ${on ? 'border-accent/45! bg-accent-soft!' : ''}`}
      title={sound.description}
    >
      <button
        type="button"
        className={`flex min-w-0 items-center gap-2 text-start text-[12.5px] ${on ? 'text-fg' : 'text-muted hover:text-fg'}`}
        onClick={() => toggle(sound.id)}
        aria-pressed={on}
        aria-label={on ? tr('إيقاف {0}', sound.label) : tr('تشغيل {0}', sound.label)}
      >
        <Icon size={14} strokeWidth={1.6} className={`shrink-0 ${on ? 'text-accent' : ''}`} />
        <span className="min-w-0 flex-1 truncate">{sound.label}</span>
        {on ? (
          loading ? (
            <Loader2 size={12} className="text-accent shrink-0 animate-spin" aria-label={tr('جاري التحميل')} />
          ) : muted ? (
            <VolumeX size={12} strokeWidth={1.8} className="text-faint shrink-0" aria-label={tr('مكتوم')} />
          ) : (
            <span className="ft-eq shrink-0" aria-hidden>
              <span />
              <span />
              <span />
            </span>
          )
        ) : (
          <Play size={11} strokeWidth={2} className="text-faint shrink-0" />
        )}
      </button>
      <div className="flex items-center gap-1.5">
        <LevelSlider value={volume} onChange={(v) => setVolume(sound.id, v)} label={tr('مستوى {0}', sound.label)} off={!on} />
        <span className={`ft-mono w-7 shrink-0 text-end text-[10.5px] ${on ? 'text-muted' : 'text-faint'}`}>{Math.round(volume * 100)}</span>
      </div>
    </div>
  );
}

/* ============================================================
 * إعدادات المنبه
 * ============================================================ */

function AlarmSection() {
  const [open, setOpen] = useState(false);
  const tone = useAudioStore((s) => s.alarmTone);
  const volume = useAudioStore((s) => s.alarmVolume);
  const repeat = useAudioStore((s) => s.alarmRepeat);
  const unlocked = useAudioStore((s) => s.unlockedPremium);
  const setTone = useAudioStore((s) => s.setAlarmTone);
  const setVolume = useAudioStore((s) => s.setAlarmVolume);
  const setRepeat = useAudioStore((s) => s.setAlarmRepeat);
  const alarm = useAlarmState();

  return (
    <div className="border-line border-t pt-2">
      <button
        type="button"
        className="flex w-full items-center gap-2 py-1 text-start"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <BellRing size={14} strokeWidth={1.6} className={alarm.ringing ? 'text-warn' : 'text-muted'} />
        <span className="ft-section-title">{tr('المنبه')}</span>
        <span className="text-faint min-w-0 flex-1 truncate text-[11.5px]">
          {ALARM_TONE_BY_ID[tone]?.label} · <span className="ft-mono">{Math.round(volume * 100)}%</span>
          {repeat && tr(' · متكرر')}
        </span>
        <ChevronDown size={14} strokeWidth={1.6} className={`text-faint transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mt-1.5 flex flex-col gap-2.5" style={{ animation: 'ft-fade-in var(--ft-dur) var(--ft-ease)' }}>
          <select className="ft-input" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)} aria-label={tr('نغمة المنبه')}>
            {ALARM_TONES.map((t) => {
              const locked = !isSoundUnlocked(t.id, unlocked);
              return (
                <option key={t.id} value={t.id} disabled={locked}>
                  {t.label}
                  {locked ? tr(' — حصري في المتجر') : ` — ${t.description}`}
                </option>
              );
            })}
          </select>

          <div className="flex items-center gap-2.5">
            <span className="text-muted shrink-0 text-[12px]">{tr('مستوى المنبه')}</span>
            <LevelSlider value={volume} onChange={setVolume} label={tr('مستوى المنبه')} />
            <span className="ft-mono text-faint w-9 shrink-0 text-end text-[11.5px]">{Math.round(volume * 100)}%</span>
          </div>

          <p className="text-faint flex items-start gap-1.5 text-[11.5px] leading-relaxed">
            <ShieldCheck size={13} strokeWidth={1.7} className="text-ok mt-0.5 shrink-0" />
            {tr('محمي بـ Limiter وسقف أمان ثابت — لن يؤذي أذنك حتى لو كان صوت Windows والسماعات على 100%.')}
          </p>

          <label className="text-muted flex items-center gap-2 text-[12.5px]">
            <input type="checkbox" className="accent-accent h-3.5 w-3.5" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            {tr('تكرار كل 10 ثوانٍ حتى أوقفه يدوياً')}
          </label>

          <div className="flex gap-2">
            <button type="button" className="ft-btn flex-1" onClick={() => previewAlarm(tone)}>
              <Play size={14} strokeWidth={1.8} />
              {tr('تجربة')}
            </button>
            <button type="button" className="ft-btn flex-1" onClick={stopAlarm} disabled={!alarm.ringing}>
              <Square size={13} strokeWidth={1.8} />
              {tr('إيقاف')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
 * اللوحة
 * ============================================================ */

export function AmbientMixer() {
  const unlocked = useAudioStore((s) => s.unlockedPremium);
  const playing = useAudioStore((s) => s.playing);
  const lastMix = useAudioStore((s) => s.lastMix);
  const muted = useAudioStore((s) => s.muted);
  const masterVolume = useAudioStore((s) => s.masterVolume);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const stopAll = useAudioStore((s) => s.stopAll);
  const playLastMix = useAudioStore((s) => s.playLastMix);
  const setMasterVolume = useAudioStore((s) => s.setMasterVolume);
  const openModal = useAppStore((s) => s.openModal);

  const available = AMBIENT_SOUNDS.filter((s) => isSoundUnlocked(s.id, unlocked));
  const locked = AMBIENT_SOUNDS.filter((s) => !isSoundUnlocked(s.id, unlocked));
  const playingCount = available.filter((s) => playing[s.id]).length;
  const mix = lastMix.filter((id) => isSoundUnlocked(id, unlocked));

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <span className="ft-section-title">{tr('الأصوات المحيطية')}</span>
        {playingCount > 0 && (
          <span className="text-faint text-[11px]">{playingCount === 1 ? tr('قناة تعمل') : playingCount === 2 ? tr('قناتان تعملان') : tr('{0} قنوات تعمل', playingCount)}</span>
        )}
        <div className="flex-1" />
        {playingCount > 0 && (
          <button type="button" className="ft-btn ft-btn-ghost h-7! gap-1! px-2! text-[12px]!" onClick={stopAll} title={tr('إيقاف كل القنوات')}>
            <Square size={11} strokeWidth={2} />
            {tr('إيقاف الكل')}
          </button>
        )}
        <button
          type="button"
          className={`ft-btn ft-btn-ghost ft-icon-btn h-7! w-7! ${muted ? 'text-warn!' : ''}`}
          onClick={toggleMute}
          aria-pressed={muted}
          title={muted ? tr('إلغاء الكتم') : tr('كتم سريع')}
          aria-label={muted ? tr('إلغاء الكتم') : tr('كتم سريع')}
        >
          {muted ? <VolumeX size={15} strokeWidth={1.7} /> : <Volume2 size={15} strokeWidth={1.7} />}
        </button>
      </div>

      {playingCount === 0 && (
        <div className="flex items-center gap-2">
          <p className="text-faint min-w-0 flex-1 text-[11.5px] leading-relaxed">
            {tr('اختر صوتاً أو حرّك شريطه وامزج كما تحب — لا شيء يعمل تلقائياً.')}
          </p>
          {mix.length > 0 && (
            <button
              type="button"
              className="ft-btn h-7! shrink-0 gap-1! px-2! text-[12px]!"
              onClick={playLastMix}
              title={tr('تشغيل: {0}', mix.map((id) => AMBIENT_BY_ID[id].label).join(' + '))}
            >
              <History size={12} strokeWidth={1.8} />
              {tr('آخر مزيج')}
            </button>
          )}
        </div>
      )}

      {GROUPS.map((group) => {
        const sounds = available.filter((s) => s.group === group.id);
        if (!sounds.length) return null;
        return (
          <div key={group.id} className="flex flex-col gap-1.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted text-[11.5px] font-medium">{group.title}</span>
              <span className="text-faint text-[10.5px]">· {group.hint}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {sounds.map((s) => (
                <ChannelCard key={s.id} sound={s} />
              ))}
            </div>
          </div>
        );
      })}

      {locked.length > 0 && (
        <button
          type="button"
          className="text-faint hover:text-muted flex items-center gap-1.5 text-start text-[11.5px] transition-colors"
          onClick={() => openModal('shop')}
          title={tr('افتح الأصوات الحصرية بالنقاط')}
        >
          <Lock size={11} strokeWidth={1.8} className="shrink-0" />
          <span className="truncate">{tr('حصري في المتجر:')} {locked.map((s) => s.label).join(' · ')}</span>
        </button>
      )}

      <div className="flex items-center gap-2.5">
        <span className="text-muted shrink-0 text-[12px]">{tr('المستوى العام')}</span>
        <LevelSlider value={masterVolume} onChange={setMasterVolume} label={tr('المستوى العام للأصوات المحيطية')} off={muted} />
        <span className="ft-mono text-faint w-9 shrink-0 text-end text-[11.5px]">{muted ? '—' : `${Math.round(masterVolume * 100)}%`}</span>
      </div>

      <AlarmSection />
    </div>
  );
}

/* ============================================================
 * شريط الرنين العائم
 * ============================================================ */

/** يظهر أعلى النافذة أثناء رنين المنبه الحقيقي (فوق «وين وصلت؟» ومدرب الاستراحة) */
export function AlarmRingingBar() {
  const alarm = useAlarmState();
  if (!alarm.ringing || alarm.preview) return null;

  return (
    <div
      className="fixed inset-x-0 z-[70] flex justify-center px-4"
      style={{ top: 'calc(var(--ft-titlebar-h) + 10px)', animation: 'ft-fade-in var(--ft-dur) var(--ft-ease)' }}
      role="alert"
    >
      <div className="ft-glass flex items-center gap-3 py-2 ps-4 pe-2" style={{ background: 'var(--ft-bg-elevated)' }}>
        <BellRing size={16} strokeWidth={1.7} className="text-warn" />
        <span className="text-[13px]">{tr('انتهى الوقت — المنبه يرن')}</span>
        <button type="button" className="ft-btn ft-btn-primary h-8!" onClick={stopAlarm}>
          <Square size={12} strokeWidth={2} />
          {tr('إيقاف المنبه')}
        </button>
      </div>
    </div>
  );
}

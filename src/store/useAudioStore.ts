/**
 * متجر الصوت: مستويات القنوات، الكتم، إعدادات المنبه، تفضيلات التنفس، والأصوات الحصرية المفتوحة.
 * المتجر هو مصدر الإعدادات؛ المحركان (noiseEngine / alarmEngine) يُهيَّآن منه تلقائياً.
 * حالة التشغيل لا تُحفظ عمداً: لا شيء يبدأ من تلقاء نفسه — فقط بنقرة أو بتحريك الشريط.
 * «آخر مزيج» يُحفظ ليُعاد بنقرة واحدة (لا يُشغَّل تلقائياً أبداً).
 * (الحفظ في ملف userData عبر storage.ts — Debounce 500ms)
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import type { AlarmToneId, AmbientSoundId, BreathingPattern } from '@/types/app';
import {
  AMBIENT_BY_ID,
  AMBIENT_SOUNDS,
  DEFAULT_CHANNEL_VOLUME,
  DEFAULT_MASTER_VOLUME,
  configureAmbient,
  onAmbientEvent,
  setChannelPlaying,
  setChannelVolume,
  setMasterVolume,
  setMuted,
  stopAllChannels,
} from '@/audio/noiseEngine';
import { ALARM_TONE_BY_ID, configureAlarm } from '@/audio/alarmEngine';

export type PremiumSoundId = AmbientSoundId | AlarmToneId;
export type BreathingMinutes = 1 | 3 | 5;

const DEFAULT_TONE: AlarmToneId = 'studio_bell';

interface AudioState {
  channelVolumes: Record<AmbientSoundId, number>;
  /** القنوات المشغّلة الآن (غير محفوظة) */
  playing: Partial<Record<AmbientSoundId, boolean>>;
  /** تسجيلات قيد التحميل (أول تشغيل) */
  loading: Partial<Record<AmbientSoundId, boolean>>;
  /** آخر مجموعة قنوات شغّلها المستخدم (تُعاد بنقرة) */
  lastMix: AmbientSoundId[];
  masterVolume: number;
  muted: boolean;

  alarmTone: AlarmToneId;
  alarmVolume: number;
  alarmRepeat: boolean;

  breathCue: boolean;
  breathPattern: BreathingPattern;
  breathMinutes: BreathingMinutes;

  /** الأصوات والنغمات الحصرية المفتوحة من المتجر (الخطوة 7 تستدعي unlockPremium) */
  unlockedPremium: PremiumSoundId[];

  toggleChannel(id: AmbientSoundId): void;
  /** تحريك الشريط: 0 ⇒ إيقاف القناة، أكبر من 0 على قناة متوقفة ⇒ تشغيلها */
  setChannelVolume(id: AmbientSoundId, volume: number): void;
  playLastMix(): void;
  setMasterVolume(volume: number): void;
  toggleMute(): void;
  stopAll(): void;

  setAlarmTone(tone: AlarmToneId): void;
  setAlarmVolume(volume: number): void;
  setAlarmRepeat(repeat: boolean): void;

  setBreathCue(on: boolean): void;
  setBreathPrefs(pattern: BreathingPattern, minutes: BreathingMinutes): void;

  unlockPremium(id: PremiumSoundId): void;
  /** رجّع الشراء: الصوت ينقفل ويوقف */
  lockPremium(id: PremiumSoundId): void;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/** المزيج الحالي إن وُجد، وإلا يبقى آخر مزيج محفوظاً */
function mixOf(playing: Partial<Record<AmbientSoundId, boolean>>, previous: AmbientSoundId[]): AmbientSoundId[] {
  const now = (Object.keys(playing) as AmbientSoundId[]).filter((id) => playing[id]);
  return now.length ? now : previous;
}

const DEFAULT_VOLUMES = Object.fromEntries(AMBIENT_SOUNDS.map((s) => [s.id, DEFAULT_CHANNEL_VOLUME])) as Record<
  AmbientSoundId,
  number
>;
/** عند تشغيل قناة شريطها على الصفر */
const MIN_AUDIBLE = 0.35;

/** هل الصوت/النغمة متاح (مجاني أو مفتوح من المتجر)؟ */
export function isSoundUnlocked(id: PremiumSoundId, unlocked: PremiumSoundId[]): boolean {
  const meta = id in AMBIENT_BY_ID ? AMBIENT_BY_ID[id as AmbientSoundId] : ALARM_TONE_BY_ID[id as AlarmToneId];
  return !!meta && (!meta.premium || unlocked.includes(id));
}

export const useAudioStore = create<AudioState>()(
  persist(
    (set, get) => ({
      channelVolumes: { ...DEFAULT_VOLUMES },
      playing: {},
      loading: {},
      lastMix: [],
      masterVolume: DEFAULT_MASTER_VOLUME,
      muted: false,

      alarmTone: DEFAULT_TONE,
      alarmVolume: 0.7,
      alarmRepeat: false,

      breathCue: true,
      breathPattern: 'box',
      breathMinutes: 3,

      unlockedPremium: [],

      toggleChannel(id) {
        const s = get();
        if (!isSoundUnlocked(id, s.unlockedPremium)) return;
        const next = !s.playing[id];
        // تشغيل قناة شريطها على الصفر ⇒ مستوى مسموع هادئ
        if (next && s.channelVolumes[id] < 0.02) {
          setChannelVolume(id, MIN_AUDIBLE);
          set({ channelVolumes: { ...s.channelVolumes, [id]: MIN_AUDIBLE } });
        }
        setChannelPlaying(id, next);
        // تشغيل قناة أثناء الكتم = فك الكتم (وإلا يظن المستخدم أن الصوت معطل)
        if (next && s.muted) setMuted(false);
        const playing = { ...s.playing, [id]: next };
        // آخر مزيج = القنوات العاملة الآن؛ إيقاف آخر قناة أو «إيقاف الكل» لا يمسحه
        set({ playing, muted: next ? false : s.muted, lastMix: mixOf(playing, s.lastMix) });
      },

      setChannelVolume(id, volume) {
        const v = clamp01(volume);
        const s = get();
        setChannelVolume(id, v);
        set({ channelVolumes: { ...s.channelVolumes, [id]: v } });
        const on = !!s.playing[id];
        if (v === 0 && on) get().toggleChannel(id);
        else if (v > 0 && !on && isSoundUnlocked(id, s.unlockedPremium)) get().toggleChannel(id);
      },

      playLastMix() {
        const s = get();
        for (const id of s.lastMix) {
          if (!s.playing[id] && isSoundUnlocked(id, s.unlockedPremium) && id in AMBIENT_BY_ID) get().toggleChannel(id);
        }
      },

      setMasterVolume(volume) {
        const v = clamp01(volume);
        setMasterVolume(v);
        set({ masterVolume: v });
      },

      toggleMute() {
        const muted = !get().muted;
        setMuted(muted);
        set({ muted });
      },

      stopAll() {
        stopAllChannels();
        set({ playing: {}, loading: {} });
      },

      setAlarmTone(tone) {
        if (!isSoundUnlocked(tone, get().unlockedPremium)) return;
        configureAlarm({ tone });
        set({ alarmTone: tone });
      },

      setAlarmVolume(volume) {
        const v = clamp01(volume);
        configureAlarm({ volume: v });
        set({ alarmVolume: v });
      },

      setAlarmRepeat(repeat) {
        configureAlarm({ repeatUntilStopped: repeat });
        set({ alarmRepeat: repeat });
      },

      setBreathCue: (breathCue) => set({ breathCue }),
      setBreathPrefs: (breathPattern, breathMinutes) => set({ breathPattern, breathMinutes }),

      unlockPremium(id) {
        set((s) => (s.unlockedPremium.includes(id) ? s : { unlockedPremium: [...s.unlockedPremium, id] }));
      },

      lockPremium(id) {
        if (id in AMBIENT_BY_ID && get().playing[id as AmbientSoundId]) get().toggleChannel(id as AmbientSoundId);
        set((s) => ({ unlockedPremium: s.unlockedPremium.filter((x) => x !== id) }));
      },
    }),
    {
      name: 'ft-audio-v1',
      version: 2,
      storage: createJSONStorage(() => fileStateStorage),
      // v2: أصوات حقيقية بمعايرة جديدة ⇒ المستويات القديمة (كانت عالية) تعود للافتراضي الهادئ
      migrate: (persisted, version) => {
        const p = { ...((persisted ?? {}) as Record<string, unknown>) };
        if (version < 2) {
          delete p.channelVolumes;
          delete p.masterVolume;
        }
        return p as unknown as AudioState;
      },
      partialize: (s) => ({
        channelVolumes: s.channelVolumes,
        masterVolume: s.masterVolume,
        lastMix: s.lastMix,
        alarmTone: s.alarmTone,
        alarmVolume: s.alarmVolume,
        alarmRepeat: s.alarmRepeat,
        breathCue: s.breathCue,
        breathPattern: s.breathPattern,
        breathMinutes: s.breathMinutes,
        unlockedPremium: s.unlockedPremium,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AudioState>;
        return {
          ...current,
          ...p,
          channelVolumes: { ...DEFAULT_VOLUMES, ...(p.channelVolumes ?? {}) },
          lastMix: Array.isArray(p.lastMix) ? p.lastMix.filter((id) => id in AMBIENT_BY_ID) : [],
        };
      },
    },
  ),
);

/** تهيئة المحركين من الإعدادات المحفوظة (مرة واحدة عند تحميل الوحدة) */
function applyToEngines(s: AudioState): void {
  configureAmbient({ volumes: s.channelVolumes, masterVolume: s.masterVolume, muted: s.muted });
  const tone = isSoundUnlocked(s.alarmTone, s.unlockedPremium) ? s.alarmTone : DEFAULT_TONE;
  configureAlarm({ tone, volume: s.alarmVolume, repeatUntilStopped: s.alarmRepeat });
}

applyToEngines(useAudioStore.getState());

/** حالة التحميل والأخطاء من المحرك ⇒ الواجهة */
onAmbientEvent((e) => {
  const s = useAudioStore.getState();
  if (e.type === 'loading') {
    useAudioStore.setState({ loading: { ...s.loading, [e.id]: true } });
    return;
  }
  const loading = { ...s.loading, [e.id]: false };
  if (e.type === 'error') {
    console.warn('[ambient]', e.id, e.error);
    useAudioStore.setState({ loading, playing: { ...s.playing, [e.id]: false } });
  } else {
    useAudioStore.setState({ loading });
  }
});

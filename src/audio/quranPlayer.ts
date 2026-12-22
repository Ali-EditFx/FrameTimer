/** مشغل التلاوة: يبقى شغّال بالخلفية مهما غيّرت الصفحة، ويكمل للسورة الجاية. */
import { create } from 'zustand';
import { RECITERS } from '@/data/quranMeta';
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useFaithStore } from '@/store/useFaithStore';
import { imageUrl } from '@/components/ui';

interface PlayerState {
  /** 1..114 — null = ماكو شي */
  surah: number | null;
  playing: boolean;
  loading: boolean;
  time: number;
  duration: number;
  volume: number;
  repeat: boolean;
  rate: number;
  /** رقم الآية التي يتلوها القارئ الآن (من توقيتات mp3quran)، null إن لم تتوفر */
  ayah: number | null;
  play(surah: number): Promise<void>;
  toggle(): void;
  seek(t: number): void;
  stop(): void;
  setVolume(v: number): void;
  setRepeat(v: boolean): void;
  setRate(v: number): void;
}

const audio = typeof Audio === 'undefined' ? null : new Audio();
let lastTick = 0;

/** رقم القارئ في واجهة توقيت الآيات المفتوحة بموقع mp3quran.net */
const TIMING_READ: Record<string, number> = {
  'mishary-alafasy': 123,
  'mahmoud-husary': 118,
  'muhammad-minshawi': 112,
  'abdulbasit-abdulsamad': 53,
  'maher-muaiqly': 102,
  'yasser-dosari': 92,
  'abdulrahman-sudais': 54,
  'abubakr-shatri': 4,
  'ahmad-ajmi': 5,
  'saad-ghamdi': 30,
  'saud-shuraim': 31,
  'abdullah-basfar': 60,
  'abdullah-juhani': 62,
  'ali-hudhaifi': 74,
  'ali-jaber': 76,
  'nasser-qatami': 86,
  'muhammad-tablawi': 106,
  'muhammad-ayyub': 109,
  'mahmoud-banna': 121,
  'raad-kurdi': 221,
};
/** بدايات الآيات بالمللي ثانية للسورة الجارية */
let timing: { ayah: number; start: number }[] = [];
const timingCache = new Map<string, { ayah: number; start: number }[]>();
async function loadTiming(reciter: string, surah: number) {
  timing = [];
  const read = TIMING_READ[reciter];
  if (!read) return;
  const key = `${read}:${surah}`;
  let t = timingCache.get(key);
  if (!t) {
    try {
      const res = await fetch(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${read}`, { signal: AbortSignal.timeout(12_000) });
      const rows = (await res.json()) as { ayah: number; start_time: number }[];
      t = Array.isArray(rows) ? rows.filter((r) => r.ayah > 0).map((r) => ({ ayah: r.ayah, start: r.start_time })) : [];
      timingCache.set(key, t);
    } catch {
      return; // بلا إنترنت: التلاوة تعمل بدون تظليل
    }
  }
  if (useQuranPlayer.getState().surah === surah) timing = t;
}
const ayahAt = (ms: number): number | null => {
  let found: number | null = null;
  for (const r of timing) {
    if (r.start > ms) break;
    found = r.ayah;
  }
  return found;
};

export const surahUrl = (reciter: string, n: number): string => `${RECITERS.find((r) => r.id === reciter)?.url ?? RECITERS[0].url}${String(n).padStart(3, '0')}.mp3`;

export const useQuranPlayer = create<PlayerState>((set, get) => ({
  surah: null,
  playing: false,
  loading: false,
  time: 0,
  duration: 0,
  volume: 0.8,
  repeat: false,
  rate: 1,
  ayah: null,

  async play(surah) {
    if (!audio) return;
    const { reciter } = useFaithStore.getState();
    set({ surah, loading: true, time: 0, duration: 0, ayah: null });
    void loadTiming(reciter, surah);
    // المنزّلة تشتغل من الحاسبة بدون إنترنت
    const local = await ft?.quran.status(reciter).catch(() => null);
    if (get().surah !== surah) return;
    const file = local?.surahs.includes(surah) ? `${local.dir}\\${String(surah).padStart(3, '0')}.mp3` : null;
    audio.src = file ? imageUrl(file)! : surahUrl(reciter, surah);
    audio.volume = get().volume;
    audio.playbackRate = get().rate;
    await audio.play().catch(() => undefined);
  },
  toggle() {
    const s = get();
    if (!audio || !s.surah) return;
    if (s.playing) audio.pause();
    else void audio.play().catch(() => undefined);
  },
  seek(t) {
    if (audio && Number.isFinite(audio.duration)) audio.currentTime = t;
  },
  stop() {
    audio?.pause();
    audio?.removeAttribute('src');
    timing = [];
    set({ surah: null, playing: false, loading: false, time: 0, duration: 0, ayah: null });
  },
  setVolume(volume) {
    if (audio) audio.volume = volume;
    set({ volume });
  },
  setRepeat: (repeat) => set({ repeat }),
  setRate(rate) {
    if (audio) audio.playbackRate = rate;
    set({ rate });
  },
}));

if (audio) {
  audio.addEventListener('playing', () => {
    lastTick = performance.now();
    useQuranPlayer.setState({ playing: true, loading: false });
  });
  audio.addEventListener('pause', () => useQuranPlayer.setState({ playing: false }));
  audio.addEventListener('waiting', () => useQuranPlayer.setState({ loading: true }));
  audio.addEventListener('timeupdate', () => {
    const now = performance.now();
    // وقت الاستماع الحقيقي كل 10 ثواني حتى ما نكتب بالملف كل ربع ثانية
    if (now - lastTick > 10_000) {
      useFaithStore.getState().addListened((now - lastTick) / 1000);
      lastTick = now;
    }
    const ayah = ayahAt(audio.currentTime * 1000);
    useQuranPlayer.setState({ time: audio.currentTime, duration: Number.isFinite(audio.duration) ? audio.duration : 0, ...(ayah !== useQuranPlayer.getState().ayah ? { ayah } : {}) });
  });
  audio.addEventListener('ended', () => {
    const s = useQuranPlayer.getState();
    if (!s.surah) return;
    if (s.repeat) void s.play(s.surah);
    else if (s.surah < 114) void s.play(s.surah + 1);
    else s.stop();
  });
  audio.addEventListener('error', () => {
    if (!useQuranPlayer.getState().surah) return;
    useQuranPlayer.getState().stop();
    useAppStore.getState().notify(tr('ما اشتغلت التلاوة. تأكد من الإنترنت، أو نزّل السورة.'), 'warn');
  });
}

/**
 * الدين: مواقيت الصلاة (محسوبة على الحاسبة)، الأذان، القرآن، الأذكار، والتسبيح.
 * كله اختياري: enabled = false يخفي القسم والتذكيرات كلها.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { tr } from '@/lib/i18n';
import { SURAH_START, TOTAL_AYAT } from '@/data/quranMeta';
import { persistStorage, todayKey } from './storage';
import { useAppStore } from './useAppStore';
import { useGamificationStore } from './useGamificationStore';

export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const PRAYERS: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export type AdhanMode = 'sound' | 'tone' | 'notify' | 'off';
export interface Place {
  name: string;
  lat: number;
  lng: number;
}

interface FaithState {
  enabled: boolean;
  prayersOn: boolean;
  place: Place | null;
  method: string;
  hanafi: boolean;
  /** تصحيح بالدقائق لكل صلاة حتى تطابق مسجدك */
  offsets: Record<PrayerId, number>;
  adhan: AdhanMode;
  /** ملف أذان يختاره المستخدم */
  adhanFile: string;
  adhanVolume: number;
  beforeMin: number;
  prayed: Record<string, PrayerId[]>;

  /** رقم الآية من بداية المصحف (0..6235) */
  quranAt: number;
  /** يفتح السورة المشغّلة ويقلب المصحف مع القارئ */
  follow: boolean;
  reciter: string;
  /** صفحات انقرت باليوم (أرقام الصفحات) */
  pages: Record<string, number[]>;
  /** ثواني استماع */
  listened: Record<string, number>;
  /** ثواني استماع لكل قارئ */
  listenedBy?: Record<string, number>;
  /** ثواني قراءة فعلية (الصفحة مفتوحة والنافذة بالواجهة) لكل يوم ولكل سورة */
  readSeconds?: Record<string, number>;
  surahSeconds?: Record<string, number>;
  bookmarks: number[];

  tasbih: Record<string, number>;
  tasbihText: string;
  tasbihCount: number;
  tasbihTarget: number;
  /** مفتاح اليوم+المجموعة ← كم مرة انقرا كل ذكر */
  adhkar: Record<string, number[]>;
  remindAdhkar: boolean;

  set(p: Partial<Pick<FaithState, 'enabled' | 'prayersOn' | 'place' | 'method' | 'hanafi' | 'offsets' | 'adhan' | 'adhanFile' | 'adhanVolume' | 'beforeMin' | 'reciter' | 'tasbihText' | 'tasbihTarget' | 'tasbihCount' | 'remindAdhkar' | 'quranAt' | 'follow'>>): void;
  togglePrayed(id: PrayerId, date?: string): void;
  togglePage(page: number): void;
  addListened(seconds: number): void;
  addReading(seconds: number, surahs: number[]): void;
  toggleBookmark(ayah: number): void;
  tapTasbih(): void;
  undoTasbih(): void;
  tapDhikr(group: string, index: number, count: number, size: number): void;
  resetAdhkar(group: string): void;
}

export const PRAYER_POINTS = 3;
export const PAGE_POINTS = 2;
export const ADHKAR_POINTS = 5;
/** أكثر من هيج باليوم ما تنطي نقاط (القراءة تنحسب) */
const MAX_PAGE_REWARDS = 20;

export const adhkarKey = (group: string, date = todayKey()): string => `${date}:${group}`;
export const ayahRef = (abs: number): { surah: number; ayah: number } => {
  const n = Math.min(TOTAL_AYAT - 1, Math.max(0, abs));
  let surah = SURAH_START.length - 1;
  while (SURAH_START[surah] > n) surah--;
  return { surah, ayah: n - SURAH_START[surah] };
};

export const useFaithStore = create<FaithState>()(
  persist(
    (set, get) => ({
      enabled: false,
      prayersOn: true,
      place: null,
      method: 'MuslimWorldLeague',
      hanafi: false,
      offsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
      adhan: 'sound',
      adhanFile: '',
      adhanVolume: 0.7,
      beforeMin: 10,
      prayed: {},
      quranAt: 0,
      follow: true,
      reciter: 'mishary-alafasy',
      pages: {},
      listened: {},
      bookmarks: [],
      tasbih: {},
      tasbihText: 'سُبْحَانَ اللَّهِ',
      tasbihCount: 0,
      tasbihTarget: 33,
      adhkar: {},
      remindAdhkar: false,

      set: (p) => set(p),

      togglePrayed(id, date = todayKey()) {
        const list = get().prayed[date] ?? [];
        const done = list.includes(id);
        set((s) => ({ prayed: { ...s.prayed, [date]: done ? list.filter((x) => x !== id) : [...list, id] } }));
        const game = useGamificationStore.getState();
        if (done) game.revokeGrant(`prayer:${date}:${id}`, tr('تراجع: صلاة'));
        else game.grant(`prayer:${date}:${id}`, PRAYER_POINTS, tr('صلاة بوقتها'));
      },

      togglePage(page) {
        const d = todayKey();
        const list = get().pages[d] ?? [];
        const done = list.includes(page);
        set((s) => ({ pages: { ...s.pages, [d]: done ? list.filter((x) => x !== page) : [...list, page] } }));
        const game = useGamificationStore.getState();
        if (done) game.revokeGrant(`quran:${d}:${page}`, tr('تراجع: صفحة قرآن'));
        else if (list.length < MAX_PAGE_REWARDS) game.grant(`quran:${d}:${page}`, PAGE_POINTS, tr('صفحة قرآن'));
      },
      addListened: (sec) =>
        set((s) => ({
          listened: { ...s.listened, [todayKey()]: Math.round((s.listened[todayKey()] ?? 0) + sec) },
          listenedBy: { ...s.listenedBy, [s.reciter]: Math.round((s.listenedBy?.[s.reciter] ?? 0) + sec) },
        })),
      addReading: (sec, surahs) =>
        set((s) => {
          const surahSeconds = { ...s.surahSeconds };
          // وقت الصفحة يتوزع على سورها
          for (const n of surahs) surahSeconds[n] = (surahSeconds[n] ?? 0) + sec / surahs.length;
          return { readSeconds: { ...s.readSeconds, [todayKey()]: (s.readSeconds?.[todayKey()] ?? 0) + sec }, surahSeconds };
        }),
      toggleBookmark: (a) => set((s) => ({ bookmarks: s.bookmarks.includes(a) ? s.bookmarks.filter((x) => x !== a) : [...s.bookmarks, a].sort((x, y) => x - y) })),

      tapTasbih() {
        const d = todayKey();
        set((s) => ({ tasbihCount: s.tasbihCount + 1, tasbih: { ...s.tasbih, [d]: (s.tasbih[d] ?? 0) + 1 } }));
      },
      undoTasbih() {
        const d = todayKey();
        if (get().tasbihCount > 0) set((s) => ({ tasbihCount: s.tasbihCount - 1, tasbih: { ...s.tasbih, [d]: Math.max(0, (s.tasbih[d] ?? 0) - 1) } }));
      },

      tapDhikr(group, index, count, size) {
        const key = adhkarKey(group);
        const cur = [...(get().adhkar[key] ?? Array<number>(size).fill(0))];
        if (cur[index] >= count) return;
        cur[index]++;
        set((s) => ({ adhkar: { ...s.adhkar, [key]: cur } }));
      },
      resetAdhkar(group) {
        const key = adhkarKey(group);
        const old = get().adhkar[key];
        if (!old) return;
        const { [key]: _x, ...rest } = get().adhkar;
        set({ adhkar: rest });
        useAppStore.getState().notify(tr('بدت الأذكار من جديد'), 'info', () => set((s) => ({ adhkar: { ...s.adhkar, [key]: old } })));
      },
    }),
    {
      name: 'ft-faith-v1',
      storage: persistStorage<Partial<FaithState>>(),
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as Partial<FaithState>,
    },
  ),
);

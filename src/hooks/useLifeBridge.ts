/**
 * الخلفية اليومية (مرة وحدة في App): الأذان، التذكيرات، النسخ التلقائي، التحديث، والأعطال.
 * قاعدة التذكيرات: ماكو شي أثناء جلسة تركيز (غير الصلاة والعين إذا مفعّلة)، وواحد بس كل 20 دقيقة.
 */
import { pingUsage, useLeaderboardStore } from '@/store/useLeaderboardStore';
import { useGamificationStore } from '@/store/useGamificationStore';
import { useEffect } from 'react';
import { create } from 'zustand';
import { previewAlarm, stopAlarm } from '@/audio/alarmEngine';
import { imageUrl } from '@/components/ui';
import { REPO } from '@/data/project';
import { ft } from '@/lib/bridge';
import { clockTime, tr } from '@/lib/i18n';
import { PRAYER_LABEL, prayerTimes } from '@/lib/prayer';
import { buildStateFile, flushStorage, todayKey } from '@/store/storage';
import { useAppStore } from '@/store/useAppStore';
import { PRAYERS, useFaithStore } from '@/store/useFaithStore';
import { useLifeStore, waterGoal } from '@/store/useLifeStore';
import { applyUi, useUiStore } from '@/store/useUiStore';
import { useSpaceStore } from '@/store/useSpaceStore';
import { useSystemStore } from '@/store/useSystemStore';
import { useTimerStore } from '@/store/useTimerStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import { useQuranPlayer } from '@/audio/quranPlayer';

const TICK = 20_000;
const MIN = 60_000;
const GAP = 20 * MIN;
const WATER_GAP = 75 * MIN;
const EYES_GAP = 20 * MIN;
const MOVE_AFTER = 90;
/** نافذة قبول وقت الصلاة: إذا الحاسبة كانت نايمة ما نأذن متأخر */
const PRAYER_WINDOW = 90_000;
const STAR_AFTER_DAYS = 7;

let adhan: HTMLAudioElement | null = null;
/** أذانات مدمجة (Wikimedia Commons: CC0 / ملكية عامة — public/sounds/adhan/CREDITS.txt) */
export const BUILTIN_ADHAN = [
  { id: 'builtin:aaqib', label: 'أذان بصوت عاقب عزيز', file: 'adhan-aaqib-azeez.mp3' },
  { id: 'builtin:fakhri', label: 'أذان بصوت صباح فخري', file: 'adhan-sabah-fakhri.mp3' },
  { id: 'builtin:hamtramck', label: 'أذان مسجد في هامترامك', file: 'adhan-hamtramck.mp3' },
] as const;
export const adhanUrl = (file: string): string => {
  const b = BUILTIN_ADHAN.find((x) => x.id === file) ?? (!file ? BUILTIN_ADHAN[0] : null);
  return b ? new URL(`sounds/adhan/${b.file}`, document.baseURI).href : imageUrl(file)!;
};
/** هل المؤذن يؤذن الآن؟ شريط الإيقاف (AdhanBar) يظهر فوق كل الصفحات */
export const useAdhan = create<{ playing: boolean; title: string }>(() => ({ playing: false, title: '' }));
useFaithStore.subscribe((s) => adhan && (adhan.volume = s.adhanVolume));
export function stopAdhan(): void {
  adhan?.pause();
  adhan = null;
  useAdhan.setState({ playing: false });
  stopAlarm();
}
export function playAdhan(title = tr('تجربة صوت الأذان')): void {
  stopAdhan();
  const f = useFaithStore.getState();
  const tone = () => previewAlarm('deep_focus');
  if (f.adhan !== 'sound') return tone();
  adhan = new Audio(adhanUrl(f.adhanFile));
  adhan.volume = f.adhanVolume;
  adhan.onended = () => stopAdhan();
  useAdhan.setState({ playing: true, title });
  adhan.play().catch(() => {
    // أوقفه المستخدم قبل أن يبدأ، أو الملف مفقود
    if (!useAdhan.getState().playing) return;
    useAdhan.setState({ playing: false });
    tone();
  });
}

const tell = (title: string, body: string) => {
  useAppStore.getState().notify(`${title} — ${body}`, 'info');
  ft?.app.notify(title, body);
};

/** «HH:MM» ← كم جزء من وقت الصحو مضى (0..1)، يفهم السهر بعد 12 */
export function awakeRatio(wake: string, sleep: string, now: Date): number {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const from = m(wake);
  const length = (m(sleep) - from + 1440) % 1440 || 1440;
  const passed = (now.getHours() * 60 + now.getMinutes() - from + 1440) % 1440;
  return passed > length ? 1 : passed / length;
}

export function useLifeBridge(): void {
  useEffect(() => {
    applyUi(useUiStore.getState());
    const off = useUiStore.subscribe(applyUi);
    const offSpace = useSpaceStore.subscribe(() => applyUi(useUiStore.getState()));
    return () => (off(), offSpace());
  }, []);

  // لوحة المتصدرين: مزامنة بعد كل كسب أو خصم (بحد أدنى 5 دقائق بين كل إرسال)، وعدّاد الاستخدام المجهول
  useEffect(() => {
    if (useSystemStore.getState().usagePing) void ft?.extras.version().then((v: string) => pingUsage(v));
    void useLeaderboardStore.getState().sync();
    return useGamificationStore.subscribe((s, p) => {
      if (s.totalEarned !== p.totalEarned || s.penalties !== p.penalties) void useLeaderboardStore.getState().sync();
    });
  }, []);

  // الأعطال: تنحفظ محلياً، وترسل بس إذا المستخدم سامح
  useEffect(() => {
    void ft?.extras.allowCrashReports(useSystemStore.getState().crashReports);
    const off = useSystemStore.subscribe((s, p) => s.crashReports !== p.crashReports && void ft?.extras.allowCrashReports(s.crashReports));
    const onError = (e: ErrorEvent) => void ft?.extras.crash('ui', e.error instanceof Error ? (e.error.stack ?? e.message) : e.message);
    const onReject = (e: PromiseRejectionEvent) => void ft?.extras.crash('ui-promise', e.reason instanceof Error ? (e.reason.stack ?? e.reason.message) : String(e.reason));
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    return () => {
      off();
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onReject);
    };
  }, []);

  useEffect(() => {
    const fired = new Set<string>();
    let lastAny = Date.now();
    const last = { water: Date.now(), eyes: 0, updateCheck: 0 };

    const tick = async () => {
      const now = Date.now();
      const date = new Date(now);
      const day = todayKey(date);
      const timer = useTimerStore.getState();
      const focusing = timer.status === 'running' && timer.mode === 'focus';
      const life = useLifeStore.getState();
      const once = (key: string) => !fired.has(`${day}:${key}`) && !!fired.add(`${day}:${key}`);

      // الصلاة
      const f = useFaithStore.getState();
      if (f.enabled && f.prayersOn && f.adhan !== 'off') {
        const t = prayerTimes(f, date);
        for (const p of t ? PRAYERS : []) {
          const at = t![p].getTime();
          if (now >= at && now - at < PRAYER_WINDOW && once(p)) {
            // التلاوة توقف حتى ما تتداخل ويا الأذان
            if (useQuranPlayer.getState().playing) useQuranPlayer.getState().toggle();
            tell(tr('وقت صلاة {0}', tr(PRAYER_LABEL[p])), clockTime(at, now));
            if (f.adhan !== 'notify') playAdhan(tr('حان وقت صلاة {0}', tr(PRAYER_LABEL[p])));
            lastAny = now;
          } else if (f.beforeMin && now >= at - f.beforeMin * MIN && now < at - f.beforeMin * MIN + PRAYER_WINDOW && once(`${p}-before`)) {
            ft?.app.notify(tr('{0} بعد {1} دقايق', tr(PRAYER_LABEL[p]), f.beforeMin), clockTime(at, now));
          }
        }
        const hour = date.getHours();
        // مرة وحدة باليوم لكل وقت، محفوظة حتى لو انعاد تشغيل البرنامج
        const savedOnce = (slot: string) => {
          const key = `frametimer-adhkar-${slot}`;
          if (localStorage.getItem(key) === day) return false;
          localStorage.setItem(key, day);
          return true;
        };
        if (f.remindAdhkar && !focusing && ((hour >= 6 && hour < 10 && savedOnce('am')) || (hour >= 17 && hour < 20 && savedOnce('pm')))) {
          tell(hour < 12 ? tr('أذكار الصباح') : tr('أذكار المساء'), tr('خمس دقايق بصفحة «ديني»'));
          lastAny = now;
        }
      }

      const r = life.reminders;
      if (focusing) {
        if (r.eyes && now - Math.max(last.eyes, timer.phaseStartedAt ?? now) >= EYES_GAP) {
          last.eyes = now;
          ft?.app.notify(tr('ريّح عيونك'), tr('باوع لشي بعيد 20 ثانية'));
        }
      } else if (life.onboarded && now - lastAny >= GAP) {
        const say = (title: string, body: string) => {
          lastAny = now;
          tell(title, body);
        };
        const irregular = !!life.profile.sleepIrregular;
        // نوم غير منتظم: نوزّع هدف المي على يوم افتراضي، ولا نذكّر بموعد النوم
        const awake = irregular ? awakeRatio('08:00', '00:00', date) : awakeRatio(life.profile.wake, life.profile.sleep, date);
        const drunk = life.water[day] ?? 0;
        if (r.water && awake > 0.08 && awake < 1 && now - last.water >= WATER_GAP && drunk + life.cupMl < waterGoal(life.profile) * awake) {
          last.water = now;
          say(tr('كلاص مي؟'), tr('شربت اليوم {0} مل', drunk));
        } else if (r.move && useWellbeingStore.getState().continuousMinutes >= MOVE_AFTER && timer.status !== 'running' && once(`move-${Math.floor(useWellbeingStore.getState().continuousMinutes / MOVE_AFTER)}`)) {
          say(tr('قوم تمشى شوية'), tr('صارلك فترة طويلة كاعد، دقيقتين حركة تكفي'));
        } else if (r.food && awake > 0.35 && awake < 0.6 && !(life.meals[day] ?? []).length && once('food')) {
          say(tr('أكلت اليوم؟'), tr('ما سجلت أي وجبة لحد هسه'));
        } else if (r.sleep && !irregular && awake > 0.96 && awake < 1 && once('sleep')) {
          say(tr('قرب وقت نومك'), tr('خفف الضوء وجهّز نفسك'));
        }
      }

      const sys = useSystemStore.getState();
      if (sys.lastDay !== day) {
        sys.set({ lastDay: day, daysUsed: sys.daysUsed + 1 });
      }
      if (ft && sys.backupDir && sys.backupDay !== day) {
        sys.set({ backupDay: day });
        await flushStorage();
        const res = await ft.extras.autoBackup(sys.backupDir, buildStateFile());
        if (!res.ok) {
          sys.set({ backupDay: '' });
          if (once('backup-fail')) useAppStore.getState().notify(tr('ما قدرت أسوي النسخة التلقائية: {0}', res.error ?? ''), 'warn');
        }
      }
      if (ft && REPO && now - last.updateCheck > 6 * 60 * MIN) {
        last.updateCheck = now;
        const update = await ft.extras.checkUpdate();
        if (update && update.version !== useSystemStore.getState().skipVersion) {
          const fresh = useSystemStore.getState().update?.version !== update.version;
          useSystemStore.getState().set({ update });
          if (fresh) ft.app.notify(tr('نسخة جديدة من فريم تايمر: {0}', update.version), tr('افتح البرنامج حتى تشوف الجديد'));
        }
      }
      if (REPO && !sys.starAsked && sys.daysUsed >= STAR_AFTER_DAYS && !focusing && once('star')) {
        sys.set({ starAsked: true });
        useAppStore.getState().notify(tr('عجبك البرنامج؟ نجمة على GitHub تساعدنا نوصل لناس أكثر (الإعدادات ← حول)'), 'info');
      }
    };
    void tick();
    const id = setInterval(() => void tick(), TICK);
    return () => clearInterval(id);
  }, []);
}

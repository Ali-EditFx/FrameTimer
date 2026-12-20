/**
 * الحفظ المحلي الآمن — ملف JSON واحد داخل مجلد userData عبر Electron IPC.
 *
 *  - كل متاجر zustand تستخدم fileStateStorage بدل localStorage (نفس واجهة StateStorage).
 *  - القراءة متزامنة من ذاكرة محمّلة مسبقاً (initStorage قبل تحميل أي متجر) ⇒ لا وميض قيم افتراضية.
 *  - الكتابة: Debounce 500ms ⇒ عشرات التغييرات المتتالية (سحب منزلق الصوت مثلاً) = كتابة واحدة على الـ SSD.
 *    main يكتب ذرّياً (tmp + rename + .bak) فلا يتلف الملف عند انقطاع الكهرباء.
 *  - إحصائيات التركيز اليومية لكل مشروع (useFocusStatsStore) + تصدير/استيراد نسخة احتياطية.
 *  - خارج Electron (معاينة المتصفح): localStorage بنفس المفاتيح ونفس الـ Debounce.
 *  - النوافذ العائمة (المصغرة/الستارة/المرجع) لا تستدعي initStorage ⇒ وضع «ذاكرة» لا يكتب أبداً
 *    (كاتب واحد فقط للملف = النافذة الرئيسية).
 */
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { DailyFocusStat, ID, PersistedAppState, Timestamp } from '@/types/app';
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';

export const SCHEMA_VERSION = 2;
export const SAVE_DEBOUNCE_MS = 500;
/** مدة الاحتفاظ بإحصائيات الأيام */
const STATS_KEEP_DAYS = 3650;
const KEY_PREFIX = 'ft-';
/** مفاتيح قديمة في localStorage لا تُرحَّل */
const LEGACY_SKIP = new Set(['ft-companion-url']);

type Mode = 'memory' | 'file' | 'local';

let mode: Mode = 'memory';
const cache: Record<string, unknown> = {};
/** آخر نص محفوظ لكل متجر: تكّة المؤقت (كل 250ms) ما تغيّره ⇒ ما تأجل الحفظ */
const lastRaw: Record<string, string> = {};
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;
let inflight: Promise<void> | null = null;

/* ============================================================
 * حالة الحفظ (للإعدادات)
 * ============================================================ */

interface StorageMeta {
  mode: Mode;
  lastSavedAt: Timestamp | null;
  error: string | null;
  dataPath: string | null;
}

export const useStorageMeta = create<StorageMeta>(() => ({
  mode: 'memory',
  lastSavedAt: null,
  error: null,
  dataPath: null,
}));

/* ============================================================
 * محوّل zustand (StateStorage)
 * ============================================================ */

export const fileStateStorage: StateStorage = {
  getItem(name) {
    const value = cache[name];
    return value === undefined ? null : JSON.stringify(value);
  },
  setItem(name, value) {
    if (mode === 'memory') return; // النوافذ العائمة/قبل التهيئة: لا كتابة
    if (lastRaw[name] === value) return;
    try {
      cache[name] = JSON.parse(value);
      lastRaw[name] = value;
    } catch {
      return;
    }
    scheduleSave();
  },
  removeItem(name) {
    if (mode === 'memory') return;
    delete cache[name];
    delete lastRaw[name];
    scheduleSave();
  },
};

/** للمتاجر: persist(..., { storage: persistStorage() }) */
export const persistStorage = <S>() => createJSONStorage<S>(() => fileStateStorage);

/* ============================================================
 * التهيئة والترحيل
 * ============================================================ */

function readLegacyLocalStorage(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(KEY_PREFIX) || LEGACY_SKIP.has(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        out[key] = JSON.parse(raw);
      } catch {
        /* مفتاح تالف — يُتجاهل */
      }
    }
  } catch {
    /* localStorage غير متاح */
  }
  return out;
}

function isStateFile(value: unknown): value is PersistedAppState {
  const v = value as PersistedAppState | null;
  return !!v && typeof v === 'object' && typeof v.schemaVersion === 'number' && !!v.stores && typeof v.stores === 'object';
}

let initPromise: Promise<void> | null = null;

/**
 * يُستدعى مرة واحدة في النافذة الرئيسية قبل تحميل أي متجر (main.tsx).
 * أول تشغيل بعد التحديث: يرحّل بيانات localStorage القديمة إلى الملف تلقائياً.
 */
export function initStorage(): Promise<void> {
  initPromise ??= (async () => {
    if (!ft) {
      Object.assign(cache, readLegacyLocalStorage());
      mode = 'local';
      useStorageMeta.setState({ mode });
      return;
    }

    let loaded: PersistedAppState | null = null;
    let loadFailed = false;
    try {
      const res = await ft.storage.load();
      if (res.ok) loaded = res.data && isStateFile(res.data) ? res.data : null;
      else loadFailed = true;
    } catch {
      loadFailed = true;
    }

    if (loaded) {
      Object.assign(cache, loaded.stores);
    } else {
      // لا ملف بعد ⇒ ترحيل ما حفظته الخطوات السابقة في localStorage
      Object.assign(cache, readLegacyLocalStorage());
    }
    mode = 'file';
    useStorageMeta.setState({ mode, error: loadFailed ? tr('تعذرت قراءة ملف الحفظ — بدأنا بنسخة جديدة') : null });
    if (!loaded && Object.keys(cache).length) scheduleSave();

    void ft.storage.getDataPath().then((dataPath) => useStorageMeta.setState({ dataPath }));

    // آخر فرصة للكتابة قبل الإغلاق/إعادة التحميل
    window.addEventListener('pagehide', () => void flushStorage());
    window.addEventListener('beforeunload', () => void flushStorage());
  })();
  // بعد تحميل الملف: المتاجر المنشأة مسبقاً في هذا الملف تُعاد قراءتها
  return initPromise.then(() => useFocusStatsStore.persist.rehydrate());
}

/* ============================================================
 * الكتابة (Debounce)
 * ============================================================ */

export function buildStateFile(): PersistedAppState {
  return {
    app: 'FrameTimer',
    schemaVersion: SCHEMA_VERSION,
    savedAt: Date.now(),
    stores: structuredClone(cache),
  };
}

function scheduleSave(): void {
  dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushStorage();
  }, SAVE_DEBOUNCE_MS);
}

/** كتابة فورية لأي تغيير معلّق (عند الإغلاق، قبل التصدير...) */
export async function flushStorage(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (inflight) await inflight; // كتابة واحدة في كل مرة — الترتيب مضمون
  if (!dirty || mode === 'memory') return;
  dirty = false;

  if (mode === 'local') {
    try {
      for (const [k, v] of Object.entries(cache)) localStorage.setItem(k, JSON.stringify(v));
      useStorageMeta.setState({ lastSavedAt: Date.now(), error: null });
    } catch {
      useStorageMeta.setState({ error: tr('مساحة المتصفح ممتلئة') });
    }
    return;
  }

  inflight = (async () => {
    try {
      const res = await ft!.storage.save(buildStateFile());
      if (res.ok) useStorageMeta.setState({ lastSavedAt: Date.now(), error: null });
      else {
        dirty = true;
        useStorageMeta.setState({ error: res.error ?? tr('تعذر الحفظ') });
      }
    } catch {
      dirty = true;
      useStorageMeta.setState({ error: tr('تعذر الاتصال بعملية الحفظ') });
    } finally {
      inflight = null;
    }
  })();
  await inflight;
}

/* ============================================================
 * النسخ الاحتياطي
 * ============================================================ */

/** تصدير: ترجع مسار الملف (أو اسم الملف المنزّل في المتصفح) */
export async function exportBackup(): Promise<{ ok: boolean; path?: string; error?: string }> {
  await flushStorage();
  const state = buildStateFile();
  if (ft) {
    const res = await ft.storage.exportBackup(state);
    return res.ok ? { ok: true, path: res.data } : { ok: false, error: res.error };
  }
  const name = `FrameTimer-backup-${todayKey()}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return { ok: true, path: name };
}

async function replaceAll(state: PersistedAppState): Promise<void> {
  for (const k of Object.keys(cache)) delete cache[k];
  Object.assign(cache, state.stores);
  if (mode === 'local') {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(KEY_PREFIX) && !LEGACY_SKIP.has(k))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
  }
  dirty = true;
  await flushStorage();
}

/**
 * استيراد: Electron يفتح نافذة اختيار الملف؛ في المتصفح يُمرَّر File.
 * بعد النجاح تُعاد تهيئة الواجهة (reload) لتقرأ كل المتاجر من النسخة المستوردة.
 */
export async function importBackup(file?: File): Promise<{ ok: boolean; error?: string }> {
  let state: PersistedAppState | null = null;
  if (ft && !file) {
    const res = await ft.storage.importBackup();
    if (!res.ok) return { ok: false, error: res.error };
    state = res.data ?? null;
  } else if (file) {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      state = isStateFile(parsed) ? parsed : null;
    } catch {
      state = null;
    }
  }
  if (!state || !isStateFile(state)) return { ok: false, error: tr('الملف ليس نسخة احتياطية صالحة لفريم تايمر') };
  await replaceAll(state);
  window.location.reload();
  return { ok: true };
}

/* ============================================================
 * إحصائيات التركيز اليومية لكل مشروع
 * ============================================================ */

export const todayKey = (d = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

interface FocusStatsState {
  daily: DailyFocusStat[];
  recordFocus(projectId: ID | null | undefined, minutes: number, at?: Date, sessions?: number): void;
  recordViolation(projectId: ID | null | undefined, at?: Date): void;
  clearStats(): void;
}

function upsert(
  daily: DailyFocusStat[],
  date: string,
  projectId: ID | null,
  patch: (s: DailyFocusStat) => DailyFocusStat,
): DailyFocusStat[] {
  const idx = daily.findIndex((s) => s.date === date && s.projectId === projectId);
  const base: DailyFocusStat = idx >= 0 ? daily[idx] : { date, projectId, focusMinutes: 0, sessions: 0, violations: 0 };
  const next = idx >= 0 ? daily.map((s, i) => (i === idx ? patch(base) : s)) : [...daily, patch(base)];
  // تقليم الأيام القديمة
  const cutoff = todayKey(new Date(Date.now() - STATS_KEEP_DAYS * 86_400_000));
  return next.filter((s) => s.date >= cutoff);
}

export const useFocusStatsStore = create<FocusStatsState>()(
  persist(
    (set) => ({
      daily: [],
      recordFocus(projectId, minutes, at = new Date(), sessions = 1) {
        const m = Math.max(0, Math.round(minutes * 10) / 10);
        if (m <= 0) return;
        set((s) => ({
          daily: upsert(s.daily, todayKey(at), projectId ?? null, (x) => ({
            ...x,
            focusMinutes: Math.round((x.focusMinutes + m) * 10) / 10,
            sessions: x.sessions + sessions,
          })),
        }));
      },
      recordViolation(projectId, at = new Date()) {
        set((s) => ({
          daily: upsert(s.daily, todayKey(at), projectId ?? null, (x) => ({ ...x, violations: x.violations + 1 })),
        }));
      },
      clearStats: () => set({ daily: [] }),
    }),
    { name: 'ft-stats-v1', storage: persistStorage<{ daily: DailyFocusStat[] }>(), partialize: (s) => ({ daily: s.daily }) },
  ),
);

/** مجموع يوم معيّن لكل مشروع */
export function statsForDay(daily: DailyFocusStat[], date = todayKey()): DailyFocusStat[] {
  return daily.filter((s) => s.date === date).sort((a, b) => b.focusMinutes - a.focusMinutes);
}

/** آخر N يوم: مجموع الدقائق لكل يوم (للرسم البسيط) */
export function lastDaysTotals(daily: DailyFocusStat[], days = 7): Array<{ date: string; minutes: number }> {
  const out: Array<{ date: string; minutes: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = todayKey(new Date(Date.now() - i * 86_400_000));
    const minutes = daily.filter((s) => s.date === date).reduce((a, s) => a + s.focusMinutes, 0);
    out.push({ date, minutes: Math.round(minutes) });
  }
  return out;
}

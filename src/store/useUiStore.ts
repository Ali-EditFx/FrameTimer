/** تخصيص الواجهة: لون التمييز، حجم الخط، الزوايا، الكثافة، الحركة، الخلفية، والصفحات المخفية. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';
import type { Page } from './useAppStore';
import { selectCurrentSpace, useSpaceStore } from './useSpaceStore';

export type Motion = 'full' | 'calm' | 'off';
interface UiState {
  /** '' = لون السكين نفسه */
  accent: string;
  zoom: number;
  radius: number;
  compact: boolean;
  glass: boolean;
  motion: Motion;
  navOpen: boolean;
  /** مجموعات القائمة المطوية */
  folded: number[];
  hidden: Page[];
  /** شاهد الجولة التعريفية أو تخطاها */
  toured: boolean;
  /** أخفى المنافسين الافتراضيين من لوحة المتصدرين */
  hideRivals: boolean;
  /** الجولة ظاهرة الآن (لا تُحفظ) */
  touring: boolean;
  set(p: Partial<Omit<UiState, 'set' | 'togglePage' | 'reset'>>): void;
  togglePage(p: Page): void;
  reset(): void;
}

/** إعداد ويندوز «تأثيرات الحركة» يحدد البداية فقط؛ بعدها القرار لإعداد «الحركة» داخل البرنامج */
const systemCalm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { accent: '', zoom: 1, radius: 16, compact: false, glass: true, motion: (systemCalm ? 'calm' : 'full') as Motion, navOpen: true, folded: [3], hidden: [] as Page[], toured: false, hideRivals: false };

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      touring: false,
      set: (p) => set(p),
      togglePage: (p) => set((s) => ({ hidden: s.hidden.includes(p) ? s.hidden.filter((x) => x !== p) : [...s.hidden, p] })),
      reset: () => set({ ...DEFAULTS, toured: true }),
    }),
    {
      name: 'ft-ui-v1',
      storage: persistStorage<typeof DEFAULTS>(),
      partialize: ({ accent, zoom, radius, compact, glass, motion, navOpen, folded, hidden, toured, hideRivals }) => ({ accent, zoom, radius, compact, glass, motion, navOpen, folded, hidden, toured, hideRivals }),
    },
  ),
);

/** يطبّق التخصيص على الصفحة (يشتغل فوق أي سكين) */
export function applyUi(s: UiState): void {
  const el = document.documentElement;
  const put = (k: string, v: string) => (v ? el.style.setProperty(k, v) : el.style.removeProperty(k));
  const sp = useSpaceStore.getState();
  // لون اختاره المستخدم أولاً، ثم لون المساحة المفتوحة
  const accent = s.accent || (sp.tint ? (selectCurrentSpace(sp)?.color ?? '') : '');
  put('--ft-accent', accent);
  put('--ft-accent-soft', accent && `color-mix(in srgb, ${accent} 16%, transparent)`);
  put('--ft-accent-fg', accent && readableOn(accent));
  put('--ft-radius-card', s.radius === DEFAULTS.radius ? '' : `${s.radius}px`);
  put('--ft-radius-control', s.radius === DEFAULTS.radius ? '' : `${Math.round(s.radius * 0.62)}px`);
  put('--ft-glass-blur', s.glass ? '' : '0px');
  el.style.zoom = s.zoom === 1 ? '' : String(s.zoom);
  el.dataset.motion = s.motion;
  el.dataset.compact = String(s.compact);
}

/** أبيض أو غامق حسب سطوع اللون حتى ينقري النص */
export function readableOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] > 0.36 ? '#1a1210' : '#ffffff';
}

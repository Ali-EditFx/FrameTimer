/** تخصيص الواجهة: لون التمييز، حجم الخط، الزوايا، الكثافة، الحركة، الخلفية، والصفحات المخفية. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';
import type { Page } from './useAppStore';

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
  hidden: Page[];
  /** شاهد الجولة التعريفية أو تخطاها */
  toured: boolean;
  /** الجولة ظاهرة الآن (لا تُحفظ) */
  touring: boolean;
  set(p: Partial<Omit<UiState, 'set' | 'togglePage' | 'reset'>>): void;
  togglePage(p: Page): void;
  reset(): void;
}

const DEFAULTS = { accent: '', zoom: 1, radius: 16, compact: false, glass: true, motion: 'full' as Motion, navOpen: true, hidden: [] as Page[], toured: false };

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
      partialize: ({ accent, zoom, radius, compact, glass, motion, navOpen, hidden, toured }) => ({ accent, zoom, radius, compact, glass, motion, navOpen, hidden, toured }),
    },
  ),
);

/** يطبّق التخصيص على الصفحة (يشتغل فوق أي سكين) */
export function applyUi(s: UiState): void {
  const el = document.documentElement;
  const put = (k: string, v: string) => (v ? el.style.setProperty(k, v) : el.style.removeProperty(k));
  put('--ft-accent', s.accent);
  put('--ft-accent-soft', s.accent && `color-mix(in srgb, ${s.accent} 16%, transparent)`);
  put('--ft-accent-fg', s.accent && readableOn(s.accent));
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

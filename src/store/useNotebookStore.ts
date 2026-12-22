/** دفترك الخاص: صفحة لكل يوم (عنوان + نص + صور + نصوص حرّة + رسم)، يبقى على جهازك فقط. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { k } from '@/lib/i18n';
import { persistStorage } from './storage';

/** حدود حتى لا يكبر ملف الحفظ بلا نهاية */
export const PAGE_LIMIT = 50_000;
export const MAX_IMAGES = 200;
export const MAX_BOXES = 2000;
export const MAX_STROKES = 5000;
export const MAX_POINTS = 6000;

export interface NoteImage {
  id: string;
  /** مسار الملف (نفس مجلد الألبوم) */
  file: string;
  /** x و w نسبة من عرض الورقة، y بالبكسل من أعلاها. اللوح مفتوح: القيم قد تخرج عن الورقة */
  x: number;
  y: number;
  w: number;
  rot?: number;
  flipX?: boolean;
  flipY?: boolean;
  opacity?: number;
}
export interface TextStyle {
  font?: string;
  size?: number;
  bold?: boolean;
  color?: string;
}
/** نص حرّ تسحبه لأي مكان بالورقة */
export interface NoteBox extends TextStyle {
  id: string;
  x: number;
  y: number;
  w: number;
  text: string;
  /** x هو الحافة اليمنى (نص عربي): النص يكبر نحو اليسار */
  end?: boolean;
}
export type StrokeKind = 'pen' | 'mark' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'tri';
/** pts: [x%, y, x%, y, …] */
export interface Stroke {
  id: string;
  kind: StrokeKind;
  color: string;
  width: number;
  pts: number[];
}
export interface NotePage {
  title: string;
  text: string;
  images: NoteImage[];
  boxes?: NoteBox[];
  strokes?: Stroke[];
  /** خط النص الأساسي */
  style?: TextStyle;
  /** عرض مرجعي بالبكسل تُنسب إليه قيم x (صفحات قديمة اختارت حجماً). اللوح نفسه بلا حدود */
  width?: number;
}

export const NOTEBOOK_THEMES = [
  { id: 'paper', label: k('ورق هندسي'), bg: '#fbf8f1', fg: '#2b2420', line: '70,120,170' },
  { id: 'yellow-dark', label: k('أصفر على أسود'), bg: '#141310', fg: '#f3d46b', line: '243,212,107' },
  { id: 'yellow-light', label: k('أسود على أصفر'), bg: '#fdf3c4', fg: '#2a2414', line: '150,120,30' },
  { id: 'sepia', label: k('سيبيا هادئ'), bg: '#f4ead7', fg: '#4a3826', line: '120,90,50' },
  { id: 'kraft', label: k('ورق كرافت'), bg: '#d9c3a0', fg: '#3b2a17', line: '90,60,30' },
  { id: 'night', label: k('ليلي أزرق'), bg: '#111a2b', fg: '#dbe6ff', line: '140,170,230' },
  { id: 'charcoal', label: k('فحمي داكن'), bg: '#1c1d20', fg: '#e8e6e1', line: '200,200,200' },
  { id: 'board', label: k('سبّورة خضراء'), bg: '#1e3a2f', fg: '#eef5e9', line: '220,240,220' },
  { id: 'mint', label: k('نعناعي'), bg: '#eaf6ef', fg: '#1f3a2c', line: '50,130,90' },
  { id: 'ocean', label: k('أزرق سماوي'), bg: '#e8f1fb', fg: '#173352', line: '60,110,170' },
  { id: 'lavender', label: k('بنفسجي هادئ'), bg: '#f0ecfa', fg: '#2f2647', line: '110,90,170' },
  { id: 'rose', label: k('وردي فاتح'), bg: '#fbeef0', fg: '#4a2530', line: '170,90,110' },
  { id: 'blank', label: k('أبيض'), bg: '#ffffff', fg: '#222222', line: '120,120,120' },
  { id: 'glass', label: k('شفاف'), bg: 'transparent', fg: '#ece7df', line: '160,160,160' },
  { id: 'custom', label: k('ألواني الخاصة'), bg: '', fg: '', line: '128,128,128' },
] as const;
export type NotebookTheme = (typeof NOTEBOOK_THEMES)[number]['id'];

export const PATTERNS = [
  { id: 'grid', label: k('مربعات') },
  { id: 'lines', label: k('أسطر') },
  { id: 'dots', label: k('نقاط') },
  { id: 'none', label: k('بلا خطوط') },
] as const;
export type Pattern = (typeof PATTERNS)[number]['id'];

/** صفحات قديمة: نص الورقة الأساسي يصير نصاً حرّاً على اللوح، بنفس مكانه وخطه */
export const freeText = (p: NotePage): NotePage => {
  if (!p.text.trim()) return p;
  const end = /[\u0600-\u06FF]/.test(p.text);
  return { ...p, text: '', boxes: [{ id: 'main', x: end ? 98 : 2, y: 24, w: 96, end, text: p.text, ...p.style }, ...(p.boxes ?? [])] };
};

const empty = (): NotePage => ({ title: '', text: '', images: [] });
/** الصفحات القديمة كانت نصاً فقط */
export const pageOf = (v: string | NotePage | undefined): NotePage => (typeof v === 'string' ? { ...empty(), text: v } : (v ?? empty()));
const isEmpty = (p: NotePage) => !p.text.trim() && !p.title.trim() && !p.images.length && !p.boxes?.length && !p.strokes?.length;

interface NotebookState {
  pages: Record<string, string | NotePage>;
  theme: NotebookTheme;
  pattern: Pattern;
  custom: { bg: string; fg: string };
  /** شفافية الورقة 0.3–1 */
  alpha: number;
  setTheme(t: NotebookTheme): void;
  setLook(p: Partial<Pick<NotebookState, 'pattern' | 'custom' | 'alpha'>>): void;
  update(day: string, patch: Partial<NotePage>): void;
  /** يستبدل الصفحة كلها (للتراجع) */
  replace(day: string, page: NotePage): void;
}

const clean = (p: NotePage): NotePage => ({
  ...p,
  text: p.text.slice(0, PAGE_LIMIT),
  title: p.title.slice(0, 120),
  images: p.images.slice(0, MAX_IMAGES),
  boxes: p.boxes?.slice(0, MAX_BOXES).map((b) => ({ ...b, text: b.text.slice(0, PAGE_LIMIT) })),
  strokes: p.strokes?.slice(-MAX_STROKES).map((s) => ({ ...s, pts: s.pts.slice(0, MAX_POINTS * 2) })),
});

export const useNotebookStore = create<NotebookState>()(
  persist(
    (set) => ({
      pages: {},
      theme: 'paper',
      pattern: 'grid',
      custom: { bg: '#f6f1e7', fg: '#2b2420' },
      alpha: 1,
      setTheme: (theme) => set({ theme }),
      setLook: (p) => set(p),
      update: (day, patch) =>
        set((s) => {
          const next = clean({ ...pageOf(s.pages[day]), ...patch });
          const pages = { ...s.pages };
          if (isEmpty(next)) delete pages[day];
          else pages[day] = next;
          return { pages };
        }),
      replace: (day, page) =>
        set((s) => {
          const pages = { ...s.pages };
          if (isEmpty(page)) delete pages[day];
          else pages[day] = clean(page);
          return { pages };
        }),
    }),
    {
      name: 'ft-notebook-v1',
      storage: persistStorage<Partial<NotebookState>>(),
      partialize: ({ pages, theme, pattern, custom, alpha }) => ({ pages, theme, pattern, custom, alpha }),
    },
  ),
);

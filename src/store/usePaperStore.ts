/** الأوراق المقروءة + قاموس اختصارات المستخدم. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID, PaperDoc } from '@/types/app';
import { persistStorage } from './storage';

/** اختصارات شائعة — المستخدم يعدّلها من صفحة الورقة */
const DEFAULT_GLOSSARY = `Z = زووم
in = زووم إن
out = زووم أوت
T = تينت
S = ساوند افكت
C = كابشن
M = موشن
Trans = ترانزشن
3DP = 3D Position`;

interface PaperState {
  docs: PaperDoc[];
  glossary: string;
  openId: ID | null;
  add(doc: PaperDoc): void;
  update(id: ID, patch: Partial<PaperDoc>): void;
  remove(id: ID): void;
  open(id: ID | null): void;
  setGlossary(text: string): void;
}

export const usePaperStore = create<PaperState>()(
  persist(
    (set) => ({
      docs: [],
      glossary: DEFAULT_GLOSSARY,
      openId: null,
      add: (doc) => set((s) => ({ docs: [doc, ...s.docs.filter((d) => d.id !== doc.id)] })),
      update: (id, patch) => set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),
      remove: (id) => set((s) => ({ docs: s.docs.filter((d) => d.id !== id), openId: s.openId === id ? null : s.openId })),
      open: (openId) => set({ openId }),
      setGlossary: (glossary) => set({ glossary: glossary.slice(0, 4000) }),
    }),
    { name: 'ft-papers-v1', storage: persistStorage<Pick<PaperState, 'docs' | 'glossary'>>(), partialize: (s) => ({ docs: s.docs, glossary: s.glossary }) },
  ),
);

/** ملاحظات سريعة: أرقام وعناوين وأشياء تنساها. زر واحد ينسخها. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/types/app';
import { persistStorage } from './storage';

export interface Note {
  id: ID;
  title: string;
  text: string;
  icon?: string;
  color: string;
  pinned?: boolean;
  /** يُخفى نصها حتى تضغط (رقم بنك مثلاً) */
  hidden?: boolean;
  image?: string;
  at: number;
}
interface NotesState {
  notes: Note[];
  save(n: Note): void;
  remove(id: ID): () => void;
}
export const newNote = (): Note => ({ id: `nt_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: '', text: '', color: '#f2b33d', at: Date.now() });

export const useNotesStore = create<NotesState>()(
  persist(
    (set, get) => ({
      notes: [],
      save: (n) =>
        set((s) => {
          const clean = { ...n, title: n.title.slice(0, 120), text: n.text.slice(0, 20_000), at: Date.now() };
          return { notes: s.notes.some((x) => x.id === n.id) ? s.notes.map((x) => (x.id === n.id ? clean : x)) : [clean, ...s.notes] };
        }),
      remove(id) {
        const old = get().notes.find((n) => n.id === id);
        set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
        return () => old && set((s) => (s.notes.some((n) => n.id === id) ? s : { notes: [old, ...s.notes] }));
      },
    }),
    { name: 'ft-notes-v1', storage: persistStorage<Pick<NotesState, 'notes'>>(), partialize: ({ notes }) => ({ notes }) },
  ),
);

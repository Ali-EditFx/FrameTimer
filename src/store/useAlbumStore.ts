/** ألبوم كل بروجكت: قبل/بعد، الموشن، التايم لاين، ووين وقفت وليش. الصور ملفات بمجلد بيانات البرنامج. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ft } from '@/lib/bridge';
import type { ID } from '@/types/app';
import { persistStorage } from './storage';

export type AlbumSlot = 'before' | 'after' | 'motion_before' | 'motion_after' | 'timeline' | 'stopped' | 'sfx_before' | 'sfx_after' | 'audio_before' | 'audio_after' | 'color_before' | 'color_after';

export interface Shot {
  id: ID;
  projectId: ID;
  slot: AlbumSlot;
  file: string;
  note: string;
  /** اسم الصورة — يتغير بأي وقت */
  title?: string;
  at: number;
}

interface AlbumState {
  shots: Shot[];
  add(shot: Shot): void;
  setNote(id: ID, note: string): void;
  patch(id: ID, p: Partial<Pick<Shot, 'title' | 'slot'>>): void;
  /** يرجع دالة تراجع؛ الملف ينمسح بعد ما يفوت وقت التراجع */
  remove(id: ID): () => void;
}

const UNDO_MS = 15_000;
/** لكل بروجكت */
export const MAX_SHOTS = 100;

export const useAlbumStore = create<AlbumState>()(
  persist(
    (set, get) => ({
      shots: [],
      add: (shot) => set((s) => ({ shots: [shot, ...s.shots] })),
      setNote: (id, note) => set((s) => ({ shots: s.shots.map((x) => (x.id === id ? { ...x, note: note.slice(0, 1000) } : x)) })),
      patch: (id, p) => set((s) => ({ shots: s.shots.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      remove(id) {
        const old = get().shots;
        const shot = old.find((x) => x.id === id);
        set({ shots: old.filter((x) => x.id !== id) });
        const timer = setTimeout(() => void ft?.album.remove(id), UNDO_MS);
        return () => {
          clearTimeout(timer);
          if (shot && !get().shots.some((x) => x.id === id)) set((s) => ({ shots: [...s.shots, shot].sort((a, b) => b.at - a.at) }));
        };
      },
    }),
    { name: 'ft-album-v1', storage: persistStorage<Pick<AlbumState, 'shots'>>(), partialize: (s) => ({ shots: s.shots }) },
  ),
);

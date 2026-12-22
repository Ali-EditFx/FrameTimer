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
  /** تدوير العرض بالدرجات (الملف الأصلي لا يتغير) */
  rot?: number;
}

interface AlbumState {
  shots: Shot[];
  /** ألبوم ثلاثي الأبعاد، وحجم العرض (0.7 إلى 1.8) */
  deep: boolean;
  size: number;
  setView(p: { deep?: boolean; size?: number }): void;
  add(shot: Shot): void;
  setNote(id: ID, note: string): void;
  patch(id: ID, p: Partial<Pick<Shot, 'title' | 'slot' | 'rot'>>): void;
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
      deep: true,
      size: 1,
      setView: (p) => set((s) => ({ deep: p.deep ?? s.deep, size: Math.min(1.8, Math.max(0.7, p.size ?? s.size)) })),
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
    { name: 'ft-album-v1', storage: persistStorage<Partial<Pick<AlbumState, 'shots' | 'deep' | 'size'>>>(), partialize: ({ shots, deep, size }) => ({ shots, deep, size }) },
  ),
);

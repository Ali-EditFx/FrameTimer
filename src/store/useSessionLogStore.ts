/** سجل كل جلسة تركيز (للتقارير: أحسن ساعاتك، وقت كل مرحلة). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { EditingStage, ID } from '@/types/app';
import { persistStorage } from './storage';

export interface SessionEntry {
  /** وقت البداية */
  at: number;
  minutes: number;
  projectId: ID | null;
  stage: EditingStage | null;
}

const MAX_ENTRIES = 3000;

interface SessionLogState {
  entries: SessionEntry[];
  log(entry: SessionEntry): void;
}

export const useSessionLogStore = create<SessionLogState>()(
  persist(
    (set) => ({
      entries: [],
      log: (entry) => set((s) => (entry.minutes > 0 ? { entries: [...s.entries, entry].slice(-MAX_ENTRIES) } : s)),
    }),
    { name: 'ft-sessions-v1', storage: persistStorage<Pick<SessionLogState, 'entries'>>(), partialize: (s) => ({ entries: s.entries }) },
  ),
);

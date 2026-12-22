/** المساعد المحلي: المحادثات (عادي + تهدئة)، الذاكرة، والمجلدات المسموحة. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/types/app';
import { persistStorage } from './storage';

export type Thread = 'main' | 'calm';

export interface ChatMsg {
  id: ID;
  role: 'user' | 'assistant' | 'action';
  text: string;
  /** صور مرفقة (data URL) — ما تنحفظ بالملف حتى ما يكبر */
  images?: string[];
  error?: boolean;
}

const MAX_MESSAGES = 80;
const MAX_MEMORY = 60;
export const newMsgId = (): ID => `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

interface AssistantState {
  threads: Record<Thread, ChatMsg[]>;
  memory: string[];
  folders: string[];
  /** مسار الموديل المختار ('' = أول واحد يلكاه) */
  modelPath: string;
  setModelPath(p: string): void;
  /** يشغّل الموديل أول ما تفتح صفحة المساعد أو التهدئة */
  autoStart: boolean;
  busy: Thread | null;
  /** ما يفعله المساعد الآن (شريط التقدم). pct = null حين لا تُعرف النسبة */
  work: { label: string; pct: number | null } | null;
  setWork(w: AssistantState['work']): void;

  push(thread: Thread, msg: ChatMsg): void;
  patch(thread: Thread, id: ID, p: Partial<ChatMsg>): void;
  clear(thread: Thread): void;
  remember(note: string): void;
  setMemory(list: string[]): void;
  setFolders(list: string[]): void;
  setAutoStart(v: boolean): void;
  setBusy(t: Thread | null): void;
}

export const useAssistantStore = create<AssistantState>()(
  persist(
    (set) => ({
      threads: { main: [], calm: [] },
      memory: [],
      folders: [],
      modelPath: '',
      setModelPath: (modelPath) => set({ modelPath }),
      autoStart: true,
      busy: null,
      work: null,
      setWork: (work) => set({ work }),

      push: (thread, msg) => set((s) => ({ threads: { ...s.threads, [thread]: [...s.threads[thread], msg].slice(-MAX_MESSAGES) } })),
      patch: (thread, id, p) => set((s) => ({ threads: { ...s.threads, [thread]: s.threads[thread].map((m) => (m.id === id ? { ...m, ...p } : m)) } })),
      clear: (thread) => set((s) => ({ threads: { ...s.threads, [thread]: [] } })),
      remember: (note) =>
        set((s) => {
          const n = note.trim().slice(0, 300);
          return n && !s.memory.includes(n) ? { memory: [...s.memory, n].slice(-MAX_MEMORY) } : s;
        }),
      setMemory: (memory) => set({ memory: memory.map((m) => m.trim()).filter(Boolean).slice(-MAX_MEMORY) }),
      setFolders: (folders) => set({ folders }),
      setAutoStart: (autoStart) => set({ autoStart }),
      setBusy: (busy) => set({ busy, work: null }),
    }),
    {
      name: 'ft-assistant-v1',
      storage: persistStorage<Pick<AssistantState, 'threads' | 'memory' | 'folders' | 'autoStart' | 'modelPath'>>(),
      partialize: (s) => ({
        // الصور ما تنحفظ — بس النص
        threads: { main: s.threads.main.map(({ images: _i, ...m }) => m), calm: s.threads.calm.map(({ images: _i, ...m }) => m) },
        memory: s.memory,
        folders: s.folders,
        autoStart: s.autoStart,
        modelPath: s.modelPath,
      }),
    },
  ),
);

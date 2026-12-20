/**
 * حالة كاشف برامج المونتاج في الواجهة.
 * المصدر الحقيقي في main (editorDetector.ts)؛ هنا نسخة للعرض + تفضيل الإظهار التلقائي (محفوظ محلياً).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import type { ActiveWindowInfo, EditorDetectorStatus } from '@/types/app';

interface EditorState {
  status: EditorDetectorStatus | null;
  /** النافذة النشطة الآن (قد تكون فريم تايمر نفسه) */
  current: ActiveWindowInfo | null;
  /** آخر برنامج مونتاج شوهد */
  lastEditor: ActiveWindowInfo | null;
  autoShowOverlay: boolean;

  setStatus(status: EditorDetectorStatus): void;
  setCurrent(info: ActiveWindowInfo): void;
  setAutoShowOverlay(enabled: boolean): void;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set) => ({
      status: null,
      current: null,
      lastEditor: null,
      autoShowOverlay: true,

      setStatus: (status) =>
        set((s) => ({
          status,
          lastEditor: s.lastEditor ?? status.lastEditor,
          current: s.current ?? status.lastWindow,
        })),
      setCurrent: (info) =>
        set((s) => ({ current: info, lastEditor: info.app !== 'unknown' ? info : s.lastEditor })),
      setAutoShowOverlay: (autoShowOverlay) => set({ autoShowOverlay }),
    }),
    {
      name: 'ft-editor-v1',
      storage: createJSONStorage(() => fileStateStorage),
      partialize: (s) => ({ autoShowOverlay: s.autoShowOverlay }),
    },
  ),
);

/** هل برنامج المونتاج هو النافذة الأمامية الآن */
export const selectEditorIsForeground = (s: EditorState) =>
  !!s.current && s.current.app !== 'unknown' && s.current.pid === s.lastEditor?.pid;

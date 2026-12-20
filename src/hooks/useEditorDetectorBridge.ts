/**
 * يربط كاشف البرامج (main) بالواجهة:
 *  - يقرأ الحالة الأولية ويستمع للتغيّرات (حدث فقط عند تغيّر النافذة).
 *  - يزامن خيار «إظهار النافذة المصغرة تلقائياً».
 *  - إذا طابق اسم المشروع في عنوان برنامج المونتاج مشروعاً محفوظاً ⇒ يصبح هو المشروع النشط.
 */
import { useEffect } from 'react';
import type { ActiveWindowInfo } from '@/types/app';
import { ft } from '@/lib/bridge';
import { useEditorStore } from '@/store/useEditorStore';
import { findProjectByName, useProjectStore } from '@/store/useProjectStore';

function autoMatchProject(info: ActiveWindowInfo): void {
  if (info.app === 'unknown' || !info.projectName) return;
  const { projects, activeProjectId, setActiveProject } = useProjectStore.getState();
  const match = findProjectByName(projects, info.projectName, info.app);
  if (match && match.id !== activeProjectId) setActiveProject(match.id);
}

export function useEditorDetectorBridge(): void {
  useEffect(() => {
    if (!ft) return;
    const { setStatus, setCurrent } = useEditorStore.getState();

    void ft.editorDetector.getStatus().then((status) => {
      setStatus(status);
      if (status.lastEditor) autoMatchProject(status.lastEditor);
    });

    const offChange = ft.editorDetector.onChange((info) => {
      setCurrent(info);
      autoMatchProject(info);
    });
    const offStatus = ft.editorDetector.onStatus(setStatus);
    return () => {
      offChange();
      offStatus();
    };
  }, []);

  // مزامنة خيار الإظهار التلقائي مع main (عند البدء وعند التغيير)
  useEffect(() => {
    if (!ft) return;
    const sync = (enabled: boolean) => void ft?.editorDetector.setAutoShowOverlay(enabled);
    sync(useEditorStore.getState().autoShowOverlay);
    let prev = useEditorStore.getState().autoShowOverlay;
    return useEditorStore.subscribe((s) => {
      if (s.autoShowOverlay !== prev) {
        prev = s.autoShowOverlay;
        sync(prev);
      }
    });
  }, []);
}

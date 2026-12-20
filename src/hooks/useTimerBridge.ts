/**
 * يربط محرك المؤقت ببقية التطبيق (يُستدعى مرة واحدة في App):
 *  1) يدفع لقطة المؤقت للنافذة المصغرة عند تغيّر الحالة فقط.
 *  2) ينفّذ أوامر النافذة المصغرة (تشغيل/إيقاف، +5).
 *  3) يحدّث سياق المؤقت (القفل، المشروع).
 *  4) يستمع لأحداث المؤقت — نقطة الربط للمنبه (الخطوة 5) والنقاط (7) ومذكرة «وين وصلت؟» (4).
 */
import { useEffect } from 'react';
import { ft } from '@/lib/bridge';
import { useAppStore } from '@/store/useAppStore';
import { useFocusLockStore } from '@/store/useFocusLockStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { selectActiveTask, useTaskStore } from '@/store/useTaskStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import { EXTEND_MINUTES, buildTimerSnapshot, onTimerEvent, snapshotKey, useTimerStore } from '@/store/useTimerStore';
import { tr } from '@/lib/i18n';

export function useTimerBridge(): void {
  // (3) السياق: القفل والمشروع النشط
  useEffect(() => {
    const apply = () => {
      // القفل في اللقطة = جلسة مقفلة فعلاً (وليس مجرد تفعيل الزر)
      const isLocked = useFocusLockStore.getState().sessionActive;
      const project = selectActiveProject(useProjectStore.getState());
      const task = selectActiveTask(useTaskStore.getState());
      // المهمة النشطة تُربط فقط إن كانت من المشروع الحالي
      const taskInProject = task && task.projectId === project?.id ? task : null;
      useTimerStore.getState().setContext({
        isLocked,
        projectId: project?.id,
        projectName: project?.name,
        taskId: taskInProject?.id,
        taskTitle: taskInProject?.title,
      });
    };
    apply();
    const offLock = useFocusLockStore.subscribe(apply);
    const offProjects = useProjectStore.subscribe(apply);
    const offTasks = useTaskStore.subscribe(apply);
    return () => {
      offLock();
      offProjects();
      offTasks();
    };
  }, []);

  // (1) مزامنة خفيفة مع النافذة المصغرة
  useEffect(() => {
    if (!ft) return;
    let lastKey = '';
    const push = () => {
      const snap = buildTimerSnapshot(useTimerStore.getState(), {
        skin: useAppStore.getState().skin,
        saveReminderAt: useWellbeingStore.getState().saveToastAt,
      });
      const key = snapshotKey(snap);
      if (key === lastKey) return;
      lastKey = key;
      ft?.overlay.pushTimerState(snap);
    };
    push();
    const offTimer = useTimerStore.subscribe(push);
    const offApp = useAppStore.subscribe(push);
    const offWellbeing = useWellbeingStore.subscribe(push);
    return () => {
      offTimer();
      offApp();
      offWellbeing();
    };
  }, []);

  // (2) أوامر النافذة المصغرة
  useEffect(() => {
    if (!ft) return;
    return ft.overlay.onCommand((cmd) => {
      const timer = useTimerStore.getState();
      if (cmd === 'toggle_timer') timer.toggle();
      else if (cmd === 'extend_5') timer.extend(EXTEND_MINUTES);
    });
  }, []);

  // (4) أحداث المؤقت
  useEffect(() => {
    const { notify } = useAppStore.getState();
    return onTimerEvent((event) => {
      switch (event.type) {
        case 'focus_complete':
          // المنبه من useTimerStore، والنقاط وإحصائية اليوم من useGamificationBridge
          // احتساب الدقائق للمهمة والمشروع (مذكرة «وين وصلت؟» في useWellbeingBridge)
          if (event.record.taskId) useTaskStore.getState().addSpentMinutes(event.record.taskId, event.record.actualMinutes, event.record.countsAsSession ? 1 : 0);
          if (event.record.projectId) useProjectStore.getState().addFocusMinutes(event.record.projectId, event.record.actualMinutes);
          notify(
            event.nextMode === 'break'
              ? tr('أحسنت! أنهيت {0} دقيقة تركيز — وقت الراحة', Math.round(event.record.actualMinutes))
              : tr('انتهت الجلسة — كمّل لو تقدر'),
            'ok',
          );
          break;
        case 'skipped':
        case 'reset': {
          const r = event.record;
          if (!r || r.mode !== 'focus' || r.actualMinutes < 1) break;
          if (r.taskId) useTaskStore.getState().addSpentMinutes(r.taskId, r.actualMinutes, 0);
          if (r.projectId) useProjectStore.getState().addFocusMinutes(r.projectId, r.actualMinutes);
          break;
        }
        case 'break_complete':
          notify(tr('انتهت الراحة — جاهز لجلسة تركيز جديدة'), 'info');
          break;
        case 'extended':
          notify(tr('تم التمديد {0} دقائق', event.minutes), 'info');
          break;
        case 'render_mode_started':
          notify(tr('وضع الرندر مفعّل — لن يُحتسب التشتت أثناء التصدير'), 'info');
          break;
        case 'render_mode_ended':
          if (event.reason === 'expired') notify(tr('انتهى وضع الرندر'), 'info');
          break;
        default:
          break;
      }
    });
  }, []);
}

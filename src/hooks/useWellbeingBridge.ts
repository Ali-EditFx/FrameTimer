/**
 * أتمتة الطبقة الإنسانية (يُستدعى مرة واحدة في App):
 *  - فحص الطاقة أول مرة باليوم.
 *  - نهاية جلسة التركيز ⇒ مذكرة «وين وصلت؟» ثم مدرب الاستراحة.
 *  - احتساب العمل المتصل (تصفير بعد راحة حقيقية).
 *  - تذكير Ctrl+S كل 15 دقيقة نشاط فعلي في After Effects أو Premiere.
 */
import { useEffect } from 'react';
import { onTimerEvent } from '@/store/useTimerStore';
import { useEditorStore } from '@/store/useEditorStore';
import { SAVE_REMINDER_DEFAULT_MIN, useWellbeingStore } from '@/store/useWellbeingStore';

const SAVE_CHECK_MS = 30_000;
const SAVE_APPS = new Set(['after_effects', 'premiere']);

export function useWellbeingBridge(): void {
  // فحص الطاقة ببداية اليوم
  useEffect(() => {
    const t = setTimeout(() => {
      const wb = useWellbeingStore.getState();
      if (wb.askEnergyDaily && wb.needsEnergyCheck()) wb.openEnergy();
    }, 900);
    return () => clearTimeout(t);
  }, []);

  // أحداث المؤقت
  useEffect(
    () =>
      onTimerEvent((event) => {
        const wb = useWellbeingStore.getState();
        switch (event.type) {
          case 'started':
            if (event.mode === 'focus') {
              wb.noteFocusStarted();
              wb.closeBreakCoach();
            } else if (!wb.breakCoachOpen) wb.openBreakCoach();
            break;

          case 'focus_complete': {
            wb.recordFocus(event.record.actualMinutes, event.record.endedAt);
            // شاشة واحدة للاستراحة: التمارين + سطر «وين وصلت؟» بدل نافذتين وراء بعض
            if (event.nextMode === 'break') wb.openBreakCoach();
            break;
          }

          case 'break_complete':
            if (event.record.actualMinutes >= 5) wb.recordRealBreak(event.record.endedAt);
            wb.closeBreakCoach();
            break;

          case 'skipped':
            if (event.record.mode === 'focus') wb.recordFocus(event.record.actualMinutes, event.record.endedAt);
            else wb.closeBreakCoach();
            break;

          case 'reset':
            if (event.record) wb.recordFocus(event.record.actualMinutes, event.record.endedAt);
            break;

          default:
            break;
        }
      }),
    [],
  );

  // تذكير الحفظ: يحتسب فقط الوقت الذي يكون فيه AE أو Premiere في المقدمة
  useEffect(() => {
    let activeMs = 0;
    const id = setInterval(() => {
      const wb = useWellbeingStore.getState();
      if (!wb.saveReminderEnabled) {
        activeMs = 0;
        return;
      }
      const current = useEditorStore.getState().current;
      if (!current || !SAVE_APPS.has(current.app)) return;
      activeMs += SAVE_CHECK_MS;
      const intervalMs = (wb.saveReminderIntervalMin ?? SAVE_REMINDER_DEFAULT_MIN) * 60_000;
      if (activeMs >= intervalMs) {
        activeMs = 0;
        wb.triggerSaveReminder();
      }
    }, SAVE_CHECK_MS);
    return () => clearInterval(id);
  }, []);
}

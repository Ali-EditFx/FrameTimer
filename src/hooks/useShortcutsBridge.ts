/**
 * الاختصارات العالمية في الواجهة (يُستدعى مرة واحدة في App):
 *  - يفعّل/يلغي التسجيل في main حسب الإعداد (ويبلّغ إذا حجز برنامج آخر بعضها).
 *  - ينفّذ ما يخص الواجهة: تشغيل/إيقاف المؤقت، التسجيل الصوتي، ربط الهاتف.
 *  (إظهار/نقل النافذة المصغرة يُنفَّذ في main مباشرة)
 */
import { useEffect } from 'react';
import { ft } from '@/lib/bridge';
import { useAppStore } from '@/store/useAppStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useTimerStore } from '@/store/useTimerStore';
import { tr } from '@/lib/i18n';

export function useShortcutsBridge(): void {
  // (1) التسجيل حسب الإعداد
  useEffect(() => {
    if (!ft) return;
    const apply = async (enabled: boolean) => {
      const res = await ft!.shortcuts.setEnabled(enabled);
      const failed = res.data?.failed ?? [];
      if (!res.ok) useAppStore.getState().notify(res.error ?? tr('تعذر تسجيل الاختصارات'), 'warn');
      else if (enabled && failed.length) {
        useAppStore.getState().notify(tr('بعض الاختصارات محجوزة لبرنامج آخر: {0}', failed.map((a) => a.split('+').pop()).join(tr('، '))), 'warn');
      }
    };
    void apply(useSettingsStore.getState().shortcutsEnabled);
    return useSettingsStore.subscribe((s, prev) => {
      if (s.shortcutsEnabled !== prev.shortcutsEnabled) void apply(s.shortcutsEnabled);
    });
  }, []);

  // (2) الأوامر القادمة من main
  useEffect(() => {
    if (!ft) return;
    return ft.shortcuts.onAction((action) => {
      const app = useAppStore.getState();
      switch (action) {
        case 'toggle_timer': {
          const timer = useTimerStore.getState();
          timer.toggle();
          break;
        }
        case 'open_voice':
          app.openModal('voice');
          break;
        case 'open_phone_bridge':
          app.go('transfer');
          break;
        default:
          break;
      }
    });
  }, []);
}

/**
 * ربط الخادم المحلي companion_hub بالتطبيق (يُستدعى مرة واحدة في App):
 *  - تشغيل الخادم تلقائياً عند فتح البرنامج (إن كان «تشغيل تلقائي» مفعلاً وبيئته مثبتة).
 *  - اتصال WebSocket دائم بإعادة اتصال هادئة.
 *  - إبلاغ الخادم بالمشروع النشط (وجهة ملفات الهاتف).
 *  - استقبال الملفات فوراً في صندوق المشروع + مزامنة ما وصل والبرنامج مغلق.
 *  - تحميل نموذج Whisper المختار مسبقاً في الخلفية.
 */
import { useEffect } from 'react';
import { usePhoneRemote } from '@/hooks/usePhoneRemote';
import { ft } from '@/lib/bridge';
import {
  companionSocket,
  launchCompanionServer,
  listInboxFiles,
  listOutbox,
  useCompanionStore,
  sanitizeInboxFile,
  warmupWhisper,
} from '@/services/companionClient';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { tr } from '@/lib/i18n';

export function useCompanionBridge(): void {
  usePhoneRemote();

  // (1) التشغيل والاتصال
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { autoConnect } = useSettingsStore.getState().companion;
      if (autoConnect && ft) {
        // حتى لو الخادم شغال من قبل: Electron لازم يعرف عنوانه، وإلا «إرسال للتلفون» يكول مغلق
        await launchCompanionServer(); // فشل التشغيل يظهر فقط داخل نافذة «ربط الهاتف»
      }
      if (!cancelled) companionSocket.start();
    })();
    return () => {
      cancelled = true;
      companionSocket.stop();
    };
  }, []);

  // (2) المشروع النشط = وجهة ملفات الهاتف
  useEffect(() => {
    const push = () => {
      const p = selectActiveProject(useProjectStore.getState());
      companionSocket.setActiveProject(p ? { id: p.id, name: p.name } : null);
    };
    push();
    return useProjectStore.subscribe((s, prev) => {
      if (s.activeProjectId !== prev.activeProjectId || selectActiveProject(s)?.name !== selectActiveProject(prev)?.name) push();
    });
  }, []);

  // (3) عند كل اتصال: مزامنة الملفات + تجهيز Whisper
  useEffect(
    () =>
      companionSocket.onOpen(() => {
        void warmupWhisper(useSettingsStore.getState().companion.whisperModel);
        void listOutbox()
          .then((outbox) => useCompanionStore.setState({ outbox }))
          .catch(() => undefined);
        void listInboxFiles()
          .then((files) => {
            const added = useProjectStore.getState().addInboxFiles(files);
            if (added) useAppStore.getState().notify(tr('{0} ملفات من الهاتف أُضيفت لصندوق الوارد', added), 'info');
          })
          .catch(() => undefined);
      }),
    [],
  );

  // (4) الأحداث الفورية
  useEffect(
    () =>
      companionSocket.onEvent((event) => {
        const app = useAppStore.getState();
        if (event.type === 'file_uploaded') {
          const file = sanitizeInboxFile(event.file);
          if (!file) return;
          if (useProjectStore.getState().addInboxFiles([file])) {
            app.notify(tr('وصل من الهاتف: {0}', file.note || file.name), 'ok');
          }
        } else if (event.type === 'file_deleted' && event.fileId) {
          useProjectStore.getState().removeInboxFile(event.fileId);
        } else if (event.type === 'outbox_changed') {
          useCompanionStore.setState({ outbox: event.files });
        } else if (event.type === 'phone_connected') {
          app.notify(tr('الهاتف متصل — جاهز لاستقبال الصور والملفات'), 'ok');
        }
      }),
    [],
  );

  // (5) تغيّر الإعدادات: العنوان ⇒ إعادة اتصال، النموذج ⇒ تحميل مسبق
  useEffect(
    () =>
      useSettingsStore.subscribe((s, prev) => {
        if (s.companion.serverUrl !== prev.companion.serverUrl) companionSocket.reconnectNow();
        if (s.companion.whisperModel !== prev.companion.whisperModel) void warmupWhisper(s.companion.whisperModel);
      }),
    [],
  );
}

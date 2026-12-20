/**
 * يربط القفل الصارم بالعملية الرئيسية (يُستدعى مرة واحدة في App):
 *  1) يحسب «جلسة مقفلة» = القفل مفعّل + وضع تركيز + المؤقت ليس خاملاً.
 *     بدايتها ⇒ إرسال الإعدادات + تشغيل الحارس + الستارة. نهايتها ⇒ إيقاف الاثنين.
 *  2) يعيد إرسال الإعدادات فقط عند تغيّرها (القوائم، وضع الرندر).
 *  3) يعيد ضبط الستارة عند تغيير إعداداتها أثناء الجلسة.
 *  4) يستقبل المخالفات (الدرع + الخصم) وحالة الحارس (تصاريح البحث، الحمايات).
 *
 * ترتيب الإرسال: setConfig ثم start ثم setCurtain تُرسل متتابعة بدون await بينها
 * ⇒ تصل للعملية الرئيسية بنفس الترتيب حتى لو انتهت الجلسة فوراً بعدها.
 */
import { useEffect } from 'react';
import { ft } from '@/lib/bridge';
import { VIOLATION_PENALTY_POINTS } from '@/data/focusDefaults';
import { useAppStore } from '@/store/useAppStore';
import { useFocusStatsStore } from '@/store/storage';
import { useGamificationStore } from '@/store/useGamificationStore';
import { buildGuardConfig, useFocusLockStore } from '@/store/useFocusLockStore';
import { useRewardStore } from '@/store/useRewardStore';
import { useTimerStore } from '@/store/useTimerStore';
import { tr } from '@/lib/i18n';

const lockStore = () => useFocusLockStore.getState();

function currentConfig() {
  const { isRenderMode, renderModeUntil } = useTimerStore.getState();
  return buildGuardConfig(lockStore(), { isRenderMode, renderModeUntil });
}

const focusing = () => {
  const { mode, status } = useTimerStore.getState();
  return mode === 'focus' && status !== 'idle';
};

function computeSessionActive(): boolean {
  const { armed, lockScope, needUntil } = lockStore();
  if (!armed || needUntil) return false;
  if (focusing()) return true;
  // القفل الدائم: الاستراحة ووقت الجائزة مفتوحين
  const { mode, status } = useTimerStore.getState();
  const resting = mode === 'break' && status !== 'idle';
  return lockScope === 'always' && !resting && !useRewardStore.getState().play;
}

async function applyCurtain(): Promise<void> {
  if (!ft) return;
  const { sessionActive, secondScreenEnabled, secondScreenMode } = lockStore();
  const res = await ft.secondScreen.setCurtain(sessionActive && secondScreenEnabled, secondScreenMode);
  // قد تنتهي الجلسة أثناء الانتظار
  if (!lockStore().sessionActive) return;
  if (res.ok) lockStore().setCurtainDisplays(res.data?.displays ?? 0);
  else useAppStore.getState().notify(res.error ?? tr('تعذر تفعيل ستارة الشاشة الثانية'), 'warn');
}

async function startLock(): Promise<void> {
  const { notify } = useAppStore.getState();
  if (!ft) {
    notify(tr('القفل الصارم يعمل داخل تطبيق سطح المكتب فقط'), 'warn');
    return;
  }
  const configP = ft.focusGuard.setConfig(currentConfig());
  const startP = ft.focusGuard.start();
  const curtainP = applyCurtain();

  const [, started] = await Promise.all([configP, startP, curtainP]);
  if (!lockStore().sessionActive) return;
  if (started.ok && started.data) lockStore().setResearch(started.data);
  if (!started.ok) {
    notify(started.error ?? tr('تعذر تشغيل الحارس الصارم'), 'warn');
    return;
  }
  const screens = lockStore().curtainDisplays;
  notify(
    screens > 0
      ? tr('القفل الصارم بدأ — {0}', screens === 1 ? tr('الشاشة الثانية مقفلة') : tr('{0} شاشات مقفلة', screens))
      : tr('القفل الصارم بدأ — الحارس يراقب المشتتات'),
    'warn',
  );
}

function stopLock(): void {
  if (!ft) return;
  void ft.focusGuard.stop();
  void ft.secondScreen.setCurtain(false, lockStore().secondScreenMode);
}

export function useFocusGuardBridge(): void {
  // (1) بداية/نهاية الجلسة المقفلة
  useEffect(() => {
    const sync = () => {
      lockStore().setInSession(focusing());
      const next = computeSessionActive();
      if (next === lockStore().sessionActive) return;
      lockStore().setSessionActive(next);
      if (next) void startLock();
      else stopLock();
    };
    sync();
    const offTimer = useTimerStore.subscribe(sync);
    const offLock = useFocusLockStore.subscribe(sync);
    const offPlay = useRewardStore.subscribe(sync);
    return () => {
      offTimer();
      offLock();
      offPlay();
      // إغلاق/إعادة تحميل الواجهة: main يوقف كل شيء أيضاً (shutdownLock) — هذا للاحتياط
      if (lockStore().sessionActive) stopLock();
    };
  }, []);

  // «أحتاج شي ضروري»: يرجع القفل وحده بنهاية الوقت
  const needUntil = useFocusLockStore((s) => s.needUntil);
  useEffect(() => {
    if (!needUntil) return;
    const id = setTimeout(
      () => {
        lockStore().endNeed();
        useAppStore.getState().notify(tr('خلص وقت الضرورة — رجع القفل'), 'warn');
      },
      Math.max(0, needUntil - Date.now()),
    );
    return () => clearTimeout(id);
  }, [needUntil]);

  // (2) الإعدادات عند تغيّرها فقط (القوائم/وضع الرندر/حالة القفل)
  useEffect(() => {
    if (!ft) return;
    let lastKey = '';
    const push = () => {
      const config = currentConfig();
      const key = JSON.stringify(config);
      if (key === lastKey) return;
      lastKey = key;
      void ft?.focusGuard.setConfig(config);
    };
    push();
    const offTimer = useTimerStore.subscribe(push);
    const offLock = useFocusLockStore.subscribe(push);
    return () => {
      offTimer();
      offLock();
    };
  }, []);

  // (3) تغيير إعدادات الستارة أثناء الجلسة
  useEffect(() => {
    if (!ft) return;
    return useFocusLockStore.subscribe((s, prev) => {
      if (!s.sessionActive || !prev.sessionActive) return; // البداية/النهاية يتولاها (1)
      if (s.secondScreenEnabled === prev.secondScreenEnabled && s.secondScreenMode === prev.secondScreenMode) return;
      void applyCurtain();
    });
  }, []);

  // (4) المخالفات وحالة الحارس
  useEffect(() => {
    if (!ft) return;
    const offViolation = ft.focusGuard.onViolation((v) => {
      const lock = lockStore();
      // مخالفة متأخرة بعد انتهاء الجلسة لا تفتح الدرع
      if (!lock.sessionActive && !v.resolved) return;
      const { isNew, newlyPenalized } = lock.applyViolation(v);
      // إحصائية اليوم للمشروع الحالي
      if (isNew) useFocusStatsStore.getState().recordViolation(useTimerStore.getState().context.projectId ?? null);
      if (newlyPenalized) {
        // الخصم والإشعار من نظام النقاط (−15)
        useGamificationStore.getState().penalizeViolation(v.label);
        lock.addPenalty(VIOLATION_PENALTY_POINTS);
      }
    });

    const offStatus = ft.focusGuard.onStatus((st) => {
      const lock = lockStore();
      lock.setResearch(st.research);
      if (lock.sessionActive && st.active) lock.setCurtainDisplays(st.curtainDisplays);
      if (!lock.sessionActive || st.active) return;
      // main أوقف الحارس بنفسه (حماية) ⇒ فك القفل في الواجهة بدل حالة معلّقة
      if (st.stoppedBy === 'watchdog' || st.stoppedBy === 'window_closed') {
        useFocusLockStore.setState({ armed: false }); // (1) ينهي الجلسة ويزيل الستارة
        useAppStore
          .getState()
          .notify(
            st.stoppedBy === 'watchdog' ? tr('أُلغي القفل تلقائياً بعد 4 ساعات متواصلة — للحماية') : tr('أُلغي القفل لأن النافذة الرئيسية أُغلقت'),
            'info',
          );
      }
    });

    return () => {
      offViolation();
      offStatus();
    };
  }, []);
}

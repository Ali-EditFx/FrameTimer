import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';

import { TitleBar } from '@/components/layout/TitleBar';
import { SideNav } from '@/components/layout/SideNav';
import { CommandPalette } from '@/components/CommandPalette';
import { Onboarding } from '@/components/Onboarding';
import { AppTour } from '@/components/AppTour';
import { useLifeBridge } from '@/hooks/useLifeBridge';
import { useLifeStore } from '@/store/useLifeStore';
import { useUiStore } from '@/store/useUiStore';
import { useQuranPlayer } from '@/audio/quranPlayer';
import { Celebration } from '@/components/Celebration';
import { NoticeToast } from '@/components/common/NoticeToast';
import { Modal } from '@/components/ui';
import { VoiceTaskModal } from '@/components/VoiceTaskModal';
import { SleepCheckIn } from '@/components/SleepCheckIn';
import { WellbeingLayer } from '@/components/WellbeingWidgets';
import { AdhanBar } from '@/components/AdhanBar';
import { AlarmRingingBar, AmbientMixer } from '@/components/AmbientMixer';
import { BreathingModal } from '@/components/BreathingModal';
import { FocusShieldOverlay } from '@/components/FocusShieldOverlay';
import { EmergencyExitModal } from '@/components/EmergencyExitModal';
import { NeedUnlockModal } from '@/components/NeedUnlock';
import { RewardsShopModal } from '@/components/RewardsShopModal';
import { TimerPage } from '@/pages/TimerPage';
import { PageBoundary } from '@/components/PageBoundary';
import { TasksPage } from '@/pages/TasksPage';
import { DailyPage } from '@/pages/DailyPage';
import { RewardOverlays, RewardsPage } from '@/pages/RewardsPage';
import { useAssistantStore } from '@/store/useAssistantStore';
import { useWellbeingBridge } from '@/hooks/useWellbeingBridge';
import { useCompanionBridge } from '@/hooks/useCompanionBridge';
import { useEditorDetectorBridge } from '@/hooks/useEditorDetectorBridge';
import { useTimerBridge } from '@/hooks/useTimerBridge';
import { useFocusGuardBridge } from '@/hooks/useFocusGuardBridge';
import { useShortcutsBridge } from '@/hooks/useShortcutsBridge';
import { useGamificationBridge } from '@/store/useGamificationStore';
import { isCleanLockedSession } from '@/store/useFocusLockStore';
import { useRewardBridge } from '@/store/useRewardStore';
import { useAppStore, type Page } from '@/store/useAppStore';
import { useSpaceStore } from '@/store/useSpaceStore';
import { ensureSpaces, refreshDaily, syncRoles } from '@/lib/spaces';
import { ft } from '@/lib/bridge';
import { transit } from '@/lib/transition';
import { lang, tr } from '@/lib/i18n';

// صفحات ما تنفتح أول شي ⇒ تتحمل وقت الحاجة حتى يفتح البرنامج أسرع
const QuranBar = lazy(() => import('@/pages/FaithPage').then((m) => ({ default: m.QuranBar })));
const PAGES: Partial<Record<Page, ComponentType>> = { timer: TimerPage, tasks: TasksPage, daily: DailyPage, rewards: RewardsPage };
const LOADERS: Partial<Record<Page, () => Promise<ComponentType>>> = {
  plan: () => import('@/pages/PlanPage').then((m) => m.PlanPage),
  me: () => import('@/pages/MePage').then((m) => m.MePage),
  faith: () => import('@/pages/FaithPage').then((m) => m.FaithPage),
  quran: () => import('@/pages/FaithPage').then((m) => m.QuranPage),
  album: () => import('@/pages/AlbumPage').then((m) => m.AlbumPage),
  assistant: () => import('@/pages/AssistantPage').then((m) => m.AssistantPage),
  calm: () => import('@/pages/CalmPage').then((m) => m.CalmPage),
  paper: () => import('@/pages/PaperPage').then((m) => m.PaperPage),
  transfer: () => import('@/pages/TransferPage').then((m) => m.TransferPage),
  reports: () => import('@/pages/ReportsPage').then((m) => m.ReportsPage),
  settings: () => import('@/pages/SettingsPage').then((m) => m.SettingsPage),
  leaderboard: () => import('@/pages/LeaderboardPage').then((m) => m.LeaderboardPage),
  notebook: () => import('@/pages/NotebookPage').then((m) => m.NotebookPage),
  money: () => import('@/pages/MoneyPage').then((m) => m.MoneyPage),
  notes: () => import('@/pages/NotesPage').then((m) => m.NotesPage),
  games: () => import('@/pages/GamesPage').then((m) => m.GamesPage),
  achievements: () => import('@/pages/AchievementsPage').then((m) => m.AchievementsPage),
};
const OPENING: Partial<Record<Page, 'book' | 'quran'>> = { notebook: 'book', quran: 'quran' };

/** الصفحة المعروضة: تلحق بصفحة المخزن بعد تحميلها، وبحركة انتقال تناسبها */
function useShownPage() {
  const page = useAppStore((s) => s.page);
  const [shown, setShown] = useState<{ page: Page; View: ComponentType }>({ page: 'timer', View: TimerPage });
  const current = useRef(shown.page);
  useEffect(() => {
    let alive = true;
    const show = (View: ComponentType) => {
      if (!alive || current.current === page) return;
      const from = current.current;
      const apply = () => {
        current.current = page;
        setShown({ page, View });
      };
      const [open, close] = [OPENING[page], OPENING[from]];
      if (useUiStore.getState().touring) apply();
      else transit(open ? `${open}-open` : close ? `${close}-close` : 'page', apply);
    };
    const ready = PAGES[page];
    if (ready) show(ready);
    else
      LOADERS[page]!().then(
        (View) => show((PAGES[page] = View)),
        // فشل التحميل يظهر داخل PageBoundary بدل شاشة لا تستجيب
        (e) => show(() => { throw e; }),
      );
    return () => void (alive = false);
  }, [page]);
  return shown;
}

/** واجهات بملء النافذة: بلا قائمة جانبية، والخروج بزر الرجوع أو Esc */
const FULL: Page[] = ['notebook', 'quran'];

/** زر رجوع عام: Esc (إذا ماكو نافذة مفتوحة)، Alt+← ، وزر الرجوع بالماوس */
function useBackKeys() {
  useEffect(() => {
    const back = () => useAppStore.getState().back();
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');
      // e.code حتى يشتغل ويا لوحة المفاتيح العربية
      if (e.ctrlKey && e.code === 'KeyK') return e.preventDefault(), useAppStore.getState().openModal('palette');
      if (e.ctrlKey && !e.shiftKey && e.code === 'KeyZ' && !typing) return e.preventDefault(), void useAppStore.getState().undoLast();
      if (e.altKey && e.key === 'ArrowLeft') return back();
      if (e.key !== 'Escape' || document.querySelector('[role=dialog]')) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return el.blur();
      back();
    };
    const onMouse = (e: MouseEvent) => e.button === 3 && back();
    window.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onMouse);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onMouse);
    };
  }, []);
}

export default function App() {
  const skin = useAppStore((s) => s.skin);
  const { page, View } = useShownPage();
  const activeModal = useAppStore((s) => s.activeModal);
  const closeModal = useAppStore((s) => s.closeModal);

  useTimerBridge();
  useEditorDetectorBridge();
  useWellbeingBridge();
  useFocusGuardBridge();
  useGamificationBridge(isCleanLockedSession);
  useShortcutsBridge();
  useCompanionBridge();
  useRewardBridge();
  useBackKeys();
  useLifeBridge();
  const onboarded = useLifeStore((s) => s.onboarded);
  const reciting = useQuranPlayer((s) => s.surah !== null);

  useEffect(() => {
    document.documentElement.dataset.skin = skin;
  }, [skin]);

  useEffect(() => {
    void ft?.app.setLang(lang);
    ensureSpaces();
    refreshDaily();
    syncRoles();
    // من يترك البرنامج مفتوحاً لليلة كاملة
    const id = setInterval(refreshDaily, 60_000);
    const off = useSpaceStore.subscribe(syncRoles);
    return () => (clearInterval(id), off());
  }, []);

  // المجلدات المسموحة للمساعد تنرسل للعملية الرئيسية (هي اللي تتحقق منها)
  const aiFolders = useAssistantStore((s) => s.folders);
  useEffect(() => ft?.ai.setFolders(aiFolders), [aiFolders]);
  const aiModel = useAssistantStore((s) => s.modelPath);
  useEffect(() => ft?.ai.setModel(aiModel), [aiModel]);

  const touring = useUiStore((s) => s.touring || !s.toured) && onboarded;

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        {(!FULL.includes(page) || touring) && <SideNav />}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <main className="flex min-h-0 flex-1 flex-col" key={page}>
            <PageBoundary key={page}>
              <View />
            </PageBoundary>
          </main>
          <AppTour />
          {reciting && (
            <div className="px-4 pb-3">
              <Suspense fallback={null}>
                <QuranBar />
              </Suspense>
            </div>
          )}
        </div>
      </div>

      <VoiceTaskModal open={activeModal === 'voice'} onClose={closeModal} />
      <BreathingModal open={activeModal === 'breathing'} onClose={closeModal} />
      <RewardsShopModal open={activeModal === 'shop'} onClose={closeModal} />
      {activeModal === 'sounds' && (
        <Modal label={tr('أصوات التركيز')} onClose={closeModal}>
          <AmbientMixer />
        </Modal>
      )}
      {activeModal === 'palette' && <CommandPalette />}
      {!onboarded && <Onboarding />}
      <RewardOverlays />
      <WellbeingLayer />
      {!touring && <SleepCheckIn />}
      <AdhanBar />
      <AlarmRingingBar />
      <FocusShieldOverlay />
      <EmergencyExitModal />
      <NeedUnlockModal />
      <Celebration />
      <NoticeToast />
    </div>
  );
}

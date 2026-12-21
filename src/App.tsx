import { lazy, Suspense, useEffect } from 'react';

import { TitleBar } from '@/components/layout/TitleBar';
import { SideNav } from '@/components/layout/SideNav';
import { CommandPalette } from '@/components/CommandPalette';
import { Onboarding } from '@/components/Onboarding';
import { AppTour } from '@/components/AppTour';
import { useLifeBridge } from '@/hooks/useLifeBridge';
import { useLifeStore } from '@/store/useLifeStore';
import { useQuranPlayer } from '@/audio/quranPlayer';
import { NoticeToast } from '@/components/common/NoticeToast';
import { Modal } from '@/components/ui';
import { VoiceTaskModal } from '@/components/VoiceTaskModal';
import { SleepCheckIn } from '@/components/SleepCheckIn';
import { WellbeingLayer } from '@/components/WellbeingWidgets';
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
import { useAppStore } from '@/store/useAppStore';
import { selectSpace, useProjectStore } from '@/store/useProjectStore';
import { ft } from '@/lib/bridge';
import { lang, tr } from '@/lib/i18n';

// صفحات ما تنفتح أول شي ⇒ تتحمل وقت الحاجة حتى يفتح البرنامج أسرع
const AlbumPage = lazy(() => import('@/pages/AlbumPage').then((m) => ({ default: m.AlbumPage })));
const PaperPage = lazy(() => import('@/pages/PaperPage').then((m) => ({ default: m.PaperPage })));
const TransferPage = lazy(() => import('@/pages/TransferPage').then((m) => ({ default: m.TransferPage })));
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AssistantPage = lazy(() => import('@/pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const LeaderboardPage = lazy(() => import('@/pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })));
const NotebookPage = lazy(() => import('@/pages/NotebookPage').then((m) => ({ default: m.NotebookPage })));
const CalmPage = lazy(() => import('@/pages/CalmPage').then((m) => ({ default: m.CalmPage })));

const PlanPage = lazy(() => import('@/pages/PlanPage').then((m) => ({ default: m.PlanPage })));
const MePage = lazy(() => import('@/pages/MePage').then((m) => ({ default: m.MePage })));
const FaithPage = lazy(() => import('@/pages/FaithPage').then((m) => ({ default: m.FaithPage })));
const QuranBar = lazy(() => import('@/pages/FaithPage').then((m) => ({ default: m.QuranBar })));

const PAGES = {
  plan: PlanPage,
  me: MePage,
  faith: FaithPage,
  daily: DailyPage,
  album: AlbumPage,
  timer: TimerPage,
  tasks: TasksPage,
  assistant: AssistantPage,
  calm: CalmPage,
  paper: PaperPage,
  rewards: RewardsPage,
  transfer: TransferPage,
  reports: ReportsPage,
  settings: SettingsPage,
  leaderboard: LeaderboardPage,
  notebook: NotebookPage,
};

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
  const page = useAppStore((s) => s.page);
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
    // آخر مرة كان بالمود اليومي ⇒ نفتح عليه
    if (useAppStore.getState().page === 'timer' && selectSpace(useProjectStore.getState()) === 'life') useAppStore.setState({ page: 'daily' });
  }, []);

  // المجلدات المسموحة للمساعد تنرسل للعملية الرئيسية (هي اللي تتحقق منها)
  const aiFolders = useAssistantStore((s) => s.folders);
  useEffect(() => ft?.ai.setFolders(aiFolders), [aiFolders]);
  const aiModel = useAssistantStore((s) => s.modelPath);
  useEffect(() => ft?.ai.setModel(aiModel), [aiModel]);

  const Page = PAGES[page];

  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <SideNav />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <main className="flex min-h-0 flex-1 flex-col" key={page}>
            <PageBoundary key={page}>
              <Suspense fallback={null}>
                <Page />
              </Suspense>
            </PageBoundary>
          </main>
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
      <AppTour />
      <RewardOverlays />
      <WellbeingLayer />
      <SleepCheckIn />
      <AlarmRingingBar />
      <FocusShieldOverlay />
      <EmergencyExitModal />
      <NeedUnlockModal />
      <NoticeToast />
    </div>
  );
}

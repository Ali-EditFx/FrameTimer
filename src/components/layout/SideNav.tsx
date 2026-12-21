/** التنقل الجانبي: ينطوي لأيقونات، وكل صفحة تكدر تخفيها من الإعدادات ← الشكل. */
import { BarChart3, BookHeart, CalendarCheck, CalendarClock, FileText, Gift, HeartHandshake, Images, NotebookPen, Trophy, ListChecks, MessageCircle, PanelRightClose, PanelRightOpen, Search, Smartphone, Timer, Undo2, UserRound } from 'lucide-react';
import { k, tr } from '@/lib/i18n';
import { useAppStore, type Page } from '@/store/useAppStore';
import { useFaithStore } from '@/store/useFaithStore';
import { useLifeStore } from '@/store/useLifeStore';
import { useRewardStore } from '@/store/useRewardStore';
import { useUiStore } from '@/store/useUiStore';

export const NAV: Array<{ id: Page; label: string; Icon: typeof Timer; group: number }> = [
  { id: 'timer', label: k('المؤقت'), Icon: Timer, group: 0 },
  { id: 'tasks', label: k('المهام'), Icon: ListChecks, group: 0 },
  { id: 'daily', label: k('يومي'), Icon: CalendarCheck, group: 0 },
  { id: 'plan', label: k('خطة اليوم'), Icon: CalendarClock, group: 0 },
  { id: 'assistant', label: k('المساعد'), Icon: MessageCircle, group: 0 },
  { id: 'me', label: k('أنت'), Icon: UserRound, group: 1 },
  { id: 'faith', label: k('ديني'), Icon: BookHeart, group: 1 },
  { id: 'calm', label: k('الهدوء'), Icon: HeartHandshake, group: 1 },
  { id: 'rewards', label: k('الجوائز'), Icon: Gift, group: 1 },
  { id: 'leaderboard', label: k('المتصدرون'), Icon: Trophy, group: 1 },
  { id: 'reports', label: k('التقارير'), Icon: BarChart3, group: 1 },
  { id: 'album', label: k('الألبوم'), Icon: Images, group: 2 },
  { id: 'notebook', label: k('دفترك'), Icon: NotebookPen, group: 2 },
  { id: 'paper', label: k('الورقة'), Icon: FileText, group: 2 },
  { id: 'transfer', label: k('النقل'), Icon: Smartphone, group: 2 },
];

/** الصفحات اللي تناسب المستخدم: الدين حسب اختياره، وصفحات المونتاج للمونتير */
export function useVisiblePages(): typeof NAV {
  const hidden = useUiStore((s) => s.hidden);
  const faith = useFaithStore((s) => s.enabled);
  const roles = useLifeStore((s) => s.roles);
  const editor = !roles.length || roles.includes('editor') || roles.includes('freelancer');
  return NAV.filter((n) => !hidden.includes(n.id) && (n.id !== 'faith' || faith) && (n.id !== 'album' || editor));
}

export function SideNav() {
  const page = useAppStore((s) => s.page);
  const { go, openModal, undoLast } = useAppStore.getState();
  const lastUndo = useAppStore((s) => s.undoStack[0]?.text);
  const open = useUiStore((s) => s.navOpen);
  const setUi = useUiStore((s) => s.set);
  const ready = useRewardStore((s) => s.rewards.filter((r) => r.unlockedAt && !r.claimedAt).length);
  const items = useVisiblePages();
  const cls = `relative flex h-10 w-full shrink-0 items-center gap-3 rounded-[var(--ft-radius-control)] px-3 text-[13.5px] whitespace-nowrap transition-colors`;

  return (
    <nav className="ft-side border-line flex shrink-0 flex-col gap-0.5 overflow-x-hidden overflow-y-auto border-e p-2" data-open={open} aria-label={tr('الأقسام')}>
      <button type="button" className={`${cls} text-muted hover:bg-hover hover:text-fg`} title={`${tr('بحث سريع')} (Ctrl+K)`} aria-label={tr('بحث سريع')} onClick={() => openModal('palette')}>
        <Search size={17} strokeWidth={1.7} className="shrink-0" />
        {open && <span className="flex-1 text-start">{tr('بحث سريع')}</span>}
        {open && <kbd className="text-faint text-[11px]" dir="ltr">Ctrl K</kbd>}
      </button>
      {items.map(({ id, label, Icon, group }, i) => (
        <span key={id} className="contents">
          {i > 0 && items[i - 1].group !== group && <span className="bg-line mx-2 my-1.5 h-px shrink-0" />}
          <button type="button" data-tour={id} aria-current={page === id ? 'page' : undefined} aria-label={tr(label)} title={open ? undefined : tr(label)} onClick={() => go(id)} className={`${cls} ${page === id ? 'bg-accent-soft text-accent font-medium' : 'text-muted hover:bg-hover hover:text-fg'}`}>
            <Icon size={18} strokeWidth={1.7} className="shrink-0" />
            {open && <span>{tr(label)}</span>}
            {id === 'rewards' && ready > 0 && <span className="bg-accent absolute end-2.5 top-2 h-2 w-2 rounded-full" />}
          </button>
        </span>
      ))}
      <span className="flex-1" />
      <button type="button" disabled={!lastUndo} className={`${cls} text-muted hover:bg-hover hover:text-fg disabled:opacity-35`} title={lastUndo ? `${tr('رجّع')}: ${lastUndo} (Ctrl+Z)` : tr('ماكو شي يرجع')} aria-label={tr('رجّع آخر شي')} onClick={() => undoLast()}>
        <Undo2 size={17} strokeWidth={1.7} className="shrink-0" />
        {open && <span>{tr('رجّع آخر شي')}</span>}
      </button>
      <button type="button" className={`${cls} text-muted hover:bg-hover hover:text-fg`} aria-expanded={open} aria-label={open ? tr('صغّر القائمة') : tr('وسّع القائمة')} title={open ? undefined : tr('وسّع القائمة')} onClick={() => setUi({ navOpen: !open })}>
        {open ? <PanelRightClose size={17} strokeWidth={1.7} className="shrink-0 ltr:-scale-x-100" /> : <PanelRightOpen size={17} strokeWidth={1.7} className="shrink-0 ltr:-scale-x-100" />}
        {open && <span>{tr('صغّر القائمة')}</span>}
      </button>
    </nav>
  );
}

/** التنقل الجانبي: ينطوي لأيقونات، وكل صفحة تكدر تخفيها من الإعدادات ← الشكل. */
import { BarChart3, BookHeart, CalendarCheck, CalendarClock, ChevronDown, FileText, Gift, HeartHandshake, Images, NotebookPen, StickyNote, Trophy, Wallet, Medal, Gamepad2, HeartPulse, ListChecks, MessageCircle, PanelRightClose, PanelRightOpen, Search, Smartphone, Timer, Undo2, } from 'lucide-react';
import { k, tr } from '@/lib/i18n';
import { useAppStore, type Page } from '@/store/useAppStore';
import { useFaithStore } from '@/store/useFaithStore';
import { pageShown, useSpaceStore } from '@/store/useSpaceStore';
import { useRewardStore } from '@/store/useRewardStore';
import { useUiStore } from '@/store/useUiStore';

/** مرتبة بالأهمية: العمل، ثم يومك، ثم التحفيز، والباقي داخل «المزيد». كل مجموعة تنطوي بضغطة */
export const NAV: Array<{ id: Page; label: string; Icon: typeof Timer; group: 0 | 1 | 2 | 3 }> = [
  { id: 'timer', label: k('المؤقت'), Icon: Timer, group: 0 },
  { id: 'tasks', label: k('المهام'), Icon: ListChecks, group: 0 },
  { id: 'plan', label: k('خطة اليوم'), Icon: CalendarClock, group: 0 },
  { id: 'assistant', label: k('المساعد'), Icon: MessageCircle, group: 0 },
  { id: 'notebook', label: k('دفترك'), Icon: NotebookPen, group: 0 },
  { id: 'transfer', label: k('النقل'), Icon: Smartphone, group: 0 },
  { id: 'money', label: k('المال'), Icon: Wallet, group: 0 },
  { id: 'daily', label: k('يومي'), Icon: CalendarCheck, group: 1 },
  { id: 'me', label: k('صحتك وعاداتك'), Icon: HeartPulse, group: 1 },
  { id: 'notes', label: k('ملاحظات'), Icon: StickyNote, group: 1 },
  { id: 'rewards', label: k('الجوائز'), Icon: Gift, group: 2 },
  { id: 'achievements', label: k('الإنجازات'), Icon: Medal, group: 2 },
  { id: 'leaderboard', label: k('المتصدرون'), Icon: Trophy, group: 2 },
  { id: 'reports', label: k('التقارير'), Icon: BarChart3, group: 2 },
  { id: 'album', label: k('الألبوم'), Icon: Images, group: 3 },
  { id: 'paper', label: k('الورقة'), Icon: FileText, group: 3 },
  { id: 'games', label: k('ألعابي'), Icon: Gamepad2, group: 3 },
  { id: 'calm', label: k('الهدوء'), Icon: HeartHandshake, group: 3 },
  { id: 'faith', label: k('ديني'), Icon: BookHeart, group: 3 },
];
const GROUPS = [k('عملك'), k('يومك'), k('تقدّمك'), k('المزيد')];

/** الصفحات التي تناسب المساحة المفتوحة، والدين لمن اختاره فقط */
export function useVisiblePages(): typeof NAV {
  const hidden = useUiStore((s) => s.hidden);
  const faith = useFaithStore((s) => s.enabled);
  const space = useSpaceStore();
  return NAV.filter((n) => !hidden.includes(n.id) && (n.id !== 'faith' || faith) && pageShown(space, n.id));
}

export function SideNav() {
  const page = useAppStore((s) => s.page);
  const { go, openModal, undoLast } = useAppStore.getState();
  const lastUndo = useAppStore((s) => s.undoStack[0]?.text);
  const open = useUiStore((s) => s.navOpen);
  const setUi = useUiStore((s) => s.set);
  const ready = useRewardStore((s) => s.rewards.filter((r) => r.unlockedAt && !r.claimedAt).length);
  const items = useVisiblePages();
  const folded = useUiStore((s) => s.folded);
  const touring = useUiStore((s) => s.touring || !s.toured);
  // المجموعة المطوية تُفتح وحدها إذا كانت الصفحة الحالية داخلها
  const shown = (g: number) => !folded.includes(g) || touring || items.some((n) => n.id === page && n.group === g);
  const fold = (g: number) => setUi({ folded: folded.includes(g) ? folded.filter((x) => x !== g) : [...folded, g] });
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
          {items[i - 1]?.group !== group &&
            (open || !shown(group) || folded.includes(group) || group === 3 ? (
              <button type="button" aria-expanded={shown(group)} aria-label={tr(GROUPS[group])} title={open ? undefined : tr(GROUPS[group])} onClick={() => fold(group)} className={`text-faint hover:text-fg flex shrink-0 items-center gap-1.5 px-3 pb-1 text-[11.5px] font-medium ${i ? 'border-line mt-1.5 border-t pt-2' : 'pt-1.5'}`}>
                {open && <span className="flex-1 text-start">{tr(GROUPS[group])}</span>}
                <ChevronDown size={open ? 13 : 17} className={`shrink-0 transition-transform duration-200 ${shown(group) ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              i > 0 && <span className="bg-line mx-2 my-1.5 h-px shrink-0" />
            ))}
          {shown(group) && <button type="button" data-tour={id} aria-current={page === id ? 'page' : undefined} aria-label={tr(label)} title={open ? undefined : tr(label)} onClick={() => go(id)} className={`${cls} ft-navitem ${page === id ? 'bg-accent-soft text-accent font-medium' : 'text-muted hover:bg-hover hover:text-fg'}`}>
            <Icon size={18} strokeWidth={1.7} className="shrink-0" />
            {open && <span>{tr(label)}</span>}
            {id === 'rewards' && ready > 0 && <span className="bg-accent absolute end-2.5 top-2 h-2 w-2 rounded-full" />}
          </button>}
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

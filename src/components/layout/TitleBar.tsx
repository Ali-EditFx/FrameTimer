import { ArrowRight, Coins, Moon, PictureInPicture2, Settings, Sun } from 'lucide-react';
import { AppLogo } from '@/components/brand/AppLogo';
import { ActiveEditorBadge } from '@/components/ActiveEditorBadge';
import { FocusLockMenu } from '@/components/FocusLockMenu';
import { IconButton } from '@/components/common/IconButton';
import { WindowControls } from '@/components/layout/WindowControls';
import { ft } from '@/lib/bridge';
import { lang, tr } from '@/lib/i18n';
import { switchLang } from '@/lib/switchLang';
import { useAppStore } from '@/store/useAppStore';
import { selectLocked, useFocusLockStore } from '@/store/useFocusLockStore';
import { useGamificationStore } from '@/store/useGamificationStore';
import { SpaceSwitch } from '@/components/Spaces';

/** آخر سكين غامق قبل التبديل للفاتح */
let lastDark = 'skin_ember';

export function TitleBar() {
  const page = useAppStore((s) => s.page);
  const canBack = useAppStore((s) => s.history.length > 0);
  const go = useAppStore((s) => s.go);
  const back = useAppStore((s) => s.back);
  const notify = useAppStore((s) => s.notify);
  const skin = useGamificationStore((s) => s.equipped.skin);
  const logoId = useGamificationStore((s) => s.equipped.logo);
  const equip = useGamificationStore((s) => s.equip);
  const locked = useFocusLockStore(selectLocked);
  const points = useGamificationStore((s) => s.points);
  const light = ['paper', 'sand', 'sky-day', 'blossom'].includes(skin);

  const toggleTheme = () => {
    if (light) equip(lastDark);
    else {
      lastDark = `skin_${skin.replace(/-/g, '_')}`;
      equip('skin_paper');
    }
  };

  const toggleOverlay = async () => {
    if (!ft) return notify(tr('النافذة المصغرة متاحة داخل تطبيق سطح المكتب فقط'));
    const res = await ft.overlay.toggle();
    if (!res.ok) notify(res.error ?? tr('تعذر فتح النافذة المصغرة'), 'warn');
  };

  return (
    <header className="ft-titlebar ft-drag flex shrink-0 items-center gap-2 ps-3">
      <div className="flex shrink-0 items-center gap-2">
        {canBack && (
          <IconButton label={tr('رجوع')} onClick={back}>
            <ArrowRight size={17} strokeWidth={1.8} className="ft-flip" />
          </IconButton>
        )}
        <AppLogo size={24} logoId={logoId} />
        <span className="text-[14px] font-semibold">{tr('فريم تايمر')}</span>
        <div className="ft-no-drag">
          <SpaceSwitch />
        </div>
      </div>

      <span className="flex-1" />

      <div className="flex shrink-0 items-center gap-0.5">
        {/* رصيد النقاط ظاهر دائماً، والضغط يفتح الجوائز */}
        <button type="button" className="ft-no-drag ft-chip text-accent! me-1 h-7 gap-1.5 font-semibold" title={tr('نقاطك، اضغط لفتح الجوائز')} onClick={() => go('rewards')}>
          <Coins size={14} />
          <span className="ft-mono">{points}</span>
        </button>
        <ActiveEditorBadge />
        <FocusLockMenu />
        <IconButton label={tr('النافذة المصغرة')} onClick={toggleOverlay}>
          <PictureInPicture2 size={17} strokeWidth={1.6} />
        </IconButton>
        <IconButton label={light ? tr('الوضع الغامق') : tr('الوضع الفاتح')} onClick={toggleTheme}>
          {light ? <Moon size={17} strokeWidth={1.6} /> : <Sun size={17} strokeWidth={1.6} />}
        </IconButton>
        <button
          type="button"
          className="ft-btn ft-btn-ghost ft-no-drag text-muted h-9! px-2.5! text-[12.5px]!"
          title={locked ? tr('غير متاح أثناء جلسة مقفلة') : tr('تغيير اللغة')}
          disabled={locked}
          onClick={() => void switchLang(lang === 'ar' ? 'en' : 'ar')}
        >
          {lang === 'ar' ? 'EN' : 'عربي'}
        </button>
        <IconButton label={tr('الإعدادات')} active={page === 'settings'} onClick={() => go('settings')}>
          <Settings size={17} strokeWidth={1.6} />
        </IconButton>
      </div>

      <WindowControls />
    </header>
  );
}

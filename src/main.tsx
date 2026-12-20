import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';

import './styles/theme.css';
import './styles/skins.css';

import { MiniOverlay } from './components/MiniOverlay';
import { ReferencePinView } from './components/ReferencePinView';
import { CurtainView } from './components/CurtainView';
import { initStorage } from './store/storage';
import { isRtl, lang, tr } from '@/lib/i18n';

document.documentElement.lang = lang;
document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
document.title = tr('فريم تايمر');

/**
 * توجيه بسيط بالـ hash — نفس الحزمة تخدم كل نوافذ Electron:
 *   (فارغ)        → النافذة الرئيسية
 *   #/overlay     → النافذة المصغرة (شفافة)
 *   #/reference   → نافذة المرجع العائم
 *   #/curtain     → ستارة الشاشة الثانية (?mode=full_lock|editors_only)
 */
const route = window.location.hash.replace(/^#/, '').split('?')[0];

const ROUTES: Record<string, ComponentType> = {
  '/overlay': MiniOverlay,
  '/reference': ReferencePinView,
  '/curtain': CurtainView,
};

if (route === '/overlay') document.documentElement.classList.add('ft-transparent');

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error(tr('عنصر #root غير موجود'));

async function resolveRoot(): Promise<ComponentType> {
  const floating = ROUTES[route];
  if (floating) return floating; // النوافذ العائمة لا تقرأ ولا تكتب ملف الحفظ
  // النافذة الرئيسية: تحميل ملف الحفظ أولاً، ثم المتاجر (داخل App) تقرأ منه مباشرة
  await initStorage();
  return (await import('./App')).default;
}

void resolveRoot().then((Root) => {
  createRoot(rootEl).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
});

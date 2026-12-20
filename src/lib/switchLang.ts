import { ft } from '@/lib/bridge';
import { LANG_KEY, lang, type Lang } from '@/lib/i18n';
import { flushStorage } from '@/store/storage';
import { stashTimerSession } from '@/store/useTimerStore';

/** يعيد تحميل الواجهة باللغة الجديدة. المؤقت الشغّال يكمل من نفس الثانية. */
export async function switchLang(next: Lang): Promise<void> {
  if (next === lang) return;
  await flushStorage();
  stashTimerSession();
  localStorage.setItem(LANG_KEY, next);
  ft?.app.setLang(next);
  window.location.reload();
}

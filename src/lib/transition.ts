/** انتقالات قوية بين الصفحات وأوراق المصحف (View Transitions المدمجة في إلكترون). الشكل في theme.css حسب data-vt */
import { flushSync } from 'react-dom';

export type Transition = 'page' | 'book-open' | 'book-close' | 'quran-open' | 'quran-close' | 'leaf-next' | 'leaf-prev';

let seq = 0;
export function transit(kind: Transition, update: () => void): void {
  const root = document.documentElement;
  if (root.dataset.motion === 'off' || document.hidden || !document.startViewTransition) return update();
  const id = ++seq;
  root.dataset.vt = root.dataset.motion === 'calm' ? 'calm' : kind;
  const t = document.startViewTransition(() => flushSync(update));
  // تخطي الانتقال (انتقال أحدث أو نافذة مخفية) ليس خطأ
  t.ready.catch(() => undefined);
  void t.finished.catch(() => undefined).then(() => {
    if (id === seq) delete root.dataset.vt;
  });
}

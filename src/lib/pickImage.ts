/** اختيار صورة من الجهاز وحفظ نسخة مصغّرة منها داخل بيانات البرنامج */
import { ft } from '@/lib/bridge';
import { tr } from '@/lib/i18n';
import { toJpeg } from '@/lib/toJpeg';

export const pickImage = (): Promise<File | null> =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });

export async function saveImage(file: File, maxSide = 1600): Promise<{ path?: string; error: string }> {
  if (!ft) return { error: tr('الصور تُحفظ داخل البرنامج على ويندوز فقط.') };
  const url = URL.createObjectURL(file);
  try {
    const id = `im_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const res = await ft.album.save(id, (await toJpeg(url, maxSide, 0.88)).base64);
    return res.ok && res.data ? { path: res.data, error: '' } : { error: res.error ?? tr('لم تُحفظ الصورة') };
  } catch {
    return { error: tr('لم تُحفظ الصورة') };
  } finally {
    URL.revokeObjectURL(url);
  }
}

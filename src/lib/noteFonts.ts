/**
 * خطوط الدفتر: ملفات داخل البرنامج (public/fonts/nb)، تُسجَّل مرة واحدة ويحمّلها المتصفح عند أول استعمال.
 * private.json (خطوط الاستخدام الشخصي) موجود بنسختك فقط، ولا يدخل النسخة المفتوحة.
 */
export interface NoteFont {
  id: string;
  name: string;
  file: string;
  license: string;
}

const lists = import.meta.glob<{ default: NoteFont[] }>('../data/fonts/*.json', { eager: true });
const dirOf = (path: string) => (path.endsWith('private.json') ? 'nb-private' : 'nb');

/** خطوط النظام المتوفرة على ويندوز دائماً */
const SYSTEM: { family: string; name: string }[] = [
  { family: '', name: 'خط البرنامج' },
  { family: 'Segoe UI', name: 'Segoe UI' },
  { family: 'Tahoma', name: 'Tahoma' },
  { family: 'Arial', name: 'Arial' },
  { family: 'Times New Roman', name: 'Times New Roman' },
  { family: 'Courier New', name: 'Courier New' },
];

export interface FontOption {
  family: string;
  name: string;
  license?: string;
}

let registered = false;
export const NOTE_FONTS: FontOption[] = [
  ...SYSTEM,
  ...Object.entries(lists).flatMap(([path, mod]) =>
    mod.default.map((f) => ({ family: `nb-${f.id}`, name: f.name, license: f.license, file: `fonts/${dirOf(path)}/${f.file}` })),
  ),
];

/** يسجّل الخطوط بدون تحميلها؛ يُحمَّل الملف فقط عندما يظهر نص بهذا الخط */
export function registerNoteFonts(): void {
  if (registered || typeof FontFace === 'undefined') return;
  registered = true;
  for (const f of NOTE_FONTS as (FontOption & { file?: string })[]) {
    if (!f.file) continue;
    try {
      document.fonts.add(new FontFace(f.family, `url("${new URL(f.file, document.baseURI).href}")`, { display: 'swap' }));
    } catch {
      // ملف تالف: يبقى الخط الافتراضي
    }
  }
}

export const fontCss = (family?: string): string | undefined => (family ? `"${family}", var(--font-sans, sans-serif)` : undefined);

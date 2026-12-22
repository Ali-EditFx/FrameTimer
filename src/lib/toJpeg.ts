async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** يصغّر الصورة ويرجعها JPEG base64 (بدون ترويسة) */
export async function toJpeg(src: string, maxSide = 2000, quality = 0.85): Promise<{ base64: string; url: string }> {
  const img = await load(src);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', quality);
  return { base64: url.split(',')[1], url };
}

const TILE_H = 1100;
const OVERLAP = 120;
export const MAX_TILES = 8;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** أجزاء متداخلة حتى يصل الخط بحجمه: عمودان للعريضة (الأيمن أولاً)، من الأعلى للأسفل */
export function tileRects(w: number, h: number): Rect[] {
  const two = w > 1500;
  const tw = two ? Math.round(w * 0.56) : w;
  const rows = h <= TILE_H ? 1 : Math.ceil((h - OVERLAP) / (TILE_H - OVERLAP));
  const out: Rect[] = [];
  for (let r = 0; r < rows; r++) {
    const y = r * (TILE_H - OVERLAP);
    for (const x of two ? [w - tw, 0] : [0]) out.push({ x, y, w: tw, h: Math.min(TILE_H, h - y) });
  }
  return out;
}

/** أجزاء رمادية بتباين أعلى. الصورة الصغيرة لا تحتاجها فترجع فارغة */
export async function toTiles(src: string): Promise<string[]> {
  const img = await load(src);
  // shortcut: ثمانية أجزاء كحد أقصى فتُصغّر الصور الأكبر، زِد العدد إذا صار التصوير أدق من ذلك
  const scale = Math.min(1, 2600 / img.naturalWidth, 4000 / img.naturalHeight);
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const rects = tileRects(w, h);
  if (rects.length < 2) return [];
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  return rects.slice(0, MAX_TILES).map((r) => {
    c.width = r.w;
    c.height = r.h;
    ctx.filter = 'grayscale(1) contrast(1.25)';
    ctx.drawImage(img, r.x / scale, r.y / scale, r.w / scale, r.h / scale, 0, 0, r.w, r.h);
    return c.toDataURL('image/jpeg', 0.88).split(',')[1];
  });
}

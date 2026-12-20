/** يصغّر الصورة ويرجعها JPEG base64 (بدون ترويسة) */
export async function toJpeg(src: string, maxSide = 2000, quality = 0.85): Promise<{ base64: string; url: string }> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', quality);
  return { base64: url.split(',')[1], url };
}

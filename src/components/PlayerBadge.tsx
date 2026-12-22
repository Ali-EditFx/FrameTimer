/** صورة اللاعب بإطارها، ولقبه. تستعملهما لوحة المتصدرين والمتجر. */
import { UserRound } from 'lucide-react';
import { frameCss, itemByValue } from '@/data/shopItems';

export function Avatar({ src, size = 36, frame }: { src: string | null; size?: number; frame?: string }) {
  const ring = frameCss(frame);
  const face = src ? (
    <img src={src} alt="" className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="bg-elevated text-muted grid place-items-center rounded-full" style={{ width: size, height: size }}>
      <UserRound size={size * 0.5} />
    </span>
  );
  return ring ? (
    <span className="shrink-0 rounded-full p-[3px]" style={{ background: ring }}>
      {face}
    </span>
  ) : (
    face
  );
}

export function TitleTag({ value }: { value: string }) {
  if (value === 'title_none') return null;
  return <span className="bg-accent-soft text-accent rounded-full px-2.5 py-0.5 text-[12px] font-medium">{itemByValue('title', value)?.name}</span>;
}

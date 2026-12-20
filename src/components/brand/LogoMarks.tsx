/**
 * لوغوات فريم تايمر (SVG مرسومة على شبكة 24×24 بخطوط 1.5–1.6 لتبقى حادة في 16–64px).
 * الألوان من متغيرات السكين ⇒ كل لوغو يتلوّن تلقائياً مع السكين النشط (عدا الكلاكيت الذهبي).
 */
import { useId } from 'react';
import type { LogoId } from '@/types/app';

interface MarkProps {
  size?: number;
  className?: string;
}

const Frame = ({ children, size = 22, className }: MarkProps & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {children}
  </svg>
);

const Tile = () => <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="var(--ft-bg-elevated)" stroke="var(--ft-border-strong)" />;

/** شفرة التايملاين — ثلاث طبقات يقطعها Playhead (المجاني) */
export function TimelineBladeMark(p: MarkProps) {
  return (
    <Frame {...p}>
      <Tile />
      <rect x="5" y="6.5" width="8" height="2.4" rx="1.2" fill="var(--ft-text-muted)" />
      <rect x="9" y="10.8" width="10" height="2.4" rx="1.2" fill="var(--ft-text-faint)" />
      <rect x="5" y="15.1" width="6" height="2.4" rx="1.2" fill="var(--ft-text-faint)" />
      <path d="M14.5 4.5v15" stroke="var(--ft-accent)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12.6 4.2h3.8l-1.9 2.2z" fill="var(--ft-accent)" />
    </Frame>
  );
}

/** معين الـ Keyframe — معين ممتلئ على منحنى سرعة Ease In/Out */
export function KeyframeDiamondMark(p: MarkProps) {
  return (
    <Frame {...p}>
      <Tile />
      <path d="M4.5 17.5C9 17.5 9.5 6.5 19.5 6.5" stroke="var(--ft-text-faint)" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="0.1 2.6" />
      <path d="M4.5 17.5C8.5 17.5 9 12 12 12" stroke="var(--ft-text-muted)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 7.6 16.4 12 12 16.4 7.6 12Z" fill="var(--ft-accent)" stroke="var(--ft-bg-elevated)" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M12 10.1 13.9 12 12 13.9 10.1 12Z" fill="var(--ft-accent-fg)" opacity="0.85" />
      <circle cx="4.6" cy="17.5" r="1.25" fill="var(--ft-text-muted)" />
      <circle cx="19.4" cy="6.5" r="1.25" fill="var(--ft-text-muted)" />
    </Frame>
  );
}

/** عدسة السينما — حلقة عدسة بست شفرات Aperture ولمعة */
export function CinemaLensMark(p: MarkProps) {
  const blades = Array.from({ length: 6 }, (_, i) => i * 60);
  return (
    <Frame {...p}>
      <Tile />
      <circle cx="12" cy="12" r="7.6" stroke="var(--ft-text-muted)" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="5.6" fill="var(--ft-bg-app)" stroke="var(--ft-border-strong)" strokeWidth="0.8" />
      {blades.map((deg) => (
        <path
          key={deg}
          d="M12 6.6 15.6 10.4"
          stroke="var(--ft-accent)"
          strokeWidth="1.3"
          strokeLinecap="round"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
      <circle cx="12" cy="12" r="1.7" fill="var(--ft-accent)" />
      <path d="M8.3 8.6a5 5 0 0 1 2.6-1.8" stroke="white" strokeOpacity="0.55" strokeWidth="1" strokeLinecap="round" />
    </Frame>
  );
}

/** كلاكيت المخرج الذهبي — ذراع مخطط مفتوح فوق لوح */
export function GoldenClapperMark(p: MarkProps) {
  const gold = '#d9b25a';
  const goldDeep = '#a9832f';
  // معرّف فريد لكل نسخة (اللوغو قد يظهر في الشريط والمتجر معاً)
  const gid = `ft-gold-${useId().replace(/:/g, '')}`;
  return (
    <Frame {...p}>
      <Tile />
      <defs>
        <linearGradient id={gid} x1="4" y1="6" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f3d98c" />
          <stop offset="0.55" stopColor={gold} />
          <stop offset="1" stopColor={goldDeep} />
        </linearGradient>
      </defs>
      {/* اللوح */}
      <rect x="4.6" y="10.2" width="14.8" height="9" rx="1.4" fill={`url(#${gid})`} />
      <path d="M7 13.3h6M7 15.8h9.5" stroke="#3a2c10" strokeOpacity="0.55" strokeWidth="1" strokeLinecap="round" />
      {/* شريط اللوح المخطط */}
      <rect x="4.6" y="8.3" width="14.8" height="2.4" rx="0.6" fill="#1c1a16" />
      <path d="M6.6 8.3 5.2 10.7M10 8.3 8.6 10.7M13.4 8.3 12 10.7M16.8 8.3 15.4 10.7" stroke={gold} strokeWidth="1.3" />
      {/* الذراع المفتوح */}
      <g transform="rotate(-16 4.8 7.2)">
        <rect x="4.6" y="5" width="14.8" height="2.4" rx="0.6" fill="#1c1a16" />
        <path d="M6.6 5 5.2 7.4M10 5 8.6 7.4M13.4 5 12 7.4M16.8 5 15.4 7.4" stroke={gold} strokeWidth="1.3" />
      </g>
      <circle cx="4.9" cy="8.1" r="0.9" fill={gold} />
    </Frame>
  );
}

/** إطار 4K — زوايا إطار الكاميرا مع نقطة تسجيل وعلامة 4K */
export function Frame4kMark(p: MarkProps) {
  return (
    <Frame {...p}>
      <Tile />
      <path
        d="M4.5 8V5.8c0-.7.6-1.3 1.3-1.3H8M16 4.5h2.2c.7 0 1.3.6 1.3 1.3V8M19.5 16v2.2c0 .7-.6 1.3-1.3 1.3H16M8 19.5H5.8c-.7 0-1.3-.6-1.3-1.3V16"
        stroke="var(--ft-text-muted)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <text
        x="12"
        y="14.6"
        textAnchor="middle"
        fontFamily="'JetBrains Mono', ui-monospace, monospace"
        fontWeight="700"
        fontSize="7.2"
        letterSpacing="-0.3"
        fill="var(--ft-accent)"
      >
        4K
      </text>
      <circle cx="17" cy="7" r="1.1" fill="var(--ft-danger)" />
    </Frame>
  );
}

/** موجة صوت */
export function WaveformMark(p: MarkProps) {
  return (
    <Frame {...p}>
      <Tile />
      {[4, 8, 12.5, 7, 10, 5, 3].map((h, i) => (
        <path key={i} d={`M${5.4 + i * 2.2} ${12 - h / 2}v${h}`} stroke={i === 2 ? 'var(--ft-accent)' : 'var(--ft-text-muted)'} strokeWidth="1.4" strokeLinecap="round" />
      ))}
    </Frame>
  );
}

/** بكرة سينما */
export function FilmReelMark(p: MarkProps) {
  return (
    <Frame {...p}>
      <Tile />
      <circle cx="12" cy="11.6" r="6.8" stroke="var(--ft-text-muted)" strokeWidth="1.5" />
      {[0, 72, 144, 216, 288].map((deg) => (
        <circle key={deg} cx="12" cy="7.8" r="1.55" fill="var(--ft-accent)" transform={`rotate(${deg} 12 11.6)`} />
      ))}
      <circle cx="12" cy="11.6" r="1" fill="var(--ft-text-muted)" />
      <path d="M12 18.4h7.4" stroke="var(--ft-text-muted)" strokeWidth="1.5" strokeLinecap="round" />
    </Frame>
  );
}

/** تاج بثلاث معينات Keyframe */
export function CrownMark(p: MarkProps) {
  return (
    <Frame {...p}>
      <Tile />
      <path d="M5.4 16.2 4.6 8.9l4 3.1L12 6.6l3.4 5.4 4-3.1-.8 7.3z" fill="var(--ft-accent)" stroke="var(--ft-accent)" strokeWidth="1" strokeLinejoin="round" />
      <path d="M5.6 18.6h12.8" stroke="var(--ft-accent)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 10.6 13.5 12.600 12 14.600 10.5 12.600z" fill="var(--ft-accent-fg)" />
    </Frame>
  );
}

const MARKS: Record<LogoId, (p: MarkProps) => React.ReactElement> = {
  timeline_blade: TimelineBladeMark,
  keyframe_diamond: KeyframeDiamondMark,
  cinema_lens: CinemaLensMark,
  golden_clapper: GoldenClapperMark,
  frame_4k: Frame4kMark,
  waveform: WaveformMark,
  film_reel: FilmReelMark,
  crown: CrownMark,
};

export function LogoMark({ id, ...p }: MarkProps & { id: LogoId }) {
  const Mark = MARKS[id] ?? TimelineBladeMark;
  return <Mark {...p} />;
}

/** أيقونات يختارها المستخدم للمساحات والمهام والخطة، أو صورة من جهازه (تُحفظ كمسار). */
import { useState, type ReactNode } from 'react';
import {
  Apple, Baby, Ban, BedDouble, Bike, BookOpen, Brain, Briefcase, Brush, Calculator, Camera, Car, CigaretteOff, Clapperboard, Code2, Coffee, Dumbbell, FlaskConical, Footprints, Gamepad2, Gift, Globe, GraduationCap, HandCoins, Hammer,
  Handshake, HeartPulse, House, ImagePlus, Languages, Laptop, Layers, Lightbulb, ListChecks, MessageCircle, Mic, MoonStar, Music, Palette, PartyPopper, PenTool, Phone, Plane, Ruler, School, Scissors, ShoppingCart, Sparkles, Star,
  Stethoscope, Sun, Target, Utensils, Video, Wrench, X, type LucideIcon,
} from 'lucide-react';
import { imageUrl } from '@/components/ui';
import { pickImage, saveImage } from '@/lib/pickImage';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';

export const ICONS: Record<string, LucideIcon> = {
  layers: Layers, clapperboard: Clapperboard, scissors: Scissors, video: Video, camera: Camera, palette: Palette, brush: Brush, pen: PenTool, sparkles: Sparkles, music: Music, mic: Mic,
  school: School, cap: GraduationCap, book: BookOpen, calculator: Calculator, flask: FlaskConical, languages: Languages, globe: Globe, brain: Brain, idea: Lightbulb,
  stethoscope: Stethoscope, heart: HeartPulse, ruler: Ruler, hammer: Hammer, wrench: Wrench, code: Code2, laptop: Laptop, briefcase: Briefcase, handshake: Handshake, coins: HandCoins,
  house: House, sun: Sun, moon: MoonStar, bed: BedDouble, coffee: Coffee, food: Utensils, apple: Apple, cart: ShoppingCart, car: Car, plane: Plane, baby: Baby, phone: Phone, chat: MessageCircle,
  dumbbell: Dumbbell, bike: Bike, walk: Footprints, target: Target, star: Star, list: ListChecks, game: Gamepad2, gift: Gift, party: PartyPopper, ban: Ban, smoke: CigaretteOff,
};
const isImage = (name: string) => /[\\/.]/.test(name);

/** أيقونة بالاسم، أو صورة المستخدم */
export function Ico({ name, size = 16, className = '' }: { name?: string; size?: number; className?: string }) {
  if (name && isImage(name)) return <img src={imageUrl(name)} alt="" className={`shrink-0 rounded-md object-cover ${className}`} style={{ width: size + 4, height: size + 4 }} />;
  const I = ICONS[name ?? ''] ?? Star;
  return <I size={size} strokeWidth={1.8} className={`shrink-0 ${className}`} />;
}

export function IconPicker({ value, onChange, color, fallback }: { value?: string; onChange(v: string | undefined): void; color?: string; fallback?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const own = async () => {
    const img = await pickImage();
    if (!img) return;
    const res = await saveImage(img, 256);
    if (res.path) (onChange(res.path), setOpen(false));
    else useAppStore.getState().notify(res.error, 'warn');
  };
  return (
    <span className="relative inline-flex">
      <button type="button" className="ft-inset hover:border-accent grid h-9 w-9 shrink-0 place-items-center" style={{ color }} aria-expanded={open} aria-label={tr('اختر أيقونة')} title={tr('اختر أيقونة')} onClick={() => setOpen(!open)}>
        {!value && fallback ? fallback : <Ico name={value ?? 'star'} size={17} />}
      </button>
      {open && (
        <>
          <span className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <span className="ft-glass ft-pop absolute start-0 top-full z-50 mt-1 grid max-h-64 w-[292px] grid-cols-7 gap-1 overflow-y-auto p-2" style={{ background: 'var(--ft-bg-elevated)' }}>
            <button type="button" className="hover:bg-hover text-accent grid h-9 place-items-center rounded-lg" title={tr('صورة من جهازك')} aria-label={tr('صورة من جهازك')} onClick={() => void own()}>
              <ImagePlus size={17} />
            </button>
            <button type="button" className="hover:bg-hover text-faint grid h-9 place-items-center rounded-lg" title={tr('بلا أيقونة')} aria-label={tr('بلا أيقونة')} onClick={() => (onChange(undefined), setOpen(false))}>
              <X size={16} />
            </button>
            {Object.keys(ICONS).map((n) => (
              <button key={n} type="button" aria-label={n} aria-pressed={value === n} className={`grid h-9 place-items-center rounded-lg ${value === n ? 'bg-accent-soft text-accent' : 'hover:bg-hover'}`} onClick={() => (onChange(n), setOpen(false))}>
                <Ico name={n} size={17} />
              </button>
            ))}
          </span>
        </>
      )}
    </span>
  );
}

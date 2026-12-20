import type { LogoId } from '@/types/app';
import { LogoMark } from './LogoMarks';

interface AppLogoProps {
  size?: number;
  className?: string;
  /** اللوغو المفعّل من المتجر (الافتراضي: شفرة التايملاين المجانية) */
  logoId?: LogoId;
}

/** شعار التطبيق — يعرض اللوغو المفعّل من متجر المكافآت */
export function AppLogo({ size = 22, className, logoId = 'timeline_blade' }: AppLogoProps) {
  return <LogoMark id={logoId} size={size} className={className} />;
}

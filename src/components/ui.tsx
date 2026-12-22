/** عناصر مشتركة للصفحات الجديدة: رأس الصفحة مع رجوع، نافذة، عدّاد +/−، اختيار مقسّم. */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Minus, Plus, X } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';

export function BackButton() {
  const canBack = useAppStore((s) => s.history.length > 0);
  const back = useAppStore((s) => s.back);
  const go = useAppStore((s) => s.go);
  return (
    <button
      type="button"
      className="ft-btn ft-btn-ghost ft-icon-btn text-muted"
      title={tr('رجوع (Esc)')}
      aria-label={tr('رجوع')}
      onClick={() => (canBack ? back() : go('timer'))}
    >
      <ArrowRight size={18} strokeWidth={1.8} className="ft-flip" />
    </button>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-3">
      <BackButton />
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="text-[22px] leading-tight font-semibold">{title}</h1>
        {subtitle && <span className="text-muted text-[13px]">{subtitle}</span>}
      </div>
      {children}
    </header>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`ft-glass flex flex-col gap-3 p-4 ${className}`}>{children}</section>;
}

export function Modal({ label, onClose, children, width = 'max-w-lg' }: { label: string; onClose(): void; children: ReactNode; width?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // خارج مكان الاستدعاء: الأب ذو التأثير الزجاجي (شريط العنوان مثلاً) يحبس النوافذ الثابتة داخله
  return createPortal(
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-6"
      style={{ top: 'var(--ft-titlebar-h)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`ft-glass flex max-h-full w-full ${width} flex-col gap-4 overflow-y-auto p-5`}
        style={{ background: 'var(--ft-bg-elevated)', animation: 'ft-fade-in var(--ft-dur) var(--ft-ease)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold">{label}</h2>
          <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('إغلاق')} onClick={onClose}>
            <X size={17} strokeWidth={1.6} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Stepper({ value, min = 1, max = 30, onChange, label }: { value: number; min?: number; max?: number; onChange(v: number): void; label: string }) {
  return (
    <div className="ft-inset flex h-9 shrink-0 items-center" role="group" aria-label={label}>
      <button type="button" className="text-muted hover:text-fg grid h-full w-8 place-items-center disabled:opacity-30" aria-label={tr('أقل')} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus size={14} />
      </button>
      <span className="ft-mono w-6 text-center text-[14px]" aria-live="polite">
        {value}
      </span>
      <button type="button" className="text-muted hover:text-fg grid h-full w-8 place-items-center disabled:opacity-30" aria-label={tr('أكثر')} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus size={14} />
      </button>
    </div>
  );
}

export function Pills<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ id: T; label: ReactNode; disabled?: boolean }>; onChange(v: T): void; label: string }) {
  return (
    <div className="ft-segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} data-active={value === o.id} disabled={o.disabled} onClick={() => onChange(o.id)} className="px-3 whitespace-nowrap disabled:opacity-40">
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="text-faint">{icon}</span>
      <span className="text-[15px] font-medium">{title}</span>
      {text && <span className="text-muted max-w-md text-[13px] leading-relaxed">{text}</span>}
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** مسار محلي ← رابط صورة (الصور داخل التطبيق تبقى كما هي) */
export const imageUrl = (p?: string): string | undefined =>
  !p ? undefined : /^(\.\/|https?:|data:|blob:|file:)/.test(p) ? p : `file:///${p.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:')}`;

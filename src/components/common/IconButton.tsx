import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
  active?: boolean;
}

/** زر أيقونة مع tooltip أصلي و aria-label عربي */
export function IconButton({ label, children, active, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`ft-btn ft-btn-ghost ft-icon-btn ft-no-drag ${active ? 'bg-accent-soft! text-accent!' : 'text-muted'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

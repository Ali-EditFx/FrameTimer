import type { EditorAppType } from '@/types/app';
import { tr } from '@/lib/i18n';

export interface EditorAppMeta {
  short: string;
  name: string;
  color: string;
}

export const EDITOR_APPS: Record<EditorAppType, EditorAppMeta> = {
  after_effects: { short: 'Ae', name: 'After Effects', color: 'var(--ft-brand-ae)' },
  premiere: { short: 'Pr', name: 'Premiere Pro', color: 'var(--ft-brand-pr)' },
  davinci: { short: 'Dv', name: 'DaVinci Resolve', color: 'var(--ft-brand-dv)' },
  capcut: { short: 'Cc', name: 'CapCut', color: 'var(--ft-brand-cc)' },
  unknown: { short: '—', name: tr('غير معروف'), color: 'var(--ft-text-faint)' },
};

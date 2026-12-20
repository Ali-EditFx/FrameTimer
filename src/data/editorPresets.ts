/**
 * مراحل المونتاج الرسمية (القوالب في data/templates.ts).
 * الألوان مطفية وهادئة؛ الأيقونات من lucide-react.
 */
import {
  AudioLines,
  Camera,
  Clapperboard,
  Circle,
  Film,
  Palette,
  PenTool,
  Scissors,
  Send,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { EditingStage, EditingStageMeta } from '@/types/app';
import { tr } from '@/lib/i18n';

export const EDITING_STAGES: EditingStageMeta[] = [
  { id: 'rough_cut', label: tr('التقطيع الأولي'), shortLabel: tr('أولي'), icon: 'Scissors', color: '#8a9bb0', order: 1 },
  { id: 'final_cut', label: tr('التقطيع النهائي'), shortLabel: tr('نهائي'), icon: 'Film', color: '#7f9ec9', order: 2 },
  { id: 'camera', label: tr('تضبيط الكاميرا والتتبع'), shortLabel: tr('كاميرا'), icon: 'Camera', color: '#79a9a3', order: 3 },
  { id: 'motion_plan', label: tr('تخطيط الموشن'), shortLabel: tr('تخطيط'), icon: 'PenTool', color: '#a39bc9', order: 4 },
  { id: 'intro', label: tr('المقدمة'), shortLabel: tr('مقدمة'), icon: 'Clapperboard', color: '#c9a37f', order: 5 },
  { id: 'vfx_ae', label: tr('شغل الأفتر إفكت والمؤثرات'), shortLabel: tr('أفتر'), icon: 'Sparkles', color: '#9b8cff', order: 6 },
  { id: 'audio', label: tr('الصوتيات والمكساج'), shortLabel: tr('صوت'), icon: 'AudioLines', color: '#7fb59a', order: 7 },
  { id: 'color', label: tr('التلوين'), shortLabel: tr('تلوين'), icon: 'Palette', color: '#c98f8f', order: 8 },
  { id: 'export', label: tr('التصدير والمراجعة'), shortLabel: tr('تصدير'), icon: 'Send', color: '#b8b28a', order: 9 },
  { id: 'general', label: tr('بدون مرحلة'), shortLabel: tr('عام'), icon: 'Circle', color: '#a8978b', order: 10 },
];

export const STAGE_ICONS: Record<EditingStage, LucideIcon> = {
  rough_cut: Scissors,
  final_cut: Film,
  camera: Camera,
  motion_plan: PenTool,
  intro: Clapperboard,
  vfx_ae: Sparkles,
  audio: AudioLines,
  color: Palette,
  export: Send,
  general: Circle,
};

export const STAGE_BY_ID: Record<EditingStage, EditingStageMeta> = Object.fromEntries(
  EDITING_STAGES.map((s) => [s.id, s]),
) as Record<EditingStage, EditingStageMeta>;

export const STAGE_ORDER: EditingStage[] = EDITING_STAGES.map((s) => s.id);

export function isEditingStage(value: unknown): value is EditingStage {
  return typeof value === 'string' && value in STAGE_BY_ID;
}

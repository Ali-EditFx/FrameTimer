import { EDITING_STAGES, STAGE_BY_ID, STAGE_ICONS } from '@/data/editorPresets';
import { tr } from '@/lib/i18n';
import type { EditingStage } from '@/types/app';

export function StageBadge({ stage, compact }: { stage: EditingStage; compact?: boolean }) {
  const meta = STAGE_BY_ID[stage];
  const Icon = STAGE_ICONS[stage];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px]"
      style={{ color: meta.color, background: `color-mix(in srgb, ${meta.color} 12%, transparent)` }}
      title={tr(meta.label)}
    >
      <Icon size={11} strokeWidth={1.8} />
      {tr(compact ? meta.shortLabel : meta.label)}
    </span>
  );
}

export function StageSelect({ value, onChange, className = '' }: { value: EditingStage; onChange: (s: EditingStage) => void; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as EditingStage)} className={`ft-input w-auto! cursor-default pe-7 ${className}`} aria-label={tr('المرحلة')}>
      {EDITING_STAGES.map((s) => (
        <option key={s.id} value={s.id}>
          {tr(s.label)}
        </option>
      ))}
    </select>
  );
}

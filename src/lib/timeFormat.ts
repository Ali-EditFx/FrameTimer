import type { SmpteFps } from '@/types/app';

const pad = (n: number, len = 2) => String(Math.max(0, Math.floor(n))).padStart(len, '0');

/** ثوانٍ كاملة متبقية (تقريب للأعلى حتى لا يظهر 00:00 قبل النهاية) */
export function ceilSeconds(ms: number): number {
  return Math.max(0, Math.ceil(ms / 1000));
}

/** 45:00 أو 1:30:00 */
export function formatClock(ms: number): string {
  const total = ceilSeconds(ms);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 00:45:00 */
export function formatHms(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${pad(total / 3600)}:${pad((total % 3600) / 60)}:${pad(total % 60)}`;
}

/** Timecode سينمائي HH:MM:SS:FF — العد التنازلي يقرّب للإطار الأعلى */
export function formatSmpte(ms: number, fps: SmpteFps): { hms: string; frames: string } {
  const totalFrames = Math.max(0, Math.ceil((ms / 1000) * fps));
  const totalSeconds = Math.floor(totalFrames / fps);
  const frames = totalFrames % fps;
  return {
    hms: `${pad(totalSeconds / 3600)}:${pad((totalSeconds % 3600) / 60)}:${pad(totalSeconds % 60)}`,
    frames: pad(frames),
  };
}

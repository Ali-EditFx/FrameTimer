import type { FrameTimerAPI } from '@/types/app';

/**
 * وصول آمن لجسر Electron.
 * داخل المتصفح العادي (معاينة Vite) يكون undefined، فكل الاستدعاءات تمر عبر ft?.…
 */
export const ft: FrameTimerAPI | undefined = typeof window !== 'undefined' ? window.frameTimerAPI : undefined;

export const isElectron = !!ft;

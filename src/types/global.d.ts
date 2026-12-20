import type { FrameTimerAPI } from './app';

declare global {
  interface Window {
    /** متوفرة فقط داخل Electron. في المتصفح العادي تكون undefined. */
    frameTimerAPI?: FrameTimerAPI;
  }
}

export {};

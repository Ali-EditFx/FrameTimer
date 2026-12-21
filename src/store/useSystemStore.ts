/** النسخ التلقائي، بلاغات الأعطال، التحديثات، وطلب النجمة (مرة وحدة). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UpdateInfo } from '@/types/app';
import { persistStorage } from './storage';

interface SystemState {
  crashReports: boolean;
  /** عدّاد استخدام مجهول (رقم عشوائي + الإصدار، مرة باليوم) */
  usagePing: boolean;
  backupDir: string;
  backupDay: string;
  /** أيام مختلفة انفتح بيها البرنامج */
  daysUsed: number;
  lastDay: string;
  starAsked: boolean;
  skipVersion: string;
  update: UpdateInfo | null;
  set(p: Partial<Omit<SystemState, 'set'>>): void;
}

export const useSystemStore = create<SystemState>()(
  persist(
    (set) => ({
      crashReports: true,
      usagePing: true,
      backupDir: '',
      backupDay: '',
      daysUsed: 0,
      lastDay: '',
      starAsked: false,
      skipVersion: '',
      update: null,
      set: (p) => set(p),
    }),
    {
      name: 'ft-system-v1',
      storage: persistStorage<Partial<SystemState>>(),
      partialize: ({ crashReports, usagePing, backupDir, backupDay, daysUsed, lastDay, starAsked, skipVersion }) => ({ crashReports, usagePing, backupDir, backupDay, daysUsed, lastDay, starAsked, skipVersion }),
    },
  ),
);

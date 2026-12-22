import { create } from 'zustand';
import type { SkinId } from '@/types/app';

/**
 * حالة واجهة عامة خفيفة: الصفحة الحالية وتاريخ الرجوع، النوافذ المنبثقة، الإشعارات (مع تراجع).
 * skin هنا هو السكين المعروض الآن (يضبطه useGamificationStore عند التفعيل).
 */

export type Page = 'plan' | 'me' | 'faith' | 'quran' | 'daily' | 'album' | 'timer' | 'tasks' | 'assistant' | 'calm' | 'paper' | 'rewards' | 'transfer' | 'reports' | 'settings' | 'leaderboard' | 'notebook' | 'money' | 'notes' | 'achievements' | 'games';
export type SettingsSection = 'general' | 'look' | 'about' | 'assistant' | 'timer' | 'breaks' | 'alarm' | 'lock' | 'reminders' | 'server' | 'shortcuts' | 'data';
export type AppModal = 'shop' | 'breathing' | 'voice' | 'sounds' | 'palette' | null;

/** آخر الأشياء اللي تنرجع — Ctrl+Z أو من القائمة */
export interface UndoEntry {
  id: number;
  text: string;
  at: number;
  run: () => void;
}

export interface AppNotice {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'ok';
  undo?: () => void;
}

interface AppState {
  skin: SkinId;
  page: Page;
  history: Page[];
  settingsSection: SettingsSection;
  activeModal: AppModal;
  notice: AppNotice | null;
  undoStack: UndoEntry[];

  setSkin(skin: SkinId): void;
  go(page: Page, section?: SettingsSection): void;
  back(): void;
  setSettingsSection(section: SettingsSection): void;
  openModal(modal: Exclude<AppModal, null>): void;
  closeModal(): void;
  notify(text: string, tone?: AppNotice['tone'], undo?: () => void): void;
  clearNotice(): void;
  /** يرجّع آخر شي (أو واحد معيّن) ويرجع وصفه */
  undoLast(id?: number): string | null;
}

let noticeSeq = 0;
const MAX_HISTORY = 30;
const MAX_UNDO = 50;

export const useAppStore = create<AppState>((set, get) => ({
  skin: 'ember',
  page: 'timer',
  history: [],
  settingsSection: 'general',
  activeModal: null,
  notice: null,
  undoStack: [],

  setSkin: (skin) => set({ skin }),
  go: (page, section) =>
    set((s) => ({
      page,
      activeModal: null,
      settingsSection: section ?? s.settingsSection,
      history: page === s.page ? s.history : [...s.history, s.page].slice(-MAX_HISTORY),
    })),
  back: () => set((s) => (s.history.length ? { page: s.history.at(-1), history: s.history.slice(0, -1), activeModal: null } : s)),
  setSettingsSection: (settingsSection) => set({ settingsSection }),
  openModal: (activeModal) => set({ activeModal }),
  closeModal: () => set({ activeModal: null }),
  notify(text, tone = 'info', undo) {
    const id = ++noticeSeq;
    set((s) => ({
      notice: { id, text, tone, undo: undo && (() => void get().undoLast(id)) },
      undoStack: undo ? [{ id, text, at: Date.now(), run: undo }, ...s.undoStack].slice(0, MAX_UNDO) : s.undoStack,
    }));
  },
  undoLast(id) {
    const entry = get().undoStack.find((u) => id === undefined || u.id === id);
    if (!entry) return null;
    set((s) => ({ undoStack: s.undoStack.filter((u) => u !== entry), notice: s.notice?.id === entry.id ? null : s.notice }));
    entry.run();
    return entry.text;
  },
  clearNotice: () => set({ notice: null }),
}));

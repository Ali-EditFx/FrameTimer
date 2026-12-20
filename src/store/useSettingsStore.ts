/**
 * إعدادات عامة لا تخص متجراً آخر: الخادم المحلي (Whisper + مفتاح LLM اختياري) والاختصارات العالمية.
 * مفتاح LLM نفسه لا يُحفظ هنا أبداً — مشفّر في main عبر safeStorage (ft.secrets)؛ هنا فقط «هل يوجد مفتاح».
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CompanionSettings, WhisperModel } from '@/types/app';
import { fileStateStorage } from './storage';
import { tr } from '@/lib/i18n';

export const DEFAULT_COMPANION_URL = 'http://127.0.0.1:48765';
/** الافتراضي القديم — منفذ شائع تستخدمه برامج أخرى (تحميل/مزامنة) ⇒ يُنقل تلقائياً */
const LEGACY_COMPANION_URLS = new Set(['http://127.0.0.1:8765', 'http://localhost:8765']);

export const WHISPER_MODELS: Array<{ id: WhisperModel; label: string; hint: string }> = [
  { id: 'large-v3-turbo', label: 'Large v3 Turbo', hint: tr('أدق للهجة العراقية — يحتاج كرت شاشة') },
  { id: 'medium', label: 'Medium', hint: tr('توازن بين الدقة والسرعة') },
  { id: 'small', label: 'Small', hint: tr('الأسرع — لأجهزة بدون كرت شاشة') },
];

type CompanionPrefs = Omit<CompanionSettings, 'llmApiKey'>;

interface SettingsState {
  companion: CompanionPrefs;
  /** يوجد مفتاح LLM محفوظ ومشفّر */
  hasLlmKey: boolean;
  shortcutsEnabled: boolean;

  setCompanion(patch: Partial<CompanionPrefs>): void;
  setHasLlmKey(has: boolean): void;
  setShortcutsEnabled(enabled: boolean): void;
}

/**
 * عنوان الخادم: http على هذا الجهاز فقط (127.0.0.1 / localhost) بأي منفذ — بدون مسار.
 * (سياسة CSP في main تسمح فقط بـ loopback ⇒ لا نقبل عنواناً لن يعمل)
 */
export function normalizeServerUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:') return null;
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** هل الخادم على هذا الجهاز؟ (مفتاح LLM لا يُرسل إلا لخادم محلي) */
export function isLoopbackUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname;
    return host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      companion: {
        serverUrl: DEFAULT_COMPANION_URL,
        whisperModel: 'large-v3-turbo',
        autoConnect: true,
        phoneRemote: true,
      },
      hasLlmKey: false,
      shortcutsEnabled: true,

      setCompanion(patch) {
        set((s) => {
          const next = { ...s.companion, ...patch };
          if (patch.serverUrl !== undefined) next.serverUrl = normalizeServerUrl(patch.serverUrl) ?? s.companion.serverUrl;
          return { companion: next };
        });
      },
      setHasLlmKey: (hasLlmKey) => set({ hasLlmKey }),
      setShortcutsEnabled: (shortcutsEnabled) => set({ shortcutsEnabled }),
    }),
    {
      name: 'ft-settings-v1',
      storage: createJSONStorage(() => fileStateStorage),
      partialize: (s) => ({ companion: s.companion, hasLlmKey: s.hasLlmKey, shortcutsEnabled: s.shortcutsEnabled }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        const companion = { ...current.companion, ...(p.companion ?? {}) };
        if (LEGACY_COMPANION_URLS.has(companion.serverUrl)) companion.serverUrl = DEFAULT_COMPANION_URL;
        return { ...current, ...p, companion };
      },
    },
  ),
);

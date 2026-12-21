/**
 * لوحة المتصدرين (اختيارية): لا يُرسل شيء حتى ينضم المستخدم بنفسه.
 * يُرسل: الاسم والدولة والصورة والنقاط فقط. المعرّف والمفتاح عشوائيان ويبقيان على الجهاز.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LEADERBOARD_URL } from '@/data/project';
import { persistStorage } from './storage';
import { leaderboardScore, useGamificationStore } from './useGamificationStore';

export interface Player {
  rank: number;
  key: string;
  name: string;
  country: string;
  avatar: string | null;
  score: number;
}
export interface MyRank {
  rank: number | null;
  countryRank?: number;
  score?: number;
  total?: number;
}

const randomId = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const SYNC_GAP = 5 * 60_000;

interface LeaderboardState {
  id: string;
  token: string;
  joined: boolean;
  name: string;
  country: string;
  avatar: string;
  /** يظهر باسم «لاعب مجهول» وبدون بلد ولا صورة */
  hidden: boolean;
  lastSync: number;
  me: MyRank | null;
  set(p: Partial<Pick<LeaderboardState, 'name' | 'country' | 'avatar' | 'hidden'>>): void;
  join(): Promise<string | null>;
  leave(): Promise<void>;
  sync(force?: boolean): Promise<void>;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(LEADERBOARD_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  const data = (await res.json()) as T & { ok: boolean; error?: string };
  if (!data.ok) throw new Error(data.error ?? 'error');
  return data;
}

export async function fetchTop(country?: string): Promise<Player[]> {
  const res = await fetch(`${LEADERBOARD_URL}/top${country ? `?country=${country}` : ''}`, { signal: AbortSignal.timeout(10_000) });
  return ((await res.json()) as { players: Player[] }).players ?? [];
}

export const useLeaderboardStore = create<LeaderboardState>()(
  persist(
    (set, get) => {
      const send = async () => {
        const s = get();
        // hidden = إخفاء الصورة فقط؛ الاسم والدولة يظهران دائماً
        const me = await post<MyRank>('/player', { id: s.id, token: s.token, name: s.name, country: s.country, avatar: s.hidden ? null : s.avatar || null, score: leaderboardScore(useGamificationStore.getState()) });
        set({ me, lastSync: Date.now() });
      };
      return {
        id: randomId(12),
        token: randomId(24),
        joined: false,
        name: '',
        country: '',
        avatar: '',
        hidden: false,
        lastSync: 0,
        me: null,
        set: (p) => set(p),
        async join() {
          if (!LEADERBOARD_URL) return 'offline';
          try {
            await send();
            set({ joined: true });
            return null;
          } catch (e) {
            return e instanceof Error ? e.message : 'error';
          }
        },
        async leave() {
          const { id, token } = get();
          set({ joined: false, me: null });
          await post('/player/delete', { id, token }).catch(() => undefined);
        },
        async sync(force = false) {
          const s = get();
          if (!s.joined || !LEADERBOARD_URL || (!force && Date.now() - s.lastSync < SYNC_GAP)) return;
          await send().catch(() => undefined);
        },
      };
    },
    {
      name: 'ft-leaderboard-v1',
      storage: persistStorage<Partial<LeaderboardState>>(),
      partialize: ({ id, token, joined, name, country, avatar, hidden, lastSync, me }) => ({ id, token, joined, name, country, avatar, hidden, lastSync, me }),
    },
  ),
);

/** عدّاد استخدام مجهول: رقم عشوائي + الإصدار، مرة باليوم. يُطفأ من الإعدادات. */
export async function pingUsage(version: string): Promise<void> {
  if (!LEADERBOARD_URL) return;
  const KEY = 'frametimer-ping';
  const day = new Date().toDateString();
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { id?: string; day?: string };
  if (saved.day === day) return;
  const id = saved.id ?? randomId(12);
  localStorage.setItem(KEY, JSON.stringify({ id, day }));
  await post('/ping', { id, version }).catch(() => undefined);
}

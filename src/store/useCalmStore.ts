/** صفحة الهدوء: المفضلة، «احجي كلشي» المحفوظ، والأشخاص. كله على الحاسبة فقط. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/types/app';
import { persistStorage } from './storage';

export interface JournalEntry {
  id: ID;
  at: number;
  text: string;
  /** 1 متضايق جداً … 5 بخير */
  mood?: number;
}

export type Relation = 'friend' | 'family' | 'partner' | 'colleague' | 'client' | 'other';
export type Mood = 'good' | 'distant' | 'upset_with_me' | 'upset_with_them';

export interface Person {
  id: ID;
  name: string;
  relation: Relation;
  mood: Mood;
  likes: string;
  dislikes: string;
  notes: string;
  image?: string;
  /** «شهر-يوم» */
  birthday?: string;
  /** آخر تواصل، وكل كم يوم تحب أن تتواصل (0 = بلا تذكير) */
  lastAt?: number;
  every?: number;
  updatedAt: number;
}

interface CalmState {
  favorites: ID[];
  journal: JournalEntry[];
  people: Person[];
  toggleFavorite(id: ID): void;
  addEntry(text: string, mood?: number): void;
  saveEntry(entry: JournalEntry): void;
  removeEntry(id: ID): void;
  savePerson(person: Person): void;
  removePerson(id: ID): void;
}

export const newCalmId = (p: string): ID => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** أيام حتى المناسبة: 0 = اليوم */
export function daysToBirthday(md: string, now = new Date()): number {
  const [m, d] = md.split('-').map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < today) next = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}
/** حان وقت السؤال عنه؟ */
export const dueToTalk = (p: Pick<Person, 'every' | 'lastAt' | 'updatedAt'>, now = Date.now()): boolean => !!p.every && now - (p.lastAt ?? p.updatedAt) >= p.every * 86_400_000;
const upsert = <T extends { id: ID }>(list: T[], item: T): T[] => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]);

export const useCalmStore = create<CalmState>()(
  persist(
    (set) => ({
      favorites: [],
      journal: [],
      people: [],
      toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] })),
      addEntry: (text, mood) => set((s) => ({ journal: [{ id: newCalmId('j'), at: Date.now(), text, ...(mood ? { mood } : {}) }, ...s.journal] })),
      saveEntry: (entry) => set((s) => ({ journal: upsert(s.journal, entry).sort((a, b) => b.at - a.at) })),
      removeEntry: (id) => set((s) => ({ journal: s.journal.filter((e) => e.id !== id) })),
      savePerson: (person) => set((s) => ({ people: upsert(s.people, person) })),
      removePerson: (id) => set((s) => ({ people: s.people.filter((p) => p.id !== id) })),
    }),
    {
      name: 'ft-calm-v1',
      storage: persistStorage<Pick<CalmState, 'favorites' | 'journal' | 'people'>>(),
      partialize: ({ favorites, journal, people }) => ({ favorites, journal, people }),
    },
  ),
);

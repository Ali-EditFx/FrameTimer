/**
 * المساحات: كل دور (مونتير، طالب…) بمهامه وقوائمه وأيقونته ولونه.
 * «الكل» يجمع المساحات التي اخترتها، وله صفحاته المخفية الخاصة.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ROLE, type RoleId } from '@/data/spaces';
import type { EditorProject, EditorTask, ID, SpaceKind } from '@/types/app';
import type { Page } from './useAppStore';
import { persistStorage } from './storage';

export interface Space {
  id: ID;
  role: RoleId;
  /** فارغ = اسم الدور */
  name: string;
  icon: string;
  color: string;
  /** قائمتها اليومية تبدأ فارغة كل يوم */
  daily: boolean;
  /** تظهر ضمن «الكل» */
  inAll: boolean;
  hidden: Page[];
  /** آخر يوم رُتّبت فيه القائمة اليومية، ومهام اليوم السابق لمن يريد إرجاعها */
  day?: string;
  yesterday?: EditorTask[];
}
interface SpaceState {
  spaces: Space[];
  current: ID | 'all';
  allHidden: Page[];
  /** لون المساحة يلوّن البرنامج */
  tint: boolean;
  seeded: boolean;
  add(role: RoleId, name?: string): Space;
  patch(id: ID, p: Partial<Omit<Space, 'id' | 'role'>>): void;
  remove(id: ID): void;
  set(p: Partial<Pick<SpaceState, 'spaces' | 'current' | 'allHidden' | 'tint' | 'seeded'>>): void;
}

/** معرّف ثابت لكل دور جاهز، حتى تجد المشاريع القديمة مساحتها */
export const roleSpaceId = (role: RoleId): ID => `sp_${role}`;
export const newSpace = (role: RoleId, name = '', id = roleSpaceId(role)): Space => ({ id, role, name: name.trim().slice(0, 40), icon: ROLE[role].icon, color: ROLE[role].color, daily: false, inAll: true, hidden: [...ROLE[role].hidden] });

export const useSpaceStore = create<SpaceState>()(
  persist(
    (set, get) => ({
      spaces: [],
      current: 'all',
      allHidden: [],
      tint: true,
      seeded: false,
      add(role, name = '') {
        const taken = get().spaces.some((s) => s.id === roleSpaceId(role));
        const space = newSpace(role, name, role === 'custom' || taken ? `sp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` : undefined);
        set((s) => ({ spaces: [...s.spaces, space] }));
        return space;
      },
      patch: (id, p) => set((s) => ({ spaces: s.spaces.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      remove: (id) => set((s) => (s.spaces.length < 2 ? s : { spaces: s.spaces.filter((x) => x.id !== id), current: s.current === id ? 'all' : s.current })),
      set: (p) => set(p),
    }),
    {
      name: 'ft-spaces-v1',
      storage: persistStorage<Partial<SpaceState>>(),
      partialize: ({ spaces, current, allHidden, tint, seeded }) => ({ spaces, current, allHidden, tint, seeded }),
    },
  ),
);

export const kindOf = (s: Pick<Space, 'role'> | undefined): SpaceKind => (s ? ROLE[s.role].kind : 'life');
/** مساحة المشروع؛ المشاريع قبل المساحات: المونتاج للمونتير واليومي لليومي */
export const spaceIdOf = (p: Pick<EditorProject, 'spaceId' | 'kind'>): ID => p.spaceId ?? roleSpaceId(p.kind === 'life' ? 'everyday' : 'editor');
export const selectCurrentSpace = (s: SpaceState): Space | null => s.spaces.find((x) => x.id === s.current) ?? null;
/** المساحات المعروضة الآن: واحدة، أو كل ما ضُمّ إلى «الكل» */
export const shownSpaces = (s: Pick<SpaceState, 'spaces' | 'current'>): Space[] => {
  const one = s.spaces.find((x) => x.id === s.current);
  return one ? [one] : s.spaces.filter((x) => x.inAll);
};
/** هل تظهر الصفحة؟ في «الكل» يكفي أن تحتاجها مساحة واحدة ولم تُخفَ منه */
export const pageShown = (s: Pick<SpaceState, 'spaces' | 'current' | 'allHidden'>, page: Page): boolean => {
  const list = shownSpaces(s);
  if (s.current === 'all' && s.allHidden.includes(page)) return false;
  return !list.length || list.some((x) => !x.hidden.includes(page));
};
/** مساحة لمشروع جديد: الحالية إن ناسب نوعها، وإلا أول مساحة من النوع */
export const spaceFor = (kind: SpaceKind, s: Pick<SpaceState, 'spaces' | 'current'> = useSpaceStore.getState()): ID | undefined => {
  const cur = s.spaces.find((x) => x.id === s.current);
  if (cur && kindOf(cur) === kind) return cur.id;
  return s.spaces.find((x) => kindOf(x) === kind)?.id;
};

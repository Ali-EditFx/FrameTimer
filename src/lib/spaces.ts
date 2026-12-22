/** أفعال المساحات التي تمسّ أكثر من مخزن: الإعداد الأول، التبديل، والقوائم التي تبدأ جديدة كل يوم. */
import { ROLE, type RoleId } from '@/data/spaces';
import { locale, tr } from '@/lib/i18n';
import { todayKey } from '@/store/storage';
import { useAppStore } from '@/store/useAppStore';
import { useLifeStore, type Role } from '@/store/useLifeStore';
import { useProjectStore } from '@/store/useProjectStore';
import { kindOf, newSpace, pageShown, shownSpaces, spaceIdOf, useSpaceStore, type Space } from '@/store/useSpaceStore';
import { useTaskStore } from '@/store/useTaskStore';
import type { EditorProject, ID } from '@/types/app';

export const spaceName = (s: Pick<Space, 'name' | 'role'>): string => s.name || tr(ROLE[s.role].label);

const LEGACY: Record<RoleId, Role> = { school: 'student', uni: 'student', teacher: 'job', everyday: 'job', editor: 'editor', designer: 'job', freelance: 'freelancer', doctor: 'job', engineer: 'job', dev: 'job', sport: 'athlete', custom: 'job' };
const FROM_LEGACY: Record<Role, RoleId> = { editor: 'editor', freelancer: 'freelance', job: 'everyday', student: 'uni', athlete: 'sport' };

/** أول تشغيل بعد التحديث: مساحات من مشاريعك وأدوارك السابقة، دون لمس أي بيانات */
export function seedSpaces(projects: Array<Pick<EditorProject, 'spaceId' | 'kind'>>, roles: Role[]): Space[] {
  const ids = new Set<RoleId>(roles.map((r) => FROM_LEGACY[r]));
  for (const p of projects) ids.add(p.kind === 'life' ? 'everyday' : 'editor');
  if (!ids.size) ids.add('everyday');
  return [...ids].map((r) => newSpace(r));
}

export function ensureSpaces(): void {
  const s = useSpaceStore.getState();
  if (s.seeded) return;
  const { projects, activeProjectId } = useProjectStore.getState();
  const spaces = seedSpaces(projects, useLifeStore.getState().roles);
  const active = projects.find((p) => p.id === activeProjectId);
  const mine = active && spaceIdOf(active);
  // من عنده مشاريع قديمة يبقى لون برنامجه كما هو
  s.set({ spaces, current: spaces.some((x) => x.id === mine) ? mine! : spaces.length > 1 ? 'all' : spaces[0].id, tint: !projects.length, seeded: true });
}

/** القائمة العامة للمساحة: تُنشأ عند الحاجة */
export function listOf(space: Space): EditorProject {
  const { projects, createProject, activeProjectId } = useProjectStore.getState();
  const found = projects.find((p) => spaceIdOf(p) === space.id && isList(p));
  if (found) return found;
  const made = createProject(space.role === 'everyday' ? tr('يومي') : tr('مهام {0}', spaceName(space)), 'unknown', kindOf(space), space.id, true);
  useProjectStore.getState().setActiveProject(activeProjectId);
  return made;
}
/** المساحة التي تُضاف إليها الأشياء العامة: المفتوحة، وإلا «يومي»، وإلا الأولى */
export const homeSpace = (): Space => {
  ensureSpaces();
  const s = useSpaceStore.getState();
  return s.spaces.find((x) => x.id === s.current) ?? s.spaces.find((x) => x.role === 'everyday') ?? s.spaces[0];
};
/** مشروع «مهام الأسبوع» للمساحة، موعده آخر يوم في الأسبوع (الجمعة) */
export function weekOf(space: Space, now = new Date()): EditorProject {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((12 - now.getDay()) % 7), 23, 59);
  const { projects, createProject, activeProjectId, setActiveProject, setDeadline } = useProjectStore.getState();
  const found = projects.find((p) => p.week === todayKey(end) && spaceIdOf(p) === space.id && !p.archived);
  if (found) return found;
  const made = createProject(tr('مهام الأسبوع حتى {0}', end.toLocaleDateString(locale, { day: 'numeric', month: 'long' })), 'unknown', kindOf(space), space.id);
  useProjectStore.setState((s) => ({ projects: s.projects.map((p) => (p.id === made.id ? { ...p, week: todayKey(end) } : p)) }));
  setDeadline(made.id, end.getTime());
  setActiveProject(activeProjectId);
  return made;
}
/** قائمة عامة لا مشروع بعينه (قائمة «يومي» القديمة منها) */
export const isList = (p: Pick<EditorProject, 'list' | 'kind' | 'spaceId'>): boolean => !!p.list || (p.kind === 'life' && !p.spaceId);

export function openSpace(id: ID | 'all'): void {
  const st = useSpaceStore.getState();
  st.set({ current: id });
  const shown = shownSpaces(useSpaceStore.getState()).map((s) => s.id);
  const { projects, activeProjectId, setActiveProject } = useProjectStore.getState();
  const active = projects.find((p) => p.id === activeProjectId);
  if (!active || !shown.includes(spaceIdOf(active))) {
    const latest = projects.filter((p) => !p.archived && shown.includes(spaceIdOf(p))).sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
    const space = st.spaces.find((s) => s.id === id);
    if (latest) setActiveProject(latest.id);
    else setActiveProject(space && kindOf(space) === 'life' ? listOf(space).id : null);
  }
  const { page, go } = useAppStore.getState();
  if (!pageShown(useSpaceStore.getState(), page)) go('timer');
}

/** مساحات «تبدأ جديدة كل يوم»: مهام الأمس تُنقل جانباً ويمكن إرجاعها، ولا يُحذف شيء من المشاريع */
export function refreshDaily(today = todayKey()): void {
  const { spaces, patch } = useSpaceStore.getState();
  for (const s of spaces) {
    if (!s.daily || s.day === today) continue;
    const list = useProjectStore.getState().projects.find((p) => spaceIdOf(p) === s.id && isList(p));
    const old = s.day && list ? useTaskStore.getState().tasks.filter((t) => t.projectId === list.id) : [];
    if (list && old.length) useTaskStore.getState().removeProjectTasks(list.id);
    patch(s.id, { day: today, ...(old.length ? { yesterday: old } : {}) });
  }
}
export function restoreYesterday(id: ID): number {
  const s = useSpaceStore.getState().spaces.find((x) => x.id === id);
  const open = (s?.yesterday ?? []).filter((t) => t.status !== 'done');
  useTaskStore.getState().restoreTasks(open);
  useSpaceStore.getState().patch(id, { yesterday: undefined });
  return open.length;
}

/** أدوار الملف الشخصي (يقرؤها المساعد واقتراحات العادات) تتبع المساحات */
export function syncRoles(): void {
  const roles = [...new Set(useSpaceStore.getState().spaces.map((s) => LEGACY[s.role]))];
  if (roles.join() !== useLifeStore.getState().roles.join()) useLifeStore.getState().setRoles(roles);
}

/** حذف مساحة ينقل مشاريعها إلى مساحة أخرى، فلا تضيع مهمة */
export function removeSpace(id: ID, to: ID): void {
  useProjectStore.setState((s) => ({ projects: s.projects.map((p) => (spaceIdOf(p) === id ? { ...p, spaceId: to } : p)) }));
  useSpaceStore.getState().remove(id);
}

/**
 * متجر المشاريع: المشاريع الأخيرة + المشروع النشط.
 * الحفظ في ملف JSON داخل userData عبر storage.ts (Debounce 500ms).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import type { EditorAppType, EditorProject, ID, InboxFile, ParsedProjectFile, SpaceKind } from '@/types/app';
import { tr } from '@/lib/i18n';
import { kindOf, spaceFor, useSpaceStore } from './useSpaceStore';

const MAX_RECENT = 300;
const MAX_INBOX = 200;
/** اسم المشروع الذي يُنشأ تلقائياً إذا وصلت ملفات من الهاتف بدون مشروع نشط */
export const PHONE_INBOX_PROJECT_NAME = tr('وارد الهاتف');

interface ProjectState {
  projects: EditorProject[];
  activeProjectId: ID | null;

  /** إضافة/تحديث مشروع من ملف مقروء (المطابقة حسب المسار) ثم تفعيله */
  upsertFromParsed(parsed: ParsedProjectFile): EditorProject;
  /** مشروع بالاسم فقط (من عنوان نافذة برنامج المونتاج) */
  createProject(name: string, editorApp: EditorAppType, kind?: SpaceKind, spaceId?: ID, list?: boolean): EditorProject;
  /** تفاصيل المشروع: الغلاف والوصف والمواعيد والتعديلات والمساحة */
  patchProject(id: ID, p: Partial<Pick<EditorProject, 'cover' | 'description' | 'startedAt' | 'deliveredAt' | 'revisions' | 'spaceId' | 'color'>>): void;
  renameProject(id: ID, name: string): void;
  /** للتراجع عن الحذف */
  restoreProject(project: EditorProject): void;
  setActiveProject(id: ID | null): void;
  removeProject(id: ID): void;
  addFocusMinutes(id: ID, minutes: number): void;
  /**
   * ملفات وصلت من الهاتف: تُربط بمشروعها إن وُجد، وإلا بالمشروع النشط،
   * وإلا يُنشأ مشروع «وارد الهاتف». المكرر (نفس id في أي مشروع) يُتجاهل. يرجع عدد المضاف.
   */
  addInboxFiles(files: InboxFile[]): number;
  removeInboxFile(fileId: ID): void;
  /** undefined = بدون ديدلاين */
  setDeadline(id: ID, deadline: number | undefined): void;
  /** يعلن المشروع مكتملاً أو يرجعه */
  setCompleted(id: ID, done: boolean): void;
  /** كم ساعة تشتغل باليوم عادةً — لحساب «يكفي الوقت؟» */
  workHoursPerDay: number;
  setWorkHours(h: number): void;
}

const newId = () => `prj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const samePath = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      projects: [],
      activeProjectId: null,
      workHoursPerDay: 6,

      setDeadline: (id, deadline) => set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, deadline, updatedAt: Date.now() } : p)) })),
      setCompleted: (id, done) => set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, completedAt: done ? Date.now() : undefined, updatedAt: Date.now() } : p)) })),
      setWorkHours: (h) => set({ workHoursPerDay: Math.min(16, Math.max(1, Math.round(h))) }),

      upsertFromParsed(parsed) {
        const now = Date.now();
        const existing = get().projects.find((p) => samePath(p.filePath, parsed.filePath));
        const fileInfo: EditorProject['fileInfo'] = {
          kind: parsed.kind,
          sizeBytes: parsed.sizeBytes,
          modifiedAt: parsed.modifiedAt,
          trackCount: parsed.trackCount,
          durationSeconds: parsed.durationSeconds,
        };

        const project: EditorProject = existing
          ? {
              ...existing,
              name: parsed.projectName || existing.name,
              editorApp: parsed.editorApp !== 'unknown' ? parsed.editorApp : existing.editorApp,
              sequences: parsed.sequences ?? existing.sequences,
              fileInfo,
              updatedAt: now,
              lastOpenedAt: now,
            }
          : {
              id: newId(),
              name: parsed.projectName,
              editorApp: parsed.editorApp,
              filePath: parsed.filePath,
              sequences: parsed.sequences,
              inboxFiles: [],
              fileInfo,
              createdAt: now,
              updatedAt: now,
              lastOpenedAt: now,
              spaceId: spaceFor('edit'),
            };

        set((s) => ({
          projects: [project, ...s.projects.filter((p) => p.id !== project.id)].slice(0, MAX_RECENT),
          activeProjectId: project.id,
        }));
        return project;
      },

      createProject(name, editorApp, kind = 'edit', spaceId = spaceFor(kind), list) {
        const now = Date.now();
        const project: EditorProject = {
          id: newId(),
          name: name.trim().slice(0, 200) || tr('مشروع جديد'),
          kind,
          spaceId,
          ...(list ? { list } : {}),
          editorApp,
          inboxFiles: [],
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: now,
        };
        set((s) => ({ projects: [project, ...s.projects].slice(0, MAX_RECENT), activeProjectId: project.id }));
        return project;
      },

      renameProject(id, name) {
        const clean = name.trim().slice(0, 200);
        if (clean) set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, name: clean, updatedAt: Date.now() } : p)) }));
      },

      patchProject: (id, p) => set((s) => ({ projects: s.projects.map((x) => (x.id === id ? { ...x, ...p, updatedAt: Date.now() } : x)) })),

      restoreProject(project) {
        set((s) => ({ projects: [project, ...s.projects.filter((p) => p.id !== project.id)], activeProjectId: project.id }));
      },

      setActiveProject(id) {
        if (id === get().activeProjectId) return;
        const now = Date.now();
        set((s) => ({
          activeProjectId: id,
          projects: id ? s.projects.map((p) => (p.id === id ? { ...p, lastOpenedAt: now } : p)) : s.projects,
        }));
      },

      addFocusMinutes(id, minutes) {
        if (!(minutes > 0)) return;
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === id ? { ...p, startedAt: p.startedAt ?? (p.totalFocusMinutes ? p.createdAt : Date.now()), totalFocusMinutes: Math.round(((p.totalFocusMinutes ?? 0) + minutes) * 10) / 10 } : p,
          ),
        }));
      },

      addInboxFiles(files) {
        const known = new Set(get().projects.flatMap((p) => (p.inboxFiles ?? []).map((f) => f.id)));
        const fresh = files.filter((f) => !known.has(f.id));
        if (!fresh.length) return 0;

        let targetFallback = get().activeProjectId;
        if (!targetFallback && fresh.some((f) => !get().projects.some((p) => p.id === f.projectId))) {
          targetFallback = get().createProject(PHONE_INBOX_PROJECT_NAME, 'unknown').id;
        }
        const byProject = new Map<ID, InboxFile[]>();
        for (const f of fresh) {
          const pid = get().projects.some((p) => p.id === f.projectId) ? f.projectId! : targetFallback!;
          byProject.set(pid, [...(byProject.get(pid) ?? []), f]);
        }
        const now = Date.now();
        set((s) => ({
          projects: s.projects.map((p) => {
            const add = byProject.get(p.id);
            if (!add) return p;
            const merged = [...add, ...(p.inboxFiles ?? [])].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_INBOX);
            return { ...p, inboxFiles: merged, updatedAt: now };
          }),
        }));
        return fresh.length;
      },

      removeInboxFile(fileId) {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.inboxFiles?.some((f) => f.id === fileId) ? { ...p, inboxFiles: p.inboxFiles.filter((f) => f.id !== fileId) } : p,
          ),
        }));
      },

      removeProject(id) {
        set((s) => ({
          projects: s.projects.filter((p) => p.id !== id),
          activeProjectId: s.activeProjectId === id ? null : s.activeProjectId,
        }));
      },
    }),
    {
      name: 'ft-projects-v1',
      storage: createJSONStorage(() => fileStateStorage),
      partialize: (s) => ({ projects: s.projects, activeProjectId: s.activeProjectId, workHoursPerDay: s.workHoursPerDay }),
    },
  ),
);

/** المشروع النشط (selector) */
export const selectActiveProject = (s: ProjectState): EditorProject | null =>
  s.projects.find((p) => p.id === s.activeProjectId) ?? null;

/** نوع العمل الآن: من المشروع المفتوح، وإلا من المساحة */
export const selectSpace = (s: ProjectState): SpaceKind => {
  const p = selectActiveProject(s);
  if (p) return p.kind ?? 'edit';
  const sp = useSpaceStore.getState();
  return kindOf(sp.spaces.find((x) => x.id === sp.current));
};

/** مطابقة اسم مشروع قادم من عنوان نافذة برنامج المونتاج */
export function findProjectByName(projects: EditorProject[], name: string, app: EditorAppType): EditorProject | undefined {
  const n = name.trim().toLowerCase();
  return (
    projects.find((p) => p.name.toLowerCase() === n && p.editorApp === app) ??
    projects.find((p) => p.name.toLowerCase() === n)
  );
}

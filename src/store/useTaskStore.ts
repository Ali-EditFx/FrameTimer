/**
 * متجر مهام المونتاج حسب المشروع.
 * إضافة، تعديل، حذف، ترتيب، المهمة النشطة للمؤقت، القوالب، والدقائق المحتسبة.
 * الحفظ في ملف JSON داخل userData عبر storage.ts (Debounce 500ms).
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fileStateStorage } from './storage';
import type {
  EditingStage,
  EditorTask,
  ID,
  TaskEvent,
  TaskSource,
  TaskStatus,
  Unsubscribe,
} from '@/types/app';
import { STAGE_BY_ID } from '@/data/editorPresets';

/* ============================================================
 * الأحداث (للنقاط في الخطوة 7)
 * ============================================================ */

type TaskListener = (e: TaskEvent) => void;
const listeners = new Set<TaskListener>();

export function onTaskEvent(listener: TaskListener): Unsubscribe {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(e: TaskEvent): void {
  for (const l of listeners) {
    try {
      l(e);
    } catch (err) {
      console.error('[tasks] listener error', err);
    }
  }
}

/* ============================================================
 * المتجر
 * ============================================================ */

export interface NewTaskInput {
  projectId: ID;
  title: string;
  stage: EditingStage;
  estimatedMinutes?: number;
  estimatedSessions?: number;
  notes?: string;
  source?: TaskSource;
}

interface TaskState {
  tasks: EditorTask[];
  activeTaskId: ID | null;

  addTask(input: NewTaskInput): EditorTask | null;
  addTasks(inputs: NewTaskInput[]): EditorTask[];
  updateTask(id: ID, patch: Partial<Pick<EditorTask, 'title' | 'stage' | 'estimatedSessions' | 'doneSessions' | 'notes' | 'color' | 'image' | 'icon'>>): void;
  removeTask(id: ID): void;
  setStatus(id: ID, status: TaskStatus): void;
  toggleDone(id: ID): void;
  /** نقل المهمة إلى مكان مهمة أخرى ضمن نفس المشروع */
  moveTask(id: ID, targetId: ID): void;
  /** للتراجع: يرجع المهام المحذوفة كما كانت */
  restoreTasks(tasks: EditorTask[]): void;
  setActiveTask(id: ID | null): void;
  addSpentMinutes(id: ID, minutes: number, sessions?: number): void;
  clearCompleted(projectId: ID): void;
  removeProjectTasks(projectId: ID): void;
}

let seq = 0;
const newId = () => `tsk_${Date.now().toString(36)}_${(++seq).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const clampMinutes = (m?: number) =>
  m === undefined || !Number.isFinite(m) ? undefined : Math.min(600, Math.max(1, Math.round(m)));

const clampSessions = (n?: number) => (n === undefined || !Number.isFinite(n) ? undefined : Math.min(60, Math.max(0, Math.round(n))));

const sanitizeTitle = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 200);

export const useTaskStore = create<TaskState>()(
  persist(
    (set, get) => {
      const nextOrder = (projectId: ID) =>
        get().tasks.reduce((max, t) => (t.projectId === projectId ? Math.max(max, t.order) : max), 0) + 1;

      const build = (input: NewTaskInput, order: number, now: number): EditorTask | null => {
        const title = sanitizeTitle(input.title);
        if (!title || !STAGE_BY_ID[input.stage]) return null;
        return {
          id: newId(),
          projectId: input.projectId,
          title,
          stage: input.stage,
          status: 'todo',
          order,
          estimatedMinutes: clampMinutes(input.estimatedMinutes),
          estimatedSessions: clampSessions(input.estimatedSessions) || undefined,
          doneSessions: 0,
          spentMinutes: 0,
          notes: input.notes?.trim() || undefined,
          source: input.source ?? 'manual',
          createdAt: now,
          updatedAt: now,
        };
      };

      return {
        tasks: [],
        activeTaskId: null,

        addTask(input) {
          return get().addTasks([input])[0] ?? null;
        },

        addTasks(inputs) {
          const now = Date.now();
          const created: EditorTask[] = [];
          const orders = new Map<ID, number>();
          for (const input of inputs) {
            const order = orders.get(input.projectId) ?? nextOrder(input.projectId);
            const task = build(input, order, now);
            if (!task) continue;
            orders.set(input.projectId, order + 1);
            created.push(task);
          }
          if (created.length) {
            set((s) => ({ tasks: [...s.tasks, ...created] }));
            emit({ type: 'tasks_added', tasks: created });
          }
          return created;
        },

        updateTask(id, patch) {
          set((s) => ({
            tasks: s.tasks.map((t) => {
              if (t.id !== id) return t;
              const next = { ...t, updatedAt: Date.now() };
              if (patch.title !== undefined) next.title = sanitizeTitle(patch.title) || t.title;
              if (patch.stage && STAGE_BY_ID[patch.stage]) next.stage = patch.stage;
              if ('estimatedSessions' in patch) next.estimatedSessions = clampSessions(patch.estimatedSessions) || undefined;
              if ('doneSessions' in patch) next.doneSessions = clampSessions(patch.doneSessions) ?? 0;
              if ('notes' in patch) next.notes = patch.notes?.trim() || undefined;
              if ('image' in patch) next.image = patch.image;
              if ('icon' in patch) next.icon = patch.icon;
              if ('color' in patch) next.color = /^#[0-9a-f]{6}$/i.test(patch.color ?? '') ? patch.color : undefined;
              return next;
            }),
          }));
        },

        removeTask(id) {
          set((s) => ({
            tasks: s.tasks.filter((t) => t.id !== id),
            activeTaskId: s.activeTaskId === id ? null : s.activeTaskId,
          }));
        },

        setStatus(id, status) {
          const before = get().tasks.find((t) => t.id === id);
          if (!before || before.status === status) return;
          const now = Date.now();
          const after: EditorTask = {
            ...before,
            status,
            updatedAt: now,
            completedAt: status === 'done' ? now : undefined,
          };
          set((s) => ({
            tasks: s.tasks.map((t) => (t.id === id ? after : t)),
            // المهمة المنجزة لا تبقى نشطة للمؤقت
            activeTaskId: status === 'done' && s.activeTaskId === id ? null : s.activeTaskId,
          }));
          if (status === 'done') emit({ type: 'task_completed', task: after });
          else if (before.status === 'done') emit({ type: 'task_reopened', task: after });
        },

        toggleDone(id) {
          const t = get().tasks.find((x) => x.id === id);
          if (t) get().setStatus(id, t.status === 'done' ? 'todo' : 'done');
        },

        moveTask(id, targetId) {
          const { tasks } = get();
          const task = tasks.find((t) => t.id === id);
          if (!task || id === targetId) return;
          const list = sortTasks(tasks.filter((t) => t.projectId === task.projectId));
          const from = list.findIndex((t) => t.id === id);
          const to = list.findIndex((t) => t.id === targetId);
          if (to < 0) return;
          list.splice(to, 0, ...list.splice(from, 1));
          const order = new Map(list.map((t, i) => [t.id, i + 1]));
          set({ tasks: tasks.map((t) => (order.has(t.id) ? { ...t, order: order.get(t.id)! } : t)) });
        },

        setActiveTask(id) {
          if (id === get().activeTaskId) return;
          set((s) => ({
            activeTaskId: id,
            tasks:
              id === null
                ? s.tasks
                : s.tasks.map((t) => (t.id === id && t.status === 'todo' ? { ...t, status: 'in_progress', updatedAt: Date.now() } : t)),
          }));
        },

        restoreTasks(tasks) {
          set((s) => ({ tasks: [...s.tasks, ...tasks.filter((t) => !s.tasks.some((x) => x.id === t.id))] }));
        },

        addSpentMinutes(id, minutes, sessions = 0) {
          if (!(minutes > 0)) return;
          set((s) => ({
            tasks: s.tasks.map((t) =>
              t.id === id ? { ...t, doneSessions: (t.doneSessions ?? 0) + sessions, spentMinutes: Math.round((t.spentMinutes + minutes) * 10) / 10, updatedAt: Date.now() } : t,
            ),
          }));
        },

        clearCompleted(projectId) {
          set((s) => ({ tasks: s.tasks.filter((t) => !(t.projectId === projectId && t.status === 'done')) }));
        },

        removeProjectTasks(projectId) {
          set((s) => ({
            tasks: s.tasks.filter((t) => t.projectId !== projectId),
            activeTaskId: s.tasks.some((t) => t.id === s.activeTaskId && t.projectId === projectId) ? null : s.activeTaskId,
          }));
        },
      };
    },
    {
      name: 'ft-tasks-v1',
      storage: createJSONStorage(() => fileStateStorage),
      partialize: (s) => ({ tasks: s.tasks, activeTaskId: s.activeTaskId }),
    },
  ),
);

/* ============================================================
 * Selectors
 * ============================================================ */

export const selectActiveTask = (s: TaskState): EditorTask | null =>
  s.tasks.find((t) => t.id === s.activeTaskId) ?? null;

/** غير المنجز أولاً بترتيبه، ثم المنجز */
export const sortTasks = (tasks: EditorTask[]): EditorTask[] =>
  [...tasks].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.order - b.order);

/** تقدير العدّات: المكتوب، أو من الدقائق القديمة */
export const sessionsOf = (t: EditorTask, focusMs: number): number =>
  t.estimatedSessions ?? (t.estimatedMinutes ? Math.max(1, Math.ceil((t.estimatedMinutes * 60_000) / focusMs)) : 1);

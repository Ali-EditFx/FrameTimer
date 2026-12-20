/** قوالب الخطوات: الجاهزة وقوالب المستخدم بنفس القائمة، وكلها تتعدل. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_TEMPLATES } from '@/data/templates';
import { tr } from '@/lib/i18n';
import type { EditorTask, ID, TaskTemplate } from '@/types/app';
import { persistStorage } from './storage';
import { useTaskStore } from './useTaskStore';

interface TemplateState {
  templates: TaskTemplate[];
  save(template: TaskTemplate): void;
  remove(id: ID): void;
  /** يرجّع القوالب الجاهزة المحذوفة أو المعدلة، وقوالبك تبقى */
  restoreDefaults(): void;
}

export const newTemplateId = (): ID => `tpl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const useTemplateStore = create<TemplateState>()(
  persist(
    (set) => ({
      templates: DEFAULT_TEMPLATES,
      save: (template) =>
        set((s) => ({
          templates: s.templates.some((t) => t.id === template.id)
            ? s.templates.map((t) => (t.id === template.id ? template : t))
            : [template, ...s.templates],
        })),
      remove: (id) => set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })),
      restoreDefaults: () =>
        set((s) => ({ templates: [...s.templates.filter((t) => !DEFAULT_TEMPLATES.some((d) => d.id === t.id)), ...DEFAULT_TEMPLATES] })),
    }),
    { name: 'ft-templates-v1', storage: persistStorage<{ templates: TaskTemplate[] }>(), partialize: (s) => ({ templates: s.templates }) },
  ),
);

export function applyTemplate(projectId: ID, template: TaskTemplate): EditorTask[] {
  return useTaskStore.getState().addTasks(
    template.steps.map((s) => ({ projectId, title: tr(s.title), stage: s.stage, estimatedSessions: s.sessions, source: 'template' as const })),
  );
}

/** Ctrl+K: روح لأي صفحة أو مشروع أو مهمة، ونفّذ أمر سريع. */
import { useMemo, useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { Modal } from '@/components/ui';
import { useVisiblePages } from '@/components/layout/SideNav';
import { runTool } from '@/lib/aiTools';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useTaskStore } from '@/store/useTaskStore';

interface Item {
  label: string;
  hint: string;
  run(): void;
}
const MAX = 9;
const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');

export function CommandPalette() {
  const { closeModal, go, openModal } = useAppStore.getState();
  const undoStack = useAppStore((s) => s.undoStack);
  const pages = useVisiblePages();
  const projects = useProjectStore((s) => s.projects);
  const tasks = useTaskStore((s) => s.tasks);
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);

  const all = useMemo<Item[]>(() => {
    const act = (name: string, args: Record<string, unknown>) => () => void runTool(name, args);
    return [
      { label: tr('ابدأ جلسة تركيز'), hint: tr('أمر'), run: act('timer', { action: 'start' }) },
      { label: tr('خمس دقايق بس'), hint: tr('أمر'), run: act('timer', { action: 'five' }) },
      { label: tr('شربت كلاص مي'), hint: tr('أمر'), run: act('log_health', { kind: 'water' }) },
      { label: tr('شغّل القفل'), hint: tr('أمر'), run: act('focus_lock', { action: 'on' }) },
      { label: tr('افتح القفل'), hint: tr('أمر'), run: act('focus_lock', { action: 'off' }) },
      { label: tr('أصوات التركيز'), hint: tr('أمر'), run: () => openModal('sounds') },
      { label: tr('تمرين تنفس'), hint: tr('أمر'), run: () => openModal('breathing') },
      ...pages.map((p) => ({ label: tr(p.label), hint: tr('صفحة'), run: () => go(p.id) })),
      { label: tr('الإعدادات'), hint: tr('صفحة'), run: () => go('settings') },
      { label: tr('الشكل والتخصيص'), hint: tr('صفحة'), run: () => go('settings', 'look') },
      ...projects.map((p) => ({ label: p.name, hint: tr('مشروع'), run: () => (useProjectStore.getState().setActiveProject(p.id), go(p.kind === 'life' ? 'daily' : 'tasks')) })),
      ...tasks.filter((t) => t.status !== 'done').map((t) => ({ label: t.title, hint: tr('مهمة'), run: () => (useProjectStore.getState().setActiveProject(t.projectId), useTaskStore.getState().setActiveTask(t.id), go('timer')) })),
      ...undoStack.slice(0, 15).map((u) => ({ label: `${tr('رجّع')}: ${u.text}`, hint: tr('تراجع'), run: () => void useAppStore.getState().undoLast(u.id) })),
    ];
  }, [pages, projects, tasks, undoStack]);
  const shown = all.filter((i) => norm(i.label).includes(norm(q.trim()))).slice(0, q.trim() ? MAX : 40);
  const pick = (i?: Item) => {
    if (!i) return;
    closeModal();
    i.run();
  };

  return (
    <Modal label={tr('بحث سريع')} onClose={closeModal}>
      <input
        className="ft-input h-11! text-[15px]!"
        dir="auto"
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls="ft-palette"
        aria-activedescendant={`ft-p${at}`}
        value={q}
        placeholder={tr('اكتب اسم صفحة أو مشروع أو مهمة أو أمر')}
        aria-label={tr('بحث سريع')}
        onChange={(e) => (setQ(e.target.value), setAt(0))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') (e.preventDefault(), setAt((a) => Math.min(shown.length - 1, a + 1)));
          if (e.key === 'ArrowUp') (e.preventDefault(), setAt((a) => Math.max(0, a - 1)));
          if (e.key === 'Enter') pick(shown[at]);
        }}
      />
      <ul id="ft-palette" role="listbox" className="flex max-h-[380px] flex-col gap-0.5 overflow-y-auto">
        {shown.map((i, n) => (
          <li key={`${i.hint}${i.label}${n}`} id={`ft-p${n}`} role="option" aria-selected={n === at} ref={(el) => void (n === at && el?.scrollIntoView({ block: 'nearest' }))}>
            <button type="button" tabIndex={-1} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-[14px] ${n === at ? 'bg-accent-soft' : ''}`} onMouseMove={() => setAt(n)} onClick={() => pick(i)}>
              <span className="min-w-0 flex-1 truncate" dir="auto">{i.label}</span>
              <span className="text-faint text-[12px]">{i.hint}</span>
              {n === at && <CornerDownLeft size={13} className="text-muted" />}
            </button>
          </li>
        ))}
        {!shown.length && <li className="text-muted py-6 text-center text-[13px]">{tr('ما لقيت شي بهالاسم')}</li>}
      </ul>
    </Modal>
  );
}

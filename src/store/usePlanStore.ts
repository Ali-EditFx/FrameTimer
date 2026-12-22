/**
 * خطة اليوم: مقاطع بوقت. «رايح أسبح ساعة» ⇒ المقاطع الباقية تتأخر وحدها.
 * كل تغيير كامل يرجع بـ undo (لقطة قبل التغيير).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ID } from '@/types/app';
import { persistStorage, todayKey } from './storage';

export type BlockKind = 'work' | 'study' | 'break' | 'food' | 'prayer' | 'sport' | 'out' | 'fun' | 'sleep';
export interface PlanBlock {
  id: ID;
  title: string;
  kind: BlockKind;
  /** أيقونة يختارها المستخدم أو صورة؛ بدونها أيقونة النوع */
  icon?: string;
  start: number;
  minutes: number;
  taskId?: ID;
  done?: boolean;
  /** وقته ثابت (موعد، صلاة) ⇒ ما يتأخر ويا الباقي */
  fixed?: boolean;
}

interface PlanState {
  date: string;
  blocks: PlanBlock[];
  setBlocks(blocks: PlanBlock[], date?: string): void;
  patch(id: ID, p: Partial<PlanBlock>): void;
  remove(id: ID): void;
}

const MIN = 60_000;
export const newBlockId = (): ID => `b_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const endOf = (b: Pick<PlanBlock, 'start' | 'minutes'>): number => b.start + b.minutes * MIN;

/** يرتب المرن حول الثابت بدون تداخل. المنتهي يبقى بمكانه. */
export function layout(blocks: PlanBlock[], from: number): PlanBlock[] {
  const still = blocks.filter((b) => b.fixed || b.done || endOf(b) <= from || b.start < from);
  const placed = [...still];
  for (const b of blocks.filter((x) => !still.includes(x)).sort((a, c) => a.start - c.start)) {
    let start = Math.max(b.start, from);
    for (let moved = true; moved; ) {
      moved = false;
      for (const p of placed) {
        if (start < endOf(p) && start + b.minutes * MIN > p.start) {
          start = endOf(p);
          moved = true;
        }
      }
    }
    placed.push({ ...b, start });
  }
  return placed.sort((a, c) => a.start - c.start);
}

/** نشاط مفاجئ: ينزل بوقته ثابت، والمقطع الشغّال ينقسم، والباقي يتأخر */
export function insertNow(blocks: PlanBlock[], add: PlanBlock): PlanBlock[] {
  const out: PlanBlock[] = [];
  for (const b of blocks) {
    if (!b.done && !b.fixed && b.start < add.start && endOf(b) > add.start) {
      const before = Math.round((add.start - b.start) / MIN);
      if (before > 0) out.push({ ...b, minutes: before });
      out.push({ ...b, id: newBlockId(), start: add.start, minutes: Math.max(1, b.minutes - before) });
    } else out.push(b);
  }
  return layout([...out, { ...add, fixed: true }], add.start);
}

/** يبني خطة من قائمة: جلسات بيناتها راحة، حول المواعيد الثابتة */
export function buildPlan(items: Array<{ title: string; minutes: number; kind?: BlockKind; taskId?: ID; icon?: string }>, from: number, fixed: PlanBlock[] = [], breakMin = 10, until = Infinity): PlanBlock[] {
  let at = from;
  const flexible: PlanBlock[] = [];
  items.forEach((it, i) => {
    flexible.push({ id: newBlockId(), title: it.title, kind: it.kind ?? 'work', minutes: it.minutes, start: at, taskId: it.taskId, ...(it.icon ? { icon: it.icon } : {}) });
    at += it.minutes * MIN;
    if (i < items.length - 1 && breakMin > 0 && it.minutes >= 25) {
      flexible.push({ id: newBlockId(), title: '', kind: 'break', minutes: breakMin, start: at });
      at += breakMin * MIN;
    }
  });
  // المرن اللي يعبر وقت النوم ينشال: الخطة ما تاكل الليل
  return layout([...fixed, ...flexible], from).filter((b) => b.fixed || b.done || endOf(b) <= until);
}

/** وقت النوم الجاي من «HH:MM». نوم بعد نص الليل (قبل وقت الكعدة) ينحسب لليوم الجاي */
export function bedtimeAfter(sleep: string, wake: string, now = Date.now()): number {
  const at = (hm: string, base: Date) => { const [h, m] = hm.split(':').map(Number); return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h || 0, m || 0).getTime(); };
  const d = new Date(now);
  const bed = at(sleep, d);
  const up = at(wake, d);
  // نايم بعد نص الليل وهسه قبله ⇒ النوم باچر الفجر
  if (bed <= up && now > up) return bed + 86_400_000;
  return bed;
}

export const usePlanStore = create<PlanState>()(
  persist(
    (set) => ({
      date: '',
      blocks: [],
      setBlocks: (blocks, date = todayKey()) => set({ blocks, date }),
      patch: (id, p) => set((s) => ({ blocks: s.blocks.map((b) => (b.id === id ? { ...b, ...p } : b)).sort((a, c) => a.start - c.start) })),
      remove: (id) => set((s) => ({ blocks: s.blocks.filter((b) => b.id !== id) })),
    }),
    { name: 'ft-plan-v1', storage: persistStorage<Pick<PlanState, 'date' | 'blocks'>>(), partialize: ({ date, blocks }) => ({ date, blocks }) },
  ),
);

/** خطة قديمة (يوم ثاني وآخر مقطع خلص) ما تنعرض */
export const todayBlocks = (s: Pick<PlanState, 'date' | 'blocks'>, now = Date.now()): PlanBlock[] => (s.date === todayKey(new Date(now)) || s.blocks.some((b) => endOf(b) > now) ? s.blocks : []);

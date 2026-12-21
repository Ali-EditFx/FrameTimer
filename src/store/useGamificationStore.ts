/**
 * نظام النقاط والمتجر.
 *
 * المعادلة (منضبطة ضد التلاعب):
 *  - +10 لكل 20 دقيقة تركيز مكتملة. الباقي (أقل من 20) يُرحَّل للجلسة التالية بدل أن يضيع
 *    ⇒ جلسات قصيرة متكررة لا تعطي أكثر من جلسة طويلة بنفس المدة.
 *  - +10 مكافأة القفل الصارم: جلسة مقفلة من أولها لآخرها، بدون أي مخالفة، ومدتها 20 دقيقة فأكثر.
 *  - +5 لكل مهمة منجزة (مرة واحدة لكل مهمة — إعادة الفتح والإنجاز لا تكرر المكافأة).
 *  - مضاعف السلسلة اليومية على نقاط التركيز والقفل: ×1.2 من 3 أيام، ×1.5 من 7 أيام.
 *    اليوم يُحتسب للسلسلة بجلسة تركيز مكتملة واحدة (5 دقائق فأكثر).
 *  - −15 لمخالفة متجاهلة (بعد مهلة 5 ثوانٍ) أو مخرج طوارئ (ويكسر السلسلة).
 *  - الرصيد لا ينزل تحت الصفر. سجل آخر 200 معاملة.
 *  - كل خصم إله رجعة: المخالفة، مخرج الطوارئ (ويا السلسلة)، والشراء (السعر كامل).
 *  - جلسة انقطعت (تخطي، إعادة، أو انطفت الحاسبة): دقائقها تنحسب بدون مكافأة القفل.
 *
 * التفعيل الفوري: السكين → useAppStore، نمط المؤقت → useTimerStore، النغمات والأصوات → useAudioStore.
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  AlarmToneId,
  AmbientSoundId,
  EditorTask,
  EquippedItems,
  GamificationState,
  ID,
  LogoId,
  PointReason,
  PointTransaction,
  ShopItem,
  SkinId,
  TimerSessionRecord,
  TimerStyleId,
} from '@/types/app';
import { DEFAULT_EQUIPPED, FREE_ITEM_IDS, PREMIUM_SOUND_VALUES, SHOP_BY_ID, itemByValue } from '@/data/shopItems';
import { EMERGENCY_EXIT_PENALTY_POINTS, VIOLATION_PENALTY_POINTS } from '@/data/focusDefaults';
import { pointsText } from '@/lib/format';
import { fileStateStorage, todayKey, useFocusStatsStore } from './storage';
import { useAppStore } from './useAppStore';
import { useAudioStore } from './useAudioStore';
import { useFocusLockStore } from './useFocusLockStore';
import { useProjectStore } from './useProjectStore';
import { useSessionLogStore } from './useSessionLogStore';
import { onTaskEvent, useTaskStore } from './useTaskStore';
import { onTimerEvent, useTimerStore } from './useTimerStore';
import { tr } from '@/lib/i18n';

/* ============================================================
 * الثوابت
 * ============================================================ */

export const POINTS_PER_FOCUS_BLOCK = 10;
export const FOCUS_BLOCK_MINUTES = 20;
export const LOCK_CLEAN_BONUS = 10;
export const TASK_DONE_POINTS = 5;
/** أقل جلسة تُحتسب يوماً في السلسلة */
const STREAK_MIN_MINUTES = 5;
const MAX_TRANSACTIONS = 200;
const MAX_GRANTS = 4000;
const MAX_REWARDED_TASKS = 1000;

/** نقاط الترتيب: كل ما كسبته ناقص خصومات كسر القفل. الصرف على الجوائز لا يُنقصها */
export const leaderboardScore = (s: Pick<GamificationState, 'totalEarned' | 'penalties'>): number => Math.max(0, s.totalEarned - (s.penalties ?? 0));

export function streakMultiplier(streakDays: number): number {
  if (streakDays >= 7) return 1.5;
  if (streakDays >= 3) return 1.2;
  return 1;
}

const dayBefore = (date: string): string => {
  const [y, m, d] = date.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d - 1));
};

/** السلسلة الفعلية اليوم (تنقطع إذا مرّ يوم كامل بلا تركيز) */
export function activeStreak(s: Pick<GamificationState, 'streakDays' | 'lastStreakDate'>, today = todayKey()): number {
  if (!s.lastStreakDate) return 0;
  return s.lastStreakDate === today || s.lastStreakDate === dayBefore(today) ? s.streakDays : 0;
}

/* ============================================================
 * المتجر
 * ============================================================ */

export type PurchaseResult = { ok: true; equipped: boolean } | { ok: false; error: string };

interface GamificationStore extends GamificationState {
  /** جلسة تركيز مكتملة (من حدث focus_complete) */
  awardFocusSession(record: TimerSessionRecord, opts: { lockClean: boolean }): void;
  awardTaskDone(task: EditorTask): void;
  /** تراجع عن مهمة مخلصة: النقاط ترجع */
  revokeTaskDone(task: EditorTask): void;
  /** مخالفة متجاهلة */
  penalizeViolation(label: string): void;
  /** مخرج الطوارئ: خصم + كسر السلسلة */
  applyEmergencyExit(): void;

  /** مكافأة إنجاز (مرة وحدة) */
  claimAchievement(id: ID, points: number, name: string): void;

  /** مكافأة صغيرة مرة وحدة لكل مفتاح (مثل habit:2026-12-20:water) */
  grant(key: string, points: number, label: string): void;
  revokeGrant(key: string, label: string): void;
  canUndo(tx: PointTransaction): boolean;
  /** يرجّع خصم مخالفة أو طوارئ أو شراء */
  undoTransaction(id: ID): boolean;
  /** يرجّع عنصر مشترى والسعر كامل */
  refund(itemId: ID): boolean;

  isOwned(itemId: ID): boolean;
  buy(itemId: ID): PurchaseResult;
  equip(itemId: ID): boolean;
  /** تطبيق المفعّل على بقية المتاجر (عند الإقلاع وبعد الاستيراد) */
  applyEquipped(): void;
}

let txSeq = 0;
const txId = () => `tx_${Date.now().toString(36)}_${(++txSeq).toString(36)}`;

function notifyPoints(amount: number, label: string, undo?: () => void): void {
  const { notify } = useAppStore.getState();
  if (amount > 0) notify(`+${pointsText(amount)} — ${label}`, 'ok');
  else if (amount < 0) notify(`−${pointsText(amount)} — ${label}`, 'warn', undo);
}

export const useGamificationStore = create<GamificationStore>()(
  persist(
    (set, get) => {
      /** تسجيل معاملة وتعديل الرصيد (بدون نزول تحت الصفر). ترجع القيمة المطبّقة فعلاً. */
      const transact = (amount: number, reason: PointReason, label: string, silent = false, extra: Partial<PointTransaction> = {}): number => {
        const s = get();
        const rounded = Math.round(amount);
        const applied = rounded < 0 ? -Math.min(s.points, -rounded) : rounded;
        const tx: PointTransaction = { id: txId(), amount: applied, reason, label, createdAt: Date.now(), ...extra };
        set({
          points: s.points + applied,
          // الراجع مو كسب جديد
          totalEarned: s.totalEarned + (reason === 'refund' ? 0 : Math.max(0, applied)),
          // الخصم يُحسب على الترتيب حتى لو الرصيد صفر
          penalties: (s.penalties ?? 0) + ((reason === 'violation' || reason === 'emergency_exit') && rounded < 0 ? -rounded : 0),
          transactions: [tx, ...s.transactions].slice(0, MAX_TRANSACTIONS),
        });
        if (!silent) {
          if (applied !== 0) notifyPoints(applied, label, get().canUndo(tx) ? () => get().undoTransaction(tx.id) : undefined);
          else if (rounded < 0) useAppStore.getState().notify(tr('{0} — رصيدك صفر فلم يُخصم شيء', label), 'warn');
        }
        return applied;
      };

      /** تطبيق قيمة عنصر على المتجر المسؤول عنه */
      const applyItem = (item: ShopItem): void => {
        switch (item.category) {
          case 'skin':
            useAppStore.getState().setSkin(item.value as SkinId);
            break;
          case 'timer_style':
            useTimerStore.getState().setTimerStyle(item.value as TimerStyleId);
            break;
          case 'alarm':
            useAudioStore.getState().unlockPremium(item.value as AlarmToneId);
            useAudioStore.getState().setAlarmTone(item.value as AlarmToneId);
            break;
          case 'ambient':
            // يُفتح فقط — التشغيل دائماً بقرار المستخدم من لوحة الأصوات
            useAudioStore.getState().unlockPremium(item.value as AmbientSoundId);
            break;
          case 'logo':
            break; // يُقرأ مباشرة من equipped.logo
        }
      };

      return {
        points: 0,
        totalEarned: 0,
        streakDays: 0,
        lastStreakDate: undefined,
        unlockedItemIds: [...FREE_ITEM_IDS],
        equipped: { ...DEFAULT_EQUIPPED },
        transactions: [],
        focusCarryMinutes: 0,
        rewardedTaskIds: [],
        claimedAchievements: [],
        grants: {},

        awardFocusSession(record, { lockClean }) {
          // ويا مسلسل أو لعبة بالخلفية: الدقائق تنحسب بالنسبة اللي اختارها المستخدم
          const minutes = Math.max(0, record.actualMinutes) * (useFocusLockStore.getState().media.kind === 'none' ? 1 : useFocusLockStore.getState().media.rate);
          if (minutes <= 0) return;

          // السلسلة اليومية
          const today = todayKey(new Date(record.endedAt));
          let { streakDays, lastStreakDate } = get();
          if (minutes >= STREAK_MIN_MINUTES && lastStreakDate !== today) {
            streakDays = lastStreakDate === dayBefore(today) ? streakDays + 1 : 1;
            lastStreakDate = today;
            set({ streakDays, lastStreakDate });
          }
          const mult = streakMultiplier(activeStreak({ streakDays, lastStreakDate }, today));
          const multLabel = mult > 1 ? tr(' · سلسلة ×{0}', mult) : '';

          // كتل 20 دقيقة مع ترحيل الباقي
          const carry = get().focusCarryMinutes + minutes;
          const blocks = Math.floor(carry / FOCUS_BLOCK_MINUTES);
          set({ focusCarryMinutes: Math.round((carry - blocks * FOCUS_BLOCK_MINUTES) * 10) / 10 });

          const parts: string[] = [];
          let total = 0;
          if (blocks > 0) {
            const pts = Math.round(blocks * POINTS_PER_FOCUS_BLOCK * mult);
            total += transact(pts, 'focus_block', tr('{0} دقيقة تركيز{1}', blocks * FOCUS_BLOCK_MINUTES, multLabel), true);
            parts.push(tr('{0} دقيقة تركيز', blocks * FOCUS_BLOCK_MINUTES));
          }
          if (lockClean && minutes >= FOCUS_BLOCK_MINUTES) {
            const pts = Math.round(LOCK_CLEAN_BONUS * mult);
            total += transact(pts, 'lock_clean_bonus', tr('قفل صارم بدون مخالفات{0}', multLabel), true);
            parts.push(tr('مكافأة القفل النظيف'));
          }
          if (total > 0) notifyPoints(total, parts.join(' + ') + multLabel);
        },

        awardTaskDone(task) {
          const s = get();
          if (s.rewardedTaskIds.includes(task.id)) return;
          set({ rewardedTaskIds: [...s.rewardedTaskIds, task.id].slice(-MAX_REWARDED_TASKS) });
          transact(TASK_DONE_POINTS, 'task_done', tr('أنجزت «{0}»', task.title.slice(0, 40)));
        },

        revokeTaskDone(task) {
          const s = get();
          // النقاط انصرفت بالمتجر ⇒ المهمة تبقى «مكافأة» وما تنطي نقاط مرة ثانية
          if (!s.rewardedTaskIds.includes(task.id) || s.points < TASK_DONE_POINTS) return;
          set({ rewardedTaskIds: s.rewardedTaskIds.filter((id) => id !== task.id), totalEarned: Math.max(0, s.totalEarned - TASK_DONE_POINTS) });
          transact(-TASK_DONE_POINTS, 'task_reopened', tr('تراجعت عن «{0}»', task.title.slice(0, 40)));
        },

        grant(key, points, label) {
          if (key in get().grants || points <= 0) return;
          const keys = Object.entries({ ...get().grants, [key]: points });
          set({ grants: Object.fromEntries(keys.slice(-MAX_GRANTS)) });
          transact(points, 'habit', label, true);
        },

        revokeGrant(key, label) {
          const s = get();
          const points = s.grants[key];
          // انصرفت النقاط ⇒ المفتاح يبقى مأخوذ حتى ما تتكرر المكافأة
          if (!points || s.points < points) return;
          const { [key]: _gone, ...grants } = s.grants;
          set({ grants, totalEarned: Math.max(0, s.totalEarned - points) });
          transact(-points, 'habit', label, true);
        },

        canUndo(tx) {
          if (tx.undone) return false;
          if (tx.reason === 'purchase') return !!tx.itemId && get().unlockedItemIds.includes(tx.itemId);
          if (tx.reason === 'emergency_exit') return tx.amount < 0 || !!tx.streakBefore;
          return tx.reason === 'violation' && tx.amount < 0;
        },

        undoTransaction(id) {
          const tx = get().transactions.find((t) => t.id === id);
          if (!tx || !get().canUndo(tx)) return false;
          if (tx.reason === 'purchase') return get().refund(tx.itemId!);
          const { streakBefore } = tx;
          set((s) => ({
            transactions: s.transactions.map((t) => (t.id === id ? { ...t, undone: true } : t)),
            penalties: Math.max(0, (s.penalties ?? 0) - (tx.reason === 'violation' ? VIOLATION_PENALTY_POINTS : tx.reason === 'emergency_exit' && tx.amount < 0 ? EMERGENCY_EXIT_PENALTY_POINTS : 0)),
            // السلسلة ترجع، وإذا اشتغل بعدها نفس اليوم يبقى الأكبر
            ...(streakBefore ? { streakDays: Math.max(streakBefore.days, s.streakDays), lastStreakDate: [streakBefore.date, s.lastStreakDate].filter(Boolean).sort().at(-1) } : {}),
          }));
          transact(-tx.amount, 'refund', tr('رجعت: {0}', tx.label));
          return true;
        },

        refund(itemId) {
          const item = SHOP_BY_ID[itemId];
          if (!item || item.price === 0 || !get().unlockedItemIds.includes(itemId)) return false;
          set((s) => ({
            unlockedItemIds: s.unlockedItemIds.filter((x) => x !== itemId),
            transactions: s.transactions.map((t) => (t.itemId === itemId && t.reason === 'purchase' ? { ...t, undone: true } : t)),
          }));
          const eq = get().equipped;
          if (item.category === 'skin' && eq.skin === item.value) get().equip(itemByValue('skin', DEFAULT_EQUIPPED.skin)!.id);
          if (item.category === 'logo' && eq.logo === item.value) get().equip(itemByValue('logo', DEFAULT_EQUIPPED.logo)!.id);
          if (item.category === 'timer_style' && eq.timerStyle === item.value) get().equip(itemByValue('timer_style', DEFAULT_EQUIPPED.timerStyle)!.id);
          if (item.category === 'alarm' && eq.alarmTone === item.value) get().equip(itemByValue('alarm', DEFAULT_EQUIPPED.alarmTone)!.id);
          if (item.category === 'alarm' || item.category === 'ambient') useAudioStore.getState().lockPremium(item.value as AlarmToneId | AmbientSoundId);
          transact(item.price, 'refund', tr('رجّعت «{0}»', item.name));
          return true;
        },

        penalizeViolation(label) {
          transact(-VIOLATION_PENALTY_POINTS, 'violation', tr('تجاهل التنبيه: {0}', label));
        },

        applyEmergencyExit() {
          const hadStreak = activeStreak(get()) > 0;
          const streakBefore = hadStreak ? { days: get().streakDays, date: get().lastStreakDate } : undefined;
          set({ streakDays: 0, lastStreakDate: undefined });
          transact(-EMERGENCY_EXIT_PENALTY_POINTS, 'emergency_exit', hadStreak ? tr('مخرج طوارئ — انكسرت السلسلة') : tr('مخرج طوارئ'), false, { streakBefore });
        },

        claimAchievement(id, points, name) {
          if (get().claimedAchievements.includes(id)) return;
          set((s) => ({ claimedAchievements: [...s.claimedAchievements, id] }));
          transact(points, 'manual', tr('إنجاز: {0}', name));
        },

        isOwned(itemId) {
          const item = SHOP_BY_ID[itemId];
          return !!item && (item.price === 0 || get().unlockedItemIds.includes(itemId));
        },

        buy(itemId) {
          const item = SHOP_BY_ID[itemId];
          if (!item) return { ok: false, error: tr('عنصر غير موجود') };
          if (get().isOwned(itemId)) return { ok: true, equipped: get().equip(itemId) };
          const { points } = get();
          if (points < item.price) return { ok: false, error: tr('تحتاج {0} إضافية', pointsText(item.price - points)) };
          set((s) => ({ unlockedItemIds: [...s.unlockedItemIds, itemId] }));
          transact(-item.price, 'purchase', tr('شراء «{0}»', item.name), true, { itemId });
          const equipped = get().equip(itemId);
          useAppStore.getState().notify(tr('تم شراء «{0}» وتفعيله', item.name), 'ok', () => get().refund(itemId));
          return { ok: true, equipped };
        },

        equip(itemId) {
          const item = SHOP_BY_ID[itemId];
          if (!item || !get().isOwned(itemId)) return false;
          const patch: Partial<EquippedItems> =
            item.category === 'skin'
              ? { skin: item.value as SkinId }
              : item.category === 'logo'
                ? { logo: item.value as LogoId }
                : item.category === 'timer_style'
                  ? { timerStyle: item.value as TimerStyleId }
                  : item.category === 'alarm'
                    ? { alarmTone: item.value as AlarmToneId }
                    : {};
          if (Object.keys(patch).length) set((s) => ({ equipped: { ...s.equipped, ...patch } }));
          applyItem(item);
          return true;
        },

        applyEquipped() {
          const s = get();
          // الأصوات المشتراة تُفتح في متجر الصوت (مصدر الحقيقة للملكية هنا)
          for (const { itemId, value } of PREMIUM_SOUND_VALUES) {
            if (s.unlockedItemIds.includes(itemId)) useAudioStore.getState().unlockPremium(value);
          }
          useAppStore.getState().setSkin(s.equipped.skin);
          useTimerStore.getState().setTimerStyle(s.equipped.timerStyle);
          // النغمة: نتبع useAudioStore (قد تُغيَّر من الإعدادات) إن كانت مملوكة
          const tone = useAudioStore.getState().alarmTone;
          const toneItem = itemByValue('alarm', tone);
          if (toneItem && !s.isOwned(toneItem.id)) useAudioStore.getState().setAlarmTone(DEFAULT_EQUIPPED.alarmTone);
        },
      };
    },
    {
      name: 'ft-gamification-v1',
      // v1: المظهر الجديد يُفعَّل مرة واحدة لمن يحدّث البرنامج، والسكين القديم يبقى مملوكاً
      version: 1,
      migrate: (old) => {
        const p = old as GamificationState;
        return { ...p, equipped: { ...p.equipped, skin: DEFAULT_EQUIPPED.skin } };
      },
      storage: createJSONStorage(() => fileStateStorage),
      partialize: (s): GamificationState => ({
        points: s.points,
        totalEarned: s.totalEarned,
        penalties: s.penalties ?? 0,
        streakDays: s.streakDays,
        lastStreakDate: s.lastStreakDate,
        unlockedItemIds: s.unlockedItemIds,
        equipped: s.equipped,
        transactions: s.transactions,
        focusCarryMinutes: s.focusCarryMinutes,
        rewardedTaskIds: s.rewardedTaskIds,
        claimedAchievements: s.claimedAchievements,
        grants: s.grants,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<GamificationState>;
        const unlocked = Array.from(new Set([...FREE_ITEM_IDS, ...(p.unlockedItemIds ?? [])])).filter((id) => id in SHOP_BY_ID);
        // عنصر مفعّل غير مملوك (ملف معدّل يدوياً) ⇒ يرجع للافتراضي
        const owned = (category: ShopItem['category'], value: string | undefined, fallback: string) => {
          const item = value ? itemByValue(category, value) : undefined;
          return item && unlocked.includes(item.id) ? value! : fallback;
        };
        const eq = { ...DEFAULT_EQUIPPED, ...(p.equipped ?? {}) };
        return {
          ...current,
          ...p,
          points: Math.max(0, Math.round(p.points ?? 0)),
          unlockedItemIds: unlocked,
          transactions: (p.transactions ?? []).slice(0, MAX_TRANSACTIONS),
          equipped: {
            skin: owned('skin', eq.skin, DEFAULT_EQUIPPED.skin) as SkinId,
            logo: owned('logo', eq.logo, DEFAULT_EQUIPPED.logo) as LogoId,
            timerStyle: owned('timer_style', eq.timerStyle, DEFAULT_EQUIPPED.timerStyle) as TimerStyleId,
            alarmTone: owned('alarm', eq.alarmTone, DEFAULT_EQUIPPED.alarmTone) as AlarmToneId,
          },
        };
      },
    },
  ),
);

/* ============================================================
 * الربط بالأحداث (يُستدعى مرة واحدة في App)
 * ============================================================ */

/**
 * - skipped / reset / جلسة انقطعت ⇒ نقاط الدقائق اللي اشتغلها (بدون مكافأة قفل وبدون عدّة).
 * - focus_complete ⇒ نقاط التركيز + مكافأة القفل + إحصائية اليوم للمشروع.
 * - task_completed ⇒ +5، و task_reopened ⇒ ترجع الـ 5.
 * - عند الإقلاع: تطبيق السكين/نمط المؤقت/الأصوات المملوكة.
 * (المخالفات ومخرج الطوارئ تُخصم من useFocusGuardBridge وEmergencyExitModal مباشرة)
 *
 * lockCleanFor: هل كانت الجلسة مقفلة من أولها لآخرها وبدون مخالفات — يقرّرها متجر القفل.
 */
export function useGamificationBridge(lockCleanFor: (record: TimerSessionRecord) => boolean): void {
  useEffect(() => {
    useGamificationStore.getState().applyEquipped();

    const credit = (record: TimerSessionRecord, done: boolean) => {
      if (record.mode !== 'focus' || record.actualMinutes < 1) return;
      useFocusStatsStore.getState().recordFocus(record.projectId ?? null, record.actualMinutes, new Date(record.endedAt), done ? 1 : 0);
      useSessionLogStore.getState().log({
        at: record.startedAt,
        minutes: Math.round(record.actualMinutes * 10) / 10,
        projectId: record.projectId ?? null,
        stage: useTaskStore.getState().tasks.find((t) => t.id === record.taskId)?.stage ?? null,
      });
      useGamificationStore.getState().awardFocusSession(record, { lockClean: done && lockCleanFor(record) });
    };
    const offTimer = onTimerEvent((event) => {
      if (event.type === 'focus_complete') credit(event.record, true);
      else if ((event.type === 'skipped' || event.type === 'reset') && event.record) credit(event.record, false);
    });

    // انطفت الحاسبة أو البرنامج بنص جلسة ⇒ نرجّع دقائقها
    const { openSession, status, presetId } = useTimerStore.getState();
    if (openSession && status === 'idle') {
      useTimerStore.setState({ openSession: null });
      const { at, minutes, projectId, taskId } = openSession;
      credit({ id: 'recovered', mode: 'focus', presetId, projectId, taskId, plannedMinutes: minutes, actualMinutes: minutes, startedAt: at, endedAt: at + minutes * 60_000, reason: 'stopped', wasLocked: false, violations: 0, countsAsSession: false }, false);
      if (taskId) useTaskStore.getState().addSpentMinutes(taskId, minutes, 0);
      if (projectId) useProjectStore.getState().addFocusMinutes(projectId, minutes);
      useAppStore.getState().notify(tr('رجّعت {0} دقيقة من جلستك اللي انقطعت', minutes), 'ok');
    }
    const offTasks = onTaskEvent((event) => {
      if (event.type === 'task_completed') useGamificationStore.getState().awardTaskDone(event.task);
      else if (event.type === 'task_reopened') useGamificationStore.getState().revokeTaskDone(event.task);
    });
    return () => {
      offTimer();
      offTasks();
    };
  }, [lockCleanFor]);
}

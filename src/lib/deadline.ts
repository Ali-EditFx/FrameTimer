/**
 * يكفي الوقت لين الديدلاين؟ يقارن ساعات الشغل اللي تحتاجها (من التوقع، مع الراحات)
 * بساعات الشغل المتاحة لين الديدلاين حسب «كم ساعة تشتغل باليوم».
 */

export type DeadlineStatus = 'ok' | 'tight' | 'late' | 'passed';

export interface DeadlineInfo {
  status: DeadlineStatus;
  /** ساعات حقيقية لين الديدلاين */
  hoursLeft: number;
  /** ساعات شغل متاحة (حسب ساعات اليوم) */
  capacityHours: number;
  /** ساعات شغل تحتاجها (تركيز + راحات) */
  neededHours: number;
}

const HOUR = 3_600_000;

/** نهاية اليوم المختار (23:59) من قيمة input[type=date] */
export function endOfDay(dateInput: string): number {
  const [y, m, d] = dateInput.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 0, 0).getTime();
}

export function toDateInput(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function deadlineInfo(deadline: number, neededMs: number, workHoursPerDay: number, now = Date.now()): DeadlineInfo {
  const hoursLeft = (deadline - now) / HOUR;
  const capacityHours = Math.max(0, (hoursLeft / 24) * workHoursPerDay);
  const neededHours = Math.max(0, neededMs / HOUR);
  const status: DeadlineStatus =
    hoursLeft <= 0 ? 'passed' : neededHours > capacityHours ? 'late' : neededHours > capacityHours * 0.75 ? 'tight' : 'ok';
  return { status, hoursLeft, capacityHours, neededHours };
}

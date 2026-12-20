// node scripts/deadline.test.mts
import assert from 'node:assert/strict';
import { deadlineInfo, endOfDay, toDateInput } from '../src/lib/deadline.ts';

const H = 3_600_000;
const now = 0;
// يومين، 6 ساعات باليوم = 12 ساعة متاحة
assert.equal(deadlineInfo(48 * H, 6 * H, 6, now).status, 'ok');
assert.equal(deadlineInfo(48 * H, 10 * H, 6, now).status, 'tight');
assert.equal(deadlineInfo(48 * H, 13 * H, 6, now).status, 'late');
assert.equal(deadlineInfo(-1, 0, 6, now).status, 'passed');
assert.equal(deadlineInfo(48 * H, 6 * H, 6, now).capacityHours, 12);
// التاريخ يرجع لنفس اليوم
assert.equal(toDateInput(endOfDay('2026-12-20')), '2026-12-20');
console.log('deadline ok');

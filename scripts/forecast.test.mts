// node scripts/forecast.test.mts
import assert from 'node:assert/strict';
import { bedtimeOf, forecast, paceRange } from '../src/lib/forecast.ts';
import { resolveSleep } from '../src/lib/sleep.ts';

const MIN = 60_000;
const base = { now: 0, focusMs: 25 * MIN, shortMs: 5 * MIN, longMs: 20 * MIN, every: 4, cycleCount: 0 };
const run = (sessions: number[], extra = {}) =>
  forecast({ ...base, tasks: sessions.map((n, i) => ({ id: `t${i}`, title: '', sessions: n })), ...extra });

// جلسة واحدة: لا راحة بعدها
assert.equal(run([1]).end, 25 * MIN);
// 5 جلسات: 5×25 + 3×5 + راحة طويلة 20
assert.equal(run([5]).end, (125 + 15 + 20) * MIN);
// الراحة الطويلة تتبع جلسات اليوم: بعد 3 مكتملة، الأولى من هنا هي الرابعة
assert.deepEqual(run([2], { cycleCount: 3 }).segments.map((s) => s.type), ['focus', 'long', 'focus']);
// مهمتان: الثانية تنتهي بنهاية الكل، والأولى قبل الراحة
const two = run([2, 1]);
assert.equal(two.taskEnds.t0, 55 * MIN);
assert.equal(two.taskEnds.t1, two.end);
assert.equal(two.end, 85 * MIN);
// وسط جلسة: الباقي فقط يُحتسب، وباقي الراحة يسبق الشغل
assert.equal(run([1], { currentFocusMs: 10 * MIN }).end, 10 * MIN);
assert.equal(run([1], { leadMs: 3 * MIN }).end, 28 * MIN);
// بدون مهام: لا شيء
assert.deepEqual(run([]).segments, []);
assert.equal(two.focusMs + two.breakMs, two.end);

// بدون استراحات: تركيز صافي
assert.equal(run([5], { noBreaks: true }).end, 125 * MIN);

// يوم واقعي: راحة ساعة ولعب ساعتين ينحسبون مرة، وبدون نوم إذا خلص قبل الموعد
const H = 60 * MIN;
const pauses = [{ type: 'rest', ms: H }, { type: 'play', ms: 2 * H }];
const day = run([6], { day: { sleepMs: 8 * H, wokeAt: 0, pauses } });
assert.deepEqual(day.segments.filter((s) => !['focus', 'short', 'long'].includes(s.type)).map((s) => s.type), ['rest', 'play']);
assert.equal(day.workMs, day.focusMs + day.breakMs);

// شغل هواي: ينام بموعده (16 ساعة بعد الكعدة) وكل يوم بيه نفس الوقفات
const long = run([60], { day: { sleepMs: 8 * H, wokeAt: 0, pauses } });
const sleeps = long.segments.filter((s) => s.type === 'sleep');
assert.ok(sleeps.length >= 1);
assert.ok(sleeps[0].start <= 16 * H);
assert.equal(sleeps[0].end - sleeps[0].start, 8 * H);
assert.equal(long.segments.filter((s) => s.type === 'focus').length, 60);
assert.ok(long.segments.filter((s) => s.type === 'play').length >= sleeps.length);
// المقاطع متصلة بلا فراغ ولا تداخل
long.segments.forEach((s, i) => i && assert.equal(s.start, long.segments[i - 1].end));

// كاعد من 20 ساعة (فات موعد النوم): جلسة وحدة ثم نوم، والحساب ما يعلّق
const late = run([3], { day: { sleepMs: 8 * H, wokeAt: -20 * H, pauses: [] } });
assert.deepEqual(late.segments.map((s) => s.type), ['focus', 'sleep', 'focus', 'short', 'focus']);
// وقفات أطول من اليوم نفسه: ينتهي الحساب بكل الجلسات
assert.equal(run([4], { day: { sleepMs: 10 * H, wokeAt: 0, pauses: [{ type: 'play', ms: 20 * H }] } }).segments.filter((s) => s.type === 'focus').length, 4);
assert.equal(bedtimeOf(0, 7 * H), 17 * H);

// السرعة: تحتاج 5 مهام على الأقل
assert.equal(paceRange([{ estimated: 1, actual: 2 }]), null);
const pace = paceRange([1, 1, 2, 2, 3].map((actual) => ({ estimated: 1, actual })))!;
assert.deepEqual([pace.low, pace.high], [1, 2]);

// النوم عبر نص الليل وبالنهار
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
assert.deepEqual(resolveSleep('23:30', '07:15', at(20, 9)), { sleptAt: at(19, 23, 30), wokeAt: at(20, 7, 15) });
assert.deepEqual(resolveSleep('10:00', '18:00', at(20, 2)), { sleptAt: at(19, 10), wokeAt: at(19, 18) });
assert.deepEqual(resolveSleep('01:00', '06:00', at(20, 6)), { sleptAt: at(20, 1), wokeAt: at(20, 6) });

console.log('forecast ok');

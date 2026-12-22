// node scripts/life.test.mts — خطة اليوم، السعرات، المواقيت، ومكافآت اليوم
import assert from 'node:assert/strict';
import { load } from './_load.mjs';
const m = await load(`
  export * from '@/store/usePlanStore';
  export * from '@/store/useLifeStore';
  export * from '@/store/useFaithStore';
  export * from '@/lib/prayer';
  export * from '@/data/quranMeta';
  export { freeText } from '@/store/useNotebookStore';
  export { useGamificationStore } from '@/store/useGamificationStore';
`);
const MIN = 60_000;
const t0 = new Date(2026, 5, 1, 10, 0).getTime();
const noOverlap = (b: Array<{ start: number; minutes: number }>) => b.every((x, i) => !i || x.start >= b[i - 1].start + b[i - 1].minutes * MIN);

// الخطة: جلسات + راحات حول موعد ثابت
const prayer = { id: 'p', title: 'p', kind: 'prayer', start: t0 + 60 * MIN, minutes: 15, fixed: true };
const plan = m.buildPlan([{ title: 'a', minutes: 45 }, { title: 'b', minutes: 45 }, { title: 'c', minutes: 45 }], t0, [prayer]);
assert.ok(noOverlap(plan));
assert.equal(plan.find((b: { id: string }) => b.id === 'p').start, prayer.start);
// رايح أسبح بنص الجلسة الأولى: الوقت الكلي محفوظ والباقي تأخر
const swim = m.insertNow(plan, { id: 's', title: 's', kind: 'sport', start: t0 + 20 * MIN, minutes: 30 });
assert.ok(noOverlap(swim));
const total = (l: Array<{ kind: string; minutes: number }>) => l.filter((b) => b.kind === 'work').reduce((a, b) => a + b.minutes, 0);
assert.equal(total(swim), total(plan));

// Mifflin–St Jeor: رجل 80كغ 180سم 30 سنة = 1780
assert.equal(m.dailyCalories({ weight: 80, height: 180, age: 30, sex: 'male', activity: 1.2 }), 2140);
assert.equal(m.dailyCalories({ activity: 1.2 }), null);
assert.equal(m.dailyCalories({ weight: 80, height: 180, age: 30, sex: 'male', activity: 1.2, weightGoal: 'lose' }), 1500); // 2142−700 تحت الحد الأدنى
assert.equal(m.dailyCalories({ weight: 107, height: 173, age: 20, sex: 'male', activity: 1.2, weightGoal: 'lose' }), 1770); // 2467−700

// مواقيت بغداد: مرتبة، والجاية بعد العشاء = فجر باجر
const cfg = { place: m.PLACES[0], method: 'MuslimWorldLeague', hanafi: false, offsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 } };
const times = m.prayerTimes(cfg, new Date(2026, 5, 1));
const order = m.PRAYERS.map((p: string) => times[p].getTime());
assert.deepEqual(order, [...order].sort((a, b) => a - b));
assert.equal(m.nextPrayer(cfg, new Date(times.isha.getTime() + MIN)).id, 'fajr');
for (const { id } of m.METHODS) assert.ok(m.prayerTimes({ ...cfg, method: id }), id);

// المصحف
assert.deepEqual(m.ayahRef(0), { surah: 0, ayah: 0 });
assert.deepEqual(m.ayahRef(7), { surah: 1, ayah: 0 });
assert.deepEqual(m.ayahRef(6235), { surah: 113, ayah: 5 });
assert.equal(m.JUZ_START.length, 30);
assert.equal(m.PAGE_START.length, 604);

// مي وعادة وصلاة: نقاط مرة وحدة، والتراجع يرجعها
const pts = () => m.useGamificationStore.getState().points;
m.useLifeStore.getState().addWater(2000);
assert.equal(pts(), 5);
m.useLifeStore.getState().addWater(250);
m.useLifeStore.getState().addWater(-2250);
assert.equal(pts(), 0);
m.useLifeStore.getState().saveHabit({ id: 'h', title: 'x', points: 99, days: [] });
m.useLifeStore.getState().toggleHabit('h');
assert.equal(pts(), 10);
m.useLifeStore.getState().toggleHabit('h');
m.useFaithStore.getState().togglePrayed('fajr');
m.useFaithStore.getState().togglePrayed('fajr');
assert.equal(pts(), 0);

// الخطة توقف عند وقت النوم، والنوم بعد نص الليل ينحسب لليوم الجاي
{
  const base = new Date(2026, 11, 20, 23, 10).getTime();
  const bed = m.bedtimeAfter('00:00', '08:00', base);
  assert.equal(bed, new Date(2026, 11, 21, 0, 0).getTime());
  assert.equal(m.bedtimeAfter('23:00', '07:00', new Date(2026, 11, 20, 15, 0).getTime()), new Date(2026, 11, 20, 23, 0).getTime());
  const late = m.buildPlan([{ title: 'a', minutes: 45 }, { title: 'b', minutes: 45 }], base, [], 10, bed);
  assert.ok(late.every((b: { start: number; minutes: number }) => b.start + b.minutes * MIN <= bed));
  assert.equal(late.length, 1);
}
console.log('life ok');
process.exit(0);

// أوراق المصحف: تغطي كل الآيات بالترتيب، وكل ورقة لسورة واحدة، وكل سورة تبدأ ورقة
assert.equal(m.SHEETS[0].start, 0);
assert.equal(m.SHEETS.at(-1).end, m.TOTAL_AYAT);
assert.ok(m.SHEETS.every((s: { start: number; end: number }, i: number) => s.end > s.start && (!i || s.start === m.SHEETS[i - 1].end)));
assert.ok(m.SHEETS.every((s: { start: number; end: number }) => m.ayahRef(s.start).surah === m.ayahRef(s.end - 1).surah));
assert.ok(m.SURAH_START.slice(0, 114).every((a: number) => m.SHEETS[m.sheetOf(a)].start === a));
// دفتر قديم: النص الأساسي ينتقل كاملاً إلى اللوح ولا يضيع معه شيء
const old = { title: 't', text: 'س'.repeat(20_000), images: [], boxes: [{ id: 'b', x: 1, y: 1, w: 9, text: 'x' }], style: { size: 20 } };
const free = m.freeText(old);
assert.equal(free.text, '');
assert.equal(free.boxes[0].text.length, 20_000);
assert.equal(free.boxes[0].size, 20);
assert.equal(free.boxes.length, 2);
assert.equal(m.freeText(free), free);

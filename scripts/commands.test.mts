import assert from 'node:assert/strict';
import { load } from './_load.mjs';

const { parseCommand, parseDate, toPlainArabic } = await load("export * from '@/lib/localCommands'");
const now = new Date(2026, 11, 20, 18, 0).getTime(); // أحد

const same = (text: string, want: unknown) => assert.deepEqual(parseCommand(text, now), want, text);
same('ضيف مهمة تصدير نسخة الانستا جلسة وحدة', { kind: 'add', tasks: [{ title: 'تصدير نسخة الانستا', sessions: 1 }] });
same('ضيف ترتيب اللقطات جلستين وبعدها كابشن 3 جلسات', { kind: 'add', tasks: [{ title: 'ترتيب اللقطات', sessions: 2 }, { title: 'كابشن', sessions: 3 }] });
same('add color grading 2 sessions', { kind: 'add', tasks: [{ title: 'color grading', sessions: 2 }] });
same('سوي مشروع اسمه إعلان العطر', { kind: 'project', name: 'إعلان العطر' });
same('ابدأ جلسة تركيز', { kind: 'start', five: false });
same('ابدأ خمس دقايق بس', { kind: 'start', five: true });
same('الديدلاين 2026-12-25', { kind: 'deadline', date: '2026-12-25' });
same('الديدلاين باجر', { kind: 'deadline', date: '2026-12-21' });
same('لازم أسلم الخميس', { kind: 'deadline', date: '2026-12-24' });
same('شكد باقيلي شغل؟', { kind: 'remaining' });
same('بشنو أبدي أول؟', { kind: 'first' });
same('ما عندي خلق اشتغل اليوم', { kind: 'feeling', feeling: 'tired' });
same('ما اكدر انام', { kind: 'feeling', feeling: 'sleep' });
same('أحس نفسي فاشل', { kind: 'feeling', feeling: 'worried' });
same('أريد أموت', { kind: 'urgent' });
// كلام عادي ما يصير أمر
same('شنو الفرق بين J cut و L cut؟', null);
same('انطيني فكرة لريل عن قهوة', null);
same('شكراً حبيبي', null);
assert.equal(parseDate('5/1', now), '2027-01-05');
assert.equal(parseDate('31/2', now), null);
assert.equal(toPlainArabic('شلون الشلوني'), 'كيف الشلوني');
console.log('commands ok');

// ادعاء فعل بدون أداة ينكشف، والكلام العادي لا
{
  const { claimsAction } = await load(`export { claimsAction } from '@/lib/aiClient';`);
  assert.ok(claimsAction('تم حفظ معلوماتك: وزنك 82'));
  assert.ok(claimsAction('سجلت 500 مل مي'));
  assert.ok(claimsAction('I saved your profile.'));
  assert.ok(!claimsAction('الـ jump cut يقص نفس اللقطة'));
  assert.ok(!claimsAction('مشروعك النشط تحدي الطبخ وباقي 5 مهام'));
  console.log('claims ok');
}

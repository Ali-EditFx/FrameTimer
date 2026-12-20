// node scripts/crash.test.mts — بلاغ العطل ما بيه أي شي شخصي
import assert from 'node:assert/strict';
import { load } from './_load.mjs';
const { cleanCrash, isNewer } = await load("export * from '#/crashText';");
const env = { version: '1.0.0', system: 'Windows_NT 10', home: 'C:\\Users\\Sami', user: 'Sami' };
const e = new Error('Cannot read "عرس محمد.prproj" at C:\\Users\\Sami\\Videos\\client x\\wedding final.prproj sami@mail.com مشروع سري');
e.stack = 'Error: secret\n    at open (file:///C:/Users/Sami/AppData/Local/Programs/FrameTimer/resources/app.asar/dist/index-abc.js:12:34)\n    at D:\\Work\\Sami\\x.ts:1:2';
const out = JSON.stringify(cleanCrash('renderer', e, env));
for (const bad of ['Sami', 'sami', 'عرس', 'wedding', 'client', 'mail.com', 'سري', 'Videos', 'secret', 'Work']) assert.ok(!out.includes(bad), bad + ' ← ' + out);
assert.ok(out.includes('index-abc.js:12:34'));
assert.ok(isNewer('1.2.0', '1.1.9') && isNewer('2.0', '1.9.9') && !isNewer('1.0.0', '1.0.0') && !isNewer('0.9', '1.0') && !isNewer('abc', '1.0'));
console.log('crash ok');
process.exit(0);

// node scripts/guard.test.mts
import assert from 'node:assert/strict';
import { load } from './_load.mjs';

const { evaluateWindow, DEFAULT_ALLOWED_APPS, DEFAULT_BLOCKED_APPS, DEFAULT_BLOCKED_KEYWORDS } = await load(`export * from '#/focusGuard';`);

const config = (strict: boolean, extra: string[] = []) => ({
  strict,
  allowedApps: [...DEFAULT_ALLOWED_APPS, ...extra],
  blockedApps: DEFAULT_BLOCKED_APPS,
  blockedBrowserKeywords: DEFAULT_BLOCKED_KEYWORDS,
});
const at = (processName: string, strict = true, o: { title?: string; exePath?: string; isSelf?: boolean; pass?: boolean; extra?: string[] } = {}) =>
  evaluateWindow({ processName, title: o.title ?? '', exePath: o.exePath, isSelf: o.isSelf }, config(strict, o.extra), !!o.pass).action;

// القفل العام: المسموح
for (const exe of ['Adobe Premiere Pro.exe', 'AfterFX.exe', 'explorer.exe', 'claude.exe', 'Taskmgr.exe', 'LockApp.exe', 'consent.exe']) assert.equal(at(exe), 'allow', exe);
assert.equal(at('Photoshop.exe', true, { exePath: 'C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\Photoshop.exe' }), 'allow');
assert.equal(at('Adobe Media Encoder.exe', true, { exePath: 'C:\\Program Files\\Adobe\\Adobe Media Encoder 2026\\Adobe Media Encoder.exe' }), 'allow');
assert.equal(at('electron.exe', true, { isSelf: true }), 'allow');

// القفل العام: الممنوع
for (const exe of ['notepad.exe', 'chrome.exe', 'WhatsApp.exe', 'steam.exe', 'ApplicationFrameHost.exe']) assert.equal(at(exe), 'block', exe);
assert.equal(at('game.exe', true, { exePath: 'D:\\steamapps\\common\\Adobe\\game.exe' }), 'block');

// الاستثناء اللي يضيفه المستخدم، وتصريح البحث يفتح المتصفح بس
assert.equal(at('notepad.exe', true, { extra: ['notepad.exe'] }), 'allow');
assert.equal(at('chrome.exe', true, { pass: true }), 'allow');
assert.equal(at('notepad.exe', true, { pass: true }), 'block');

// القفل العادي مثل قبل
assert.equal(at('notepad.exe', false), 'allow');
assert.equal(at('chrome.exe', false, { title: 'Lofi - YouTube - Google Chrome' }), 'block');
assert.equal(at('chrome.exe', false, { title: 'ease in - Google Search' }), 'allow');
assert.equal(at('steam.exe', false), 'block');

console.log('guard ok');
process.exit(0);

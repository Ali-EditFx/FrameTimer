// يطبع النصوص العربية اللي ما عندها ترجمة إنكليزية في src/lib/en.ts.
// الاستعمال: node scripts/check-i18n.mjs [--json]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src', 'electron'];
const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(f) && !p.endsWith('en.ts')) files.push(p);
  }
};
ROOTS.forEach(walk);

// tr('...') / k('...') بعلامات ' أو "
const re = /\b(?:tr|k)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
const keys = new Set();
for (const f of files) {
  for (const m of readFileSync(f, 'utf8').matchAll(re)) {
    const key = m[2].replace(/\\(['"\\])/g, '$1');
    if (/[\u0600-\u06FF]/.test(key)) keys.add(key);
  }
}

const enSrc = readFileSync('src/lib/en.ts', 'utf8');
const have = new Set();
for (const m of enSrc.matchAll(/^\s*(['"])((?:\\.|(?!\1).)*)\1\s*:/gm)) have.add(m[2].replace(/\\(['"\\])/g, '$1'));

const missing = [...keys].filter((k) => !have.has(k));
if (process.argv.includes('--json')) console.log(JSON.stringify(missing, null, 1));
else {
  missing.forEach((k) => console.log(k));
  console.log(`\n${keys.size} keys, ${missing.length} missing`);
}
process.exitCode = missing.length ? 1 : 0;

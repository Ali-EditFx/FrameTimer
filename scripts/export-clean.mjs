// ينسخ نسخة مفتوحة المصدر نظيفة: بدون بياناتك، صورك، موديلات، نسخ احتياطية، أو تلميحاتك الخاصة.
// الاستعمال: node scripts/export-clean.mjs [المجلد]   (الافتراضي: ../FrameTimer-OpenSource)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve('.');
const out = resolve(process.argv[2] ?? join(root, '..', 'FrameTimer-OpenSource'));
if (out.startsWith(root + sep)) throw new Error('المجلد لازم يكون برة المشروع');

const TAKE = ['src', 'electron', 'scripts', 'public', 'companion_hub', 'build', 'docs', 'tools', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'tsconfig.node.json', 'vite.config.mts', '.gitignore', 'LICENSE', 'README.md', 'PRIVACY.md', 'FrameTimer.cmd'];
// مسارات نسبية (بـ /) ما تنسخ أبداً
const SKIP = [/^docs\/plan-/, /^build\/pack(\/|$)/, /^public\/games\/./, /^public\/fonts\/nb-private(\/|$)/, /^src\/data\/fonts\/private\.json$/,/^companion_hub\/(\.venv|uploads|models|__pycache__|build|dist)(\/|$)/, /^companion_hub\/\.(phone_token|desktop_key)$/, /(^|\/)node_modules(\/|$)/, /(^|\/)\.wrangler(\/|$)/, /\.log$/, /\.spec$/];
// ما ينطبع بأي ملف نصي بالنسخة النظيفة
const FORBIDDEN = [/فالكون/, /falcon/i, /\bgta ?(vi|6)\b/i, /Ali\.Editor/, /(?<!alifarismuhi72)@gmail\.com/i, /larp-launcher/i, /Rw9|Kiileerrz|dralii|Rocket League/i];
const TEXT = /\.(ts|tsx|mts|mjs|js|json|html|css|md|py|txt|ps1|cmd|toml|nsh|svg)$/i;

if (existsSync(out)) {
  // يمسح بس إذا هو نسخة سابقة من هالسكربت
  if (!existsSync(join(out, '.frametimer-clean'))) throw new Error(`${out} موجود ومو نسخة نظيفة سابقة. اختار مجلد ثاني.`);
  // .git و node_modules يبقون حتى ما نعيد التنصيب كل مرة
  for (const f of readdirSync(out)) if (f !== '.git' && f !== 'node_modules') rmSync(join(out, f), { recursive: true, force: true });
}
mkdirSync(out, { recursive: true });

const rel = (p) => relative(root, p).split(sep).join('/');
for (const name of TAKE) {
  const from = join(root, name);
  if (!existsSync(from)) continue;
  cpSync(from, join(out, name), { recursive: true, filter: (src) => !SKIP.some((re) => re.test(rel(src))) });
}
mkdirSync(join(out, 'public', 'games'), { recursive: true });
writeFileSync(join(out, 'public', 'games', '.gitkeep'), '');
// تنبيه الحقوق للمساعدات الذكية (لا يوضع بنسختك حتى لا يُقرأ كتعليمات لك)
for (const f of ['AGENTS.md', 'CLAUDE.md']) writeFileSync(join(out, f), readFileSync('docs/AI-NOTICE.md', 'utf8'));
writeFileSync(join(out, '.frametimer-clean'), 'made by scripts/export-clean.mjs\n');

// معرّف قاعدة بياناتك لا يُنشر: كل من يبني نسخته ينشئ قاعدته
const wt = join(out, 'tools', 'leaderboard-worker', 'wrangler.toml');
if (existsSync(wt)) writeFileSync(wt, readFileSync(wt, 'utf8').replace(/database_id = "[^"]*"/, 'database_id = "YOUR-D1-DATABASE-ID"'));

// package.json: بدون ملفاتك الخاصة، وباسم صاحب الحقوق
const pkgFile = join(out, 'package.json');
const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
pkg.author = 'Ali Faris';
pkg.license = 'SEE LICENSE IN LICENSE';
delete pkg.private;
pkg.build.extraResources = pkg.build.extraResources.filter((r) => !String(r.from).includes('personal'));
writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');

// .gitignore: مجلدات ما تنرفع
const gi = join(out, '.gitignore');
writeFileSync(gi, readFileSync(gi, 'utf8').trimEnd() + '\nbuild/pack\ncompanion_hub/.venv\ncompanion_hub/models\npublic/games/*\n!public/games/.gitkeep\n');

// فحص أخير
const bad = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (f === '.git' || f === 'node_modules' || f === 'export-clean.mjs') continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (TEXT.test(f) && statSync(p).size < 5_000_000) {
      const s = readFileSync(p, 'utf8');
      for (const re of FORBIDDEN) if (re.test(s)) bad.push(`${relative(out, p)}: ${re}`);
    }
  }
};
walk(out);
if (bad.length) {
  console.error('لكيت أشياء شخصية بالنسخة النظيفة:\n' + bad.join('\n'));
  process.exitCode = 1;
} else console.log(`النسخة النظيفة جاهزة: ${out}`);

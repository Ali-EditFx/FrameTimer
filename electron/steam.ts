/**
 * ألعاب ستيم المثبتة على الجهاز: من ملفات ستيم نفسها بدون إنترنت.
 * الأغلفة من ذاكرة ستيم المحلية (appcache/librarycache).
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Game } from '../src/types/app';

/** أدوات وليست ألعاباً: مكتبات ستيم المشتركة، Wallpaper Engine، Lossless Scaling */
const NOT_GAMES = new Set(['228980', '431960', '993090']);
const COVER_NAMES = ['library_600x900.jpg', 'library_600x900_2x.jpg', 'library_capsule.jpg', 'library_capsule_2x.jpg'];
const WIDE_NAMES = ['library_hero.jpg', 'library_header.jpg', 'header.jpg'];

/** قيم مفتاح معيّن من ملف VDF: "path"  "E:\\SteamLibrary" */
export function vdfValues(text: string, key: string): string[] {
  const re = new RegExp(`"${key}"\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'gi');
  return [...text.matchAll(re)].map((m) => m[1].replace(/\\(.)/g, '$1'));
}

function regValue(key: string, name: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('reg', ['query', key, '/v', name], { windowsHide: true }, (err, out) => {
      const m = err ? null : new RegExp(`${name}\\s+REG_SZ\\s+(.+)`, 'i').exec(out);
      resolve(m ? path.normalize(m[1].trim()) : null);
    });
  });
}
const exists = (p: string) => fs.access(p).then(() => true, () => false);
/** أقراص الجهاز الموجودة (C: … Z:) */
async function drives(): Promise<string[]> {
  const all = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((d) => `${d}:\\`);
  return (await Promise.all(all.map(async (d) => ((await exists(d)) ? d : null)))).filter((d): d is string => !!d);
}
/** مكتبات ستيم: من الريجستري، ومن ملف ستيم، ومن الأماكن المعتادة على كل الأقراص */
async function steamLibraries(): Promise<{ root: string | null; libs: string[] }> {
  const root = (await regValue('HKCU\\Software\\Valve\\Steam', 'SteamPath')) ?? (await regValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'));
  const libs: string[] = root ? [root] : [];
  if (root) libs.push(...vdfValues(await fs.readFile(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8').catch(() => ''), 'path'));
  for (const d of await drives()) {
    for (const sub of ['SteamLibrary', 'Steam', 'Program Files (x86)\\Steam', 'Program Files\\Steam', 'Games\\Steam', 'Games\\SteamLibrary']) {
      const p = path.join(d, sub);
      if (await exists(path.join(p, 'steamapps'))) libs.push(p);
    }
  }
  return { root, libs };
}

/** أول صورة موجودة من القائمة، في المجلد أو داخل مجلد فرعي واحد (ستيم يضعها أحياناً داخل مجلد hash) */
async function findImage(dir: string, names: string[]): Promise<string | undefined> {
  const entries = await fs.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  for (const name of names) {
    const hit = entries.find((e) => e.isFile() && e.name === name);
    if (hit) return path.join(hit.parentPath, hit.name);
  }
  return undefined;
}

export async function scanSteamGames(): Promise<Game[]> {
  const { root, libs } = await steamLibraries();
  const games = new Map<string, Game>();

  for (const lib of new Set(libs.map((p) => path.normalize(p).toLowerCase()))) {
    const apps = path.join(lib, 'steamapps');
    const files = await fs.readdir(apps).catch(() => [] as string[]);
    for (const file of files.filter((f) => /^appmanifest_\d+\.acf$/i.test(f))) {
      const text = await fs.readFile(path.join(apps, file), 'utf8').catch(() => '');
      const appid = vdfValues(text, 'appid')[0];
      const name = vdfValues(text, 'name')[0];
      if (!appid || !name || NOT_GAMES.has(appid) || games.has(appid)) continue;
      const cache = path.join(root ?? lib, 'appcache', 'librarycache', appid);
      games.set(appid, {
        id: `steam_${appid}`,
        name,
        launch: `steam://rungameid/${appid}`,
        steamAppId: appid,
        cover: await findImage(cache, COVER_NAMES),
        wide: await findImage(cache, WIDE_NAMES),
      });
    }
  }
  return [...games.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** ملفات تشغيل ليست اللعبة نفسها */
const NOT_GAME_EXE = /^(unins|setup|install|crash|unitycrash|vc_?redist|dxsetup|dotnet|ue4prereq|uninstall|redist|launcherpatcher|easyanticheat|be(service|launcher)|cefprocess|notification|update|patch|config|settings|7z|winrar|quicksfv)/i;

/**
 * ألعاب من مجلد يختاره المستخدم (ألعاب خارج ستيم): كل مجلد فرعي لعبة، وملف تشغيلها أكبر exe فيه
 * (حتى عمق 3). shortcut: التخمين بالحجم قد يخطئ نادراً؛ المستخدم يصححه من «تعديل اللعبة».
 */
export async function scanGameFolder(folder: string): Promise<Game[]> {
  const subs = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
  const out: Game[] = [];
  for (const d of subs.filter((x) => x.isDirectory()).slice(0, 300)) {
    const dir = path.join(folder, d.name);
    const files = await fs.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
    let best: { p: string; size: number } | null = null;
    for (const f of files) {
      if (!f.isFile() || !/\.exe$/i.test(f.name) || NOT_GAME_EXE.test(f.name)) continue;
      const full = path.join(f.parentPath, f.name);
      if (path.relative(dir, full).split(path.sep).length > 4) continue;
      const size = (await fs.stat(full).catch(() => null))?.size ?? 0;
      if (!best || size > best.size) best = { p: full, size };
    }
    if (best) out.push({ id: `dir_${Buffer.from(best.p.toLowerCase()).toString('base64url').slice(-24)}`, name: d.name, launch: best.p });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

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

function steamPath(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { windowsHide: true }, (err, out) => {
      const m = err ? null : /SteamPath\s+REG_SZ\s+(.+)/i.exec(out);
      resolve(m ? path.normalize(m[1].trim()) : null);
    });
  });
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
  const root = await steamPath();
  if (!root) return [];
  const libs = vdfValues(await fs.readFile(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8').catch(() => ''), 'path');
  const games = new Map<string, Game>();

  for (const lib of new Set([root, ...libs].map((p) => path.normalize(p).toLowerCase()))) {
    const apps = path.join(lib, 'steamapps');
    const files = await fs.readdir(apps).catch(() => [] as string[]);
    for (const file of files.filter((f) => /^appmanifest_\d+\.acf$/i.test(f))) {
      const text = await fs.readFile(path.join(apps, file), 'utf8').catch(() => '');
      const appid = vdfValues(text, 'appid')[0];
      const name = vdfValues(text, 'name')[0];
      if (!appid || !name || NOT_GAMES.has(appid) || games.has(appid)) continue;
      const cache = path.join(root, 'appcache', 'librarycache', appid);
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

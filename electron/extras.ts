/**
 * تلاوة القرآن (تنزيل)، نسخة احتياطية تلقائية، بلاغات الأعطال، وفحص التحديثات.
 * اللي يطلع من الحاسبة: طلبات تنزيل، وفحص رقم الإصدار، وبلاغ عطل منظّف (إذا المستخدم سامح).
 */
import { app, dialog, shell, type BrowserWindow } from 'electron';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { IPC } from '../src/types/ipc';
import type { IpcResult, QuranDownload, UpdateInfo } from '../src/types/app';
import { CRASH_ENDPOINT, REPO } from '../src/data/project';
import { RECITERS } from '../src/data/quranMeta';
import { downloadFile } from './download';
import { cleanCrash, isNewer } from './crashText';
import { tr } from './lang';

type Handle = <A extends unknown[], T>(channel: string, fn: (...args: A) => Promise<T> | T) => void;

const dataDir = (...p: string[]) => path.join(app.getPath('userData'), ...p);
const KEEP_CRASHES = 20;

/* ---------------- الأعطال ---------------- */

let reportCrashes = true;
let lastCrash = '';

/** يكتب البلاغ محلياً دائماً، ويرسله بس إذا مسموح وأكو عنوان */
export async function saveCrash(where: string, error: unknown): Promise<void> {
  const body = cleanCrash(where, error, { version: app.getVersion(), system: `${os.type()} ${os.release()}`, home: os.homedir(), user: os.userInfo().username });
  const key = body.message + body.stack.slice(0, 200);
  if (key === lastCrash) return;
  lastCrash = key;
  try {
    await fsp.mkdir(dataDir('crashes'), { recursive: true });
    await fsp.writeFile(dataDir('crashes', `${Date.now()}.json`), JSON.stringify(body, null, 2), 'utf8');
    const files = (await fsp.readdir(dataDir('crashes'))).filter((f) => f.endsWith('.json')).sort();
    for (const f of files.slice(0, -KEEP_CRASHES)) await fsp.rm(dataDir('crashes', f), { force: true });
    if (reportCrashes && CRASH_ENDPOINT) await fetch(CRASH_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  } catch {
    /* بلاغ العطل ما يسوي عطل ثاني */
  }
}

/* ---------------- القرآن ---------------- */

const quranJobs = new Map<string, { abort: AbortController; progress: QuranDownload }>();
const surahFile = (reciter: string, n: number) => dataDir('quran', reciter, `${String(n).padStart(3, '0')}.mp3`);
function checkSurah(reciter: unknown, n: unknown): { reciter: string; n: number; url: string } {
  const r = RECITERS.find((x) => x.id === reciter);
  const num = Number(n);
  if (!r || !Number.isInteger(num) || num < 1 || num > 114) throw new Error('bad_surah');
  return { reciter: r.id, n: num, url: `${r.url}${String(num).padStart(3, '0')}.mp3` };
}

async function downloadSurah(rec: unknown, num: unknown): Promise<IpcResult<string>> {
  const { reciter, n, url } = checkSurah(rec, num);
  const key = `${reciter}:${n}`;
  if (quranJobs.has(key)) return { ok: true };
  const job = { abort: new AbortController(), progress: { reciter, surah: n, done: 0, total: 0 } };
  quranJobs.set(key, job);
  try {
    await downloadFile(url, surahFile(reciter, n), { signal: job.abort.signal, onProgress: (p) => Object.assign(job.progress, p) });
    return { ok: true, data: surahFile(reciter, n) };
  } catch (e) {
    return { ok: false, error: job.abort.signal.aborted ? tr('توقف التنزيل — يكمل من مكانه بالمرة الجاية') : tr('ما نزلت السورة: {0}', e instanceof Error ? e.message : String(e)) };
  } finally {
    quranJobs.delete(key);
  }
}

/* ---------------- التحديث ---------------- */

async function checkUpdate(): Promise<UpdateInfo | null> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(REPO)) return null;
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null;
  const r = (await res.json()) as { tag_name?: string; body?: string };
  const version = String(r.tag_name ?? '').replace(/^v/, '');
  return isNewer(version, app.getVersion()) ? { version, notes: String(r.body ?? '').slice(0, 1500), url: `https://github.com/${REPO}/releases/latest` } : null;
}

export function registerExtrasIpc(handle: Handle, getMainWindow: () => BrowserWindow | null): void {
  handle(IPC.quranDownload, downloadSurah);
  handle(IPC.quranCancel, (reciter: unknown, n: unknown) => quranJobs.get(`${String(reciter)}:${Number(n)}`)?.abort.abort());
  handle(IPC.quranStatus, async (rec: unknown) => {
    const { reciter } = checkSurah(rec, 1);
    const files = await fsp.readdir(dataDir('quran', reciter)).catch(() => [] as string[]);
    return { dir: dataDir('quran', reciter), surahs: files.filter((f) => f.endsWith('.mp3')).map((f) => parseInt(f, 10)), jobs: [...quranJobs.values()].map((j) => j.progress) };
  });
  handle(IPC.quranRemove, async (rec: unknown, num: unknown) => {
    const { reciter, n } = checkSurah(rec, num);
    await fsp.rm(surahFile(reciter, n), { force: true });
    return { ok: true };
  });

  handle(IPC.soundPick, async (): Promise<string | null> => {
    const win = getMainWindow();
    if (!win) return null;
    const res = await dialog.showOpenDialog(win, { title: tr('اختر ملف صوت'), properties: ['openFile'], filters: [{ name: tr('صوت'), extensions: ['mp3', 'm4a', 'ogg', 'wav', 'opus'] }] });
    const file = res.filePaths[0];
    if (res.canceled || !file) return null;
    await fsp.mkdir(dataDir('sounds'), { recursive: true });
    const dest = dataDir('sounds', `adhan-${Date.now()}${path.extname(file).toLowerCase()}`);
    await fsp.copyFile(file, dest);
    return dest;
  });

  // سبع نسخ تدور على أيام الأسبوع
  handle(IPC.backupAuto, async (dir: unknown, state: unknown): Promise<IpcResult<string>> => {
    if (typeof dir !== 'string' || !path.isAbsolute(dir) || typeof state !== 'object' || !state) throw new Error('bad_backup');
    const file = path.join(dir, `FrameTimer-auto-${new Date().getDay()}.json`);
    await fsp.writeFile(`${file}.tmp`, JSON.stringify(state), 'utf8');
    await fsp.rename(`${file}.tmp`, file);
    return { ok: true, data: file };
  });

  handle(IPC.updateCheck, () => checkUpdate().catch(() => null));
  handle(IPC.appVersion, () => app.getVersion());
  handle(IPC.crashReport, (where: unknown, text: unknown) => saveCrash(String(where).slice(0, 40), String(text)));
  handle(IPC.crashAllow, (on: unknown) => void (reportCrashes = on === true));
  handle(IPC.crashOpen, async () => {
    await fsp.mkdir(dataDir('crashes'), { recursive: true });
    await shell.openPath(dataDir('crashes'));
  });
  handle(IPC.crashDraft, async () => {
    const files = (await fsp.readdir(dataDir('crashes')).catch(() => [] as string[])).sort();
    const last = files.at(-1);
    if (!last) return { ok: false, error: tr('ماكو أعطال مسجلة. زين!') };
    if (!REPO) return { ok: false, error: tr('ماكو عنوان للبلاغات بهالنسخة') };
    const body = `\`\`\`json\n${(await fsp.readFile(dataDir('crashes', last), 'utf8')).slice(0, 5000)}\n\`\`\``;
    await shell.openExternal(`https://github.com/${REPO}/issues/new?title=${encodeURIComponent('Crash report')}&body=${encodeURIComponent(body)}`);
    return { ok: true };
  });
}

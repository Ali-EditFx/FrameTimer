/**
 * الذكاء المحلي: يشغّل llama-server (llama.cpp) من مجلد ai/ بالخلفية على 127.0.0.1 فقط.
 * الموديل والملفات كلها على الحاسبة — ما يطلع شي للإنترنت.
 *   ai/bin/llama-server.exe
 *   ai/models/<model>.gguf  (+ mmproj-*.gguf للصور)
 * قراءة الملفات للمساعد مسموحة بس داخل المجلدات اللي يختارها المستخدم.
 */
import { app } from 'electron';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import type { AiStatus, IpcResult } from '../src/types/app';
import { AI_MODELS, visionId } from '../src/data/aiModels';

/** كل ما يمكن تنزيله: الموديلات وملفات الصور الاختيارية */
const FILES = AI_MODELS.flatMap((m) => [m, ...(m.vision ? [{ id: visionId(m.id), ...m.vision }] : [])]);
import { downloadFile } from './download';
import { findHubDir } from './companionLauncher';
import { tr } from './lang';

const BASE_PORT = 48790;
const READY_TIMEOUT_MS = 180_000;
/** يكفي سوالف ربع ساعة ويا صورة كاملة عن البرنامج */
const CONTEXT = 16384;
const GPU_SPARE_MB = 1024;
const IDLE_UNLOAD_S = 300;
const MIN_MODEL_BYTES = 2e9;
const MAX_TEXT_BYTES = 200_000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const IMAGE_MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

let proc: ChildProcess | null = null;
let port = 0;
let ready = false;
let starting: Promise<IpcResult<AiStatus>> | null = null;
let lastError: string | undefined;
let allowedFolders: string[] = [];

function findAiDir(): string | null {
  const hub = findHubDir();
  const candidates = [
    process.env.FT_AI_DIR,
    hub ? path.join(path.dirname(hub), 'ai') : undefined,
    path.join(app.getAppPath(), 'ai'),
    path.join(path.dirname(process.execPath), 'ai'),
    process.resourcesPath ? path.join(process.resourcesPath, 'ai') : undefined,
  ].filter((p): p is string => !!p);
  return candidates.find((d) => fs.existsSync(path.join(d, 'bin', 'llama-server.exe'))) ?? null;
}

let chosenModel: string | undefined;

const ownModels = () => path.join(app.getPath('userData'), 'ai', 'models');
let download: { id: string; done: number; total: number } | undefined;
let downloadAbort: AbortController | null = null;

/** موديلات اختارها المستخدم من أي مكان بالجهاز (ملف gguf) */
const customFile = () => path.join(app.getPath('userData'), 'ai', 'custom-models.json');
function customModels(): string[] {
  try {
    const list = JSON.parse(fs.readFileSync(customFile(), 'utf8')) as unknown;
    return Array.isArray(list) ? list.filter((f): f is string => typeof f === 'string' && f.toLowerCase().endsWith('.gguf') && fs.existsSync(f)) : [];
  } catch {
    return [];
  }
}
export function addCustomModel(file: string): void {
  const list = [...new Set([...customModels(), file])];
  fs.mkdirSync(path.dirname(customFile()), { recursive: true });
  fs.writeFileSync(customFile(), JSON.stringify(list), 'utf8');
}

const isExtra = (f: string) => /^(mmproj|mtp)-/i.test(path.basename(f));
/** «gemma-4-12B-it-uncensored-heretic.Q6_K» → «gemma-4-12b» حتى نلكي ملف الصور المناسب */
const family = (f: string) => path.basename(f).toLowerCase().match(/^(?:mmproj-)?([a-z]+-?[\d.]+-?\d+b)/)?.[1];

/** ملفات gguf بمجلد (لحد عمقين — مثل مجلدات LM Studio: ناشر/موديل/ملف) */
function ggufIn(dir: string, depth = 2): string[] {
  let out: string[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isFile() && e.name.toLowerCase().endsWith('.gguf')) out.push(p);
    else if (e.isDirectory() && depth > 0) out = out.concat(ggufIn(p, depth - 1));
  }
  return out;
}

/** أماكن الموديلات: اللي نزل من البرنامج، ai\\models، وموديلات LM Studio */
function modelRoots(): string[] {
  const dir = findAiDir();
  return [ownModels(), path.join(app.getPath('home'), '.lmstudio', 'models'), path.join(app.getPath('home'), '.cache', 'lm-studio', 'models'), dir && path.join(dir, 'models')].filter(
    (p): p is string => !!p,
  );
}

export function listModels(): Array<{ path: string; name: string; sizeGb: number }> {
  return [...new Set([...modelRoots().flatMap((r) => ggufIn(r)), ...customModels()])]
    .filter((f) => !isExtra(f))
    .map((f) => ({ path: f, name: path.basename(f, '.gguf'), sizeGb: Math.round((fs.statSync(f).size / 1e9) * 10) / 10 }));
}

export function setModel(p: unknown): void {
  chosenModel = typeof p === 'string' && p ? p : undefined;
}

/** أقوى موديل من قائمتنا، وإلا موديل المستخدم الكبير. الصغار جداً ما يفهمون فما نختارهم وحدنا */
function bestInstalled(models: string[]): string | undefined {
  const ours = [...AI_MODELS].reverse().map((m) => models.find((f) => path.basename(f) === m.file)).find(Boolean);
  return ours ?? models.find((f) => fs.statSync(f).size >= MIN_MODEL_BYTES);
}

function findModel(): { model?: string; mmproj?: string } {
  const all = [...new Set([...modelRoots().flatMap((r) => ggufIn(r)), ...customModels()])];
  const models = all.filter((f) => !isExtra(f));
  const model = chosenModel && models.includes(chosenModel) ? chosenModel : bestInstalled(models);
  if (!model) return {};
  // ملف الصور: من نفس عائلة الموديل، وإلا ملف بلا اسم عائلة بنفس المجلد (ملف عائلة ثانية يوقّف المحرك)
  const projs = all.filter((f) => /^mmproj-/i.test(path.basename(f)));
  const mmproj = projs.find((f) => family(f) && family(f) === family(model)) ?? projs.find((f) => !family(f) && path.dirname(f) === path.dirname(model));
  return { model, mmproj };
}

export function aiStatus(): AiStatus {
  const dir = findAiDir();
  const { model, mmproj } = dir ? findModel() : {};
  const files = modelRoots().flatMap((r) => ggufIn(r));
  return {
    installed: !!(dir && model),
    vision: !!mmproj,
    running: !!proc,
    ready,
    url: ready ? `http://127.0.0.1:${port}` : undefined,
    model: model ? path.basename(model, '.gguf') : undefined,
    have: FILES.filter((m) => files.some((f) => path.basename(f) === m.file)).map((m) => m.id),
    engine: !!dir,
    download,
    error: lastError,
  };
}

/** ينزل موديل من القائمة. ما يتفعّل إلا إذا طابق البصمة. */
export async function downloadModel(id: unknown): Promise<IpcResult> {
  const m = FILES.find((x) => x.id === id);
  if (!m) return { ok: false, error: 'bad_model' };
  if (download) return { ok: false, error: tr('أكو تنزيل شغّال — انتظره أو وقّفه') };
  const abort = (downloadAbort = new AbortController());
  download = { id: m.id, done: 0, total: m.size };
  try {
    await downloadFile(m.url, path.join(ownModels(), m.file), { size: m.size, sha256: m.sha256, signal: abort.signal, onProgress: (p) => (download = { id: m.id, ...p }) });
    // الموديل الشغّال لا يرى الملف الجديد؛ نوقفه ليبدأ به عند أول طلب
    if (AI_MODELS.some((x) => visionId(x.id) === m.id)) stopAi();
    return { ok: true, data: undefined };
  } catch (e) {
    if (abort.signal.aborted) return { ok: false, error: tr('توقف التنزيل — يكمل من مكانه بالمرة الجاية') };
    return { ok: false, error: tr('ما نزل الموديل: {0}', e instanceof Error ? e.message : String(e)) };
  } finally {
    download = undefined;
    downloadAbort = null;
  }
}

export async function removeModel(id: unknown): Promise<IpcResult> {
  const m = FILES.find((x) => x.id === id);
  if (!m) return { ok: false, error: 'bad_model' };
  stopAi();
  // نمسح بس اللي نزّله البرنامج — موديلات المستخدم ما نلمسها
  const files = [m.file, ...('vision' in m && m.vision ? [m.vision.file] : [])];
  for (const f of files.flatMap((x) => [x, `${x}.part`])) await fsp.rm(path.join(ownModels(), f), { force: true, maxRetries: 5, retryDelay: 300 });
  return { ok: true };
}

export const cancelDownload = (): void => downloadAbort?.abort();

const portFree = (p: number) =>
  new Promise<boolean>((resolve) => {
    const s = net.createServer().once('error', () => resolve(false));
    s.listen(p, '127.0.0.1', () => s.close(() => resolve(true)));
  });

/**
 * ما تستهلكه البرامج الأخرى من ذاكرة الكرت: المحرك لا يراه ويظن الكرت فارغاً، فيزاحم بريمير وتتجمّد الواجهة.
 * shortcut: كروت NVIDIA فقط؛ غيرها يُترك له الهامش الثابت حتى نجد مقياساً لها
 */
const gpuUsedMb = () =>
  new Promise<number>((resolve) => {
    execFile('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits', '-i', '0'], { timeout: 3000, windowsHide: true }, (e, out) => resolve(e ? 0 : parseInt(out, 10) || 0));
  });

async function waitReady(p: number): Promise<boolean> {
  const until = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < until && proc) {
    try {
      const res = await fetch(`http://127.0.0.1:${p}/health`, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return true;
    } catch {
      /* لسه يحمّل */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

export function startAi(): Promise<IpcResult<AiStatus>> {
  if (ready) return Promise.resolve({ ok: true, data: aiStatus() });
  if (starting) return starting;
  starting = (async (): Promise<IpcResult<AiStatus>> => {
    lastError = undefined;
    const dir = findAiDir();
    const { model, mmproj } = dir ? findModel() : {};
    if (!dir || !model) {
      lastError = tr('الذكاء المحلي مو منصّب — لازم مجلد ai بيه llama-server والموديل');
      return { ok: false, error: lastError, data: aiStatus() };
    }
    port = BASE_PORT;
    while (!(await portFree(port)) && port < BASE_PORT + 10) port++;
    // بلا ‎-ngl: المحرك يملأ ما يتسع له الكرت ويترك هامشاً للواجهة وبرامج المونتاج، ثم يفرّغه إذا طال السكون
    const args = ['-m', model, '--fit-target', String(GPU_SPARE_MB + (await gpuUsedMb())), '--sleep-idle-seconds', String(IDLE_UNLOAD_S), '-c', String(CONTEXT), '-np', '1', '--jinja', '--host', '127.0.0.1', '--port', String(port)];
    if (mmproj) args.push('--mmproj', mmproj);
    const logDir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const log = fs.createWriteStream(path.join(logDir, 'llama-server.log'), { flags: 'w' });
    proc = spawn(path.join(dir, 'bin', 'llama-server.exe'), args, { cwd: path.join(dir, 'bin'), windowsHide: true });
    proc.stdout?.pipe(log);
    proc.stderr?.pipe(log);
    proc.once('exit', (code) => {
      if (proc && code) lastError = tr('توقف الذكاء المحلي (رمز {0}) — راجع logs\\llama-server.log', code);
      proc = null;
      ready = false;
    });
    ready = await waitReady(port);
    if (!ready) {
      // توقف بطلب من المستخدم (proc فارغ بلا خطأ) ليس عطلاً
      if (proc) lastError ??= tr('الموديل ما جهز خلال 3 دقائق — راجع logs\\llama-server.log');
      stopAi();
      return { ok: false, error: lastError ?? tr('الموديل متوقف'), data: aiStatus() };
    }
    return { ok: true, data: aiStatus() };
  })().finally(() => {
    starting = null;
  });
  return starting;
}

/** يطلّع الموديل من كرت الشاشة (مثلاً وقت اللعب) */
export function stopAi(): void {
  const p = proc;
  proc = null;
  ready = false;
  p?.kill();
}

/* ---------------- الملفات: بس داخل المجلدات المسموحة ---------------- */

export function setAllowedFolders(list: unknown): void {
  allowedFolders = Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && path.isAbsolute(x)).map((x) => path.resolve(x)) : [];
}

function checkAllowed(p: unknown): string {
  if (typeof p !== 'string' || !path.isAbsolute(p)) throw new Error(tr('المسار لازم يكون كامل، مثل D:\\Projects'));
  const full = path.resolve(p);
  const inside = allowedFolders.some((dir) => {
    const rel = path.relative(dir.toLowerCase(), full.toLowerCase());
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  if (!inside) throw new Error(tr('هذا المجلد مو مسموح للمساعد — ضيفه من الإعدادات ← المساعد'));
  return full;
}

export async function listFolder(p: unknown): Promise<IpcResult<string[]>> {
  const dir = checkAllowed(p);
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  return { ok: true, data: entries.slice(0, 300).map((e) => (e.isDirectory() ? `${e.name}\\` : e.name)) };
}

/** نص أو صورة (data URL) */
export async function readFileForAi(p: unknown): Promise<IpcResult<{ kind: 'text' | 'image'; content: string }>> {
  const file = checkAllowed(p);
  const st = await fsp.stat(file);
  if (!st.isFile()) throw new Error(tr('المسار ليس ملفاً'));
  const mime = IMAGE_MIME[path.extname(file).toLowerCase()];
  if (mime) {
    if (st.size > MAX_IMAGE_BYTES) throw new Error(tr('الصورة أكبر من 15MB'));
    return { ok: true, data: { kind: 'image', content: `data:${mime};base64,${(await fsp.readFile(file)).toString('base64')}` } };
  }
  const buf = await fsp.readFile(file);
  if (buf.subarray(0, 4096).includes(0)) throw new Error(tr('هذا ملف مو نصي — أكدر أقرا نصوص وصور بس'));
  return { ok: true, data: { kind: 'text', content: buf.subarray(0, MAX_TEXT_BYTES).toString('utf8') } };
}

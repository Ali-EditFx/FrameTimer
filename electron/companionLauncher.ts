/**
 * تشغيل الخادم المحلي companion_hub من داخل فريم تايمر (بدون نافذة طرفية).
 *  - يبحث عن مجلد companion_hub وبيئة Python الخاصة به (.venv) ثم يشغّل server.py في الخلفية.
 *  - إذا كان الخادم يعمل مسبقاً (شغّلته يدوياً) لا يشغّل نسخة ثانية.
 *  - يغلق العملية التي شغّلها هو فقط عند الخروج من البرنامج.
 *  - إذا كان المنفذ مستخدماً من برنامج آخر يختار منفذاً بديلاً تلقائياً ويرجع العنوان الجديد للواجهة.
 *
 * مكان companion_hub (بالترتيب):
 *   FT_COMPANION_DIR ← userData/companion_hub_path.txt (يكتبه سكريبت التشغيل)
 *   ← مجلد المشروع (أثناء التطوير) ← بجانب FrameTimer.exe ← resources
 */
import { app } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { CompanionLaunchStatus, IpcResult, OutboxFile } from '../src/types/app';
import { tr } from './lang';

const LOG_LINES = 40;
const START_TIMEOUT_MS = 25_000;
/** المنفذ الافتراضي ثم البدائل (قاعدة الجدار الناري في سكريبت التشغيل تغطي نفس المدى) */
export const DEFAULT_COMPANION_PORT = 48765;
const FALLBACK_PORTS = Array.from({ length: 10 }, (_, i) => DEFAULT_COMPANION_PORT + i);
/** رمز خروج server.py عندما يكون المنفذ محجوزاً */
const EXIT_PORT_BUSY = 3;
/** الخادم المبني بـ PyInstaller داخل نسخة التثبيت */
const HUB_EXE = 'companion_hub.exe';

let child: ChildProcess | null = null;
let launching: Promise<IpcResult<CompanionLaunchStatus>> | null = null;
let lastLog: string[] = [];
let exitCode: number | null | undefined;
let lastError: string | undefined;
let resolvedHub: string | null = null;
let resolvedPython: string | null = null;
let activeOrigin: string | null = null;

/* ============================================================
 * البحث عن الخادم وبيئة Python
 * ============================================================ */

const exists = (p: string) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

/** المسار الذي يحفظه سكريبت التشغيل (FrameTimer.cmd) لنسخة الـ exe */
function hubDirFromFile(): string | undefined {
  try {
    const raw = fs.readFileSync(path.join(app.getPath('userData'), 'companion_hub_path.txt'), 'utf8');
    return raw.replace(/^\uFEFF/, '').trim() || undefined;
  } catch {
    return undefined;
  }
}

export function findHubDir(): string | null {
  const candidates = [
    process.env.FT_COMPANION_DIR,
    hubDirFromFile(),
    path.join(app.getAppPath(), 'companion_hub'),
    path.join(path.dirname(process.execPath), 'companion_hub'),
    process.resourcesPath ? path.join(process.resourcesPath, 'companion_hub') : undefined,
  ].filter((p): p is string => !!p);
  return candidates.find((dir) => exists(path.join(dir, 'server.py')) || exists(path.join(dir, HUB_EXE))) ?? null;
}

/** نسخة التثبيت: ملفات الخادم ببيانات المستخدم (مجلد البرنامج ينمسح مع كل تحديث) */
const isPackedHub = (hubDir: string) => exists(path.join(hubDir, HUB_EXE));
const hubDataDir = (hubDir: string) => process.env.FT_DATA_DIR ?? (isPackedHub(hubDir) ? path.join(app.getPath('userData'), 'companion') : hubDir);

function findPython(hubDir: string): string | null {
  if (isPackedHub(hubDir)) return path.join(hubDir, HUB_EXE);
  const fromEnv = process.env.FT_COMPANION_PYTHON;
  if (fromEnv && exists(fromEnv)) return fromEnv;
  const rel =
    process.platform === 'win32'
      ? ['.venv/Scripts/python.exe', 'venv/Scripts/python.exe']
      : ['.venv/bin/python', 'venv/bin/python'];
  return rel.map((r) => path.join(hubDir, r)).find(exists) ?? null;
}

/* ============================================================
 * الفحص
 * ============================================================ */

/** عنوان loopback http فقط — نفس قاعدة الإعدادات */
function parseLoopbackUrl(raw: unknown): URL | null {
  try {
    const url = new URL(String(raw));
    if (url.protocol !== 'http:') return null;
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return null;
    return url;
  } catch {
    return null;
  }
}

async function isHealthy(origin: string): Promise<boolean> {
  try {
    const res = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return false;
    const body = (await res.json()) as { app?: string };
    return body.app === 'companion_hub';
  } catch {
    return false;
  }
}

/** هل يستمع أي برنامج على هذا المنفذ؟ (اتصال TCP فقط) */
function isPortListening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port });
    const done = (value: boolean) => {
      sock.destroy();
      resolve(value);
    };
    sock.setTimeout(600, () => done(false));
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
  });
}

type PortState = 'ours' | 'foreign' | 'free';

async function probePort(port: number): Promise<PortState> {
  const origin = `http://127.0.0.1:${port}`;
  if (await isHealthy(origin)) return 'ours';
  return (await isPortListening(port)) ? 'foreign' : 'free';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function pushLog(chunk: Buffer, file: fs.WriteStream | null): void {
  const text = chunk.toString('utf8');
  file?.write(text);
  for (const line of text.split(/\r?\n/)) {
    if (line.trim()) lastLog.push(line.trimEnd());
  }
  if (lastLog.length > LOG_LINES) lastLog = lastLog.slice(-LOG_LINES);
}

export function getCompanionLaunchStatus(): CompanionLaunchStatus {
  return {
    running: !!child && child.exitCode === null && !child.killed,
    pid: child?.pid,
    hubDir: resolvedHub ?? findHubDir(),
    python: resolvedPython,
    lastLog: [...lastLog],
    exitCode,
    error: lastError,
    url: activeOrigin ?? undefined,
  };
}

/* ============================================================
 * التشغيل والإيقاف
 * ============================================================ */

const okWith = (origin: string): IpcResult<CompanionLaunchStatus> => {
  activeOrigin = origin;
  return { ok: true, data: getCompanionLaunchStatus() };
};

/** ينتظر حتى يرد الخادم أو تتوقف العملية */
async function waitHealthy(proc: ChildProcess, origin: string): Promise<'ok' | 'exited' | 'timeout'> {
  for (let waited = 0; waited < START_TIMEOUT_MS; waited += 500) {
    await sleep(500);
    if (await isHealthy(origin)) return 'ok';
    if (proc.exitCode !== null || lastError) return 'exited';
  }
  return 'timeout';
}

function spawnHub(python: string, hubDir: string, port: number, logFile: fs.WriteStream | null): ChildProcess {
  const packed = isPackedHub(hubDir);
  const proc = spawn(python, packed ? [] : ['server.py'], {
    cwd: hubDir,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      FT_PORT: String(port),
      FT_DATA_DIR: hubDataDir(hubDir),
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
      PYTHONUNBUFFERED: '1',
    },
  });
  child = proc;
  proc.stdout?.on('data', (c: Buffer) => pushLog(c, logFile));
  proc.stderr?.on('data', (c: Buffer) => pushLog(c, logFile));
  proc.on('error', (err) => {
    lastError = err.message;
  });
  proc.on('exit', (code) => {
    exitCode = code;
    if (child === proc) child = null;
  });
  return proc;
}

async function doLaunch(serverUrl: unknown): Promise<IpcResult<CompanionLaunchStatus>> {
  const url = parseLoopbackUrl(serverUrl);
  if (!url) return { ok: false, error: tr('عنوان الخادم يجب أن يكون على هذا الجهاز (127.0.0.1)') };
  const preferred = Number(url.port) || DEFAULT_COMPANION_PORT;

  // (1) نسختنا تعمل مسبقاً (هنا أو على المنفذ الذي اختاره آخر تشغيل)
  if (activeOrigin && (await isHealthy(activeOrigin))) return okWith(activeOrigin);
  if (child && child.exitCode === null && activeOrigin) {
    for (let waited = 0; waited < START_TIMEOUT_MS; waited += 500) {
      if (await isHealthy(activeOrigin)) return okWith(activeOrigin);
      await sleep(500);
    }
    return { ok: false, error: tr('الخادم لم يستجب بعد'), data: getCompanionLaunchStatus() };
  }

  const ports = [preferred, ...FALLBACK_PORTS.filter((p) => p !== preferred)];
  for (const port of ports) {
    if ((await probePort(port)) === 'ours') return okWith(`http://127.0.0.1:${port}`);
  }

  // (2) نبحث عن الخادم وبيئته
  const hubDir = findHubDir();
  resolvedHub = hubDir;
  if (!hubDir) {
    lastError = tr('لم أجد مجلد companion_hub — شغّل FrameTimer.cmd من مجلد المشروع مرة واحدة');
    return { ok: false, error: lastError, data: getCompanionLaunchStatus() };
  }
  const python = findPython(hubDir);
  resolvedPython = python;
  if (!python) {
    lastError = tr('بيئة Python للخادم غير مثبتة — شغّل FrameTimer.cmd من مجلد المشروع مرة واحدة');
    return { ok: false, error: lastError, data: getCompanionLaunchStatus() };
  }

  lastLog = [];
  exitCode = undefined;
  lastError = undefined;

  let logFile: fs.WriteStream | null = null;
  try {
    const dir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(dir, { recursive: true });
    logFile = fs.createWriteStream(path.join(dir, 'companion_hub.log'), { flags: 'w' });
  } catch {
    logFile = null;
  }

  // (3) أول منفذ حر — المنفذ المحجوز من برنامج آخر يُتجاوز تلقائياً
  const skipped: number[] = [];
  try {
    for (const port of ports) {
      if ((await probePort(port)) !== 'free') {
        skipped.push(port);
        continue;
      }
      const origin = `http://127.0.0.1:${port}`;
      const proc = spawnHub(python, hubDir, port, logFile);
      const result = await waitHealthy(proc, origin);
      if (result === 'ok') {
        if (skipped.length) logFile?.write(tr('\n[FrameTimer] المنافذ {0} مستخدمة من برنامج آخر ⇒ الخادم على {1}\n', skipped.join(', '), port));
        return okWith(origin);
      }
      if (result === 'exited' && proc.exitCode === EXIT_PORT_BUSY) {
        skipped.push(port); // حُجز المنفذ بين الفحص والتشغيل، أو محجوز للنظام
        lastError = undefined;
        continue;
      }
      if (result === 'timeout') {
        lastError = tr('الخادم لم يجهز خلال 25 ثانية — راجع سجل companion_hub.log');
        return { ok: false, error: lastError, data: getCompanionLaunchStatus() };
      }
      const tail = lastLog.slice(-3).join(' · ');
      lastError = lastError ?? tr('توقف الخادم (رمز {0}){1}', proc.exitCode, tail ? ` — ${tail}` : '');
      return { ok: false, error: lastError, data: getCompanionLaunchStatus() };
    }
    lastError = tr('كل المنافذ {0}–{1} مستخدمة من برامج أخرى', ports[0], ports[ports.length - 1]);
    return { ok: false, error: lastError, data: getCompanionLaunchStatus() };
  } finally {
    // السجل يبقى مفتوحاً ما دامت العملية تعمل
    if (!child) logFile?.end();
    else child.once('exit', () => logFile?.end());
  }
}

/** تشغيل واحد في كل مرة (نقرتان متتاليتان لا تشغّلان نسختين) */
export function launchCompanion(serverUrl: unknown): Promise<IpcResult<CompanionLaunchStatus>> {
  launching ??= doLaunch(serverUrl).finally(() => {
    launching = null;
  });
  return launching;
}

/**
 * إرسال ملفات إلى التلفون: الخادم يقرأها من مكانها بدون نسخ.
 * مفتاح سطح المكتب يكتبه الخادم في مجلده عند التشغيل — صفحات المتصفح لا تستطيع قراءته.
 */
export async function shareToPhone(paths: string[]): Promise<IpcResult<OutboxFile[]>> {
  const res = await desktopPost<{ files?: OutboxFile[] }>('/outbox', { paths });
  return res.ok ? { ok: true, data: res.data?.files ?? [] } : { ok: false, error: res.error };
}

export async function resetPhonePairing(): Promise<IpcResult> {
  const res = await desktopPost('/phone/reset-token', {});
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

async function desktopPost<T>(route: string, body: unknown): Promise<IpcResult<T>> {
  const hubDir = resolvedHub ?? findHubDir();
  if (!hubDir || !activeOrigin) return { ok: false, error: tr('الخادم المحلي مغلق — افتح صفحة النقل وانتظر الاتصال') };
  const key = fs.readFileSync(path.join(hubDataDir(hubDir), '.desktop_key'), 'utf8').trim();
  const res = await fetch(`${activeOrigin}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-FT-Desktop-Key': key },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as T & { detail?: string };
  return res.ok ? { ok: true, data } : { ok: false, error: data.detail ?? `HTTP ${res.status}` };
}

/** يغلق الخادم فقط إذا كان فريم تايمر هو من شغّله */
export function stopCompanion(): void {
  if (child && child.exitCode === null && !child.killed) {
    child.kill();
  }
  child = null;
  activeOrigin = null;
}

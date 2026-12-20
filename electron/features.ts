/** IPC للميزات الجديدة: الألعاب والجوائز، الورقة، الإرسال إلى التلفون، اللغة، إشعار ويندوز. */
import { app, BrowserWindow, clipboard, desktopCapturer, dialog, ipcMain, Notification, screen, shell, type IpcMainInvokeEvent } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { IPC } from '../src/types/ipc';
import type { IpcResult, OutboxFile, PaperDoc } from '../src/types/app';
import { resetPhonePairing, shareToPhone } from './companionLauncher';
import { saveMainLang, tr } from './lang';
import { isPaperReaderAvailable, readPaper, type PaperExample } from './paperReader';
import { registerExtrasIpc } from './extras';
import { scanSteamGames } from './steam';
import { aiStatus, cancelDownload, downloadModel, removeModel, listFolder, listModels, readFileForAi, setAllowedFolders, setModel, startAi, stopAi } from './ai';

const SAFE_ID = /^[\w-]{1,80}$/;
const IMAGE_MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const MAX_IMAGE_BYTES = 60 * 1024 * 1024;
const MAX_EXAMPLES = 2;

const dataDir = (name: string) => path.join(app.getPath('userData'), name);
const exampleDir = () => dataDir('paper-examples');
const paperFile = (id: string) => path.join(dataDir('papers'), `${id}.jpg`);

async function loadExamples(): Promise<PaperExample[]> {
  const dir = exampleDir();
  const names = (await fs.readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith('.json'));
  const dated = await Promise.all(names.map(async (f) => ({ f, at: (await fs.stat(path.join(dir, f))).mtimeMs })));
  const out: PaperExample[] = [];
  for (const { f } of dated.sort((a, b) => b.at - a.at).slice(0, MAX_EXAMPLES)) {
    try {
      out.push({
        image: (await fs.readFile(path.join(dir, f.replace(/json$/, 'jpg')))).toString('base64'),
        answer: await fs.readFile(path.join(dir, f), 'utf8'),
      });
    } catch {
      /* مثال ناقص — نتجاوزه */
    }
  }
  return out;
}

export function registerFeaturesIpc(getMainWindow: () => BrowserWindow | null): void {
  /** كل القنوات للنافذة الرئيسية فقط، والخطأ يرجع كنص */
  const handle = <A extends unknown[], T>(channel: string, fn: (...args: A) => Promise<T> | T) =>
    ipcMain.handle(channel, async (e: IpcMainInvokeEvent, ...args: unknown[]) => {
      if (e.sender !== getMainWindow()?.webContents) return { ok: false, error: tr('مصدر غير مسموح') };
      try {
        return await fn(...(args as A));
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    });

  const pick = async (options: Electron.OpenDialogOptions): Promise<string[]> => {
    const win = getMainWindow();
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return res.canceled ? [] : res.filePaths;
  };

  registerExtrasIpc(handle, getMainWindow);

  // ---------- عام ----------
  ipcMain.on(IPC.appSetLang, (_e, value: unknown) => saveMainLang(value));
  // نص من التلفون: الحافظة من main لأن الصفحة ممكن ما تكون مركّزة
  ipcMain.on(IPC.appCopyText, (_e, text: unknown) => clipboard.writeText(String(text).slice(0, 4000)));
  ipcMain.on(IPC.appNotify, (_e, title: unknown, body: unknown) => {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title: String(title).slice(0, 100), body: String(body).slice(0, 300), silent: true });
    n.on('click', () => {
      const win = getMainWindow();
      if (win?.isMinimized()) win.restore();
      win?.show();
      win?.focus();
    });
    n.show();
  });
  handle(IPC.filesPickAny, () => pick({ title: tr('اختر ملفات للإرسال إلى التلفون'), properties: ['openFile', 'multiSelections'] }));

  // ---------- الألعاب ----------
  handle(IPC.gamesScan, async () => ({ ok: true, data: await scanSteamGames() }));
  handle(IPC.gamesLaunch, async (target: unknown): Promise<IpcResult> => {
    const t = String(target);
    if (/^steam:\/\/rungameid\/\d+$/.test(t)) {
      await shell.openExternal(t);
      return { ok: true };
    }
    if (!path.isAbsolute(t) || !/\.(exe|lnk|url|bat|cmd)$/i.test(t)) return { ok: false, error: tr('مسار اللعبة غير صالح') };
    try {
      await fs.access(t);
    } catch {
      return { ok: false, error: tr('ما لقيت ملف اللعبة — غيّر مكان التشغيل من تعديل اللعبة') };
    }
    const error = await shell.openPath(t);
    return error ? { ok: false, error } : { ok: true };
  });
  handle(IPC.gamesPickExe, async () => {
    const files = await pick({
      title: tr('اختر ملف تشغيل اللعبة'),
      properties: ['openFile', 'dontAddToRecent'],
      filters: [{ name: tr('برنامج أو اختصار'), extensions: ['exe', 'lnk', 'url', 'bat', 'cmd'] }],
    });
    return files[0] ?? null;
  });
  handle(IPC.gamesPickCover, async (gameId: unknown) => {
    if (!SAFE_ID.test(String(gameId))) return null;
    const [file] = await pick({
      title: tr('اختر صورة الغلاف'),
      properties: ['openFile'],
      filters: [{ name: tr('صور'), extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    });
    if (!file) return null;
    await fs.mkdir(dataDir('covers'), { recursive: true });
    // اسم جديد كل مرة حتى لا تعرض الواجهة الصورة القديمة من الذاكرة
    const dest = path.join(dataDir('covers'), `${gameId}-${Date.now()}${path.extname(file).toLowerCase()}`);
    await fs.copyFile(file, dest);
    return dest;
  });

  // ---------- ألبوم المشروع ----------
  const albumFile = (id: unknown) => {
    if (!SAFE_ID.test(String(id))) throw new Error('bad_image');
    return path.join(dataDir('album'), `${id}.jpg`);
  };
  handle(IPC.albumSave, async (id: unknown, jpeg: unknown) => {
    if (typeof jpeg !== 'string') throw new Error('bad_image');
    const file = albumFile(id);
    await fs.mkdir(dataDir('album'), { recursive: true });
    await fs.writeFile(file, Buffer.from(jpeg, 'base64'));
    return { ok: true, data: file };
  });
  handle(IPC.albumRemove, async (id: unknown) => {
    await fs.rm(albumFile(id), { force: true });
    return { ok: true };
  });
  handle(IPC.albumCapture, async () => {
    const win = getMainWindow();
    if (!win) throw new Error('no_window');
    const display = screen.getDisplayMatching(win.getBounds());
    win.hide();
    try {
      // نعطي ويندوز وقت يرسم اللي ورا النافذة
      await new Promise((r) => setTimeout(r, 350));
      const size = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
      const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
      if (!source || source.thumbnail.isEmpty()) throw new Error(tr('ما قدرت أصور الشاشة'));
      return { ok: true, data: `data:image/jpeg;base64,${source.thumbnail.toJPEG(92).toString('base64')}` };
    } finally {
      win.show();
    }
  });

  // ---------- التقارير ----------
  handle(IPC.reportsSavePdf, async (html: unknown, name: unknown): Promise<IpcResult<string>> => {
    const parent = getMainWindow();
    if (typeof html !== 'string' || !parent) throw new Error('bad_report');
    const safeName = String(name).replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);
    const { canceled, filePath } = await dialog.showSaveDialog(parent, { defaultPath: path.join(app.getPath('documents'), `${safeName}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (canceled || !filePath) return { ok: false };
    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    try {
      await win.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html, 'utf8').toString('base64')}`);
      await fs.writeFile(filePath, await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' }));
    } finally {
      win.destroy();
    }
    await shell.openPath(filePath);
    return { ok: true, data: filePath };
  });

  // ---------- الورقة ----------
  handle(IPC.paperAvailable, () => isPaperReaderAvailable());
  handle(IPC.paperRead, async (jpeg: unknown, glossary: unknown) => readPaper(jpeg, glossary, await loadExamples()));
  handle(IPC.paperSaveImage, async (id: unknown, jpeg: unknown) => {
    if (!SAFE_ID.test(String(id)) || typeof jpeg !== 'string') throw new Error('bad_image');
    await fs.mkdir(dataDir('papers'), { recursive: true });
    await fs.writeFile(paperFile(String(id)), Buffer.from(jpeg, 'base64'));
    return { ok: true, data: paperFile(String(id)) };
  });
  handle(IPC.paperLoadImage, async (file: unknown) => {
    const p = String(file);
    const mime = IMAGE_MIME[path.extname(p).toLowerCase()];
    if (!mime || (await fs.stat(p)).size > MAX_IMAGE_BYTES) throw new Error('bad_image');
    return { ok: true, data: `data:${mime};base64,${(await fs.readFile(p)).toString('base64')}` };
  });
  handle(IPC.paperLearn, async (doc: PaperDoc) => {
    if (!SAFE_ID.test(doc.id)) throw new Error('bad_image');
    await fs.mkdir(exampleDir(), { recursive: true });
    await fs.copyFile(paperFile(doc.id), path.join(exampleDir(), `${doc.id}.jpg`));
    const answer = {
      title: doc.title,
      date: doc.date,
      lines: doc.lines.map((l) => ({ kind: l.kind, text: l.text, time: l.time ?? '', status: l.status, unsure: false })),
    };
    await fs.writeFile(path.join(exampleDir(), `${doc.id}.json`), JSON.stringify(answer), 'utf8');
    return { ok: true };
  });
  handle(IPC.paperRemove, async (id: unknown) => {
    if (!SAFE_ID.test(String(id))) throw new Error('bad_image');
    for (const f of [paperFile(String(id)), path.join(exampleDir(), `${id}.jpg`), path.join(exampleDir(), `${id}.json`)]) {
      await fs.rm(f, { force: true });
    }
    return { ok: true };
  });

  // ---------- التلفون ----------
  handle(IPC.companionShare, (paths: unknown): Promise<IpcResult<OutboxFile[]>> => {
    const list = Array.isArray(paths) ? paths.filter((p): p is string => typeof p === 'string' && path.isAbsolute(p)) : [];
    return shareToPhone(list);
  });

  // ---------- الذكاء المحلي ----------
  handle(IPC.aiStatus, () => aiStatus());
  handle(IPC.aiListModels, () => listModels());
  handle(IPC.aiDownload, (id: unknown) => downloadModel(id));
  handle(IPC.aiRemoveModel, (id: unknown) => removeModel(id));
  ipcMain.on(IPC.aiCancelDownload, (e) => {
    if (e.sender === getMainWindow()?.webContents) cancelDownload();
  });
  ipcMain.on(IPC.aiSetModel, (e, p: unknown) => {
    if (e.sender !== getMainWindow()?.webContents) return;
    // موديل جديد → نطفي القديم حتى المرة الجاية يشتغل الجديد
    stopAi();
    setModel(p);
  });
  handle(IPC.aiStart, () => startAi());
  handle(IPC.aiStop, () => stopAi());
  handle(IPC.aiPickFolder, async () => (await pick({ properties: ['openDirectory'] }))[0] ?? null);
  handle(IPC.aiListFolder, (p: unknown) => listFolder(p));
  handle(IPC.aiReadFile, (p: unknown) => readFileForAi(p));
  ipcMain.on(IPC.aiSetFolders, (e, list: unknown) => {
    if (e.sender === getMainWindow()?.webContents) setAllowedFolders(list);
  });
  handle(IPC.companionResetPairing, () => resetPhonePairing());
  handle(IPC.companionHotspot, async () => {
    await shell.openExternal('ms-settings:network-mobilehotspot');
    return { ok: true };
  });
}

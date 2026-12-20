/** تنزيل ملف يكمل من مكانه إذا انقطع، وما يتفعّل إلا كامل (ومطابق للبصمة إذا موجودة). */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { tr } from './lang';

export interface Progress {
  done: number;
  total: number;
}

export async function downloadFile(url: string, target: string, opts: { size?: number; sha256?: string; signal: AbortSignal; onProgress(p: Progress): void }): Promise<void> {
  const part = `${target}.part`;
  await fsp.mkdir(path.dirname(target), { recursive: true });
  let have = (await fsp.stat(part).catch(() => null))?.size ?? 0;
  if (opts.size && have > opts.size) {
    await fsp.rm(part);
    have = 0;
  }
  let total = opts.size ?? 0;
  if (!opts.size || have < opts.size) {
    const res = await fetch(url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: opts.signal });
    // 416 = الملف الجزئي كامل أصلاً
    if (res.status !== 416) {
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      if (res.status !== 206) have = 0;
      total ||= have + Number(res.headers.get('content-length') ?? 0);
      let done = have;
      opts.onProgress({ done, total });
      const out = await fsp.open(part, have ? 'a' : 'w');
      try {
        for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
          await out.write(chunk);
          done += chunk.length;
          opts.onProgress({ done, total });
        }
      } finally {
        await out.close();
      }
      if (total && done !== total) throw new Error(tr('الملف نزل ناقص أو متغيّر — جرّب مرة ثانية'));
    }
  }
  if (opts.sha256) {
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(part)) hash.update(chunk as Buffer);
    if (hash.digest('hex') !== opts.sha256) {
      await fsp.rm(part);
      throw new Error(tr('الملف نزل ناقص أو متغيّر — جرّب مرة ثانية'));
    }
  }
  await fsp.rename(part, target);
}

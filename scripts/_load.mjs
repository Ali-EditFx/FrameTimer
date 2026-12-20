// يحمّل ملف من src أو electron داخل node للفحوص: يفهم '@/' ويستبدل electron بكائن فاضي.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const root = path.resolve(import.meta.dirname, '..');

/** exports: أسطر export من الملفات المطلوبة، مثل "export * from '@/store/useTaskStore'" */
export async function load(exports) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ft-test-'));
  const bundle = await rolldown({
    input: 'entry',
    platform: 'node',
    logLevel: 'silent',
    resolve: { alias: { '@': path.join(root, 'src'), '#': path.join(root, 'electron') } },
    plugins: [
      {
        name: 'ft-test',
        resolveId: (id) => (id === 'entry' ? path.join(root, 'entry.ts') : id === 'electron' ? '\0electron' : null),
        load: (id) =>
          id === '\0electron'
            ? `const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any });
               export { any as app, any as BrowserWindow, any as powerMonitor, any as screen, any as ipcMain, any as dialog, any as shell, any as net };`
            : id === path.join(root, 'entry.ts')
              ? exports
              : null,
      },
    ],
  });
  const file = path.join(dir, 'out.mjs');
  await bundle.write({ file, format: 'esm', codeSplitting: false });
  try {
    return await import(pathToFileURL(file).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

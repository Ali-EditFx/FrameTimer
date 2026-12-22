/**
 * قراءة ورقة مكتوبة بخط اليد وتحويلها إلى سطور قابلة للتعديل.
 * يستخدم Claude Code المثبّت على الجهاز (حساب المستخدم نفسه) بدون أي أدوات:
 * النموذج يرى الصورة ويرجع JSON فقط، فلا يستطيع نصٌّ مكتوب في الورقة تنفيذ شيء على الحاسبة.
 */
import { spawn } from 'node:child_process';
import { app } from 'electron';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PAPER_SCHEMA, paperRequest, paperSystem, sanitizePaper, type PaperMode } from '../src/data/paperPrompt';
import type { PaperReadResult } from '../src/types/app';

const TIMEOUT_MS = 180_000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_TILES = 8;
const isJpeg = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9+/]+=*$/.test(v.slice(0, 200)) && v.length * 0.75 <= MAX_IMAGE_BYTES;

/** تلميحات خاصة بصاحب النسخة (شكل خطه ومواضيعه) — ما تنشحن بالنسخة المفتوحة */
function personalHints(): string {
  const file = app.isPackaged ? path.join(process.resourcesPath, 'personal', 'paper-hints.txt') : path.join(app.getAppPath(), 'build', 'pack', 'personal', 'paper-hints.txt');
  try {
    return existsSync(file) ? '\n\nAbout this writer:\n' + readFileSync(file, 'utf8').slice(0, 4000) : '';
  } catch {
    return '';
  }
}

function findClaude(): string | null {
  const home = os.homedir();
  return (
    [
      path.join(home, '.local', 'bin', 'claude.exe'),
      path.join(home, 'AppData', 'Roaming', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'),
    ].find((p) => existsSync(p)) ?? null
  );
}

export const isPaperReaderAvailable = (): boolean => findClaude() !== null;

/** صفحة صححها المستخدم وثبّتها: صورة + الجواب الصحيح */
export interface PaperExample {
  image: string;
  answer: string;
}

type ReadOutcome = { ok: true; data: PaperReadResult } | { ok: false; error: string };

export function readPaper(jpegBase64: unknown, glossary: unknown, examples: PaperExample[] = [], mode: PaperMode = 'edit', tiles: unknown = []): Promise<ReadOutcome> {
  if (!isJpeg(jpegBase64)) return Promise.resolve({ ok: false, error: 'bad_image' });
  const pieces = (Array.isArray(tiles) ? tiles : []).filter(isJpeg).slice(0, MAX_TILES);
  const picture = (data: string) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } });
  const exe = findClaude();
  if (!exe) return Promise.resolve({ ok: false, error: 'no_claude' });

  const message = {
    type: 'user',
    message: {
      role: 'user',
      content: [
        ...examples.flatMap((ex) => [
          picture(ex.image),
          { type: 'text', text: `Earlier page by the same hand. The writer checked this transcription, so use it to learn the handwriting only:\n${ex.answer.slice(0, 12_000)}` },
        ]),
        picture(jpegBase64),
        ...(pieces.length ? [{ type: 'text', text: 'The same page again in larger overlapping pieces, right piece first, then left, top to bottom. Use them to read the letters; the whole page above gives the order. Write each line once.' }, ...pieces.map(picture)] : []),
        { type: 'text', text: paperRequest(mode, glossary) },
      ],
    },
  };

  return new Promise((resolve) => {
    // متغيرات جلسة Claude Code المفتوحة لا تُورَّث
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE/i.test(k)));
    const proc = spawn(
      exe,
      [
        '-p',
        '--model', 'opus',
        '--effort', 'high',
        '--tools', '',
        '--strict-mcp-config',
        '--setting-sources', '',
        '--disable-slash-commands',
        '--no-session-persistence',
        '--input-format', 'stream-json',
        '--output-format', 'stream-json',
        '--verbose',
        '--json-schema', JSON.stringify(PAPER_SCHEMA),
        '--system-prompt', paperSystem(mode) + personalHints(),
      ],
      { cwd: os.tmpdir(), env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
    );

    let out = '';
    let err = '';
    let settled = false;
    const finish = (r: ReadOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      proc.kill();
      resolve(r);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'timeout' }), TIMEOUT_MS);

    proc.stdout.setEncoding('utf8').on('data', (c: string) => (out += c));
    proc.stderr.setEncoding('utf8').on('data', (c: string) => (err += c));
    proc.stdin.on('error', () => undefined);
    proc.on('error', (e) => finish({ ok: false, error: e.message }));
    proc.on('close', () => {
      for (const line of out.split('\n').reverse()) {
        if (!line.includes('"type":"result"')) continue;
        try {
          const r = JSON.parse(line) as { is_error?: boolean; result?: string; structured_output?: unknown };
          const data = r.is_error ? null : sanitizePaper(r.structured_output);
          if (data) return finish({ ok: true, data });
          return finish({ ok: false, error: /login|authenticat|api key/i.test(r.result ?? '') ? 'login' : r.result?.slice(0, 300) || 'empty' });
        } catch {
          break;
        }
      }
      finish({ ok: false, error: err.trim().slice(-300) || 'empty' });
    });
    proc.stdin.end(`${JSON.stringify(message)}\n`);
  });
}

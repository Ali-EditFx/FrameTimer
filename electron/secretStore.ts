/**
 * أسرار محلية (مفتاح LLM الاختياري) مشفّرة بـ Electron safeStorage (DPAPI على Windows).
 *  - ملف منفصل secrets.json في userData — لا يدخل ملف الحالة ولا النسخ الاحتياطية.
 *  - إذا كان التشفير غير متاح نرفض الحفظ بدل كتابة المفتاح نصاً واضحاً.
 */
import { app, safeStorage } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { IpcResult, SecretName } from '../src/types/app';
import { tr } from './lang';

const ALLOWED: ReadonlySet<SecretName> = new Set<SecretName>(['llmApiKey']);
const MAX_LEN = 4096;
const FILE = () => path.join(app.getPath('userData'), 'secrets.json');

async function readAll(): Promise<Record<string, string>> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(FILE(), 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const isAllowed = (name: unknown): name is SecretName => typeof name === 'string' && ALLOWED.has(name as SecretName);

export async function setSecret(name: unknown, value: unknown): Promise<IpcResult> {
  if (!isAllowed(name)) return { ok: false, error: tr('اسم غير مسموح') };
  const all = await readAll();
  if (value === null || value === '') {
    delete all[name];
  } else {
    if (typeof value !== 'string' || value.length > MAX_LEN) return { ok: false, error: tr('قيمة غير صالحة') };
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: tr('التشفير الآمن غير متاح على هذا الجهاز') };
    all[name] = safeStorage.encryptString(value.trim()).toString('base64');
  }
  try {
    await fs.writeFile(FILE(), JSON.stringify(all), 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function getSecret(name: unknown): Promise<IpcResult<string | null>> {
  if (!isAllowed(name)) return { ok: false, error: tr('اسم غير مسموح') };
  const enc = (await readAll())[name];
  if (!enc) return { ok: true, data: null };
  try {
    return { ok: true, data: safeStorage.decryptString(Buffer.from(enc, 'base64')) };
  } catch {
    return { ok: false, error: tr('تعذر فك تشفير المفتاح — أعد إدخاله') };
  }
}

export async function hasSecret(name: unknown): Promise<boolean> {
  return isAllowed(name) && !!(await readAll())[name];
}

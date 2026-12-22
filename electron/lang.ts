/**
 * لغة نوافذ ورسائل العملية الرئيسية. الواجهة ترسلها عند الإقلاع (app:set-lang)،
 * ونحفظها في ملف صغير لأن بعض النصوص تُقرأ قبل فتح أي نافذة.
 */
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { EN } from '../src/lib/en';
import FUSHA from '../src/lib/fusha.json';

const AR: Record<string, string> = FUSHA;

const file = () => path.join(app.getPath('userData'), 'lang.txt');

function read(): boolean {
  try {
    return fs.readFileSync(file(), 'utf8').trim() === 'en';
  } catch {
    return false;
  }
}

let english = read();

export function saveMainLang(value: unknown): void {
  const next = value === 'en';
  if (next === english) return;
  english = next;
  try {
    fs.writeFileSync(file(), next ? 'en' : 'ar');
  } catch {
    /* تبقى اللغة للجلسة الحالية فقط */
  }
}

export function tr(ar: string, ...args: Array<string | number | null | undefined>): string {
  const text = english ? (EN[ar] ?? ar) : (AR[ar] ?? ar);
  return args.length ? text.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? '')) : text;
}

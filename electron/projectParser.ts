/**
 * قارئ ملفات مشاريع المونتاج (آمن ومحمي ضد الملفات الضخمة).
 *
 *  .prproj  (Premiere)  : Gzip → XML. فك الضغط غير متزامن (zlib.gunzip على threadpool) حتى لا تتجمد
 *                          النوافذ والنافذة المصغرة أثناء ملف كبير، مع سقف صارم لحجم الناتج (maxOutputLength).
 *                          البحث عن الـ Sequences يتم مباشرة على الـ Buffer بدون تحويل الملف كله لنص.
 *  draft_content.json / draft_info.json (CapCut): الاسم + عدد المسارات + المدة.
 *  .aep / .drp : بيانات الملف فقط (اسم، مسار، حجم، تاريخ) — بدون محاولة فك Binary غير مستقر.
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import type { EditorAppType, ParsedProjectFile, ProjectFileKind } from '../src/types/app';

const gunzip = promisify(zlib.gunzip);

/* ============================================================
 * الحدود
 * ============================================================ */

const MB = 1024 * 1024;
/** أقصى حجم لملف .prproj المضغوط */
const MAX_PRPROJ_BYTES = 150 * MB;
/** أقصى حجم XML بعد فك الضغط (حماية من Zip bomb) */
const MAX_XML_BYTES = 400 * MB;
const MAX_CAPCUT_JSON_BYTES = 64 * MB;
const MAX_SEQUENCES = 300;
const MAX_NAME_LEN = 200;

const CAPCUT_FILES = new Set(['draft_content.json', 'draft_info.json']);
export const SUPPORTED_EXTENSIONS = ['.aep', '.aepx', '.prproj', '.drp', '.json'] as const;

/* ============================================================
 * أدوات
 * ============================================================ */

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function cleanName(s: string): string {
  return s.replace(/[\u0000-\u001f]/g, '').trim().slice(0, MAX_NAME_LEN);
}

function detectKind(filePath: string): { kind: ProjectFileKind; app: EditorAppType } {
  const base = path.basename(filePath).toLowerCase();
  if (CAPCUT_FILES.has(base)) return { kind: 'capcut_json', app: 'capcut' };
  switch (path.extname(base)) {
    case '.prproj':
      return { kind: 'prproj', app: 'premiere' };
    case '.aep':
    case '.aepx':
      return { kind: 'aep', app: 'after_effects' };
    case '.drp':
      return { kind: 'drp', app: 'davinci' };
    default:
      return { kind: 'unknown', app: 'unknown' };
  }
}

/* ============================================================
 * Premiere Pro (.prproj)
 * ============================================================ */

const SEQ_OPEN = Buffer.from('<Sequence ObjectUID=');
const SEQ_CLOSE = Buffer.from('</Sequence>');
const NAME_OPEN = Buffer.from('<Name>');
const NAME_CLOSE = Buffer.from('</Name>');

/** يستخرج أسماء الـ Sequences من XML على مستوى الـ Buffer (ذاكرة ثابتة تقريباً) */
export function extractSequenceNames(xml: Buffer): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  let pos = 0;

  while (names.length < MAX_SEQUENCES) {
    const start = xml.indexOf(SEQ_OPEN, pos);
    if (start < 0) break;
    const end = xml.indexOf(SEQ_CLOSE, start);
    if (end < 0) break;

    const nameStart = xml.indexOf(NAME_OPEN, start);
    if (nameStart >= 0 && nameStart < end) {
      const nameEnd = xml.indexOf(NAME_CLOSE, nameStart);
      if (nameEnd > 0 && nameEnd < end && nameEnd - nameStart < 2048) {
        const name = cleanName(decodeXmlEntities(xml.toString('utf8', nameStart + NAME_OPEN.length, nameEnd)));
        if (name && !seen.has(name)) {
          seen.add(name);
          names.push(name);
        }
      }
    }
    pos = end + SEQ_CLOSE.length;
  }
  return names;
}

async function parsePremiere(filePath: string, size: number, warnings: string[]): Promise<Partial<ParsedProjectFile>> {
  if (size > MAX_PRPROJ_BYTES) {
    warnings.push(`الملف أكبر من ${MAX_PRPROJ_BYTES / MB}MB — تم تخطي قراءة الـ Sequences`);
    return {};
  }

  const raw = await fsp.readFile(filePath);
  let xml: Buffer;

  if (raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    try {
      xml = await gunzip(raw, { maxOutputLength: MAX_XML_BYTES });
    } catch (err) {
      const tooBig = err instanceof RangeError || (err as NodeJS.ErrnoException)?.code === 'ERR_BUFFER_TOO_LARGE';
      warnings.push(tooBig ? 'محتوى المشروع ضخم جداً بعد فك الضغط — تم تخطيه' : 'تعذر فك ضغط ملف المشروع');
      return {};
    }
  } else if (raw.subarray(0, 64).toString('utf8').includes('<?xml')) {
    xml = raw; // بعض الإصدارات القديمة تحفظ XML غير مضغوط
  } else {
    warnings.push('صيغة غير متوقعة لملف Premiere');
    return {};
  }

  const sequences = extractSequenceNames(xml);
  if (sequences.length === 0) warnings.push('لم يتم العثور على Sequences في المشروع');
  return { sequences };
}

/* ============================================================
 * CapCut (draft_content.json)
 * ============================================================ */

interface CapCutDraft {
  name?: unknown;
  duration?: unknown;
  tracks?: unknown;
}

async function readDraftMetaName(folder: string): Promise<string | undefined> {
  try {
    const metaPath = path.join(folder, 'draft_meta_info.json');
    const stat = await fsp.stat(metaPath);
    if (stat.size > 4 * MB) return undefined;
    const meta = JSON.parse(await fsp.readFile(metaPath, 'utf8')) as { draft_name?: unknown };
    return typeof meta.draft_name === 'string' && meta.draft_name.trim() ? cleanName(meta.draft_name) : undefined;
  } catch {
    return undefined;
  }
}

async function parseCapCut(filePath: string, size: number, warnings: string[]): Promise<Partial<ParsedProjectFile>> {
  const folder = path.dirname(filePath);
  const metaName = await readDraftMetaName(folder);
  const result: Partial<ParsedProjectFile> = { projectName: metaName ?? cleanName(path.basename(folder)) };

  if (size > MAX_CAPCUT_JSON_BYTES) {
    warnings.push('ملف CapCut ضخم — تم استخراج الاسم فقط');
    return result;
  }

  let draft: CapCutDraft;
  try {
    draft = JSON.parse(await fsp.readFile(filePath, 'utf8')) as CapCutDraft;
  } catch {
    // الإصدارات الحديثة من CapCut تشفّر هذا الملف
    warnings.push('ملف CapCut مشفّر أو غير قابل للقراءة — تم استخراج الاسم فقط');
    return result;
  }

  if (!metaName && typeof draft.name === 'string' && draft.name.trim()) result.projectName = cleanName(draft.name);
  if (Array.isArray(draft.tracks)) result.trackCount = draft.tracks.length;
  // المدة في CapCut بالميكروثانية
  if (typeof draft.duration === 'number' && draft.duration > 0) {
    result.durationSeconds = Math.round(draft.duration / 1e6);
  }
  return result;
}

/* ============================================================
 * الدالة الرئيسية
 * ============================================================ */

export async function parseProjectFile(filePath: string): Promise<ParsedProjectFile> {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) {
    throw new Error('مسار غير صالح');
  }

  const stat = await fsp.stat(filePath);
  if (!stat.isFile()) throw new Error('المسار ليس ملفاً');

  const { kind, app } = detectKind(filePath);
  const warnings: string[] = [];

  const base: ParsedProjectFile = {
    kind,
    editorApp: app,
    projectName: cleanName(path.basename(filePath, path.extname(filePath))),
    filePath,
    sizeBytes: stat.size,
    modifiedAt: stat.mtimeMs,
  };

  let extra: Partial<ParsedProjectFile> = {};
  switch (kind) {
    case 'prproj':
      extra = await parsePremiere(filePath, stat.size, warnings);
      break;
    case 'capcut_json':
      extra = await parseCapCut(filePath, stat.size, warnings);
      break;
    case 'aep':
    case 'drp':
      // بيانات الملف فقط — الصيغ Binary وغير موثقة
      break;
    default:
      warnings.push(
        path.extname(filePath).toLowerCase() === '.json'
          ? 'ملف JSON ليس مشروع CapCut (المتوقع draft_content.json)'
          : 'نوع ملف غير مدعوم',
      );
  }

  return { ...base, ...extra, ...(warnings.length ? { warnings } : {}) };
}

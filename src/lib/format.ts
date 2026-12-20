/** تنسيقات عرض عامة (أرقام لاتينية داخل نص عربي لوضوح القراءة) */

import { isRtl, tr } from '@/lib/i18n';

const LOCALE = isRtl ? 'ar-u-nu-latn' : 'en';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

const dateFmt = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

export function formatDateTime(ts: number): string {
  return Number.isFinite(ts) ? dateFmt.format(ts) : '—';
}

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

export function formatRelative(ts: number, now = Date.now()): string {
  const diff = (ts - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

/** 3725 → 1:02:05 */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
}

/** «نقطة» بصيغة العدد العربية المبسطة: 3–10 نقاط، وغيرها نقطة (5 نقاط، 15 نقطة) */
export function pointsText(n: number): string {
  const a = Math.abs(Math.round(n));
  return a >= 3 && a <= 10 ? tr('{0} نقاط', a) : tr('{0} نقطة', a);
}

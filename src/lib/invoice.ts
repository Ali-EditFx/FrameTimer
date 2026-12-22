/** الفاتورة: نص عادي، أو صفحة تُحفظ PDF. */
import { keepNumbers, lang, locale, tr } from '@/lib/i18n';
import { money, type Entry } from '@/store/useMoneyStore';

export interface Invoice {
  no: number;
  date: number;
  seller: string;
  client: string;
  items: Array<Pick<Entry, 'title' | 'amount' | 'currency' | 'paidAt'>>;
  payInfo: string;
  note: string;
}
const day = (t: number) => new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
/** مجموع كل عملة على حدة */
export const totals = (items: Invoice['items']): Array<[string, number]> => {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.currency, (m.get(i.currency) ?? 0) + i.amount);
  return [...m];
};

export function invoiceText(v: Invoice): string {
  return [
    `${tr('فاتورة رقم')} ${v.no}`,
    `${tr('التاريخ')}: ${day(v.date)}`,
    v.seller && `${tr('من')}: ${v.seller}`,
    v.client && `${tr('إلى')}: ${v.client}`,
    '',
    ...v.items.map((i, n) => `${n + 1}. ${i.title} — ${money(i.amount, i.currency)}${i.paidAt ? ` (${tr('مدفوع')})` : ''}`),
    '',
    ...totals(v.items).map(([c, n]) => `${tr('المجموع')}: ${money(n, c)}`),
    v.payInfo && `\n${tr('طريقة الدفع')}: ${v.payInfo}`,
    v.note && `\n${v.note}`,
  ]
    .filter((x, i, a) => x !== '' || (i > 0 && i < a.length - 1 && a[i + 1] !== ''))
    .join('\n')
    .trim();
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function invoiceHtml(v: Invoice): string {
  const row = (i: Invoice['items'][number], n: number) => `<tr><td>${n + 1}</td><td>${esc(i.title)}</td><td class="s">${i.paidAt ? esc(tr('مدفوع')) : ''}</td><td class="n">${esc(money(i.amount, i.currency))}</td></tr>`;
  return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><meta charset="utf-8"><title>${esc(tr('فاتورة'))}</title><style>
*{box-sizing:border-box;margin:0}body{font-family:'Segoe UI','Tahoma',sans-serif;color:#1d1a17;padding:44px 48px;font-size:14px;line-height:1.7}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #ff7a45;padding-bottom:18px}h1{font-size:30px;line-height:1.2}
.m{color:#6d655d}.p{display:flex;gap:48px;margin:26px 0}.p b{display:block;font-size:16px}table{width:100%;border-collapse:collapse}th{text-align:start;color:#6d655d;font-weight:600;font-size:12.5px;border-bottom:1px solid #d9d2c9;padding:8px 6px}
td{padding:11px 6px;border-bottom:1px solid #eee7de}.n,th.n{text-align:end;white-space:nowrap}.s{color:#2f8a5c;font-size:12.5px}.t{display:flex;justify-content:space-between;font-size:20px;font-weight:700;padding:14px 6px}
.box{background:#faf6f0;border-radius:10px;padding:14px 18px;margin-top:22px;white-space:pre-wrap}</style>
<header><div><h1>${esc(tr('فاتورة'))}</h1><span class="m">${esc(tr('رقم'))} ${v.no}</span></div><div class="m">${esc(day(v.date))}</div></header>
<div class="p">${v.seller ? `<div><span class="m">${esc(tr('من'))}</span><b>${esc(v.seller)}</b></div>` : ''}${v.client ? `<div><span class="m">${esc(tr('إلى'))}</span><b>${esc(v.client)}</b></div>` : ''}</div>
<table><thead><tr><th>#</th><th>${esc(tr('العمل'))}</th><th></th><th class="n">${esc(tr('المبلغ'))}</th></tr></thead><tbody>${v.items.map(row).join('')}</tbody></table>
${totals(v.items).map(([c, n]) => `<div class="t"><span>${esc(tr('المجموع'))}</span><span>${esc(money(n, c))}</span></div>`).join('')}
${v.payInfo ? `<div class="box"><span class="m">${esc(tr('طريقة الدفع'))}</span>\n${esc(keepNumbers(v.payInfo))}</div>` : ''}${v.note ? `<div class="box">${esc(keepNumbers(v.note))}</div>` : ''}</html>`;
}

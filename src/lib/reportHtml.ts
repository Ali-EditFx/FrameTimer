/** صفحة التقرير المطبوعة (PDF): خلفية بيضا، بدون سكربت، وكل نص من المستخدم يمر على esc. */
import { isRtl, lang, tr } from '@/lib/i18n';

export interface ReportData {
  title: string;
  period: string;
  summary?: string[];
  stats: Array<[string, string]>;
  chart: Array<{ label: string; value: number; text: string }>;
  tables: Array<{ title: string; note?: string; rows: string[][] }>;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function reportHtml(d: ReportData): string {
  const max = Math.max(1, ...d.chart.map((c) => c.value));
  const every = d.chart.length > 14 ? 3 : 1;
  return `<!doctype html><html lang="${lang}" dir="${isRtl ? 'rtl' : 'ltr'}"><meta charset="utf-8"><title>${esc(d.title)}</title><style>
@page{margin:14mm 14mm}*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}body{margin:0;font:13px/1.65 'Segoe UI',Tahoma,sans-serif;color:#2a1c15}
header{display:flex;justify-content:space-between;align-items:center;background:#2a1c15;color:#fff;border-radius:12px;padding:18px 22px;margin-bottom:16px;border-inline-start:8px solid #d9481f}header .sub{color:#e6d5c8}
.sum{background:#faf3ee;border-radius:12px;padding:14px 18px;margin:0 0 16px}.sum ul{margin:0;padding-inline-start:18px}.sum li::marker{color:#d9481f}
.grid{columns:2;column-gap:26px}
h1{margin:0;font-size:25px;line-height:1.2}h2{font-size:15px;margin:0 0 8px}.sub{color:#66503f}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}.stats div{background:#faf3ee;border-radius:8px;padding:10px 12px}.stats b{display:block;font-size:17px;line-height:1.4}
.chart{display:flex;align-items:end;gap:3px;height:130px;border-bottom:1px solid #d9c9bd;direction:ltr}.chart i{flex:1;background:#d9481f;border-radius:3px 3px 0 0}
.labels{display:flex;gap:3px;direction:ltr;margin-bottom:22px}.labels span{flex:1;text-align:center;font-size:10px;color:#66503f;white-space:nowrap}
section{margin-bottom:18px;break-inside:avoid}table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px solid #eee2d9}tr:nth-child(odd) td{background:#fdf9f6}td{padding-inline:6px}td:last-child{text-align:end;color:#66503f}h2{border-bottom:2px solid #d9481f;padding-bottom:3px}.sum h2{border:0}
</style><header><div><h1>${esc(d.title)}</h1><span class="sub">${esc(d.period)}</span></div><span class="sub">${esc(tr('فريم تايمر'))}</span></header>
${d.summary?.length ? `<div class="sum"><h2>${esc(tr('الخلاصة'))}</h2><ul>${d.summary.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
<div class="stats">${d.stats.map(([k, v]) => `<div><span class="sub">${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
<div class="chart">${d.chart.map((c) => `<i style="height:${c.value ? Math.max(2, (c.value / max) * 100) : 0}%"></i>`).join('')}</div>
<div class="labels">${d.chart.map((c, i) => `<span>${i % every ? '' : esc(c.label)}</span>`).join('')}</div>
<div class="grid">${d.tables
  .filter((t) => t.rows.length)
  .map((t) => `<section><h2>${esc(t.title)}</h2>${t.note ? `<p class="sub">${esc(t.note)}</p>` : ''}<table>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></section>`)
  .join('')}</div></html>`;
}

/** المال: كم وصلك، وكم تنتظر ومتى وكيف، وأين صرفت، ومن أي جهة. ومنها تخرج الفاتورة. */
import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Check, Copy, FileDown, FileText, Paperclip, Pencil, Plus, ReceiptText, Trash2, Wallet } from 'lucide-react';
import { IconPicker, Ico } from '@/components/Icons';
import { Card, Empty, Modal, PageHeader, Pills } from '@/components/ui';
import { copyText } from '@/pages/NotesPage';
import { ft } from '@/lib/bridge';
import { invoiceHtml, invoiceText, type Invoice } from '@/lib/invoice';
import { k, locale, nDays, tr } from '@/lib/i18n';
import { todayKey } from '@/store/storage';
import { CURRENCIES, groupSum, IN_CATEGORIES, money, newMoneyId, nextPay, OUT_CATEGORIES, summarize, useMoneyStore, type Client, type Entry, type PayEvery } from '@/store/useMoneyStore';
import { useAppStore } from '@/store/useAppStore';
import { useProjectStore } from '@/store/useProjectStore';

type Range = 'week' | 'month' | 'year' | 'all';
const DAY = 86_400_000;
const shortDate = (t: number) => new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
const fromInput = (v: string) => new Date(`${v}T12:00`).getTime();
const when = (t: number) => {
  const d = Math.round((new Date(todayKey(new Date(t))).getTime() - new Date(todayKey()).getTime()) / DAY);
  return d === 0 ? tr('اليوم') : d > 0 ? tr('بعد {0}', nDays(d)) : tr('متأخر {0}', nDays(-d));
};
const rangeStart = (r: Range): number => {
  const n = new Date();
  // الأسبوع يبدأ السبت كباقي البرنامج
  if (r === 'week') return new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 1) % 7)).getTime();
  if (r === 'month') return new Date(n.getFullYear(), n.getMonth(), 1).getTime();
  return r === 'year' ? new Date(n.getFullYear(), 0, 1).getTime() : 0;
};
const PALETTE = ['#ff7a45', '#4a9eed', '#5fb98a', '#f2b33d', '#a978f0', '#e8679b', '#2bb3a3', '#8c9bb0'];

const F = ({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) => (
  <label className={`flex min-w-0 flex-col gap-1 text-[12.5px] ${className}`}>
    <span className="text-muted">{label}</span>
    {children}
  </label>
);

export const blankEntry = (type: Entry['type'], currency: string): Entry => ({ id: newMoneyId(), type, title: '', amount: 0, currency, category: type === 'in' ? 'مشروع' : 'شراء جهاز', date: Date.now(), paidAt: type === 'out' ? Date.now() : undefined });

export function EntryEditor({ entry, onClose }: { entry: Entry; onClose(): void }) {
  const { clients, save, remove } = useMoneyStore();
  const projects = useProjectStore((s) => s.projects);
  const notify = useAppStore((s) => s.notify);
  const [e, setE] = useState(entry);
  const income = e.type === 'in';
  const known = useMoneyStore((s) => s.entries.some((x) => x.id === entry.id));
  const cats = income ? IN_CATEGORIES : OUT_CATEGORIES;
  const attach = async () => {
    const [file] = (await ft?.files.pickAny()) ?? [];
    if (file) setE((x) => ({ ...x, file }));
  };
  return (
    <Modal label={income ? tr('مبلغ لك') : tr('مبلغ صرفته')} onClose={onClose} width="max-w-xl">
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!(e.amount > 0)) return;
          save({ ...e, title: e.title.trim() || tr(e.category) });
          onClose();
        }}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
          <F label={tr('المبلغ')}><input autoFocus className="ft-input h-12! text-[20px]! font-semibold" type="number" min={0} step="any" inputMode="decimal" value={e.amount || ''} onChange={(x) => setE({ ...e, amount: +x.target.value })} /></F>
          <F label={tr('العملة')}><select className="ft-input h-12!" value={e.currency} onChange={(x) => setE({ ...e, currency: x.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></F>
        </div>
        <F label={income ? tr('مقابل ماذا؟') : tr('ماذا اشتريت أو طوّرت؟')}><input className="ft-input" dir="auto" value={e.title} onChange={(x) => setE({ ...e, title: x.target.value })} /></F>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr('الصنف')}>
          {cats.map((c) => <button key={c} type="button" role="radio" aria-checked={e.category === c} className={`ft-chip ${e.category === c ? 'border-accent! text-fg' : ''}`} onClick={() => setE({ ...e, category: c })}>{tr(c)}</button>)}
          {!cats.includes(e.category) && <span className="ft-chip border-accent!">{tr(e.category)}</span>}
          <input className="ft-input h-7! w-32! text-[12px]!" dir="auto" maxLength={30} placeholder={tr('صنف آخر…')} aria-label={tr('صنف آخر…')} onChange={(x) => x.target.value.trim() && setE({ ...e, category: x.target.value.trim() })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <F label={income ? tr('الجهة') : tr('مرتبط بجهة (اختياري)')}><select className="ft-input" value={e.clientId ?? ''} onChange={(x) => setE({ ...e, clientId: x.target.value || undefined, method: e.method || clients.find((c) => c.id === x.target.value)?.method })}><option value="">{tr('— بدون —')}</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></F>
          <F label={tr('المشروع')}><select className="ft-input" value={e.projectId ?? ''} onChange={(x) => setE({ ...e, projectId: x.target.value || undefined })}><option value="">{tr('— بدون —')}</option>{projects.filter((p) => !p.list).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></F>
          <F label={income && !e.paidAt ? tr('متى يصل؟') : tr('التاريخ')}><input type="date" className="ft-input" value={todayKey(new Date(e.paidAt ?? e.date))} onChange={(x) => x.target.value && setE({ ...e, date: fromInput(x.target.value), paidAt: e.paidAt && fromInput(x.target.value) })} /></F>
          <F label={income ? tr('كيف يصل؟') : tr('كيف دفعت؟')}><input className="ft-input" dir="auto" list="ft-methods" value={e.method ?? ''} placeholder={tr('نقداً، تحويل، محفظة…')} onChange={(x) => setE({ ...e, method: x.target.value })} /></F>
        </div>
        <datalist id="ft-methods">{[k('نقداً'), k('تحويل بنكي'), k('محفظة إلكترونية'), 'PayPal', 'Payoneer', 'Western Union', 'USDT'].map((m) => <option key={m} value={tr(m)} />)}</datalist>
        {income && <Pills<'wait' | 'paid'> label={tr('الحالة')} value={e.paidAt ? 'paid' : 'wait'} onChange={(v) => setE({ ...e, paidAt: v === 'paid' ? Date.now() : undefined })} options={[{ id: 'wait', label: tr('أنتظره') }, { id: 'paid', label: tr('وصل') }]} />}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="ft-btn" disabled={!ft} onClick={() => void attach()}><Paperclip size={14} />{e.file ? tr('غيّر الملف') : tr('أرفق فاتورة أو إيصالاً')}</button>
          {e.file && <button type="button" className="text-accent max-w-56 truncate text-[12.5px] hover:underline" dir="ltr" onClick={() => void ft?.files.openPath(e.file!)}>{e.file.split(/[\\/]/).pop()}</button>}
        </div>
        <div className="border-line flex items-center gap-2 border-t pt-3">
          {known && <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (notify(tr('حُذف السجل'), 'info', remove(e.id)), onClose())}><Trash2 size={14} />{tr('حذف')}</button>}
          <span className="flex-1" />
          <button type="button" className="ft-btn ft-btn-ghost" onClick={onClose}>{tr('إلغاء')}</button>
          <button type="submit" className="ft-btn ft-btn-primary" disabled={!(e.amount > 0)}><Check size={15} />{tr('حفظ')}</button>
        </div>
      </form>
    </Modal>
  );
}

const WEEKDAYS = Array.from({ length: 7 }, (_, d) => new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2026, 0, 4 + d)));
function ClientEditor({ client, onClose }: { client: Client; onClose(): void }) {
  const { saveClient, removeClient, clients } = useMoneyStore();
  const [c, setC] = useState(client);
  return (
    <Modal label={tr('جهة عمل')} onClose={onClose}>
      <form className="flex flex-col gap-3.5" onSubmit={(e) => (e.preventDefault(), c.name.trim() && (saveClient({ ...c, name: c.name.trim().slice(0, 80) }), onClose()))}>
        <div className="flex items-end gap-2">
          <IconPicker value={c.icon ?? 'video'} color={c.color} onChange={(icon) => setC({ ...c, icon })} />
          <F label={tr('الاسم')} className="flex-1"><input autoFocus className="ft-input" dir="auto" value={c.name} placeholder={tr('قناة، شركة، عميل…')} onChange={(e) => setC({ ...c, name: e.target.value })} /></F>
          <input type="color" className="h-9 w-10 cursor-pointer bg-transparent" value={c.color} aria-label={tr('اللون')} onChange={(e) => setC({ ...c, color: e.target.value })} />
        </div>
        <F label={tr('متى تدفع لك؟')}><Pills<PayEvery> label={tr('متى تدفع لك؟')} value={c.every} onChange={(every) => setC({ ...c, every, day: every === 'week' ? 4 : every === 'month' ? 1 : undefined })} options={[{ id: 'project', label: tr('بعد كل مشروع') }, { id: 'week', label: tr('كل أسبوع') }, { id: 'month', label: tr('كل شهر') }]} /></F>
        {c.every !== 'project' && (
          <div className="grid grid-cols-3 gap-3">
            <F label={tr('اليوم')}>{c.every === 'week' ? <select className="ft-input" value={c.day} onChange={(e) => setC({ ...c, day: +e.target.value })}>{WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}</select> : <input className="ft-input" type="number" min={1} max={28} value={c.day} onChange={(e) => setC({ ...c, day: Math.min(28, Math.max(1, +e.target.value || 1)) })} />}</F>
            <F label={tr('المبلغ المعتاد')}><input className="ft-input" type="number" min={0} step="any" value={c.amount ?? ''} onChange={(e) => setC({ ...c, amount: +e.target.value || undefined })} /></F>
            <F label={tr('العملة')}><select className="ft-input" value={c.currency} onChange={(e) => setC({ ...c, currency: e.target.value })}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></F>
          </div>
        )}
        <F label={tr('كيف يصلك المال؟')}><input className="ft-input" dir="auto" value={c.method} placeholder={tr('نقداً، تحويل، محفظة…')} onChange={(e) => setC({ ...c, method: e.target.value })} /></F>
        <F label={tr('ملاحظة')}><textarea className="ft-input min-h-16 py-2!" dir="auto" value={c.note} onChange={(e) => setC({ ...c, note: e.target.value })} /></F>
        <div className="flex gap-2">
          {clients.some((x) => x.id === c.id) && <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (removeClient(c.id), onClose(), useAppStore.getState().notify(tr('حُذفت الجهة، وسجلاتها باقية'), 'info', () => useMoneyStore.getState().saveClient(client)))}><Trash2 size={14} />{tr('حذف')}</button>}
          <span className="flex-1" />
          <button type="submit" className="ft-btn ft-btn-primary" disabled={!c.name.trim()}><Check size={15} />{tr('حفظ')}</button>
        </div>
      </form>
    </Modal>
  );
}

function InvoiceModal({ onClose, start }: { onClose(): void; start?: Entry }) {
  const { entries, clients, seller, payInfo, invoiceNo, set } = useMoneyStore();
  const notify = useAppStore((s) => s.notify);
  const [clientId, setClientId] = useState(start?.clientId ?? clients[0]?.id ?? '');
  const mine = entries.filter((e) => e.type === 'in' && (!clientId || e.clientId === clientId)).slice(0, 60);
  const [off, setOff] = useState<Set<string>>(() => new Set(start ? entries.filter((e) => e.id !== start.id).map((e) => e.id) : entries.filter((e) => e.paidAt).map((e) => e.id)));
  const [no, setNo] = useState(invoiceNo + 1);
  const [note, setNote] = useState('');
  const items = mine.filter((e) => !off.has(e.id));
  const v: Invoice = { no, date: Date.now(), seller, client: clients.find((c) => c.id === clientId)?.name ?? '', items, payInfo, note };
  const done = () => set({ invoiceNo: Math.max(invoiceNo, no) });
  const pdf = async () => {
    const res = await ft!.reports.savePdf(invoiceHtml(v), `${tr('فاتورة')} ${no}`);
    if (res.ok) (done(), notify(tr('حُفظت الفاتورة'), 'ok'));
    else if (res.error) notify(res.error, 'warn');
  };
  const saveTxt = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + invoiceText(v)], { type: 'text/plain;charset=utf-8' }));
    a.download = `${tr('فاتورة')} ${no}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    done();
  };
  return (
    <Modal label={tr('فاتورة')} onClose={onClose} width="max-w-4xl">
      <div className="grid grid-cols-2 gap-5">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-3">
            <F label={tr('إلى')}><select className="ft-input" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">{tr('كل الجهات')}</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></F>
            <F label={tr('الرقم')}><input className="ft-input" type="number" min={1} value={no} onChange={(e) => setNo(Math.max(1, +e.target.value || 1))} /></F>
          </div>
          <F label={tr('اسمك أو اسم عملك')}><input className="ft-input" dir="auto" value={seller} onChange={(e) => set({ seller: e.target.value })} /></F>
          <F label={tr('طريقة الدفع وبياناتها')}><textarea className="ft-input min-h-14 py-2!" dir="auto" value={payInfo} onChange={(e) => set({ payInfo: e.target.value })} /></F>
          <span className="text-muted text-[12.5px]">{tr('ما يدخل في الفاتورة')}</span>
          <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
            {mine.map((e) => (
              <li key={e.id}>
                <label className="hover:bg-hover flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px]">
                  <input type="checkbox" checked={!off.has(e.id)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(e.id)) n.add(e.id); return n; })} />
                  <span className="min-w-0 flex-1 truncate" dir="auto">{e.title}</span>
                  <span className="text-muted">{money(e.amount, e.currency)}</span>
                </label>
              </li>
            ))}
            {!mine.length && <li className="text-faint text-[13px]">{tr('أضف مبلغاً لك أولاً، ثم أصدر فاتورته.')}</li>}
          </ul>
          <F label={tr('ملاحظة أسفل الفاتورة')}><input className="ft-input" dir="auto" value={note} onChange={(e) => setNote(e.target.value)} /></F>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <iframe title={tr('معاينة الفاتورة')} sandbox="" srcDoc={invoiceHtml(v)} className="h-[420px] w-full rounded-lg bg-white" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="ft-btn ft-btn-primary" disabled={!items.length || !ft} onClick={() => void pdf()}><FileDown size={15} />PDF</button>
            <button type="button" className="ft-btn" disabled={!items.length} onClick={saveTxt}><FileText size={15} />{tr('ملف نصي')}</button>
            <button type="button" className="ft-btn" disabled={!items.length} onClick={() => (copyText(invoiceText(v)), done())}><Copy size={15} />{tr('انسخها نصاً')}</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Months({ entries, currency }: { entries: Entry[]; currency: string }) {
  const now = new Date();
  const data = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const s = summarize(entries, currency, d.getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1);
    return { label: d.toLocaleDateString(locale, { month: 'short' }), ...s };
  });
  const max = Math.max(1, ...data.flatMap((d) => [d.received, d.spent]));
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <span className="ft-section-title flex-1">{tr('آخر 12 شهراً')}</span>
        <span className="text-muted flex items-center gap-1.5 text-[12px]"><i className="h-2.5 w-2.5 rounded-sm bg-[#5fb98a]" />{tr('وصل')}</span>
        <span className="text-muted flex items-center gap-1.5 text-[12px]"><i className="h-2.5 w-2.5 rounded-sm bg-[#e07a5a]" />{tr('صُرف')}</span>
      </div>
      <div className="flex h-44 items-end gap-2">
        {data.map((d, i) => (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5" title={`${d.label}: ${tr('وصل')} ${money(d.received, currency)} · ${tr('صُرف')} ${money(d.spent, currency)}`}>
            <span className="border-line flex w-full flex-1 items-end justify-center gap-[3px] border-b">
              <span className="ft-grow w-[38%] rounded-t-[4px] bg-[#5fb98a]" style={{ height: d.received ? `max(3px, ${(d.received / max) * 100}%)` : 0, animationDelay: `${i * 35}ms` }} />
              <span className="ft-grow w-[38%] rounded-t-[4px] bg-[#e07a5a]" style={{ height: d.spent ? `max(3px, ${(d.spent / max) * 100}%)` : 0, animationDelay: `${i * 35 + 60}ms` }} />
            </span>
            <span className="text-faint w-full truncate text-center text-[11px]">{d.label}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Split({ title, rows, currency, empty }: { title: string; rows: Array<[string, number]>; currency: string; empty: string }) {
  const total = rows.reduce((a, r) => a + r[1], 0);
  return (
    <Card>
      <span className="ft-section-title">{title}</span>
      {rows.length ? (
        <ul className="flex flex-col gap-2.5">
          {rows.slice(0, 7).map(([label, n], i) => (
            <li key={label} className="flex flex-col gap-1 text-[13px]">
              <span className="flex items-baseline justify-between gap-2"><span className="truncate" dir="auto">{label}</span><span className="text-muted shrink-0 text-[12.5px]"><bdi>{money(n, currency)}</bdi> · {Math.round((n / total) * 100)}%</span></span>
              <span className="bg-hover h-2 overflow-hidden rounded-full"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(n / rows[0][1]) * 100}%`, background: PALETTE[i % PALETTE.length] }} /></span>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted text-[13px]">{empty}</p>}
    </Card>
  );
}

export function MoneyPage() {
  const { entries, clients, currency, set, save } = useMoneyStore();
  const projects = useProjectStore((s) => s.projects);
  const [range, setRange] = useState<Range>('month');
  const [tab, setTab] = useState<'all' | 'in' | 'out'>('all');
  const [entry, setEntry] = useState<Entry | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [invoice, setInvoice] = useState<Entry | true | null>(null);
  const from = rangeStart(range);
  const now = Date.now();
  const mine = useMemo(() => entries.filter((e) => e.currency === currency), [entries, currency]);
  const sum = summarize(mine, currency, from, now);
  const inRange = mine.filter((e) => (e.paidAt ?? (e.type === 'out' ? e.date : -1)) >= from && (e.paidAt || e.type === 'out'));
  const waiting = mine.filter((e) => e.type === 'in' && !e.paidAt).sort((a, b) => a.date - b.date);
  const list = [...mine].filter((e) => tab === 'all' || e.type === tab).filter((e) => range === 'all' || (e.paidAt ?? e.date) >= from).sort((a, b) => (b.paidAt ?? b.date) - (a.paidAt ?? a.date));
  const others = [...new Set(entries.map((e) => e.currency))].filter((c) => c !== currency);
  const name = (id?: string) => clients.find((c) => c.id === id)?.name;
  const stats = [
    { label: tr('وصلك'), value: sum.received, color: '#5fb98a' },
    { label: tr('تنتظره'), value: sum.waiting, color: '#f2b33d', hint: sum.late > 0 ? tr('منه {0} متأخر', money(sum.late, currency)) : undefined },
    { label: tr('صرفته'), value: sum.spent, color: '#e07a5a' },
    { label: tr('الباقي لك'), value: sum.received - sum.spent, color: 'var(--ft-accent)' },
  ];
  const newClient = (): Client => ({ id: newMoneyId('c'), name: '', color: PALETTE[clients.length % PALETTE.length], icon: 'video', every: 'project', currency, method: '', note: '' });

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 *:shrink-0">
      <PageHeader title={tr('المال')} subtitle={others.length ? tr('عندك سجلات بعملات أخرى: {0}', others.join('، ')) : tr('كل شيء على جهازك فقط')}>
        <select className="ft-input w-24!" value={currency} aria-label={tr('العملة')} onChange={(e) => set({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        <Pills<Range> label={tr('المدة')} value={range} onChange={setRange} options={[{ id: 'week', label: tr('أسبوع') }, { id: 'month', label: tr('شهر') }, { id: 'year', label: tr('سنة') }, { id: 'all', label: tr('الكل') }]} />
        <button type="button" className="ft-btn" onClick={() => setInvoice(true)}><ReceiptText size={15} />{tr('فاتورة')}</button>
        <button type="button" className="ft-btn" onClick={() => setEntry(blankEntry('out', currency))}><ArrowUpRight size={15} className="text-[#e07a5a]" />{tr('صرفت')}</button>
        <button type="button" className="ft-btn ft-btn-primary" onClick={() => setEntry(blankEntry('in', currency))}><ArrowDownLeft size={15} />{tr('مبلغ لي')}</button>
      </PageHeader>

      <div className="ft-stagger grid grid-cols-4 gap-3" key={`${range}${currency}`}>
        {stats.map((s) => (
          <div key={s.label} className="ft-glass ft-lift flex flex-col gap-1 overflow-hidden px-4 py-3.5" style={{ borderInlineStart: `4px solid ${s.color}` }}>
            <span className="text-muted text-[12.5px]">{s.label}</span>
            <span className="truncate text-[21px] font-semibold" title={money(s.value, currency)}>{money(s.value, currency)}</span>
            <span className="text-warn h-4 text-[11.5px]">{s.hint}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start gap-4">
        <div className="flex flex-col gap-4">
          {waiting.length > 0 && (
            <Card>
              <span className="ft-section-title flex items-center gap-1.5"><CalendarClock size={15} />{tr('في الطريق إليك')}</span>
              <ul className="flex flex-col gap-1.5">
                {waiting.map((e) => (
                  <li key={e.id} className="ft-inset flex items-center gap-3 px-3 py-2.5">
                    <button type="button" className="flex min-w-0 flex-1 flex-col text-start" onClick={() => setEntry(e)}>
                      <span className="truncate text-[14px] font-medium" dir="auto">{e.title}</span>
                      <span className="text-muted truncate text-[12px]">{[name(e.clientId), e.method].filter(Boolean).map((x) => `\u2068${x}\u2069`).join(' · ')}</span>
                    </button>
                    <span className="flex flex-col items-end"><span className="text-[14px] font-semibold">{money(e.amount, e.currency)}</span><span className={`text-[12px] ${e.date < now - DAY ? 'text-danger' : 'text-muted'}`}>{when(e.date)}</span></span>
                    <button type="button" className="ft-btn h-8!" onClick={() => (save({ ...e, paidAt: Date.now() }), useAppStore.getState().notify(tr('وصل {0}', money(e.amount, e.currency)), 'ok', () => save(e)))}><Check size={14} />{tr('وصل')}</button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Months entries={mine} currency={currency} />
          <Card>
            <div className="flex items-center gap-2">
              <span className="ft-section-title flex-1">{tr('السجل')}</span>
              <Pills<'all' | 'in' | 'out'> label={tr('السجل')} value={tab} onChange={setTab} options={[{ id: 'all', label: tr('الكل') }, { id: 'in', label: tr('لي') }, { id: 'out', label: tr('صرفته') }]} />
            </div>
            {list.length ? (
              <ul className="flex flex-col">
                {list.slice(0, 100).map((e) => (
                  <li key={e.id} className="border-line group flex items-center gap-3 border-b py-2.5 last:border-0">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${e.type === 'in' ? 'bg-[#5fb98a]/15 text-[#5fb98a]' : 'bg-[#e07a5a]/15 text-[#e07a5a]'}`}>{e.type === 'in' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span>
                    <button type="button" className="flex min-w-0 flex-1 flex-col text-start" onClick={() => setEntry(e)}>
                      <span className="truncate text-[14px]" dir="auto">{e.title}</span>
                      <span className="text-muted truncate text-[12px]">{[tr(e.category), name(e.clientId), projects.find((p) => p.id === e.projectId)?.name, shortDate(e.paidAt ?? e.date)].filter(Boolean).map((x) => `\u2068${x}\u2069`).join(' · ')}</span>
                    </button>
                    {e.file && <button type="button" className="text-muted hover:text-accent" aria-label={tr('افتح الملف')} title={tr('افتح الملف')} onClick={() => void ft?.files.openPath(e.file!)}><Paperclip size={14} /></button>}
                    {e.type === 'in' && !e.paidAt && <span className="ft-chip text-warn!">{tr('منتظر')}</span>}
                    <span className={`shrink-0 text-[14px] font-semibold ${e.type === 'in' ? 'text-ok' : ''}`}>{e.type === 'out' ? '−' : '+'}{money(e.amount, e.currency)}</span>
                    {e.type === 'in' && <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" aria-label={tr('أصدر فاتورة')} title={tr('أصدر فاتورة')} onClick={() => setInvoice(e)}><ReceiptText size={14} /></button>}
                  </li>
                ))}
              </ul>
            ) : <Empty icon={<Wallet size={26} />} title={tr('لا سجلات في هذه المدة')} text={tr('سجّل أول مبلغ وصلك أو تنتظره، أو شيئاً اشتريته.')} />}
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex items-center"><span className="ft-section-title flex-1">{tr('جهات العمل')}</span><button type="button" className="ft-btn h-8!" onClick={() => setClient(newClient())}><Plus size={14} />{tr('جهة')}</button></div>
            {clients.length ? (
              <ul className="flex flex-col gap-2">
                {clients.map((c) => {
                  const next = nextPay(c);
                  const s = summarize(mine.filter((e) => e.clientId === c.id), currency, from, now);
                  return (
                    <li key={c.id} className="ft-inset flex flex-col gap-1.5 p-3">
                      <button type="button" className="group flex items-center gap-2.5 text-start" onClick={() => setClient(c)}>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ color: c.color, background: `color-mix(in srgb, ${c.color} 18%, transparent)` }}><Ico name={c.icon} size={17} /></span>
                        <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold" dir="auto">{c.name}</span>
                        <Pencil size={13} className="text-faint opacity-0 group-hover:opacity-100" />
                      </button>
                      <span className="text-muted text-[12.5px]">{tr('وصل {0}', money(s.received, currency))}{s.waiting > 0 && ` · ${tr('تنتظر {0}', money(s.waiting, currency))}`}</span>
                      {next && (
                        <span className="flex flex-wrap items-center gap-2 text-[12.5px]">
                          <span className="text-muted">{tr('الدفعة القادمة')}: {shortDate(next)} ({when(next)})</span>
                          {!!c.amount && !entries.some((e) => e.clientId === c.id && todayKey(new Date(e.date)) === todayKey(new Date(next))) && <button type="button" className="text-accent hover:underline" onClick={() => save({ ...blankEntry('in', c.currency), title: tr('دفعة {0}', c.name), amount: c.amount!, category: 'راتب', clientId: c.id, method: c.method, date: next })}>{tr('سجّلها منتظَرة')}</button>}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-muted text-[13px] leading-relaxed">{tr('أضف كل قناة أو شركة أو عميل: متى يدفع، وكيف يصلك المال، وكم المعتاد.')}</p>}
          </Card>
          <Split title={tr('أين ذهب المال؟')} currency={currency} rows={groupSum(inRange.filter((e) => e.type === 'out'), (e) => tr(e.category))} empty={tr('لم تصرف شيئاً في هذه المدة.')} />
          <Split title={tr('من أين جاء؟')} currency={currency} rows={groupSum(inRange.filter((e) => e.type === 'in'), (e) => name(e.clientId) ?? tr(e.category))} empty={tr('لم يصل شيء في هذه المدة.')} />
        </div>
      </div>
      {entry && <EntryEditor key={entry.id} entry={entry} onClose={() => setEntry(null)} />}
      {client && <ClientEditor key={client.id} client={client} onClose={() => setClient(null)} />}
      {invoice && <InvoiceModal start={invoice === true ? undefined : invoice} onClose={() => setInvoice(null)} />}
    </div>
  );
}

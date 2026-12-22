/** المال: جهات العمل، ما وصل وما يُنتظر، وما صُرف (شراء، تطوير، تحسين…). كله على جهازك، ولا تُجمع عملتان معاً. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { k, locale } from '@/lib/i18n';
import type { ID } from '@/types/app';
import { persistStorage } from './storage';

export type PayEvery = 'project' | 'week' | 'month';
export interface Client {
  id: ID;
  name: string;
  color: string;
  icon?: string;
  /** متى تدفع عادةً، وفي أي يوم (0-6 للأسبوع، 1-28 للشهر)، وكم */
  every: PayEvery;
  day?: number;
  amount?: number;
  currency: string;
  /** كيف تصل: زين كاش، تحويل، نقداً… */
  method: string;
  note: string;
}
export interface Entry {
  id: ID;
  type: 'in' | 'out';
  title: string;
  amount: number;
  currency: string;
  category: string;
  /** يوم العملية أو الاستحقاق */
  date: number;
  /** المبلغ وصل أو صُرف؛ بدونه = منتظر */
  paidAt?: number;
  clientId?: ID;
  projectId?: ID;
  method?: string;
  note?: string;
  /** ملف فاتورة مرفق */
  file?: string;
}
interface MoneyState {
  currency: string;
  clients: Client[];
  entries: Entry[];
  /** بيانات الفاتورة: الاسم وطريقة الدفع وآخر رقم */
  seller: string;
  payInfo: string;
  invoiceNo: number;
  set(p: Partial<Pick<MoneyState, 'currency' | 'seller' | 'payInfo' | 'invoiceNo'>>): void;
  saveClient(c: Client): void;
  removeClient(id: ID): void;
  save(e: Entry): void;
  /** يرجع دالة تراجع */
  remove(id: ID): () => void;
}

export const CURRENCIES = ['IQD', 'SAR', 'KWD', 'BHD', 'AED', 'QAR', 'OMR', 'JOD', 'EGP', 'TRY', 'USD', 'EUR', 'GBP'];
export const IN_CATEGORIES = [k('مشروع'), k('راتب'), k('هدية'), k('أخرى')];
export const OUT_CATEGORIES = [k('شراء جهاز'), k('تطوير وتعلّم'), k('تحسين مكان العمل'), k('اشتراكات وبرامج'), k('مواصلات'), k('أكل'), k('بيت'), k('أخرى')];
export const newMoneyId = (p = 'm'): ID => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const amountOf = (n: number) => Math.min(1e12, Math.max(0, Math.round((Number(n) || 0) * 1000) / 1000));

export const useMoneyStore = create<MoneyState>()(
  persist(
    (set, get) => ({
      currency: 'IQD',
      clients: [],
      entries: [],
      seller: '',
      payInfo: '',
      invoiceNo: 0,
      set: (p) => set(p),
      saveClient: (c) => set((s) => ({ clients: s.clients.some((x) => x.id === c.id) ? s.clients.map((x) => (x.id === c.id ? c : x)) : [...s.clients, c] })),
      removeClient: (id) => set((s) => ({ clients: s.clients.filter((c) => c.id !== id) })),
      save: (e) => {
        const clean = { ...e, title: e.title.trim().slice(0, 120), amount: amountOf(e.amount), note: e.note?.slice(0, 500) };
        set((s) => ({ entries: s.entries.some((x) => x.id === e.id) ? s.entries.map((x) => (x.id === e.id ? clean : x)) : [clean, ...s.entries] }));
      },
      remove(id) {
        const old = get().entries.find((e) => e.id === id);
        set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
        return () => old && set((s) => (s.entries.some((e) => e.id === id) ? s : { entries: [old, ...s.entries] }));
      },
    }),
    {
      name: 'ft-money-v1',
      storage: persistStorage<Partial<MoneyState>>(),
      partialize: ({ currency, clients, entries, seller, payInfo, invoiceNo }) => ({ currency, clients, entries, seller, payInfo, invoiceNo }),
    },
  ),
);

export const money = (n: number, currency: string): string => new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: n % 1 ? 3 : 0, minimumFractionDigits: 0 }).format(n).replace(/[A-Z]+(?=[$£])/, '');

export interface Summary {
  received: number;
  waiting: number;
  late: number;
  spent: number;
}
/** ملخص عملة واحدة بين تاريخين؛ المنتظر والمتأخر لا يتقيّدان بالمدة */
export function summarize(entries: Entry[], currency: string, from: number, to: number, now = Date.now()): Summary {
  const s: Summary = { received: 0, waiting: 0, late: 0, spent: 0 };
  for (const e of entries) {
    if (e.currency !== currency) continue;
    if (e.type === 'in' && !e.paidAt) {
      s.waiting += e.amount;
      if (e.date < now) s.late += e.amount;
    } else {
      const at = e.paidAt ?? e.date;
      if (at < from || at > to) continue;
      if (e.type === 'in') s.received += e.amount;
      else s.spent += e.amount;
    }
  }
  return s;
}
/** مجموع كل مجموعة (صنف، جهة…) مرتباً من الأكبر */
export function groupSum(entries: Entry[], key: (e: Entry) => string): Array<[string, number]> {
  const m = new Map<string, number>();
  for (const e of entries) m.set(key(e), (m.get(key(e)) ?? 0) + e.amount);
  return [...m].sort((a, b) => b[1] - a[1]);
}
/** موعد الدفعة القادمة لجهة تدفع أسبوعياً أو شهرياً */
export function nextPay(c: Pick<Client, 'every' | 'day'>, now = new Date()): number | null {
  if (c.every === 'project' || c.day === undefined) return null;
  const at = (d: number) => new Date(now.getFullYear(), now.getMonth(), d, 12).getTime();
  if (c.every === 'week') return at(now.getDate() + ((c.day - now.getDay() + 7) % 7));
  return now.getDate() <= c.day ? at(c.day) : new Date(now.getFullYear(), now.getMonth() + 1, c.day, 12).getTime();
}

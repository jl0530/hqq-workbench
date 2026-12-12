import type { ExpenseRecord } from '../types/finance.js';

export const cents = (amount: number) => Math.round(amount * 100);
type Month = { cents: number; count: number; sorted?: ExpenseRecord[] };
type Bucket = { due: string; cents: number; count: number; mixed: boolean };
export type CardMonths = Map<string, Bucket>;
interface Index {
  length: number;
  spending: Map<string, Month>;
  cards: Map<string, CardMonths>;
  positions?: { length: number; ids: Map<string, number> };
}

// 以不可变流水数组作为版本。索引不写入备份，也不引用旧版数组。
const cache = new WeakMap<ExpenseRecord[], Index>();

export function expenseIndex(rows: ExpenseRecord[]): Index {
  const hit = cache.get(rows);
  if (hit && hit.length === rows.length) return hit;
  const spending = new Map<string, Month>();
  const cards = new Map<string, CardMonths>();
  for (const e of rows) {
    const ym = e.date.slice(0, 7);
    const amount = cents(e.amount);
    const month = spending.get(ym);
    if (month) { month.cents += amount; month.count++; }
    else spending.set(ym, { cents: amount, count: 1 });
    if (!e.creditDueDate || e.paymentId === 'cash') continue;
    let months = cards.get(e.paymentId);
    if (!months) cards.set(e.paymentId, months = new Map());
    const dueYm = e.creditDueDate.slice(0, 7);
    const bucket = months.get(dueYm);
    if (!bucket) months.set(dueYm, { due: e.creditDueDate, cents: amount, count: 1, mixed: false });
    else {
      bucket.cents += amount;
      bucket.count++;
      if (e.creditDueDate !== bucket.due) bucket.mixed = true;
      if (e.creditDueDate < bucket.due) bucket.due = e.creditDueDate;
    }
  }
  const index = { length: rows.length, spending, cards };
  cache.set(rows, index);
  return index;
}

export function monthSpending(rows: ExpenseRecord[], ym: string) {
  return (expenseIndex(rows).spending.get(ym)?.cents ?? 0) / 100;
}

export function positionOf(rows: ExpenseRecord[], id: string) {
  const index = expenseIndex(rows);
  // 头部连续新增时复用旧位置表，只检查新追加的短前缀。
  if (!index.positions || rows.length - index.positions.length > 256) {
    const ids = new Map<string, number>();
    for (let i = 0; i < rows.length; i++) ids.set(rows[i]!.id, i);
    index.positions = { length: rows.length, ids };
  }
  const prefix = rows.length - index.positions.length;
  for (let i = 0; i < prefix; i++) if (rows[i]!.id === id) return i;
  const pos = index.positions.ids.get(id);
  return pos === undefined ? -1 : pos + prefix;
}

/** 单笔增删改只复制触及的月份和卡片。混合到期日移除最早一笔时回退到完整重建。 */
export function updateIndex(rows: ExpenseRecord[], next: ExpenseRecord[], old?: ExpenseRecord, rec?: ExpenseRecord) {
  const base = expenseIndex(rows);
  const spending = new Map(base.spending);
  const cards = new Map(base.cards);
  function change(e: ExpenseRecord, sign: number) {
    const ym = e.date.slice(0, 7);
    const month = spending.get(ym);
    const count = (month?.count ?? 0) + sign;
    const delta = cents(e.amount) * sign;
    if (count) spending.set(ym, { cents: (month?.cents ?? 0) + delta, count });
    else spending.delete(ym);
    if (!e.creditDueDate || e.paymentId === 'cash') return true;
    const months = new Map(cards.get(e.paymentId));
    const dueYm = e.creditDueDate.slice(0, 7);
    const bill = months.get(dueYm);
    if (sign < 0 && bill?.mixed && bill.due === e.creditDueDate) return false;
    const n = (bill?.count ?? 0) + sign;
    if (n) months.set(dueYm, {
      count: n, cents: (bill?.cents ?? 0) + delta,
      due: bill && bill.due < e.creditDueDate ? bill.due : e.creditDueDate,
      mixed: !!bill && (bill.mixed || bill.due !== e.creditDueDate),
    });
    else months.delete(dueYm);
    cards.set(e.paymentId, months);
    return true;
  }
  if (old && !change(old, -1)) return;
  if (rec) change(rec, 1);
  cache.set(next, { length: next.length, cards, spending, positions: rec ? base.positions : undefined });
}

import type { AppState, CreditAccount } from '../types/finance.js';
import { addMonths, daysInMonth, toYm } from '../workbench/dates.js';

import { cents, expenseIndex, type CardMonths } from './expenseIndex.js';
export { cents };
const onDay = (ym: string, day: number) =>
  ym + '-' + String(Math.min(daysInMonth(ym), day)).padStart(2, '0');

// 同一卡在一个自然月只可能落入两个账期。批量导入时复用月末及跨年计算。
type Terms = Pick<CreditAccount, 'billDay' | 'dueDay'>;
const cycles = new WeakMap<Terms, { ym: string; billDay: number; dueDay: number; close: string; early: string; late: string }>();

/** 账单日当天计入本期；还款日不大于账单日时顺延一月，短月截到月末。 */
export function creditDueDate(date: string, card: Terms) {
  const ym = date.slice(0, 7);
  const { billDay, dueDay } = card;
  let cycle = cycles.get(card);
  if (!cycle || cycle.ym !== ym || cycle.billDay !== billDay || cycle.dueDay !== dueDay) {
    const dueYm = dueDay > billDay ? ym : addMonths(ym, 1);
    cycle = { ym, billDay, dueDay, close: onDay(ym, billDay),
      early: onDay(dueYm, dueDay), late: onDay(addMonths(dueYm, 1), dueDay) };
    cycles.set(card, cycle);
  }
  return date <= cycle.close ? cycle.early : cycle.late;
}

export interface Statement {
  ym: string;
  due: string;
  amount: number;
  paid: number;
  outstanding: number;
  offset: number;
}

type Ledger = { bills: Statement[]; balance: number; surplus: number };
const ledgers = new WeakMap<CreditAccount, { months?: CardMonths; openingYm: string; ledger: Ledger }>();

export function creditLedger(fin: AppState, card: CreditAccount, fallback?: string): Ledger {
  const months = expenseIndex(fin.expenses).cards.get(card.id);
  const openingYm = card.openingYm ?? fallback ?? toYm(new Date());
  const cached = ledgers.get(card);
  if (cached && cached.months === months && cached.openingYm === openingYm) return cached.ledger;
  const opening = cents(card.openingAmount ?? card.usedAmount);
  const keys = new Set([...(months?.keys() ?? []), ...Object.keys(card.payments ?? {})]);
  if (opening) keys.add(openingYm);
  const split = new Map<string, Map<string, number>>();
  const openingDue = onDay(openingYm, card.dueDay);
  const splitOpening = !!opening && !!months?.has(openingYm) && months.get(openingYm)?.due !== openingDue;
  if (months && (splitOpening || [...months.values()].some(row => row.mixed))) {
    for (const e of fin.expenses) {
      if (e.paymentId !== card.id || !e.creditDueDate) continue;
      const ym = e.creditDueDate.slice(0, 7);
      if (!months.get(ym)?.mixed && !(splitOpening && ym === openingYm)) continue;
      const dates = split.get(ym) ?? new Map<string, number>();
      dates.set(e.creditDueDate, (dates.get(e.creditDueDate) ?? 0) + cents(e.amount));
      split.set(ym, dates);
    }
  }
  let surplus = 0;
  const bills: Statement[] = [];
  for (const ym of [...keys].sort()) {
    const row = months?.get(ym);
    const amount = (row?.cents ?? 0) + (ym === openingYm ? opening : 0);
    const paid = cents(card.payments?.[ym] ?? 0);
    surplus += Math.max(0, paid - amount);
    bills.push({ ym, due: row?.due ?? onDay(ym, card.dueDay), amount: amount / 100, paid: paid / 100,
      outstanding: Math.max(0, amount - paid) / 100, offset: 0 });
  }
  // 修改或删除已还消费后，多还的金额优先抵扣最早的未还款项。
  let balance = 0;
  for (const bill of bills) {
    const unpaid = cents(bill.outstanding);
    const offset = Math.min(surplus, unpaid);
    surplus -= offset;
    bill.offset = offset / 100;
    bill.outstanding = (unpaid - offset) / 100;
    const dates = split.get(bill.ym);
    if (dates && bill.outstanding > 0) {
      let applied = cents(bill.paid) + offset;
      if (bill.ym === openingYm && opening) {
        const due = onDay(openingYm, card.dueDay);
        dates.set(due, (dates.get(due) ?? 0) + opening);
      }
      for (const due of [...dates.keys()].sort()) {
        applied -= dates.get(due)!;
        if (applied < 0) { bill.due = due; break; }
      }
    }
    balance += unpaid - offset;
  }
  const ledger = { bills, balance: balance / 100, surplus: surplus / 100 };
  ledgers.set(card, { months, openingYm, ledger });
  return ledger;
}

/** 旧版余额包含历史流水。仅迁移期初，不重放旧消费。 */
export function reconcileCredit(fin: AppState, fallback = toYm(new Date())): AppState {
  let changed = false;
  const creditAccounts = fin.creditAccounts.map(original => {
    let card = original;
    if (original.openingAmount == null || !original.openingYm) {
      const openingYm = original.openingYm || fallback;
      const openingAmount = original.openingAmount ?? original.usedAmount;
      const settled = fin.paidCalendarItems[openingYm + '__ev-cc-' + card.id];
      card = { ...card, openingAmount, openingYm,
        ...(settled && openingAmount && !card.payments ? { payments: { [openingYm]: openingAmount } } : {}) };
    }
    const { balance } = creditLedger(fin, card, fallback);
    if (balance !== card.usedAmount) {
      const updated = { ...card, usedAmount: balance };
      ledgers.set(updated, ledgers.get(card)!);
      card = updated;
    }
    if (original !== card) changed = true;
    return card;
  });
  return changed ? { ...fin, creditAccounts } : fin;
}

/** 设置该期累计实还金额，重复提交相同金额不会再次扣款。 */
export function setCreditPaid(state: AppState, id: string, ym: string, amount: number): AppState {
  const fin = reconcileCredit(state);
  const card = fin.creditAccounts.find(c => c.id === id);
  if (!card || !Number.isSafeInteger(cents(amount)) || amount < 0 || cents(amount) / 100 !== amount) return state;
  const ledger = creditLedger(fin, card);
  const index = ledger.bills.findIndex(b => b.ym === ym);
  const bill = ledger.bills[index];
  if (!bill || cents(amount) > cents(bill.amount)) return state;
  if (bill.paid === amount) return fin;
  const payments = { ...card.payments };
  if (amount) payments[ym] = cents(amount) / 100;
  else delete payments[ym];
  const updated = { ...card, payments };
  // 信用卡以 payments 为准。旧日历标记只在撤销结清时清理，不为每笔还款复制历史标记。
  const key = ym + '__ev-cc-' + id;
  let paidCalendarItems = fin.paidCalendarItems;
  if (paidCalendarItems[key] && amount !== bill.amount) {
    paidCalendarItems = { ...paidCalendarItems };
    delete paidCalendarItems[key];
  }
  const next = { ...fin, paidCalendarItems, creditAccounts: fin.creditAccounts.map(c => c === card ? updated : c) };
  // 多付或抵扣可能影响其他期，必须重新分摊。普通还款只触及这一期。
  if ((card.openingAmount && ym === card.openingYm) ||
      expenseIndex(fin.expenses).cards.get(id)?.get(ym)?.mixed || ledger.surplus || bill.paid > bill.amount || ledger.bills.some(b => b.offset > 0)) return reconcileCredit(next);
  const bills = ledger.bills.slice();
  bills[index] = { ...bill, paid: amount, outstanding: (cents(bill.amount) - cents(amount)) / 100 };
  updated.usedAmount = (cents(ledger.balance) + cents(bill.paid) - cents(amount)) / 100;
  ledgers.set(updated, { ...ledgers.get(card)!, ledger: { bills, balance: updated.usedAmount, surplus: 0 } });
  return next;
}

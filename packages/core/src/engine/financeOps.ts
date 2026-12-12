import { cents, creditDueDate, reconcileCredit } from './credit.js';
import { expenseIndex, positionOf, updateIndex } from './expenseIndex.js';
export { monthSpending } from './expenseIndex.js';
import type { AppState, ExpenseRecord } from '../types/finance.js';

/**
 * 财智数据的纯函数修改操作。每个函数都返回新的 AppState，不修改传入的对象。
 * 规则（见交接卡"单一数据源强联动"）：
 * - 用信用卡/花呗等记一笔花销，自动累加该账户的待还金额；删除或修改记录时自动回退。
 */

/** 可以逐条增删改的列表字段 */
export type FinListKey =
  | 'assets'
  | 'goldHoldings'
  | 'fxAccounts'
  | 'loans'
  | 'insurancePolicies'
  | 'educationCourses'
  | 'annualExpenses'
  | 'creditAccounts';

type ItemOf<K extends FinListKey> = AppState[K][number];

export function upsertItem<K extends FinListKey>(state: AppState, key: K, item: ItemOf<K>): AppState {
  const list = state[key] as ItemOf<K>[];
  const exists = list.some((x) => x.id === item.id);
  const next = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
  const result = { ...state, [key]: next };
  return key === 'creditAccounts' ? reconcileCredit(result) : result;
}

export function removeItem<K extends FinListKey>(state: AppState, key: K, id: string): AppState {
  let next: AppState = { ...state, [key]: (state[key] as ItemOf<K>[]).filter((x) => x.id !== id) };
  // 删除信用账户时，原来用它支付的记录改为"现金"，避免指向不存在的账户
  if (key === 'creditAccounts') {
    next = {
      ...next,
      expenses: next.expenses.map((e) => (e.paymentId === id ? { ...e, creditDueDate: undefined, paymentId: 'cash', paymentName: '现金/借记卡' } : e)),
    };
  }
  return next;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** 一次建索引批量合并，避免每条记录复制整个流水数组。 */
export function saveExpenses(state: AppState, records: ExpenseRecord[]): AppState {
  if (!records.length) return state;
  const fin = reconcileCredit(state);
  const cards = new Map(fin.creditAccounts.map(c => [c.id, c]));
  function prepare(rec: ExpenseRecord, old?: ExpenseRecord) {
    const card = cards.get(rec.paymentId);
    const sameCard = old?.paymentId === rec.paymentId;
    if (old && !old.creditDueDate) {
      const legacy = cards.get(old.paymentId);
      if (legacy) {
        const delta = (sameCard ? cents(rec.amount) : 0) - cents(old.amount);
        cards.set(legacy.id, { ...legacy, openingAmount: Math.max(0, cents(legacy.openingAmount!) + delta) / 100 });
        if (sameCard) return { ...rec, creditDueDate: undefined };
      }
    }
    if (!card) return rec.creditDueDate ? { ...rec, creditDueDate: undefined } : rec;
    const due = sameCard && old?.date === rec.date && old.creditDueDate
      ? old.creditDueDate : creditDueDate(rec.date, card);
    return { ...rec, creditDueDate: due };
  }
  if (records.length === 1) {
    const record = records[0]!;
    const pos = positionOf(fin.expenses, record.id);
    const old = fin.expenses[pos];
    const rec = prepare(record, old);
    const expenses = old ? fin.expenses.slice() : [rec].concat(fin.expenses);
    if (old) expenses[pos] = rec;
    updateIndex(fin.expenses, expenses, old, rec);
    return reconcileCredit({ ...fin, creditAccounts: [...cards.values()], expenses });
  }
  const updates = new Map<string, ExpenseRecord>();
  for (const r of records) updates.set(r.id, r);
  const existing = fin.expenses.map(old => {
    const rec = updates.get(old.id);
    if (!rec) return old;
    updates.delete(old.id);
    return prepare(rec, old);
  });
  const added = Array.from(updates.values(), rec => prepare(rec)).reverse();
  return reconcileCredit({ ...fin, creditAccounts: [...cards.values()], expenses: added.concat(existing) });
}

export function saveExpense(state: AppState, rec: ExpenseRecord): AppState {
  return saveExpenses(state, [rec]);
}

export function deleteExpense(state: AppState, id: string): AppState {
  const pos = positionOf(state.expenses, id);
  const old = state.expenses[pos];
  if (!old) return state;
  const fin = reconcileCredit(state);
  const creditAccounts = old.creditDueDate ? fin.creditAccounts : fin.creditAccounts.map(c => c.id !== old.paymentId ? c :
    { ...c, openingAmount: Math.max(0, cents(c.openingAmount!) - cents(old.amount)) / 100 });
  const expenses = fin.expenses.slice();
  expenses.splice(pos, 1);
  updateIndex(fin.expenses, expenses, old);
  return reconcileCredit({ ...fin, creditAccounts, expenses });
}

export function expenseCount(state: AppState, ym: string) {
  return expenseIndex(state.expenses).spending.get(ym)?.count ?? 0;
}

export function expensesInMonth(state: AppState, ym: string) {
  const month = expenseIndex(state.expenses).spending.get(ym);
  if (!month) return [];
  month.sorted ??= state.expenses.filter(e => e.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date));
  return month.sorted.slice();
}

export function expenseSummary(state: AppState, ym: string) {
  const list = expensesInMonth(state, ym);
  const total = round2(list.reduce((s, e) => s + e.amount, 0));
  const byCategory = new Map<string, number>();
  const byNature = new Map<string, number>();
  for (const e of list) {
    byCategory.set(e.category, round2((byCategory.get(e.category) ?? 0) + e.amount));
    byNature.set(e.nature, round2((byNature.get(e.nature) ?? 0) + e.amount));
  }
  const budget = Number(state.profile.monthlyExpenseBudget) || 0;
  return {
    total,
    count: list.length,
    budget,
    budgetPct: budget > 0 ? Math.round((total / budget) * 100) : 0,
    byCategory: [...byCategory.entries()].sort((a, b) => b[1] - a[1]),
    byNature: [...byNature.entries()].sort((a, b) => b[1] - a[1]),
  };
}

/** 空白财智数据：用户选择"开始录入我自己的数据"时使用 */
export function createEmptyFinanceState(): AppState {
  return {
    profile: {
      monthlySalary: 0,
      annualBonus: 0,
      monthlyGjjIncome: 0,
      childSupportMonthly: 0,
      monthlySideIncome: 0,
      liquidCash: 0,
      monthlyExpenseBudget: 0,
      safeYieldRate: 2,
    },
    market: { goldPriceCny: 785.4, usdToCny: 7.1, hkdToCny: 0.91 },
    assets: [],
    goldHoldings: [],
    fxAccounts: [],
    loans: [],
    mortgageSchedule: [],
    insurancePolicies: [],
    educationCourses: [],
    annualExpenses: [],
    creditAccounts: [],
    expenses: [],
    paidCalendarItems: {},
    settings: { includeSavingsPolicyInAssets: true },
  };
}

export const EXPENSE_CATEGORIES = ['餐饮', '买菜', '交通', '购物', '居家', '孩子', '医疗', '学习', '娱乐', '人情', '旅行', '其他'];

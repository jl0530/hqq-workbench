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
  return { ...state, [key]: next };
}

export function removeItem<K extends FinListKey>(state: AppState, key: K, id: string): AppState {
  let next: AppState = { ...state, [key]: (state[key] as ItemOf<K>[]).filter((x) => x.id !== id) };
  // 删除信用账户时，原来用它支付的记录改为"现金"，避免指向不存在的账户
  if (key === 'creditAccounts') {
    next = {
      ...next,
      expenses: next.expenses.map((e) => (e.paymentId === id ? { ...e, paymentId: 'cash', paymentName: '现金/借记卡' } : e)),
    };
  }
  return next;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function adjustCredit(state: AppState, accountId: string, delta: number): AppState {
  if (accountId === 'cash' || delta === 0) return state;
  return {
    ...state,
    creditAccounts: state.creditAccounts.map((c) =>
      c.id === accountId ? { ...c, usedAmount: Math.max(0, round2((Number(c.usedAmount) || 0) + delta)) } : c
    ),
  };
}

/** 新增或修改一笔花销，并同步信用账户待还金额 */
export function saveExpense(state: AppState, rec: ExpenseRecord): AppState {
  const old = state.expenses.find((e) => e.id === rec.id);
  let next = state;
  if (old) next = adjustCredit(next, old.paymentId, -old.amount);
  next = adjustCredit(next, rec.paymentId, rec.amount);
  const expenses = old ? next.expenses.map((e) => (e.id === rec.id ? rec : e)) : [rec, ...next.expenses];
  return { ...next, expenses };
}

/** 删除一笔花销，并回退信用账户待还金额 */
export function deleteExpense(state: AppState, id: string): AppState {
  const old = state.expenses.find((e) => e.id === id);
  if (!old) return state;
  const next = adjustCredit(state, old.paymentId, -old.amount);
  return { ...next, expenses: next.expenses.filter((e) => e.id !== id) };
}

export function expensesInMonth(state: AppState, ym: string) {
  return state.expenses.filter((e) => e.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date));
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

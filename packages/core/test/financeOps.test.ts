import { describe, expect, it } from 'vitest';
import {
  computeMetrics,
  createDemoState,
  createEmptyFinanceState,
  deleteExpense,
  expenseSummary,
  removeItem,
  saveExpense,
  upsertItem,
  type ExpenseRecord,
} from '../src/index.js';

const rec = (over: Partial<ExpenseRecord> = {}): ExpenseRecord => ({
  id: 'e1', date: '2026-12-10', amount: 100, category: '餐饮', nature: '必要刚性',
  paymentId: 'demo-cc1', paymentName: '常用信用卡（示例）', ...over,
});
const used = (s: ReturnType<typeof createDemoState>, id: string) => s.creditAccounts.find((c) => c.id === id)!.usedAmount;

describe('financeOps', () => {
  it('信用卡记一笔：待还金额累加；删除后回退', () => {
    const s0 = createDemoState();
    const s1 = saveExpense(s0, rec());
    expect(used(s1, 'demo-cc1')).toBe(4300);
    expect(s1.expenses).toHaveLength(1);
    const s2 = deleteExpense(s1, 'e1');
    expect(used(s2, 'demo-cc1')).toBe(4200);
    expect(s2.expenses).toHaveLength(0);
    expect(used(s0, 'demo-cc1')).toBe(4200); // 原对象不被修改
  });

  it('修改记录的金额和支付方式：旧账户回退，新账户累加', () => {
    const s1 = saveExpense(createDemoState(), rec());
    const s2 = saveExpense(s1, rec({ amount: 30.5, paymentId: 'demo-huabei', paymentName: '支付宝花呗' }));
    expect(used(s2, 'demo-cc1')).toBe(4200);
    expect(used(s2, 'demo-huabei')).toBe(30.5);
    expect(s2.expenses).toHaveLength(1);
  });

  it('现金支付不影响信用账户', () => {
    const s = saveExpense(createDemoState(), rec({ paymentId: 'cash', paymentName: '现金' }));
    expect(used(s, 'demo-cc1')).toBe(4200);
  });

  it('删除信用账户后，相关记录改为现金', () => {
    const s1 = saveExpense(createDemoState(), rec());
    const s2 = removeItem(s1, 'creditAccounts', 'demo-cc1');
    expect(s2.creditAccounts.some((c) => c.id === 'demo-cc1')).toBe(false);
    expect(s2.expenses[0]!.paymentId).toBe('cash');
  });

  it('upsert：新增与覆盖', () => {
    const s0 = createEmptyFinanceState();
    const gold = { id: 'g', label: '金条', grams: 10, buyPrice: 700, ignoreCost: false };
    const s1 = upsertItem(s0, 'goldHoldings', gold);
    const s2 = upsertItem(s1, 'goldHoldings', { ...gold, grams: 20 });
    expect(s2.goldHoldings).toHaveLength(1);
    expect(s2.goldHoldings[0]!.grams).toBe(20);
  });

  it('月度花销汇总与预算占比', () => {
    let s = createDemoState();
    s = saveExpense(s, rec({ id: 'a', amount: 1000, paymentId: 'cash' }));
    s = saveExpense(s, rec({ id: 'b', amount: 500, category: '交通', paymentId: 'cash' }));
    s = saveExpense(s, rec({ id: 'c', amount: 999, date: '2026-11-30', paymentId: 'cash' }));
    const sum = expenseSummary(s, '2026-12');
    expect(sum.total).toBe(1500);
    expect(sum.budgetPct).toBe(30);
    expect(sum.byCategory[0]).toEqual(['餐饮', 1000]);
  });

  it('空白数据也能算指标，不出现 NaN', () => {
    const m = computeMetrics(createEmptyFinanceState(), new Date(2026, 11, 10));
    for (const v of [m.iqScore, m.netWorth, m.emergencyMonths, m.dtiRatio, m.creditUtilRate]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });
});

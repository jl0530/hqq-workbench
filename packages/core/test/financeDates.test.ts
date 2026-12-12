import { expect, it } from 'vitest';
import { computeMetrics, createDemoState, createEmptyFinanceState, getNaturalMonthEvents, withLoanDates } from '../src/index.js';

const jan = new Date(2027, 0, 1, 0, 1);
it('只统计本地自然月，排除跨年历史及下月记录，未记账时沿用预算', () => {
  const f = createEmptyFinanceState();
  f.profile.monthlySalary = 10000;
  f.profile.monthlyExpenseBudget = 2000;
  f.expenses = ['2026-12-31', '2027-01-01', '2027-02-01'].map((date, i) => ({
    date, id: date, amount: i === 1 ? 500 : 3000, category: '餐饮', nature: '必要刚性', paymentId: 'cash', paymentName: '现金',
  }));
  expect(computeMetrics(f, jan)).toMatchObject({ monthlySurplus: 9500, budgetSurplus: 8000, monthlyRecordedExpenses: 500 });
  expect(computeMetrics(f, new Date(2027, 2, 1)).monthlySurplus).toBe(8000);
});

it('有零金额流水时不回退到预算，按分汇总', () => {
  const f = createEmptyFinanceState();
  f.profile.monthlyExpenseBudget = 100;
  const rec = { id: 'a', date: '2027-01-01', amount: 0, category: '餐饮', nature: '必要刚性' as const, paymentId: 'cash', paymentName: '现金' };
  f.expenses = [rec];
  expect(computeMetrics(f, jan)).toMatchObject({ usesExpenseBudget: false, monthlySurplus: 0 });
  f.expenses = [{ ...rec, amount: 0.1 }, { ...rec, id: 'b', amount: 0.2 }];
  expect(computeMetrics(f, jan).monthlyRecordedExpenses).toBe(0.3);
});

it('零收入不虚增现金流，存在月供时不计算比例', () => {
  const f = createEmptyFinanceState();
  expect(computeMetrics(f, jan)).toMatchObject({ monthlyIncome: 0, annualIncomeTotal: 0, dtiRatio: 0 });
  f.loans = [createDemoState().loans[0]!];
  expect(computeMetrics(f, jan)).toMatchObject({ dtiRatio: null, scoreDti: 6, annualGap: 2722 * 12 });
});

it('跨年信用卡当月只提醒一次，已还状态按月隔离', () => {
  const f = createDemoState();
  f.paidCalendarItems['2026-12__ev-cc-demo-cc1'] = true;
  const cards = (ym: string) => getNaturalMonthEvents(ym, f, '2026-12', jan).events.filter(e => e.category === '信用卡');
  expect(cards('2027-01')).toMatchObject([{ amount: 4200, paid: false }]);
  expect(cards('2027-02')).toHaveLength(0);
  expect(cards('2026-12')).toHaveLength(0);
});

it.each([true, false])('贷款在起算月前、到期后及结清后停止计入月供和日历，房贷=%s', isCoreMortgage => {
  const f = createEmptyFinanceState();
  const loan = { ...createDemoState().loans[0]!, isCoreMortgage, startYm: '2027-01', remainingPeriods: 2 };
  f.loans = [loan];
  const count = (ym: string) => getNaturalMonthEvents(ym, f, '2026-12', jan).events.length;
  expect(['2026-12','2027-01','2027-02','2027-03'].map(count)).toEqual([0,1,1,0]);
  expect(computeMetrics(f, new Date(2027, 2, 1)).monthlyTotalLoans).toBe(0);
  loan.remainingPrincipal = 0;
  expect(count('2027-01')).toBe(0);
  expect(computeMetrics(f, jan).monthlyTotalLoans).toBe(0);
});

it('旧贷款只迁移一次，保留组合贷原始起点', () => {
  const f = createDemoState();
  delete f.loans[0]!.startYm;
  const migrated = withLoanDates(f, '2027-05');
  expect(migrated.loans[0]?.startYm).toBe('2027-05');
  expect(migrated.loans[2]?.comboConfig?.startYm).toBe('2026-10');
  expect(withLoanDates(migrated, '2027-06')).toBe(migrated);
});

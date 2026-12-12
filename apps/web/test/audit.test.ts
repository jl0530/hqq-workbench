import { expect, it } from 'vitest';
import {
  computeMetrics, createDemoState, createEmptyFinanceState, createEmptyEducation,
  createEmptyWorkbench, eduMonthSummary, getNaturalMonthEvents,
} from '@hqq/core';
import { buildDrafts, parseDate } from '../src/lib/billImport';
import { backupJson, readBackup } from '../src/lib/backup';
import { systemPrompt } from '../src/lib/treeChat';

it('先息后本末期包含本金，下一月退出还款计划', () => {
  const f = createEmptyFinanceState();
  f.loans = [{ id:'interest', name:'测试', type:'消费贷款', method:'先息后本', startYm:'2027-01',
    remainingPrincipal:100000, remainingPeriods:12, annualRate:3, monthlyPayment:250, isCoreMortgage:false }];
  expect(getNaturalMonthEvents('2027-11', f).debtTotal).toBe(250);
  expect(getNaturalMonthEvents('2027-12', f).debtTotal).toBe(100250);
  expect(computeMetrics(f, new Date(2027,11,1)).monthlyTotalLoans).toBe(100250);
  expect(getNaturalMonthEvents('2028-01', f).debtTotal).toBe(0);
});

it('组合贷跳升月的结余及零资产杠杆', () => {
  const f = createEmptyFinanceState();
  f.profile.monthlySalary = 10000;
  f.loans = createDemoState().loans.filter(l => l.comboConfig);
  expect(computeMetrics(f, new Date(2027,9,1))).toMatchObject({
    monthlyTotalLoans:8600, monthlySurplus:1400, dtiRatio:86, debtToAssetRatio:null, scoreLeverage:10,
  });
});

it('额度利用率上升不会加分', () => {
  const scores = Array.from({length:101}, (_, usedAmount) => {
    const f = createEmptyFinanceState();
    f.creditAccounts = [{ ...createDemoState().creditAccounts[0]!, creditLimit:100, usedAmount }];
    return computeMetrics(f).scoreCredit;
  });
  expect(scores).toEqual([...scores].sort((a,b) => b-a));
});

it('导入保留显式年份并过滤退款', () => {
  expect(parseDate('12/31/2025', 2026)).toBe('2025-12-31');
  expect(buildDrafts([{date:'2025-12-31', amount:20, direction:'退款'}], 'test', []).drafts).toHaveLength(0);
});

it('旧备份中三位小数期初按分迁移', async () => {
  const f = createEmptyFinanceState();
  f.creditAccounts = [{ ...createDemoState().creditAccounts[0]!, openingYm:'2026-12', openingAmount:1.234, usedAmount:1.23 }];
  const file = new File([backupJson(createEmptyWorkbench(), f)], 'old.json');
  expect((await readBackup(file)).fin.creditAccounts[0]?.openingAmount).toBe(1.23);
});

it('仅有屏幕或兑换记录仍展示教育月报', () => {
  const edu = createEmptyEducation();
  edu.screen['2026-12-01'] = 120;
  expect(eduMonthSummary(edu,'2026-12','2026-12-12').empty).toBe(false);
  edu.screen = {};
  edu.redemptions.push({id:'test', date:'2026-12-01', name:'test', cost:1});
  expect(eduMonthSummary(edu,'2026-12','2026-12-12').empty).toBe(false);
});

it('日记提示仅包括告知范围内的字段', () => {
  const prompt = systemPrompt([{id:'d', date:'2026-12-01', mood:'calm', title:'标题', body:'摘要', joys:['私密字段'], tags:[]}]);
  expect(prompt).toContain('摘要');
  expect(prompt).not.toContain('私密字段');
});

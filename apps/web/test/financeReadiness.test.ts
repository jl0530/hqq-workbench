import { it, expect } from 'vitest';
import { createEmptyFinanceState, createDemoState } from '@hqq/core';
import { hasFinanceData, canScoreFinance } from '../src/lib/wealth';

it('区分空账本、仅有信用卡与可评分账户', () => {
  const f = createEmptyFinanceState();
  expect(hasFinanceData(f)).toBe(false);
  f.creditAccounts = createDemoState().creditAccounts;
  expect(hasFinanceData(f)).toBe(true);
  expect(canScoreFinance(f)).toBe(false);
  f.profile.monthlyGjjIncome = 100;
  expect(canScoreFinance(f)).toBe(true);
});

it('只有外币或现金也能识别', () => {
  const f = createEmptyFinanceState();
  f.fxAccounts = [{ id: 'fx', bank: '测试', hkdBalance: 1, usdBalance: 0, cnyBalance: 0, usdActivated: false, isDormant: false }];
  expect(hasFinanceData(f) && canScoreFinance(f)).toBe(true);
  f.fxAccounts = [];
  f.profile.liquidCash = 500;
  expect(hasFinanceData(f) && canScoreFinance(f)).toBe(true);
});

import { describe, expect, it } from 'vitest';
import {
  buildIcsContent,
  computeInstallmentIRR,
  computeMetrics,
  createDemoState,
  getNaturalMonthEvents,
  projectAssetDepreciation,
  simulatePrepayment,
} from '../src/index.js';

const REF = new Date(2026, 11, 10);

describe('financeEngine（直接导入源码）', () => {
  it('分期 0.6%/月 × 12 期：名义 7.2%，真实年化约 13%', () => {
    const r = computeInstallmentIRR(12000, 12, 0.6);
    expect(r.nominalApr).toBeCloseTo(7.2, 6);
    expect(r.trueApr).toBeGreaterThan(12.9);
    expect(r.trueApr).toBeLessThan(13.2);
  });

  it('零费率分期真实年化为 0', () => {
    expect(computeInstallmentIRR(5000, 6, 0).trueApr).toBe(0);
  });

  it('车辆 -12%/年 折旧推演', () => {
    expect(projectAssetDepreciation(200000, -12, 3)).toEqual([176000, 154880, 136294.4]);
  });

  it('提前还款：缩短年限能省利息、月供不变；减少月供则期数不变', () => {
    const loan = { remainingPrincipal: 600000, annualRate: 2.6, monthlyPayment: 2722, remainingPeriods: 300 };
    const shorten = simulatePrepayment(loan, 100000, 'shorten');
    expect(shorten.savedInterest).toBeGreaterThan(0);
    expect(shorten.monthsSaved).toBeGreaterThan(0);
    expect(shorten.newMonthlyPmt).toBe(2722);
    const reduce = simulatePrepayment(loan, 100000, 'reduce');
    expect(reduce.monthsSaved).toBe(0);
    expect(reduce.newMonthlyPmt).toBeLessThan(2722);
  });

  it('演示数据的指标在合理范围', () => {
    const m = computeMetrics(createDemoState(), REF);
    expect(m.iqScore).toBeGreaterThanOrEqual(0);
    expect(m.iqScore).toBeLessThanOrEqual(100);
    expect(m.totalAssets).toBeGreaterThan(m.totalLiabilities);
    expect(m.goldTotalValue).toBeCloseTo(35 * 785.4, 6);
  });
});

describe('calendarEngine', () => {
  it('2026-12：房贷、组合消费贷、信用卡按日期排序', () => {
    const s = getNaturalMonthEvents('2026-12', createDemoState(), '2026-12', REF);
    const titles = s.events.map((e) => e.category);
    expect(titles).toContain('房贷');
    expect(titles).toContain('消费贷');
    expect(titles).toContain('信用卡');
    const days = s.events.map((e) => e.day);
    expect([...days].sort((a, b) => a - b)).toEqual(days);
    // 花呗未用额度，不出现
    expect(s.events.some((e) => e.title.includes('花呗'))).toBe(false);
  });

  it('组合贷第 13 期起进入本金期，月供跳升', () => {
    const state = createDemoState();
    const interestOnly = getNaturalMonthEvents('2027-09', state, '2026-12', REF).events.find((e) => e.id === 'ev-demo-combo');
    const principal = getNaturalMonthEvents('2027-10', state, '2026-12', REF).events.find((e) => e.id === 'ev-demo-combo');
    expect(interestOnly!.amount).toBeCloseTo((100000 * 0.032) / 12, 2);
    expect(principal!.amount).toBeGreaterThan(interestOnly!.amount * 10);
  });

  it('公积金房贷计入可对冲金额', () => {
    const s = getNaturalMonthEvents('2026-12', createDemoState(), '2026-12', REF);
    expect(s.gjjTotal).toBe(2722);
    expect(s.cashOutOfPocket).toBeCloseTo(s.grandTotal - 2722, 6);
  });

  it('ICS 导出包含提醒与 CRLF 换行', () => {
    const ics = buildIcsContent([getNaturalMonthEvents('2026-12', createDemoState(), '2026-12', REF)]);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics.endsWith('END:VCALENDAR')).toBe(true);
  });

  it('短月（如 2 月）31 日还款自动落到当月最后一天且保留原 key', () => {
    const state = createDemoState();
    state.loans[0]!.dueDay = 31;
    const feb = getNaturalMonthEvents('2027-02', state, '2026-12', new Date(2027, 1, 28));
    const ev = feb.events.find((e) => e.id === `ev-${state.loans[0]!.id}`);
    expect(ev).toBeDefined();
    expect(ev!.day).toBe(28);
    expect(ev!.daysLeft).toBe(0);
    expect(ev!.key).toBe(`2027-02__ev-${state.loans[0]!.id}`);
  });
});

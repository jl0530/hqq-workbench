import {
  computeMetrics,
  generateAdviceItems,
  getNaturalMonthEvents,
  parseYmd,
  type AppState,
  type WealthDue,
  type Ym,
  type Ymd,
} from '@hqq/core';

/** 计算引擎的"第一期"月份：演示数据从 2026-12 开始 */
export const BASE_YM = '2026-12';

export function wealthMonth(fin: AppState, ym: Ym, today: Ymd) {
  return getNaturalMonthEvents(ym, fin, BASE_YM, parseYmd(today));
}

/** 给工作台日历用的到期提醒 */
export function wealthDues(fin: AppState, ym: Ym, today: Ymd): WealthDue[] {
  return wealthMonth(fin, ym, today).events.map((e) => ({
    date: `${ym}-${String(e.day).padStart(2, '0')}`,
    title: e.title,
    amount: e.amount,
    note: e.paid ? '已还' : e.category,
  }));
}

export function wealthOverview(fin: AppState, today: Ymd) {
  const metrics = computeMetrics(fin, parseYmd(today));
  return { metrics, advice: generateAdviceItems(fin, metrics) };
}

/** 红黄绿灯 */
export function scoreLight(score: number) {
  if (score >= 80) return { label: '绿灯', color: '#7FB08A' };
  if (score >= 60) return { label: '黄灯', color: 'var(--yellow-strong)' };
  return { label: '红灯', color: 'var(--pink-ink)' };
}

const yuan = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
const yuan2 = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtYuan = (n: number) => `¥${yuan.format(Math.round(n))}`;
export const fmtYuan2 = (n: number) => `¥${yuan2.format(n)}`;
export const fmtWan = (n: number) => `${(n / 10000).toFixed(n >= 1e6 ? 0 : 1)}万`;

/** 是否还在用演示数据（演示数据的 id 都以 demo- 开头） */
export function isDemoFinance(fin: AppState) {
  return [...fin.assets, ...fin.loans, ...fin.creditAccounts, ...fin.insurancePolicies].some((x) => x.id.startsWith('demo-'));
}

/** 是否已经录入了足够算评分的数据（有收入，或有资产/贷款） */
export function hasFinanceData(fin: AppState) {
  const p = fin.profile;
  const income = (p.monthlySalary || 0) + (p.monthlySideIncome || 0) + (p.childSupportMonthly || 0) + (p.annualBonus || 0);
  return income > 0 || fin.assets.length > 0 || fin.loans.length > 0;
}

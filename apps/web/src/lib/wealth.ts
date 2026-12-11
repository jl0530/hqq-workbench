import {
  addDays,
  addMonths,
  computeMetrics,
  generateAdviceItems,
  getNaturalMonthEvents,
  parseYmd,
  ymOf,
  type AppState,
  type CalendarEvent,
  type WealthDue,
  type Ym,
  type Ymd,
} from '@hqq/core';

/** 计算引擎的"第一期"月份：演示数据从 2026-12 开始 */
export const BASE_YM = '2026-12';

export function wealthMonth(fin: AppState, ym: Ym, today: Ymd) {
  return getNaturalMonthEvents(ym, fin, BASE_YM, parseYmd(today));
}

export interface UpcomingRepayment extends CalendarEvent {
  ym: Ym;
  month: number;
  date: Ymd;
}

/** 跨自然月获取未来 windowDays 天内（含今天）的未还账单 */
export function wealthUpcoming(fin: AppState, today: Ymd, windowDays = 7): UpcomingRepayment[] {
  const curYm = ymOf(today);
  const endYm = ymOf(addDays(today, windowDays));
  const yms = curYm === endYm ? [curYm] : [curYm, addMonths(curYm, 1)];
  const list: UpcomingRepayment[] = [];
  for (const mYm of yms) {
    const s = wealthMonth(fin, mYm, today);
    for (const e of s.events) {
      if (!e.paid && e.daysLeft >= 0 && e.daysLeft <= windowDays) {
        list.push({
          ...e,
          ym: mYm,
          month: s.month,
          date: `${mYm}-${String(e.day).padStart(2, '0')}` as Ymd,
        });
      }
    }
  }
  return list.sort((a, b) => a.daysLeft - b.daysLeft || a.date.localeCompare(b.date));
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

/** 红黄绿灯：color 用于圆环/图形，textColor 用于白底/浅底文字（保证 WCAG 对比度） */
export function scoreLight(score: number) {
  if (score >= 80) return { label: '绿灯', color: 'var(--green-strong)', textColor: 'var(--green-ink)' };
  if (score >= 60) return { label: '黄灯', color: 'var(--yellow-strong)', textColor: 'var(--yellow-ink)' };
  return { label: '红灯', color: 'var(--pink-ink)', textColor: 'var(--pink-ink)' };
}

const yuan = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
const yuan2 = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtYuan = (n: number) => `¥${yuan.format(Math.round(n))}`;
export const fmtYuan2 = (n: number) => `¥${yuan2.format(n)}`;
export const fmtWan = (n: number) => `${(n / 10000).toFixed(n >= 1e6 ? 0 : 1)}万`;

function allFinanceItems(fin: AppState) {
  return [
    ...fin.assets,
    ...fin.loans,
    ...fin.creditAccounts,
    ...fin.insurancePolicies,
    ...fin.goldHoldings,
    ...fin.annualExpenses,
  ];
}

/** 是否还在用演示数据（演示数据的 id 都以 demo- 开头） */
export function isDemoFinance(fin: AppState) {
  return allFinanceItems(fin).some((x) => x.id.startsWith('demo-'));
}

/** 区分纯真实数据 / 纯演示数据 / 混合数据 */
export function financeDemoKind(fin: AppState): 'none' | 'demo' | 'mixed' {
  const items = allFinanceItems(fin);
  const hasDemo = items.some((x) => x.id.startsWith('demo-'));
  if (!hasDemo) return 'none';
  const hasReal = items.some((x) => !x.id.startsWith('demo-')) || fin.expenses.some((x) => !x.id.startsWith('demo-'));
  return hasReal ? 'mixed' : 'demo';
}

/** 是否已经录入了足够算评分的数据（有收入，或有资产/贷款） */
export function hasFinanceData(fin: AppState) {
  const p = fin.profile;
  const income = (p.monthlySalary || 0) + (p.monthlySideIncome || 0) + (p.childSupportMonthly || 0) + (p.annualBonus || 0);
  return income > 0 || fin.assets.length > 0 || fin.loans.length > 0;
}

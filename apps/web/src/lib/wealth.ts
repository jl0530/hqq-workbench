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

export function wealthMonth(fin: AppState, ym: Ym, today: Ymd) {
  return getNaturalMonthEvents(ym, fin, undefined, parseYmd(today));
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
          amount: e.outstanding ?? e.amount,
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
    amount: e.paid ? e.amount : e.outstanding ?? e.amount,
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
    ...fin.fxAccounts,
    ...fin.educationCourses,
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

/** 首次录入引导只对空账本显示，单独记账或配置预算也算已有数据。 */
export function hasFinanceData(fin: AppState) {
  const { safeYieldRate: _rate, ...profile } = fin.profile;
  return Object.values(profile).some(v => v !== 0) || allFinanceItems(fin).length > 0 ||
    fin.expenses.length > 0 || fin.mortgageSchedule.length > 0;
}

/** 延续原有收入、资产或贷款的评分条件，纳入现金、黄金、外币和公积金。 */
export function canScoreFinance(fin: AppState) {
  const p = fin.profile;
  return [p.monthlySalary, p.monthlyGjjIncome, p.monthlySideIncome, p.childSupportMonthly, p.annualBonus, p.liquidCash]
    .some(v => v > 0) || fin.assets.length > 0 || fin.loans.length > 0 ||
    fin.goldHoldings.some(g => g.grams > 0) ||
    fin.fxAccounts.some(a => a.hkdBalance > 0 || a.usdBalance > 0 || a.cnyBalance > 0);
}

import { cents, expenseIndex } from './expenseIndex.js';
import { toYm } from '../workbench/dates.js';
import { loanPayment, loanPeriod } from './loanSchedule.js';
import type {
  AdviceItem,
  AppState,
  CurrencyCode,
  InstallmentIrrResult,
  LoanItem,
  MarketRates,
  PrepaymentSimulation,
} from '../types/finance.js';

export function toCny(amount: number, currency: CurrencyCode, market: MarketRates): number {
  const val = Number(amount) || 0;
  if (currency === 'USD') return val * (Number(market.usdToCny) || 6.66);
  if (currency === 'HKD') return val * (Number(market.hkdToCny) || 0.85);
  return val;
}

export function daysUntilAnnualDate(month: number, day: number, referenceDate = new Date()): number {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  let next = new Date(referenceDate.getFullYear(), (Number(month) || 1) - 1, Number(day) || 1);
  if (next < today) {
    next = new Date(referenceDate.getFullYear() + 1, (Number(month) || 1) - 1, Number(day) || 1);
  }
  return Math.round((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * 资产折旧推演（例如车辆残值按 -12%/年 递推未来 N 年）
 */
export function projectAssetDepreciation(currentValue: number, annualRatePct: number, years = 3): number[] {
  const factor = 1 + annualRatePct / 100;
  return Array.from({ length: years }, (_, i) => Number((currentValue * Math.pow(factor, i + 1)).toFixed(2)));
}

/**
 * 提前还贷精确逐月摊销模拟器
 */
export function simulatePrepayment(
  loan: Pick<LoanItem, 'remainingPrincipal' | 'annualRate' | 'monthlyPayment' | 'remainingPeriods'> & {
    currentBalance?: number;
  },
  prepayAmount: number,
  mode: 'shorten' | 'reduce'
): PrepaymentSimulation {
  const P0 = Number(loan.currentBalance ?? loan.remainingPrincipal) || 0;
  const r = (Number(loan.annualRate) || 0) / 100 / 12;
  const pmt0 = Number(loan.monthlyPayment) || 0;
  const n0 = Number(loan.remainingPeriods) || 1;
  const prepay = Math.min(Math.max(0, Number(prepayAmount) || 0), P0);

  function runSchedule(principal: number, monthlyRate: number, monthlyPmt: number, maxMonths: number) {
    let bal = principal;
    let totalInt = 0;
    let months = 0;
    while (bal > 0.01 && months < maxMonths + 60) {
      const interest = bal * monthlyRate;
      let prinPaid = monthlyPmt - interest;
      if (prinPaid <= 0) break;
      if (prinPaid > bal) prinPaid = bal;
      totalInt += interest;
      bal -= prinPaid;
      months++;
    }
    return { totalInt, months };
  }

  const orig = runSchedule(P0, r, pmt0, n0);
  const newP = P0 - prepay;

  if (newP <= 0.01) {
    return {
      origTotalInt: orig.totalInt,
      newTotalInt: 0,
      savedInterest: orig.totalInt,
      origMonths: orig.months,
      newMonths: 0,
      monthsSaved: orig.months,
      newMonthlyPmt: 0,
      monthlyReduction: pmt0,
    };
  }

  if (mode === 'shorten') {
    const sim = runSchedule(newP, r, pmt0, orig.months);
    return {
      origTotalInt: orig.totalInt,
      newTotalInt: sim.totalInt,
      savedInterest: Math.max(0, orig.totalInt - sim.totalInt),
      origMonths: orig.months,
      newMonths: sim.months,
      monthsSaved: Math.max(0, orig.months - sim.months),
      newMonthlyPmt: pmt0,
      monthlyReduction: 0,
    };
  }

  const newPmt =
    r > 0
      ? (newP * r * Math.pow(1 + r, orig.months)) / (Math.pow(1 + r, orig.months) - 1)
      : newP / orig.months;
  const sim = runSchedule(newP, r, newPmt, orig.months);
  return {
    origTotalInt: orig.totalInt,
    newTotalInt: sim.totalInt,
    savedInterest: Math.max(0, orig.totalInt - sim.totalInt),
    origMonths: orig.months,
    newMonths: sim.months,
    monthsSaved: 0,
    newMonthlyPmt: newPmt,
    monthlyReduction: Math.max(0, pmt0 - newPmt),
  };
}

/**
 * 消费分期真实年化利率 (IRR) 求解器（二分法 60 次迭代）
 */
export function computeInstallmentIRR(
  principal: number,
  periods: number,
  monthlyFeeRatePct: number
): InstallmentIrrResult {
  const P = Math.max(1, Number(principal) || 1);
  const n = Math.max(1, Math.round(Number(periods) || 1));
  const f = Math.max(0, Number(monthlyFeeRatePct) || 0) / 100;
  const monthlyPayment = P / n + P * f;
  const totalFee = P * f * n;
  const nominalApr = f * 12 * 100;
  if (f === 0) return { monthlyPayment, totalFee: 0, nominalApr: 0, trueApr: 0 };

  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    let pv = 0;
    for (let k = 1; k <= n; k++) {
      pv += monthlyPayment / Math.pow(1 + mid, k);
    }
    if (pv > P) lo = mid;
    else hi = mid;
  }
  const trueApr = ((lo + hi) / 2) * 12 * 100;
  return { monthlyPayment, totalFee, nominalApr, trueApr };
}

/**
 * 核心全口径财务指标聚合器（纯函数，无副作用）
 */
export function computeMetrics(state: AppState, referenceDate = new Date()) {
  const paidRows = state.mortgageSchedule.filter((r) => r.paid);
  const paidGjjPrin = paidRows.reduce((s, r) => s + r.gjjPrin, 0);
  const paidJhPrin = paidRows.reduce((s, r) => s + r.jhPrin, 0);

  const coreLoans = state.loans.map((l) => {
    if (l.type === '公积金房贷' && l.isCoreMortgage) {
      return { ...l, currentBalance: Math.max(0, l.remainingPrincipal - paidGjjPrin) };
    }
    if (l.type === '商业房贷' && l.isCoreMortgage) {
      return { ...l, currentBalance: Math.max(0, l.remainingPrincipal - paidJhPrin) };
    }
    return { ...l, currentBalance: l.remainingPrincipal };
  });

  // 1. Gold holdings & P&L
  const goldPrice = Number(state.market.goldPriceCny) || 785.4;
  let goldTotalGrams = 0;
  let goldKnownGrams = 0;
  let goldKnownCost = 0;
  let goldKnownValue = 0;
  let goldOldGrams = 0;

  const goldDetailed = state.goldHoldings.map((g) => {
    const grams = Number(g.grams) || 0;
    const marketValue = grams * goldPrice;
    goldTotalGrams += grams;
    if (g.ignoreCost || g.buyPrice == null) {
      goldOldGrams += grams;
      return { ...g, marketValue, cost: null as number | null, pnl: null as number | null, pnlPct: null as number | null };
    }
    const cost = grams * Number(g.buyPrice);
    const pnl = marketValue - cost;
    const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
    goldKnownGrams += grams;
    goldKnownCost += cost;
    goldKnownValue += marketValue;
    return { ...g, marketValue, cost, pnl, pnlPct };
  });

  const goldTotalValue = goldTotalGrams * goldPrice;
  const goldKnownPnl = goldKnownValue - goldKnownCost;
  const goldKnownPnlPct = goldKnownCost > 0 ? (goldKnownPnl / goldKnownCost) * 100 : 0;
  const goldKnownAvgPrice = goldKnownGrams > 0 ? goldKnownCost / goldKnownGrams : 0;

  // 2. Policies & Annual Fixed Expenses & Children Education AA
  const policiesDetailed = state.insurancePolicies
    .map((p) => {
      const annualCny = toCny(p.annualPremium, p.currency, state.market);
      const isFinished = p.totalYears > 0 && p.paidYears >= p.totalYears;
      const remYears = p.totalYears > 0 ? Math.max(0, p.totalYears - p.paidYears) : null;
      const paidTotalCny = p.cashValueCny != null ? p.cashValueCny : annualCny * (Number(p.paidYears) || 0);
      const daysLeft = isFinished ? 9999 : daysUntilAnnualDate(p.remindMonth, p.remindDay, referenceDate);
      return { ...p, annualCny, isFinished, remYears, paidTotalCny, daysLeft };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const annualInsuranceCny = policiesDetailed.filter((p) => !p.isFinished).reduce((s, p) => s + p.annualCny, 0);
  const savingsPolicyPaidValue = policiesDetailed
    .filter((p) => p.policyType === '储蓄年金型')
    .reduce((s, p) => s + p.paidTotalCny, 0);

  const annualEduTotalAll = state.educationCourses.reduce((s, c) => s + (Number(c.annualTotalCost) || 0), 0);
  const annualEduMyShare = state.educationCourses.reduce(
    (s, c) => s + (Number(c.annualTotalCost) || 0) * (c.aaRatio ?? 0.5),
    0
  );
  const eduPrepaidTotal = state.educationCourses.reduce((s, c) => s + (Number(c.prepaidBalance) || 0), 0);
  const annualOtherExpensesCny =
    state.annualExpenses.reduce((s, e) => s + (Number(e.annualAmount) || 0), 0) + annualEduMyShare;
  const totalAnnualFixedCny = annualInsuranceCny + annualOtherExpensesCny;
  const monthlyAnnualizedFixed = totalAnnualFixedCny / 12;

  // 3. Offshore FX Accounts
  const fxTotalHkd = state.fxAccounts.reduce((s, f) => s + (Number(f.hkdBalance) || 0), 0);
  const fxTotalUsd = state.fxAccounts.reduce((s, f) => s + (Number(f.usdBalance) || 0), 0);
  const fxTotalCnyCash = state.fxAccounts.reduce((s, f) => s + (Number(f.cnyBalance) || 0), 0);
  const fxTotalCny =
    toCny(fxTotalHkd, 'HKD', state.market) + toCny(fxTotalUsd, 'USD', state.market) + fxTotalCnyCash;
  const hkPolicyAnnualCny = policiesDetailed
    .filter((p) => !p.isFinished && (p.currency === 'USD' || p.currency === 'HKD'))
    .reduce((s, p) => s + p.annualCny, 0);
  const fxCoveragePct = hkPolicyAnnualCny > 0 ? Math.min(100, (fxTotalCny / hkPolicyAnnualCny) * 100) : 100;
  const fxShortfallCny = Math.max(0, hkPolicyAnnualCny - fxTotalCny);

  // 4. Assets, Liabilities & Net Worth
  const mortgageDebt = coreLoans.filter((l) => l.isCoreMortgage).reduce((s, l) => s + l.currentBalance, 0);
  const otherLoanDebt = coreLoans.filter((l) => !l.isCoreMortgage).reduce((s, l) => s + l.currentBalance, 0);
  const totalCreditUsed = state.creditAccounts.reduce((s, c) => s + cents(c.usedAmount), 0) / 100;
  const totalCreditLimit = state.creditAccounts.reduce((s, c) => s + cents(c.creditLimit), 0) / 100;
  const totalFixedCreditLimit = state.creditAccounts.reduce(
    (s, c) => s + cents(c.fixedLimit || c.creditLimit),
    0
  ) / 100;
  const creditUtilRate = totalCreditLimit > 0 ? (totalCreditUsed / totalCreditLimit) * 100 : 0;
  const creditFixedUtilRate = totalFixedCreditLimit > 0 ? (totalCreditUsed / totalFixedCreditLimit) * 100 : 0;

  const fixedAssetsValue = state.assets.reduce((s, a) => s + (Number(a.currentValue) || 0), 0);
  const manualAssetDebts = state.assets
    .filter((a) => !a.linkedToMortgage)
    .reduce((s, a) => s + (Number(a.manualDebt) || 0), 0);
  const policyAssetIncluded = state.settings.includeSavingsPolicyInAssets ? savingsPolicyPaidValue : 0;
  const totalAssets =
    fixedAssetsValue + goldTotalValue + fxTotalCny + policyAssetIncluded + (Number(state.profile.liquidCash) || 0);
  const totalLiabilities = mortgageDebt + otherLoanDebt + manualAssetDebts + totalCreditUsed;
  const netWorth = totalAssets - totalLiabilities;
  const debtToAssetRatio = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : totalLiabilities > 0 ? null : 0;

  // 5. Cashflow & Annual Rigid Gap
  const ym = toYm(referenceDate);
  const activeLoans = coreLoans.filter(l => loanPeriod(l, ym, ym) >= 0);
  const monthlyMortgagePayment = activeLoans.filter((l) => l.isCoreMortgage).reduce((s, l) => s + loanPayment(l, loanPeriod(l, ym, ym)), 0);
  const monthlyOtherLoanPayment = activeLoans.filter((l) => !l.isCoreMortgage).reduce((s, l) => s + loanPayment(l, loanPeriod(l, ym, ym)), 0);
  const monthlyHousingMiscAvg = state.assets.reduce((sum, a) => sum + (a.annualHoldingCost || 0), 0) / 12;
  const monthlyTotalLoans = monthlyMortgagePayment + monthlyOtherLoanPayment;

  const salary = Number(state.profile.monthlySalary) || 0;
  const bonusMonthly = (Number(state.profile.annualBonus) || 0) / 12;
  const gjjMonthly = Number(state.profile.monthlyGjjIncome) || 0;
  const childSupportMonthly = Number(state.profile.childSupportMonthly) || 0;
  const sideMonthly = Number(state.profile.monthlySideIncome) || 0;
  const monthlyIncome = salary + bonusMonthly + gjjMonthly + childSupportMonthly + sideMonthly;

  const month = expenseIndex(state.expenses).spending.get(ym);
  const usesExpenseBudget = !month;
  const monthlyRecordedExpenses = (month?.cents ?? 0) / 100;
  const activeMonthlyExpense = usesExpenseBudget ? state.profile.monthlyExpenseBudget : monthlyRecordedExpenses;
  const monthlyRigidOutflow =
    monthlyTotalLoans + monthlyHousingMiscAvg + monthlyAnnualizedFixed + (Number(state.profile.monthlyExpenseBudget) || 0);
  const monthlySurplus =
    monthlyIncome - monthlyTotalLoans - monthlyHousingMiscAvg - monthlyAnnualizedFixed - activeMonthlyExpense;
  const annualIncomeTotal = monthlyIncome * 12;
  const annualRigidTotal = monthlyRigidOutflow * 12;
  const annualGap = Math.max(0, annualRigidTotal - annualIncomeTotal);
  const dtiRatio = monthlyTotalLoans === 0 ? 0 : monthlyIncome > 0 ? (monthlyTotalLoans / monthlyIncome) * 100 : null;
  const emergencyMonths =
    monthlyRigidOutflow > 0 ? (Number(state.profile.liquidCash) || 0) / monthlyRigidOutflow : 0;

  // 6. Financial IQ Score (0-100)
  let scoreLeverage = 30;
  if (debtToAssetRatio == null || debtToAssetRatio > 75) scoreLeverage = 10;
  else if (debtToAssetRatio > 60) scoreLeverage = Math.round(30 - (debtToAssetRatio - 50) * 0.7);
  else if (debtToAssetRatio > 50) scoreLeverage = Math.round(30 - (debtToAssetRatio - 50) * 0.4);

  const scoreLiquidity = Math.min(25, Math.round((emergencyMonths / 6) * 25));

  let scoreDti = 25;
  if (dtiRatio === null || dtiRatio > 60) scoreDti = 6;
  else if (dtiRatio > 35) scoreDti = Math.max(8, Math.round(25 - (dtiRatio - 35) * 0.72));

  const hasHighAprInstallment = state.creditAccounts.some(
    (c) => (Number(c.installmentAmount) || 0) > 0 && (Number(c.installmentApr) || 0) > 6
  );
  let scoreCredit = 20;
  if (creditUtilRate > 70) scoreCredit = 5;
  else if (creditUtilRate > 30) scoreCredit = Math.round(18 - (creditUtilRate - 30) * 0.325);
  else if (creditUtilRate > 20) scoreCredit = 18;
  if (hasHighAprInstallment) scoreCredit = Math.max(4, scoreCredit - 5);

  const iqScore = Math.max(0, Math.min(100, scoreLeverage + scoreLiquidity + scoreDti + scoreCredit));
  const iqGradeLabel =
    iqScore < 60 ? '财务预警' : iqScore < 75 ? '稳健成长' : iqScore < 88 ? '财务健康' : '卓越财商';

  return {
    coreLoans,
    goldDetailed,
    goldTotalGrams,
    goldKnownGrams,
    goldKnownCost,
    goldTotalValue,
    goldKnownPnl,
    goldKnownPnlPct,
    goldKnownAvgPrice,
    goldOldGrams,
    policiesDetailed,
    annualInsuranceCny,
    savingsPolicyPaidValue,
    policyAssetIncluded,
    annualEduTotalAll,
    annualEduMyShare,
    eduPrepaidTotal,
    annualOtherExpensesCny,
    totalAnnualFixedCny,
    monthlyAnnualizedFixed,
    fxTotalHkd,
    fxTotalUsd,
    fxTotalCny,
    hkPolicyAnnualCny,
    fxCoveragePct,
    fxShortfallCny,
    mortgageDebt,
    otherLoanDebt,
    totalCreditUsed,
    totalCreditLimit,
    totalFixedCreditLimit,
    creditUtilRate,
    creditFixedUtilRate,
    fixedAssetsValue,
    totalAssets,
    totalLiabilities,
    netWorth,
    debtToAssetRatio,
    monthlyTotalLoans,
    monthlyHousingMiscAvg,
    monthlyIncome,
    monthlyRigidOutflow,
    usesExpenseBudget,
    monthlyRecordedExpenses,
    budgetSurplus: monthlyIncome - monthlyRigidOutflow,
    monthlySurplus,
    annualIncomeTotal,
    annualRigidTotal,
    annualGap,
    dtiRatio,
    emergencyMonths,
    scoreLeverage,
    scoreLiquidity,
    scoreDti,
    scoreCredit,
    iqScore,
    iqGradeLabel,
  };
}

/**
 * 动态财商红绿灯建议引擎（普适化，面向大众版 App）
 */
export function generateAdviceItems(state: AppState, metrics = computeMetrics(state)): AdviceItem[] {
  const items: AdviceItem[] = [];

  if (metrics.annualGap > 0) {
    items.push({
      id: 'adv-annual-gap',
      category: '年度收支平衡',
      level: 'danger',
      badge: `年缺口 ¥${(metrics.annualGap / 10000).toFixed(2)}万`,
      title: `当前固定收入尚有年度资金缺口，月均需补足 ¥${Math.round(metrics.annualGap / 12)}`,
      summary: `全口径年刚需支出 ¥${(metrics.annualRigidTotal / 10000).toFixed(2)}万 vs 年固定收入 ¥${(metrics.annualIncomeTotal / 10000).toFixed(2)}万。`,
      action: '建议优先梳理非必要弹性支出、核查短期消费贷月供节奏，并设定明确的副业或存量资产对冲目标。',
      ctaTab: 'advisor',
      ctaLabel: '进入压力测试',
    });
  }

  if (metrics.emergencyMonths < 6) {
    items.push({
      id: 'adv-liquidity',
      category: '流动性安全垫',
      level: metrics.emergencyMonths < 3 ? 'danger' : 'warning',
      badge: `仅覆盖 ${metrics.emergencyMonths.toFixed(1)} 个月`,
      title: `应急备用金低于 6 个月健康线（目标 ¥${((metrics.monthlyRigidOutflow * 6) / 10000).toFixed(2)}万）`,
      summary: `当前活期备用金 ¥${(state.profile.liquidCash / 10000).toFixed(2)}万，月均刚性总流出 ¥${Math.round(metrics.monthlyRigidOutflow)}。`,
      action: '补足 6 个月安全垫前，建议暂缓大额提前还贷或高风险投资，优先保证不断档。',
      ctaTab: 'dashboard',
      ctaLabel: '查看现金流',
    });
  }

  if (metrics.creditFixedUtilRate > 30) {
    items.push({
      id: 'adv-credit',
      category: '信用卡与临时额度风控',
      level: metrics.creditFixedUtilRate > 50 ? 'danger' : 'warning',
      badge: `占固额 ${metrics.creditFixedUtilRate.toFixed(1)}%`,
      title: `提前消费账单占固定额度已达 ${metrics.creditFixedUtilRate.toFixed(1)}%`,
      summary: `当前信贷待还总额 ¥${metrics.totalCreditUsed.toFixed(2)}，请注意临时额度到期收回前不可分期。`,
      action: '优先全额还清临额账单，将日常刷卡控制在固定额度的 30% 以内，避免高息分期。',
      ctaTab: 'credit',
      ctaLabel: '管理提前消费',
    });
  }

  return items;
}

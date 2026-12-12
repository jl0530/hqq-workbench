import type { AppState, LoanItem } from '../types/finance.js';

export function monthDiff(ymA: string, ymB: string) {
  const [ya, ma] = ymA.split('-').map(Number);
  const [yb, mb] = ymB.split('-').map(Number);
  return (ya! - yb!) * 12 + ma! - mb!;
}

export function withLoanDates(fin: AppState, fallback: string): AppState {
  if (fin.loans.every(l => l.startYm || l.comboConfig?.startYm)) return fin;
  return { ...fin, loans: fin.loans.map(l => l.startYm || l.comboConfig?.startYm ? l : { ...l, startYm: fallback }) };
}

export function loanPeriod(loan: LoanItem & { currentBalance: number }, ym: string, fallback: string) {
  const combo = loan.comboConfig;
  const index = monthDiff(ym, combo?.startYm || loan.startYm || fallback);
  if (loan.currentBalance <= 0 || loan.remainingPeriods <= 0 || index < 0 ||
      index >= (combo?.totalPeriods ?? loan.remainingPeriods)) return -1;
  return index;
}

/** 期数从零开始，银行给出的指定期金额优先。 */
export function loanPayment(loan: LoanItem & { currentBalance: number }, index: number) {
  const exact = loan.exactMonthlyOverrides?.[index];
  if (exact != null) return exact;
  const rate = loan.annualRate / 1200;
  const c = loan.comboConfig;
  const principal = c?.originalPrincipal ?? loan.currentBalance;
  const total = c?.totalPeriods ?? loan.remainingPeriods;
  let amount = loan.monthlyPayment;
  if (c || loan.method.includes('等额本金')) {
    const grace = Math.min(c?.interestOnlyPeriods ?? 0, total - 1);
    const part = principal / (total - grace);
    amount = index < grace ? principal * rate : part + (principal - (index - grace) * part) * rate;
  } else if (loan.method === '先息后本' && index === total - 1) {
    amount += principal;
  }
  return Number(amount.toFixed(2));
}

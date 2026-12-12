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

import type { AppState, CalendarEvent, NaturalMonthSummary } from '../types/finance.js';
import { computeMetrics } from './financeEngine.js';

import { creditLedger } from './credit.js';
import { toYm } from '../workbench/dates.js';
import { loanPeriod, monthDiff } from './loanSchedule.js';
export { monthDiff };

/**
 * 按自然月（YYYY-MM）合成全部到期还款与大额提醒，计算当月总额与纯现金支出
 */
export function getNaturalMonthEvents(
  ym: string,
  state: AppState,
  baseStartYm?: string,
  referenceDate = new Date()
): NaturalMonthSummary {
  const [year = referenceDate.getFullYear(), month = referenceDate.getMonth() + 1] = ym.split('-').map(Number);
  const metrics = computeMetrics(state, referenceDate);
  const events: CalendarEvent[] = [];
  const paidMap = state.paidCalendarItems || {};
  const todayMidnight = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const daysInMonth = new Date(year, month, 0).getDate();

  function pushEvent(ev: Omit<CalendarEvent, 'key' | 'paid' | 'daysLeft'>, paid = !!paidMap[ym + '__' + ev.id]) {
    const key = `${ym}__${ev.id}`;
    const effDay = Math.min(Math.max(1, ev.day), daysInMonth);
    const dueDate = new Date(year, month - 1, effDay);
    const daysLeft = Math.round((dueDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
    events.push({ ...ev, day: effDay, key, paid, daysLeft });
  }

  const currentYm = toYm(referenceDate);

  // 1. All Loans (Core Mortgage + Consumer Loans + Combo Loans)
  for (const loan of metrics.coreLoans) {
    const idxFromBase = loanPeriod(loan, ym, baseStartYm ?? currentYm);
    if (idxFromBase < 0) continue;
    if (loan.isCoreMortgage) {
      pushEvent({
        id: `ev-${loan.id}`,
        day: loan.dueDay || 1,
        title: loan.name,
        category: '房贷',
        amount: loan.monthlyPayment,
        gjjOffset: loan.type === '公积金房贷',
        note: loan.type === '公积金房贷' ? '每月公积金可全额或部分对冲' : `${loan.method} (${loan.annualRate}%)`,
      });
      continue;
    }

    // Combo Loan (e.g., first 12 periods interest-only, remaining periods equal principal)
    if (loan.comboConfig) {
      const pNum = idxFromBase + 1;
      if (pNum >= 1 && pNum <= loan.comboConfig.totalPeriods) {
        const r = loan.annualRate / 100 / 12;
        const P0 = loan.comboConfig.originalPrincipal;
        let amt = P0 * r;
        let note = `第 ${pNum}/${loan.comboConfig.totalPeriods} 期（先息后本阶段）`;
        if (pNum > loan.comboConfig.interestOnlyPeriods) {
          const prinPeriods = loan.comboConfig.totalPeriods - loan.comboConfig.interestOnlyPeriods;
          const pIdx = pNum - loan.comboConfig.interestOnlyPeriods - 1;
          const prinPer = P0 / prinPeriods;
          const remPrin = P0 - pIdx * prinPer;
          amt = prinPer + remPrin * r;
          note = `第 ${pNum}/${loan.comboConfig.totalPeriods} 期（本金期，月供跳升预警）`;
        }
        pushEvent({
          id: `ev-${loan.id}`,
          day: loan.dueDay || 6,
          title: loan.name,
          category: '消费贷',
          amount: Number(amt.toFixed(2)),
          gjjOffset: false,
          note,
        });
      }
      continue;
    }

    // Standard Consumer Loan with optional exact bank overrides
    if (idxFromBase >= 0 && idxFromBase < loan.remainingPeriods) {
      let amt = loan.monthlyPayment;
      if (loan.exactMonthlyOverrides && loan.exactMonthlyOverrides[idxFromBase] != null) {
        amt = loan.exactMonthlyOverrides[idxFromBase]!;
      } else if (String(loan.method).includes('等额本金')) {
        const prinPer = loan.remainingPrincipal / loan.remainingPeriods;
        const remPrin = loan.remainingPrincipal - idxFromBase * prinPer;
        amt = prinPer + remPrin * (loan.annualRate / 100 / 12);
      }
      pushEvent({
        id: `ev-${loan.id}`,
        day: loan.dueDay || 15,
        title: loan.name,
        category: '消费贷',
        amount: Number(amt.toFixed(2)),
        gjjOffset: false,
        note: `第 ${idxFromBase + 1}/${loan.remainingPeriods} 期`,
      });
    }
  }

  // 2. 按到期月展示，保留历史账单及其还款状态。
  for (const card of state.creditAccounts) {
    const bill = creditLedger(state, card, currentYm).bills.find(b => b.ym === ym);
    if (!bill?.amount) continue;
    const paid = card.openingYm ? bill.outstanding === 0 : !!paidMap[ym + '__ev-cc-' + card.id];
    pushEvent({
      id: 'ev-cc-' + card.id, day: Number(bill.due.slice(-2)), title: card.name, category: '信用卡',
      amount: bill.amount, paidAmount: paid ? bill.amount : Number((bill.amount - bill.outstanding).toFixed(2)),
      outstanding: paid ? 0 : bill.outstanding, gjjOffset: false,
      note: paid ? '本期已结清' : '本期待还 ¥' + bill.outstanding.toFixed(2),
    }, paid);
  }

  // 3. Annual Insurance Policies due in this month
  for (const p of metrics.policiesDetailed) {
    if (!p.isFinished && Number(p.remindMonth) === month) {
      pushEvent({
        id: `ev-pol-${p.id}`,
        day: Number(p.remindDay) || 15,
        title: `${p.insured} · ${p.company}${p.name}`,
        category: '保单年费',
        amount: Number(p.annualCny.toFixed(2)),
        gjjOffset: false,
        note: p.currency !== 'CNY' ? `原币种 ${p.currency} ${p.annualPremium}` : '年度续期保费',
      });
    }
  }

  // 4. Special Annual Expenses marked for calendar
  for (const e of state.annualExpenses) {
    if (e.showInCalendar && Number(e.remindMonth) === month && e.annualAmount > 0) {
      pushEvent({
        id: `ev-ann-${e.id}`,
        day: Number(e.remindDay) || 15,
        title: e.name,
        category: e.category === '养车车险' ? '保单年费' : '家庭礼金/旅行',
        amount: Number(e.annualAmount),
        gjjOffset: false,
        note: e.note || '年度专项预算',
      });
    }
  }

  events.sort((a, b) => a.day - b.day);
  const debtTotal = events
    .filter((e) => e.category === '房贷' || e.category === '消费贷' || e.category === '信用卡')
    .reduce((s, e) => s + e.amount, 0);
  const policyTotal = events
    .filter((e) => e.category !== '房贷' && e.category !== '消费贷' && e.category !== '信用卡')
    .reduce((s, e) => s + e.amount, 0);
  const gjjTotal = events.filter((e) => e.gjjOffset).reduce((s, e) => s + e.amount, 0);
  const grandTotal = debtTotal + policyTotal;
  const cashOutOfPocket = grandTotal - gjjTotal;

  return { ym, year, month, events, debtTotal, policyTotal, gjjTotal, grandTotal, cashOutOfPocket };
}

/**
 * 生成标准 RFC5545 .ics 日历文件文本（支持 iOS/Android/macOS 原生导入，自带提前1天提醒）
 */
export function buildIcsContent(summaries: NaturalMonthSummary[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HQQ Workbench//RepaymentCalendar//CN',
    'CALSCALE:GREGORIAN',
  ];
  for (const summary of summaries) {
    const daysInMonth = new Date(summary.year, summary.month, 0).getDate();
    for (const ev of summary.events) {
      if (ev.category === '信用卡' && ev.paid) continue;
      const mo = String(summary.month).padStart(2, '0');
      const d = String(Math.min(ev.day, daysInMonth)).padStart(2, '0');
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.key}@hqq-workbench.local`);
      lines.push(`DTSTART;VALUE=DATE:${summary.year}${mo}${d}`);
      lines.push(`SUMMARY:【还款提醒】${ev.title} ¥${(ev.outstanding ?? ev.amount).toFixed(2)}`);
      lines.push(`DESCRIPTION:${ev.note}`);
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-P1D');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:明日到期：${ev.title} ¥${ev.amount.toFixed(2)}`);
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

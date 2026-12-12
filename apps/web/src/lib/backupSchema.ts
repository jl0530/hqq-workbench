import { z } from 'zod';
import { BOOK_STATUS, GOAL_CATEGORIES, MOOD_ORDER, NOTE_KINDS, SUBJECTS, TASK_GROUPS } from '@hqq/core';

const str = z.string();
const id = str.min(1);
const num = z.number();
const bool = z.boolean();
const money = num.nonnegative().refine(n => Number.isSafeInteger(Math.round(n * 100)) && Math.round(n * 100) / 100 === n);
const day = z.int().min(1).max(31);
const month = str.regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const date = z.iso.date();
const note = str.optional();
const named = { id, name: str };
const dated = { id, date };
const reminder = { remindMonth: z.int().min(1).max(12), remindDay: day };
const subject = z.enum(SUBJECTS);

const wb = z.object({
  diary: z.array(z.object({ ...dated, mood: z.enum(MOOD_ORDER), title: str, body: str, joys: str.array(), tags: str.array() })),
  projects: z.array(z.object({ ...named, tag: str, tone: z.enum(['blue','pink','yellow','lilac']), done: num, total: num, unit: str, note: str })),
  studyItems: z.array(z.object({ id, projectId: str, title: str, minutes: num, meta: str })),
  checkins: z.array(z.object({ ...dated, itemId: str, minutes: num })),
  studyNotes: z.array(z.object({ ...dated, projectId: str, text: str })),
  goals: z.array(z.object({ ...named, month, category: z.enum(GOAL_CATEGORIES), current: num, target: num,
    unit: z.enum(['%', '次', '天', '本', '节', '项']).optional(), linkedToWealth: bool.optional() })),
  habits: z.array(z.object(named)),
  habitLogs: z.record(str, date.array()),
  todos: z.array(z.object({ ...dated, text: str, tag: z.enum(['学习','日记','计划','财智']), done: bool })),
  events: z.array(z.object({ ...dated, title: str, note: str })),
  reviews: z.array(z.object({ month, good: str, improve: str, next: str, keywords: str.array() })),
  monthKeywords: z.record(month, str),
});

const fin = z.object({
  profile: z.object({ monthlySalary: num, annualBonus: num, monthlyGjjIncome: num, childSupportMonthly: num,
    monthlySideIncome: num, liquidCash: num, monthlyExpenseBudget: num, safeYieldRate: num }),
  market: z.object({ goldPriceCny: num, usdToCny: num, hkdToCny: num }),
  assets: z.array(z.object({ ...named, category: z.enum(['房产','车辆','存款理财','基金股票','黄金贵金属','其他']),
    currentValue: num, purchasePrice: num.optional(), purchaseDate: month.optional(), linkedToMortgage: bool,
    manualDebt: num, annualHoldingCost: num, expectedAnnualReturn: num, note })),
  goldHoldings: z.array(z.object({ id, label: str, grams: num, buyPrice: num.nullable(), ignoreCost: bool, note })),
  fxAccounts: z.array(z.object({ id, bank: str, hkdBalance: num, usdBalance: num, cnyBalance: num,
    usdActivated: bool, isDormant: bool, purpose: note, note })),
  loans: z.array(z.object({ ...named, type: z.enum(['公积金房贷','商业房贷','消费贷款','汽车贷款','经营贷款','其他贷款']),
    remainingPrincipal: num, annualRate: num, startYm: month.optional(), remainingPeriods: z.int().nonnegative(),
    monthlyPayment: num, dueDay: day.optional(), method: str, isCoreMortgage: bool,
    comboConfig: z.object({ startYm: month, totalPeriods: z.int().positive(), interestOnlyPeriods: z.int().nonnegative(),
      originalPrincipal: num }).optional(), exactMonthlyOverrides: num.array().optional(), note })),
  mortgageSchedule: z.array(z.object({ period: num, month, remPeriods: num, gjjBal: num, gjjInt: num, gjjPrin: num,
    gjjTotal: num, jhBal: num, jhInt: num, jhPrin: num, jhTotal: num, heating: num, parking: num, propertyFee: num,
    utilities: num, subtotal: num, paid: bool })),
  insurancePolicies: z.array(z.object({ ...named, ...reminder, insured: str.default(''), company: str.default(''),
    policyType: z.enum(['保障型','储蓄年金型']), currency: z.enum(['CNY','USD','HKD']), annualPremium: num,
    totalYears: num, paidYears: num, effectiveDate: note, cashValueCny: num.optional(), note })),
  educationCourses: z.array(z.object({ ...named, schedule: str.default(''), billingNote: note, annualTotalCost: num,
    aaRatio: num, prepaidBalance: num, remainingLessons: note, note })),
  annualExpenses: z.array(z.object({ ...named, ...reminder, category: str, annualAmount: num, showInCalendar: bool.optional(), note })),
  creditAccounts: z.array(z.object({ ...named, platform: str, fixedLimit: num.optional(), creditLimit: num,
    usedAmount: money, openingAmount: num.nonnegative().transform(n => Math.round(n * 100) / 100).pipe(money).optional(), openingYm: month.optional(),
    payments: z.record(month, money).optional(), billDay: day, dueDay: day, installmentAmount: num.optional(), installmentApr: num.optional(), note })),
  expenses: z.array(z.object({ ...dated, amount: num, category: str, nature: z.enum(['必要刚性','品质改善','非必要消费']),
    paymentId: str, paymentName: str, creditDueDate: date.optional(), note })),
  paidCalendarItems: z.record(str, bool),
  settings: z.object({ includeSavingsPolicyInAssets: bool }),
});

const task = z.object({ ...named, group: z.enum(TASK_GROUPS), stars: num, tip: note, startDate: date.optional() });
const edu = z.object({
  child: z.object({ nickname: str, grade: str, screenLimit: num, bedtime: str }),
  tasks: task.array(),
  archivedTasks: task.extend({ endDate: date }).array().optional(),
  taskLogs: z.array(z.object({ ...dated, taskId: str, stars: num })),
  homework: z.array(z.object({ ...dated, subject, content: str, done: bool, checked: bool })),
  mistakes: z.array(z.object({ ...dated, subject, content: str, reason: note, mastered: bool })),
  books: z.array(z.object({ id, title: str, author: note, status: z.enum(BOOK_STATUS), pagesRead: num.optional(), totalPages: num.optional() })),
  readingLogs: z.array(z.object({ ...dated, bookId: note, minutes: num })),
  scores: z.array(z.object({ ...dated, subject, name: str, score: num, full: num })),
  rewards: z.array(z.object({ ...named, cost: num })),
  redemptions: z.array(z.object({ ...dated, name: str, cost: num })),
  screen: z.record(date, num),
  notes: z.array(z.object({ ...dated, kind: z.enum(NOTE_KINDS), text: str })),
});

export const backupSchema = z.object({
  app: z.literal('hqq-workbench'), version: z.literal(1), exportedAt: z.iso.datetime({ offset: true }),
  wb, fin, edu: edu.optional(),
});

import { expect, it } from 'vitest';
import { creditDueDate, creditLedger, createEmptyFinanceState, deleteExpense, getNaturalMonthEvents,
  reconcileCredit, saveExpense, saveExpenses, setCreditPaid, type ExpenseRecord } from '../src/index.js';

const base = () => ({
  ...createEmptyFinanceState(),
  creditAccounts: ['a','b'].map(id => ({
    id, name:id, platform:'信用卡', billDay:15, dueDay:8, creditLimit:1000, usedAmount:0,
    openingAmount:0, openingYm:'2026-12',
  })),
});
const tx = (id:string, date:string, amount:number, paymentId='a'):ExpenseRecord => ({
  id,date,amount,paymentId,paymentName:paymentId,nature:'必要刚性',category:'餐饮',
});
it.each([
  ['2026-12-15',15,8,'2027-01-08'], ['2026-12-16',15,8,'2027-02-08'],
  ['2024-02-29',31,10,'2024-03-10'], ['2023-02-28',10,31,'2023-03-31'],
  ['2024-02-01',1,31,'2024-02-29'], ['2025-02-01',1,31,'2025-02-28'],
  ['2025-02-25',28,31,'2025-02-28'],
  ['2026-12-01',1,1,'2027-01-01'],
] as const)('消费 %s，账单日 %i，还款日 %i', (date,billDay,dueDay,expected) => {
  expect(creditDueDate(date,{billDay,dueDay})).toBe(expected);
});

it('部分还款、重复提交、超额拦截与撤销按卡按期隔离', () => {
  const s = saveExpenses(base(), [tx('x','2026-12-15',10.11),tx('y','2026-12-16',50),tx('z','2026-12-15',100,'b')]);
  const paid = setCreditPaid(s,'a','2027-01',3.15);
  const again = setCreditPaid(paid,'a','2027-01',3.15);
  expect(again.creditAccounts.map(c => c.usedAmount)).toEqual([56.96,100]);
  expect(getNaturalMonthEvents('2027-01',again).events[0]).toMatchObject({ outstanding:6.96, paid:false });
  expect(setCreditPaid(again,'a','2027-01',11)).toBe(again);
  const settled = setCreditPaid(paid,'a','2027-01',10.11);
  expect(getNaturalMonthEvents('2027-01',settled).events[0]?.paid).toBe(true);
  expect(setCreditPaid(settled,'a','2027-01',0).creditAccounts[0]?.usedAmount).toBe(60.11);
});

it('删改已还流水保留溢缴款，跨卡移动不串账', () => {
  const s = saveExpenses(base(), [tx('x','2026-12-15',100),tx('y','2026-12-16',80)]);
  const paid = setCreditPaid(s,'a','2027-01',100);
  const deleted = deleteExpense(paid,'x');
  expect(creditLedger(deleted,deleted.creditAccounts[0]!)).toMatchObject({surplus:20,balance:0});
  const moved = saveExpense(paid,tx('x','2026-12-15',100,'b'));
  expect(moved.creditAccounts.map(c => c.usedAmount)).toEqual([0,100]);
  const edited = saveExpense(paid,tx('x','2026-12-15',120));
  expect(edited.creditAccounts[0]?.usedAmount).toBe(100);
  expect(getNaturalMonthEvents('2027-01',edited).events[0]?.paid).toBe(false);
});

it('旧余额不重复计算历史消费，反复迁移保持一致', () => {
  const s = createEmptyFinanceState();
  s.creditAccounts.push({ id:'a', name:'卡', platform:'信用卡', usedAmount:150, creditLimit:200, billDay:15, dueDay:8 });
  s.expenses = [tx('old','2026-11-30',100)];
  const first = reconcileCredit(s,'2026-12');
  expect(first.creditAccounts[0]?.usedAmount).toBe(150);
  expect(reconcileCredit(first,'2027-01')).toBe(first);
  expect(saveExpense(first,tx('old','2026-11-30',90)).creditAccounts[0]?.usedAmount).toBe(140);
  expect(deleteExpense(first,'old').creditAccounts[0]?.usedAmount).toBe(50);
});

it('增量索引与完整重建一致，跨卡、跨月、删除、撤销后旧快照不变', () => {
  let state = saveExpenses(base(), Array.from({ length: 400 }, (_, i) =>
    tx(String(i), i % 2 ? '2026-12-01' : '2027-02-25', 100 + i, i % 3 ? 'a' : 'b')));
  const original = state;
  const old = structuredClone(original);
  for (let i = 0; i < 100; i++) {
    if (i % 5 === 0) state = deleteExpense(state, String(i));
    else if (i % 5 === 1) state = setCreditPaid(state,'a','2027-01',i);
    else state = saveExpense(state,tx(String(i % 5 === 2 ? i+500 : i), '2026-11-25',i, i%2 ? 'b' : 'a'));
    const full = reconcileCredit(structuredClone(state));
    for (const [j, c] of state.creditAccounts.entries()) {
      expect(creditLedger(state,c)).toEqual(creditLedger(full,full.creditAccounts[j]!));
      expect(c.usedAmount).toBe(full.creditAccounts[j]!.usedAmount);
    }
  }
  expect(original).toEqual(old);
});

it('修改账单规则后同月多到期日，移除最早一笔仍显示正确日期', () => {
  const first = saveExpense(base(),tx('x','2026-12-05',20));
  const changed = { ...first, creditAccounts: first.creditAccounts.map(c => ({ ...c, dueDay:12 })) };
  const second = saveExpense(changed,tx('y','2026-12-05',30));
  expect(creditLedger(second,second.creditAccounts[0]!).bills[0]?.due).toBe('2027-01-08');
  const removed = deleteExpense(second,'x');
  expect(creditLedger(removed,removed.creditAccounts[0]!).bills[0]?.due).toBe('2027-01-12');
});

it('提前清偿同月第一笔后，剩余账单按下一到期日提醒', () => {
  const first = saveExpense(base(), tx('x','2026-12-05',20));
  const changed = { ...first, creditAccounts: first.creditAccounts.map(c => ({ ...c, dueDay:12 })) };
  const second = saveExpense(changed, tx('y','2026-12-09',30));
  const paid = setCreditPaid(second,'a','2027-01',20);
  const events = getNaturalMonthEvents('2027-01', paid, undefined, new Date(2027,0,9)).events;
  expect(events[0]).toMatchObject({ day:12, daysLeft:3, outstanding:30 });
  const undo = setCreditPaid(paid,'a','2027-01',19);
  expect(creditLedger(undo, undo.creditAccounts[0]!).bills[0]?.due).toBe('2027-01-08');
});

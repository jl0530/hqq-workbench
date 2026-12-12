import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { createEmptyFinanceState, saveExpense, type AppState, type ExpenseRecord } from '@hqq/core';
import { db, saveKey } from '../src/store/db';
import { loadFinance, writeFinance } from '../src/store/financeStorage';

const row = (i: number): ExpenseRecord => ({
  id: String(i), amount: i, date: '2026-01-01', category: '餐饮', nature: '必要刚性',
  paymentId: 'cash', paymentName: '现金',
});
const ledger = (n: number) => ({ ...createEmptyFinanceState(), expenses: Array.from({ length:n }, (_,i) => row(i)) });
const persist = async (fin: AppState, prev?: AppState) => {
  const commit = await db.transaction('rw', db.kv, () => writeFinance(fin, prev));
  commit?.();
};
const read = () => db.transaction('r', db.kv, loadFinance);
beforeEach(async () => { await db.kv.clear(); });

it('旧版大账本可直接读取，首次保存后仍按原顺序读取全部流水', async () => {
  const initial = ledger(2101);
  await saveKey('finance', initial);
  const old = (await read())!;
  expect(old).toEqual(initial);
  const next = saveExpense(old, row(9999));
  await persist(next, old);
  expect(await read()).toEqual(next);
  expect(await db.kv.count()).toBe(4);
});

it('修改中间流水只更新对应页，插入到头部保留其他页面，缩小账本清理旧页', async () => {
  const first = ledger(2048);
  await persist(first);
  const changed: string[] = [];
  const record = (_mods: unknown, key: string) => { changed.push(key); };
  db.kv.hook('updating', record);
  try {
    const second = saveExpense(first, { ...row(1024), amount: 123 });
    await persist(second, first);
    expect(changed.sort()).toEqual(['expense-page/0','finance']);
    changed.length = 0;
    const third = saveExpense(second, row(9999));
    await persist(third, second);
    expect(changed).toEqual(['finance']);
    expect(await read()).toEqual(third);
    const small = ledger(4);
    await persist(small, third);
    expect(await read()).toEqual(small);
    expect(await db.kv.count()).toBe(1);
  } finally {
    db.kv.hook('updating').unsubscribe(record);
  }
});

it('事务失败不发布新版本，重试成功后拒绝过期窗口覆盖', async () => {
  const first = ledger(1024);
  await persist(first);
  const stale = (await read())!;
  const next = saveExpense(first, { ...row(0), amount: 500 });
  await expect(db.transaction('rw', db.kv, async () => {
    await writeFinance(next, first);
    throw new Error('模拟失败');
  })).rejects.toThrow('模拟失败');
  expect(await read()).toEqual(first);
  await persist(next, first);
  await expect(persist(ledger(20), stale)).rejects.toThrow('其他窗口');
  expect(await read()).toEqual(next);
});

it('缺页时阻止加载残缺财务状态', async () => {
  await persist(ledger(1025));
  await db.kv.delete('expense-page/0');
  await expect(read()).rejects.toThrow('分块缺失');
});

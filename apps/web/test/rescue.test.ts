import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { createEmptyFinanceState, createEmptyEducation, createEmptyWorkbench } from '@hqq/core';
import { db, loadKey } from '../src/store/db';
import { loadFinance, writeFinance } from '../src/store/financeStorage';
import { hydrate, useStore } from '../src/store/useStore';

it('缺页后从完整备份救援，原始残页保留', async () => {
  const reload = vi.fn();
  vi.stubGlobal('window', { location:{ reload } });
  const f = createEmptyFinanceState();
  f.expenses = Array.from({length:1025}, (_, i) => ({
    id:String(i), date:'2026-12-01', amount:1, category:'餐饮', nature:'必要刚性', paymentId:'cash', paymentName:'现金',
  }));
  await db.transaction('rw', db.kv, () => writeFinance(f));
  await db.kv.delete('expense-page/0');
  expect(await hydrate()).toBe(false);
  const data = { wb:createEmptyWorkbench(), edu:createEmptyEducation(), fin:f };
  await useStore.getState().importBackup(data);
  expect(reload).toHaveBeenCalledOnce();
  expect(await loadFinance()).toEqual(f);
  expect(await loadKey('education')).toEqual(data.edu);
  const original = await db.kv.where('key').startsWith('rescue-').first();
  expect(original?.value).toContainEqual(expect.objectContaining({key:'expense-page/1'}));
});

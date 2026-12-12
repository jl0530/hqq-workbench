import type { AppState, ExpenseRecord } from '@hqq/core';
import { db, loadKey, saveKey } from './db';

const KEY = 'finance';
const PREFIX = 'expense-page/';
const SIZE = 1024;
type Header = {
  format: 'expense-pages-v1';
  count: number;
  revision: string;
  data: Omit<AppState, 'expenses'>;
};
const revisions = new WeakMap<AppState, string>();
const pageCount = (n: number) => Math.ceil(n / SIZE);
const pageKey = (i: number) => PREFIX + i;

/** 从尾部划分，头部追加不改变旧页。读取必须和其它工作台数据处于同一个事务。 */
export async function loadFinance(): Promise<AppState | undefined> {
  const row = await loadKey<AppState | Header>(KEY);
  if (!row || !('format' in row)) return row;
  if (row.format !== 'expense-pages-v1' || !Number.isSafeInteger(row.count) || row.count < SIZE) {
    throw new Error('无法识别财务存储格式');
  }
  const keys = Array.from({ length: pageCount(row.count) }, (_, i) => pageKey(i));
  const pages = await db.kv.bulkGet(keys);
  const expenses: ExpenseRecord[] = [];
  for (let i = pages.length - 1; i >= 0; i--) {
    const page = pages[i]?.value;
    if (!Array.isArray(page) || page.length !== Math.min(SIZE, row.count - i * SIZE)) {
      throw new Error('财务流水分块缺失，请检查本机存储');
    }
    expenses.push(...page);
  }
  const fin = { ...row.data, expenses };
  revisions.set(fin, row.revision);
  return fin;
}

function unchanged(rows: ExpenseRecord[], prev: ExpenseRecord[], page: number) {
  const end = rows.length - page * SIZE;
  const oldEnd = prev.length - page * SIZE;
  if (Math.min(end, SIZE) !== Math.min(oldEnd, SIZE)) return false;
  for (let j = 1; j <= Math.min(end, SIZE); j++) {
    if (rows[end - j] !== prev[oldEnd - j]) return false;
  }
  return true;
}

/** 只在现有 rw 事务内调用。返回提交后才生效的版本标记。 */
export async function writeFinance(fin: AppState, previous?: AppState) {
  const { expenses, ...data } = fin;
  const revision = previous && revisions.get(previous);
  const old = await loadKey<Header | AppState>(KEY);
  const header = old && 'format' in old ? old : undefined;
  if (previous && revision !== header?.revision) {
    throw new Error('其他窗口已更新账本，请先导出当前修改并重新加载');
  }
  const count = expenses.length;
  if (count < SIZE) {
    if (header) await db.kv.where('key').startsWith(PREFIX).delete();
    await saveKey(KEY, fin);
    return;
  }
  const base = revision ? previous?.expenses : undefined;
  const pages = pageCount(count);
  if (header && pageCount(header.count) > pages) {
    await db.kv.bulkDelete(Array.from({ length: pageCount(header.count) - pages }, (_, i) => pageKey(i + pages)));
  }
  if (expenses !== base) {
    const writes = [];
    for (let i = 0; i < pages; i++) {
      if (base && unchanged(expenses, base, i)) continue;
      const end = count - i * SIZE;
      writes.push({ key: pageKey(i), value: expenses.slice(Math.max(0, end - SIZE), end), updatedAt: Date.now() });
    }
    if (writes.length) await db.kv.bulkPut(writes);
  }
  const next: Header = { format: 'expense-pages-v1', data, count, revision: crypto.randomUUID() };
  await saveKey(KEY, next);
  return () => revisions.set(fin, next.revision);
}

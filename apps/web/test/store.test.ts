import 'fake-indexeddb/auto';
import { beforeAll, expect, it, vi } from 'vitest';
import { createDemoState, createEmptyFinanceState, createEmptyWorkbench, toYm, type AppState } from '@hqq/core';
import { db, loadKey, saveKey } from '../src/store/db';
import { beforeRestore, flushPendingSaves, hydrate, useStore } from '../src/store/useStore';

beforeAll(async () => {
  vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener: vi.fn() });
  const f = createDemoState();
  delete f.loans[0]!.startYm;
  await saveKey('finance', f);
  expect(await hydrate()).toBe(true);
});

it('启动后补齐并持久化旧贷款起算月', async () => {
  expect((await loadKey<AppState>('finance'))?.loans[0]?.startYm).toBe(toYm(new Date()));
});

it('单独改财智只写财智模块', async () => {
  const keys: string[] = [];
  const record = (_mods: unknown, key: string) => { keys.push(key); };
  db.kv.hook('updating', record);
  try {
    useStore.getState().updateProfile({ monthlySalary: 999 });
    expect(await flushPendingSaves()).toBe(true);
    expect(keys).toEqual(['snapshot-revision', 'finance']);
  } finally {
    db.kv.hook('updating').unsubscribe(record);
  }
});

it('第三个模块写失败时全部回滚，重试后保存最新修改', async () => {
  const old = await loadKey('finance');
  const fail = (_mods: unknown, key: string) => { if (key === 'education') throw new Error('disk full'); };
  db.kv.hook('updating', fail);
  try {
    useStore.getState().updateProfile({ monthlySalary: 123 });
    useStore.getState().updateEdu(e => ({ child: { ...e.child, nickname: '测试' } }));
    expect(await flushPendingSaves()).toBe(false);
    expect(useStore.getState().saveError).toBeTruthy();
    expect(await loadKey('finance')).toEqual(old);
    const next = { wb: createEmptyWorkbench(), fin: createEmptyFinanceState() };
    await expect(useStore.getState().importBackup(next)).rejects.toThrow();
    expect(useStore.getState().fin.profile.monthlySalary).toBe(123);
  } finally {
    db.kv.hook('updating').unsubscribe(fail);
  }
  const saving = flushPendingSaves();
  useStore.getState().updateProfile({ monthlySalary: 456 });
  expect(await Promise.all([saving, flushPendingSaves()])).toEqual([true, true]);
  expect((await loadKey<AppState>('finance'))?.profile.monthlySalary).toBe(456);
  expect(useStore.getState().saveError).toBeUndefined();
});

it('恢复失败保留原状态，成功后可取回旧快照', async () => {
  const current = useStore.getState();
  const next = { wb: createEmptyWorkbench(), fin: createEmptyFinanceState(), edu: { ...current.edu, tasks: [] } };
  const fail = (_mods: unknown, key: string) => { if (key === 'education') throw new Error('disk full'); };
  db.kv.hook('updating', fail);
  try {
    await expect(current.importBackup(next)).rejects.toThrow();
    expect(useStore.getState().fin).toBe(current.fin);
    expect(await beforeRestore()).toBeUndefined();
    expect(await loadKey('finance')).toEqual(current.fin);
  } finally {
    db.kv.hook('updating').unsubscribe(fail);
  }
  await current.importBackup(next);
  expect(await loadKey('finance')).toEqual(next.fin);
  expect((await beforeRestore())?.fin).toEqual(current.fin);
  expect(useStore.getState().edu.tasks).toEqual([]);
  await current.importBackup({ wb: current.wb, fin: current.fin });
  expect(useStore.getState().edu).toEqual(next.edu);
});

it('批量导入编号重复时取消整批写入', () => {
  const old = useStore.getState();
  const rec = { id:'duplicate', date:'2026-12-01', amount:1, category:'餐饮', nature:'必要刚性',
    paymentId:'cash', paymentName:'现金' } as const;
  expect(() => old.importExpenses([rec, rec])).toThrow('导入笔数');
  expect(useStore.getState().fin).toBe(old.fin);
});

it('旧窗口不可覆盖任一模块或替换恢复前快照', async () => {
  const prior = await beforeRestore();
  const revision = await loadKey('snapshot-revision');
  await saveKey('snapshot-revision', 'external');
  const state = useStore.getState();
  await expect(state.importBackup(state)).rejects.toThrow('其他窗口');
  expect(await beforeRestore()).toEqual(prior);
  state.addEvent('2026-12-10', '冲突日程', '');
  expect(await flushPendingSaves()).toBe(false);
  expect(useStore.getState().saveError).toContain('其他窗口');
  await saveKey('snapshot-revision', revision);
  expect(await flushPendingSaves()).toBe(true);
});

it('单独编辑删除日程，不影响其他日程', async () => {
  const state = useStore.getState();
  const id = state.wb.events.at(-1)!.id;
  state.addEvent('2026-12-10', '更正后', '备注', id);
  expect(useStore.getState().wb.events.at(-1)?.title).toBe('更正后');
  state.deleteEvent(id);
  expect(useStore.getState().wb.events).toEqual(state.wb.events.slice(0,-1));
  expect(await flushPendingSaves()).toBe(true);
});

it('首次文件夹备份写入失败时不报告成功', async () => {
  const { pickFolder, useBackup } = await import('../src/store/autoBackup');
  class FullFolder {
    name = 'test-folder';
    async getFileHandle() { throw new Error('模拟磁盘已满'); }
  }
  Object.assign(window, { showDirectoryPicker: async () => new FullFolder() });
  expect(await pickFolder()).toBe(false);
  expect(useBackup.getState().settings.lastError).toContain('模拟磁盘已满');
  expect(useBackup.getState().settings.lastSuccessAt).toBeUndefined();
});

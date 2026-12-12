import { expect, it } from 'vitest';
import { createDemoState, createEducationSeed, createWorkbenchSeed } from '@hqq/core';
import { backupJson, readBackup } from '../src/lib/backup';

const raw = backupJson(createWorkbenchSeed(), createDemoState(), createEducationSeed());
const file = (data: unknown) => new File([JSON.stringify(data)], 'backup.json');

it('完整备份往返保留三个模块', async () => {
  const original = JSON.parse(raw);
  expect(await readBackup(file(original))).toEqual(original);
});

it('允许旧版省略教育，按导出月份补齐旧贷款', async () => {
  const old = JSON.parse(raw);
  delete old.edu;
  delete old.fin.loans[0].startYm;
  old.exportedAt = '2027-03-15T12:00:00Z';
  const result = await readBackup(file(old));
  expect(result.edu).toBeUndefined();
  expect(result.fin.loans[0]?.startYm).toBe('2027-03');
});

it('旧表单省略的选填文字可正常恢复', async () => {
  const data = JSON.parse(raw);
  delete data.fin.insurancePolicies[0].company;
  delete data.fin.insurancePolicies[0].insured;
  data.fin.educationCourses.push({ id: 'course', name: '绘画', annualTotalCost: 0, aaRatio: 1, prepaidBalance: 0 });
  const result = await readBackup(file(data));
  expect(result.fin.insurancePolicies[0]).toMatchObject({ company: '', insured: '' });
  expect(result.fin.educationCourses[0]?.schedule).toBe('');
});

it.each(['fin.settings','fin.profile.monthlySalary','fin.loans.0.remainingPrincipal','wb.habitLogs',
  'wb.diary.0.tags','edu.redemptions','edu.screen','exportedAt','version'])('拒绝残缺备份 %s', async path => {
  const data = JSON.parse(raw);
  const parts = path.split('.');
  const last = parts.pop()!;
  delete parts.reduce((obj, key) => obj[key], data)[last];
  await expect(readBackup(file(data))).rejects.toThrow(path);
});

it('信用账户期初、在账金额或流水编号异常时拒绝覆盖', async () => {
  const data = JSON.parse(raw);
  const card = data.fin.creditAccounts[0];
  card.openingYm = '2026-12';
  await expect(readBackup(file(data))).rejects.toThrow('期初');
  card.openingAmount = 2;
  await expect(readBackup(file(data))).rejects.toThrow('余额');
  card.openingAmount = card.usedAmount;
  const rec = { id:'dup', amount:1, date:'2026-12-01', nature:'必要刚性', category:'交通', paymentId:'cash', paymentName:'现金' };
  data.fin.expenses = [rec,rec];
  await expect(readBackup(file(data))).rejects.toThrow('重复');
});

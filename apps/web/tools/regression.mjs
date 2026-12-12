import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({
  root: fileURLToPath(new URL('../', import.meta.url)), configFile: false,
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
let browser;
try {
  const baseURL = server.resolvedUrls.local[0];
  assert.notEqual(new URL(baseURL).port, '5777');
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge', headless: true });
  const context = await browser.newContext({ baseURL, timezoneId: 'Asia/Singapore', viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(new Date('2027-01-03T04:00:00Z'));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const visible = text => page.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
  async function download(name) {
    const [file] = await Promise.all([page.waitForEvent('download'), button(name).click()]);
    return JSON.parse(await readFile(await file.path(), 'utf8'));
  }
  const upload = data => page.locator('input[type=file]').setInputFiles({
    name: 'fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.goto('/settings');
  const original = await download('导出备份');
  const fixture = structuredClone(original);
  delete fixture.fin.settings;
  await upload(fixture);
  await visible(/备份数据缺失.*fin.settings/);
  assert.equal(await button('确认恢复').count(), 0);
  fixture.fin.settings = original.fin.settings;
  const f = fixture.fin;
  for (const key of Object.keys(f.profile)) f.profile[key] = 0;
  f.profile.monthlySalary = 10000;
  for (const key of Object.keys(f)) if (Array.isArray(f[key])) f[key] = [];
  f.creditAccounts = [{ id: 'card', name: '跨年卡', platform: '信用卡', creditLimit: 5000, usedAmount: 600, billDay: 1, dueDay: 8 }];
  f.expenses = ['2026-12-31','2027-01-01'].map((date,i) => ({
    id: date, date, amount: i ? 500 : 3000, category: '餐饮', nature: '必要刚性', paymentId: 'cash', paymentName: '现金',
  }));
  await upload(fixture);
  await button('确认恢复').click();
  await visible(/已恢复备份/);
  assert.deepEqual((await download('导出上次恢复前的数据')).fin, original.fin);
  await page.reload();
  Object.assign(f.creditAccounts[0], { openingAmount: 600, openingYm: '2027-01' });
  assert.deepEqual((await download('导出备份')).fin, f);
  console.log('PASS 备份校验、恢复、快照和刷新');
  await page.goto('/wealth');
  await visible('¥9,500');
  await page.goto('/wealth/edit?s=creditAccounts');
  await button('登记还款').click();
  await page.getByLabel('本次还款金额').fill('200.25');
  await button('确认还款').click();
  await visible('信用账单 · 待还 ¥399.75');
  await page.waitForTimeout(500);
  await page.goto('/wealth');
  await visible(/本期待还 ¥399.75/);
  await button('跨年卡 标记已还').click();
  await button('跨年卡 已还，点击撤销').waitFor();
  await page.waitForTimeout(500);
  await page.reload();
  await button('跨年卡 已还，点击撤销').waitFor();
  await page.goto('/wealth/edit?s=expense');
  await page.getByPlaceholder('0.00').first().fill('12.34');
  await page.getByLabel(/支付方式/).selectOption('card');
  await visible('预计还款日 2027-02-08');
  await button('记下').click();
  await visible(/跨年卡 · 2027-02-08 到期/);
  await page.waitForTimeout(500);
  await page.goto('/wealth/edit?s=creditAccounts');
  await visible('信用账单 · 待还 ¥12.34');
  await button('全部账单').click();
  await visible(/跨年卡 · 2027-01-08 已结清/);
  console.log('PASS 跨年月结余、部分还款、结清及下期账单');
  await page.goto('/wealth/edit?s=import');
  await button(/识图模型设置/).click();
  await page.locator('input[type=password]').fill('fixture-only');
  await button('保存设置').click();
  await page.reload();
  await button(/识图模型设置/).click();
  assert.equal(await page.locator('input[type=password]').inputValue(), 'fixture-only');
  await page.goto('/settings');
  await button('清除本页云端配置和密钥').click();
  await visible(/当前标签页的云端配置已清除/);
  await page.goto('/wealth/edit?s=import');
  await button(/识图模型设置.*未设置/).waitFor();
  console.log('PASS 模拟密钥会话保存和清除');
  await page.goto('/kids');
  await button('管理打卡项').click();
  await button('+ 新建打卡项').click();
  const form = page.locator('form').filter({ hasText: '新建打卡项' });
  await form.getByLabel(/打卡内容/).fill('回归阅读');
  await form.getByRole('button', { name: '添加', exact: true }).click();
  await button('删除 回归阅读').waitFor();
  await page.waitForTimeout(500);
  await page.clock.setFixedTime(new Date('2027-01-04T04:00:00Z'));
  await page.reload();
  await button('管理打卡项').click();
  await button('删除 回归阅读').click();
  await button('确认删除？').click();
  await page.waitForTimeout(500);
  await page.goto('/settings');
  const edited = await download('导出备份');
  const task = edited.edu.archivedTasks.find(t => t.name === '回归阅读');
  assert.equal(task.startDate, '2027-01-03');
  assert.equal(task.endDate, '2027-01-04');
  assert.equal(edited.fin.paidCalendarItems['2027-01__ev-cc-card'], true);
  edited.fin.profile.monthlySalary = 0;
  edited.fin.expenses = [];
  edited.fin.creditAccounts[0].usedAmount = 0;
  await upload(edited);
  await button('确认恢复').click();
  await visible(/已恢复备份/);
  await page.goto('/wealth');
  await visible(/录入收入、资产或贷款后/);
  assert.equal(await page.getByText('从这里开始录入').count(), 0);
  console.log('PASS 任务跨日归档、备份再恢复、仅有信用卡时的提示');
  await page.goto('/settings');
  await upload(original);
  await button('确认恢复').click();
  await visible(/已恢复备份/);
  await page.goto('/wealth/edit?s=expense');
  const other = await page.context().newPage();
  other.setDefaultTimeout(5000);
  await other.goto('/wealth/edit?s=expense');
  await other.getByPlaceholder('0.00').first().waitFor();
  async function add(tab, amount) {
    await tab.getByPlaceholder('0.00').first().fill(amount);
    await tab.getByRole('button', { name:'记下', exact:true }).click();
  }
  await add(page, '22.22');
  await visible(/当前账本含示例/);
  assert.equal(await button('清空演示，开始录入').count(), 0);
  await page.waitForTimeout(400);
  await add(other, '33.33');
  await other.getByRole('alert').filter({ hasText:'其他窗口' }).waitFor();
  await other.close();
  await page.goto('/settings');
  assert.equal((await download('导出备份')).fin.expenses[0].amount, 22.22);
  console.log('PASS 多窗口写冲突、混合账本隐藏清空演示入口');

  await page.goto('/diary');
  const chat = page.getByRole('region', { name:'心情树洞' });
  await button('模型设置').click();
  await chat.getByLabel('接口地址').fill('https://a.invalid/v1');
  await chat.getByLabel('API Key', {exact:true}).fill('fixture-only');
  await chat.getByRole('button', { name:'保存', exact:true }).click();
  await chat.getByRole('checkbox').click();
  await button('同意发送').click();
  await button('模型设置').click();
  await chat.getByLabel('接口地址').fill('https://b.invalid/v1');
  assert.equal(await chat.getByLabel('API Key', {exact:true}).inputValue(), '');
  await chat.getByLabel('API Key', {exact:true}).fill('fixture-b');
  await chat.getByRole('button', { name:'保存', exact:true }).click();
  assert.equal(await chat.getByRole('checkbox').isChecked(), false);
  console.log('PASS 树洞更换接口后清除密钥和授权');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}

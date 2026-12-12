import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const days = Array.from({ length: 3652 }, (_, i) => new Date(Date.UTC(2017,0,i+1)).toISOString().slice(0,10));
const count = 100000;
const csv = '交易日期,金额,收/支,支付方式,备注\n' + Array.from({ length: count }, (_, i) =>
  days[Math.floor(i * days.length / count)] + ',1,支出,常用信用卡（示例）,case' + i).join('\n');
const server = await preview({ root: fileURLToPath(new URL('../', import.meta.url)), configFile: false,
  preview: { host:'127.0.0.1', port:0, strictPort:true } });
const baseURL = server.resolvedUrls.local[0];
const channel = process.env.TEST_BROWSER || 'msedge';
let browser;
try {
  assert.notEqual(new URL(baseURL).port, '5777');
  browser = await chromium.launch({channel, headless:true});
  for (let round = 1; round <= Number(process.env.IMPORT_ROUNDS || 1); round++) {
    const ctx = await browser.newContext({baseURL, timezoneId:'Asia/Singapore'});
    const page = await ctx.newPage();
    const button = name => page.getByRole('button', {name, exact:true});
    async function snapshot() {
      await page.goto('/settings');
      const [file] = await Promise.all([page.waitForEvent('download'), button('导出备份').click()]);
      return JSON.parse(await readFile(await file.path(), 'utf8')).fin;
    }
    const before = await snapshot();
    await page.goto('/wealth/edit?s=import');
    await page.locator('input[type=file]').first().setInputFiles({
      name:'ten-years.csv', mimeType:'text/csv', buffer:Buffer.from(csv),
    });
    await button('加入预览').click();
    await button('保存 100000 条到日常记账').click();
    await page.getByText(/已保存/).first().waitFor();
    const after = await snapshot();
    const rows = after.expenses.filter(e => e.note?.startsWith('case'));
    assert.equal(rows.length, count);
    assert.equal(new Set(rows.map(r => r.id)).size, count);
    assert.equal(new Set(rows.map(r => r.note)).size, count);
    assert.ok(rows.every(r => r.paymentId === before.creditAccounts[0].id && r.amount === 1));
    assert.equal(after.creditAccounts[0].usedAmount - before.creditAccounts[0].usedAmount, count);
    console.log(channel, round, 'PASS', rows.length);
    await ctx.close();
  }
} finally {
  await browser?.close();
  await server.close();
}

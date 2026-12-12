import { it } from 'vitest';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import {
  addDays, addMonths, cents, computeMetrics, createEmptyEducation, createEmptyFinanceState,
  createEmptyWorkbench, creditLedger, eduMonthSummary, getNaturalMonthEvents, monthCalendar,
  saveExpenses, setCreditPaid, type ExpenseRecord,
} from '../packages/core/src/index';
import { backupJson, readBackup } from '../apps/web/src/lib/backup';

it('十年全量对账、跨模块备份与生产浏览器恢复', async () => {
  const stats: Record<string, number> = {};
  const timed = async <T>(label: string, fn: () => T | Promise<T>) => {
    const t = performance.now();
    const value = await fn();
    stats[label] = Math.round(performance.now() - t);
    return value;
  };
  const wb = createEmptyWorkbench();
  const edu = createEmptyEducation();
  const dates: string[] = [];
  wb.projects.push({ id:'p', name:'学习', tag:'阅读', tone:'blue', done:0, total:4000, unit:'天', note:'' });
  wb.studyItems.push({ id:'s', projectId:'p', title:'阅读', minutes:25, meta:'' });
  for (let d = '2017-01-01'; d < '2027-01-01'; d = addDays(d, 1)) {
    dates.push(d);
    wb.diary.push({ id:d, date:d, title:d, body:'十年合成数据。'.repeat(30), joys:[], tags:[], mood:'calm' });
    wb.checkins.push({ id:d, date:d, itemId:'s', minutes:25 });
    wb.todos.push({ id:d, date:d, text:'复习', tag:'计划', done:true });
    wb.events.push({ id:d, date:d, title:'复盘', note:'' });
    for (const task of edu.tasks) edu.taskLogs.push({ id:d+task.id, date:d, taskId:task.id, stars:task.stars });
    edu.readingLogs.push({ id:d, date:d, minutes:20 });
    edu.homework.push({ id:d, date:d, subject:'语文', content:'复习', done:true, checked:true });
  }
  assert.equal(dates.length, 3652);
  const initial = createEmptyFinanceState();
  initial.profile.monthlySalary = 30000;
  initial.creditAccounts = Array.from({ length:10 }, (_, i) => ({
    id:'c'+i, name:'压测卡'+i, platform:'信用卡', creditLimit:50000, usedAmount:0,
    openingAmount:0, openingYm:'2017-01', billDay:[1,5,10,15,20,25,28,29,30,31][i]!,
    dueDay:[20,25,1,5,28,12,8,15,20,22][i]!,
  }));
  const expected = new Map<string, number>();
  const spend = new Map<string, number>();
  const records: ExpenseRecord[] = [];
  let total = 0;
  // 独立参考算法以 UTC 日期推进，按卡、按还款日逐分核对。
  for (let i=0; i<100000; i++) {
    const date = dates[Math.floor(i*dates.length/100000)]!;
    const card = initial.creditAccounts[i%10]!;
    const amount = 1 + (i*7919)%20000;
    const [y,m,d] = date.split('-').map(Number);
    const close = m!-1 + Number(d! > card.billDay);
    const last = (month: number) => new Date(Date.UTC(y!,month+1,0)).getUTCDate();
    const due = close + Number(card.dueDay <= card.billDay);
    const dueDate = new Date(Date.UTC(y!,due,Math.min(card.dueDay,last(due)))).toISOString().slice(0,10);
    const key = card.id + dueDate;
    expected.set(key,(expected.get(key) ?? 0)+amount);
    spend.set(date.slice(0,7),(spend.get(date.slice(0,7)) ?? 0)+amount);
    records.push({ id:'tx'+i, date, amount:amount/100, category:'交通', nature:'必要刚性', paymentId:card.id, paymentName:card.name });
    total += amount;
  }
  let f = await timed('batch100k', () => saveExpenses(initial, records));
  assert.equal(f.expenses.length,records.length);
  let paid = 0;
  const billCount = expected.size;
  await timed('repayAllCycles', () => {
    for (const c of f.creditAccounts) {
      for (const b of creditLedger(f,c).bills) {
        const key = c.id+b.due;
        assert.equal(cents(b.amount),expected.get(key));
        expected.delete(key);
        const amount = b.ym < '2026-12' ? cents(b.amount) : Math.floor(cents(b.amount)/3);
        paid += amount;
        f = setCreditPaid(f,c.id,b.ym,amount/100);
      }
    }
  });
  assert.equal(expected.size,0);
  assert.equal(cents(computeMetrics(f).totalCreditUsed),total-paid);
  let calendarCents = 0;
  await timed('calendar122', () => {
    for (let i=0; i<122; i++) {
      const ym = addMonths('2017-01',i);
      const ref = new Date(2017,i,1);
      const cal = getNaturalMonthEvents(ym,f,undefined,ref);
      for (const ev of cal.events) calendarCents += cents(ev.outstanding ?? ev.amount);
      assert.equal(cents(computeMetrics(f,ref).monthlyRecordedExpenses),spend.get(ym) ?? 0);
    }
  });
  assert.equal(calendarCents,total-paid);
  await timed('workbench120', () => {
    for (let i=0;i<120;i++) {
      const ym = addMonths('2017-01',i);
      assert.ok(monthCalendar(wb,ym).length >= 28);
      assert.equal(eduMonthSummary(edu,ym,'2026-12-31').checkin.avgPct,100);
    }
  });
  // 在十万笔存量上逐笔调整，改完再回退，避免只测试空库批量写入。
  const edits: number[] = [];
  let edited = f;
  for (let i=0;i<50;i++) {
    const rec = records[i*1999]!;
    for (const delta of [1,0]) {
      const start = performance.now();
      edited = saveExpenses(edited,[{ ...rec, amount:(cents(rec.amount)+delta)/100 }]);
      edits.push(performance.now()-start);
      assert.equal(cents(computeMetrics(edited).totalCreditUsed),total-paid+delta);
    }
  }
  edits.sort((a,b) => a-b);
  stats.editP50 = Number(edits[49]!.toFixed(2));
  stats.editP95 = Number(edits[94]!.toFixed(2));
  stats.editMax = Number(edits[99]!.toFixed(2));
  assert.deepEqual(edited,f);
  const json = await timed('serialize', () => backupJson(wb,f,edu));
  const restored = await timed('validate', () => readBackup(new File([json],'data.json')));
  assert.deepEqual(restored.fin,f);
  const settled = f.creditAccounts.flatMap(c => creditLedger(f, c).bills).filter(b => b.outstanding === 0).length;
  assert.equal(settled,1183);
  console.log('DATA', { days: dates.length, records: f.expenses.length, logs: edu.taskLogs.length,
    bills: billCount, settled, total, paid, remaining: total-paid, bytes:Buffer.byteLength(json) }, stats);
  const dir = await mkdtemp(join(tmpdir(),'hqq-test-'));
  const path = join(dir,'decade.json');
  await writeFile(path,json);
  const server = await preview({root:'apps/web', configFile:false, preview:{host:'127.0.0.1',port:0,strictPort:true}});
  let browser;
  try {
    const baseURL = server.resolvedUrls!.local[0]!;
    assert.notEqual(new URL(baseURL).port,'5777');
    browser = await chromium.launch({channel: process.env.TEST_BROWSER || 'msedge', headless:true});
    const page = await browser.newPage({baseURL,timezoneId:'Asia/Singapore',viewport:{width:1440,height:960}});
    page.setDefaultTimeout(60000);
    const errors:string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-31T04:00:00Z'));
    // 记录真实标题渲染时刻，不把 Playwright 的轮询等待算入页面计时。
    await page.addInitScript(() => {
      const start = performance.now();
      const observer = new MutationObserver(() => {
        if (!document.querySelector('h1')) return;
        observer.disconnect();
        requestAnimationFrame(() => { document.documentElement.dataset.testFrame = String(performance.now()-start); });
      });
      observer.observe(document, { childList:true, subtree:true });
    });
    await page.goto('/settings');
    const confirm = page.getByRole('button',{name:'确认恢复'});
    await timed('browserParse', async () => {
      await page.locator('input[type=file]').setInputFiles(path);
      await confirm.waitFor();
    });
    await timed('browserCommit', async () => {
      await confirm.click();
      await page.getByText(/已恢复备份/).waitFor();
    });
    for (const route of ['/', '/wealth','/wealth/edit?s=creditAccounts','/wealth/edit?s=expense','/kids','/calendar','/diary','/study','/plan','/review','/settings']) {
      await timed(route, async () => {
        await page.goto(route);
        await page.locator('h1').first().waitFor();
        await page.waitForFunction(() => !!document.documentElement.dataset.testFrame, undefined, {timeout:3000});
        stats['boot '+route] = Math.round(await page.evaluate(() => Number(document.documentElement.dataset.testFrame)));
        if (route.includes('creditAccounts')) await page.getByText(/信用账单 · 待还/).waitFor();
      });
    }
    // 同一标签页内从导航点击到新页面标题的下一帧；首轮包含动态导入预热。
    for (const route of ['/wealth','/kids','/calendar','/study','/review','/','/settings']) {
      const samples: number[] = [];
      for (let i=0;i<6;i++) {
        if (i) await navigate('/plan');
        samples.push(await navigate(route));
      }
      const sorted = samples.slice(1).sort((a,b) => a-b);
      stats['switch '+route] = Number(sorted[2]!.toFixed(2));
    }
    async function navigate(route: string) {
      return page.evaluate(path => new Promise<number>((resolve, reject) => {
        const link = document.querySelector<HTMLAnchorElement>('nav[data-slot="nav"] a[href="' + path + '"]');
        if (!link) return reject(new Error('Missing nav ' + path));
        const old = document.querySelector('h1');
        const start = performance.now();
        const timeout = setTimeout(() => reject(new Error('Navigation timeout ' + path)),10000);
        const observer = new MutationObserver(() => {
          const title = document.querySelector('h1');
          if (location.pathname !== path || !title || title === old) return;
          observer.disconnect();
          clearTimeout(timeout);
          requestAnimationFrame(() => { title.getBoundingClientRect(); resolve(performance.now()-start); });
        });
        observer.observe(document,{childList:true,subtree:true});
        link.click();
      }),route);
    }
    const file = await timed('browserExport', async () => {
      const [dl] = await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'导出备份',exact:true}).click()]);
      return JSON.parse(await readFile(await dl.path(),'utf8'));
    });
    assert.deepEqual(file.fin,f);
    assert.deepEqual(file.wb,wb);
    assert.deepEqual(file.edu,edu);
    // 只在隔离测试浏览器观测数据库事务，不含应用的 300 ms 防抖。
    await page.addInitScript(() => {
      let clickTime = 0;
      document.addEventListener('click', event => {
        if ((event.target as Element).closest('button')?.textContent === '确认还款') clickTime = performance.now();
      }, true);
      const original = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function(...args) {
        const start = performance.now();
        const tx = original.apply(this, args);
        if (tx.mode === 'readwrite') tx.addEventListener('complete', () => {
          document.documentElement.dataset.writeMs = String(performance.now() - start);
          document.documentElement.dataset.paymentMs = String(performance.now() - clickTime);
        });
        return tx;
      };
    });
    await page.goto('/wealth/edit?s=creditAccounts');
    await page.getByText(/信用账单 · 待还/).waitFor();
    const writes: number[] = [];
    const payments: number[] = [];
    for (let i=0; i<5; i++) {
      await page.getByRole('button',{name:'登记还款',exact:true}).first().click();
      await page.getByLabel('本次还款金额').fill('0.01');
      await page.evaluate(() => { delete document.documentElement.dataset.writeMs; });
      await page.getByRole('button',{name:'确认还款',exact:true}).click();
      await page.waitForFunction(() => !!document.documentElement.dataset.writeMs,undefined,{timeout:4000})
        .catch(async e => { console.log(writes, errors, (await page.locator('body').innerText()).slice(0,1100)); throw e; });
      payments.push(await page.evaluate(() => Number(document.documentElement.dataset.paymentMs)));
      writes.push(await page.evaluate(() => Number(document.documentElement.dataset.writeMs)));
    }
    stats.clickToCommitP50 = Number(payments.sort((a,b) => a-b)[2]!.toFixed(2));
    stats.paymentWriteP50 = Number(writes.sort((a,b) => a-b)[2]!.toFixed(2));
    await page.goto('/settings');
    const [after] = await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'导出备份',exact:true}).click()]);
    const updated = JSON.parse(await readFile(await after.path(),'utf8'));
    assert.deepEqual(updated.fin.expenses,f.expenses);
    assert.equal(cents(computeMetrics(updated.fin).totalCreditUsed),total-paid-5);
    assert.deepEqual(errors,[]);
    console.log('RESULT ms',stats);
  } finally {
    await browser?.close();
    await server.close();
    await unlink(path);
    await rmdir(dir);
  }
}, 300000);

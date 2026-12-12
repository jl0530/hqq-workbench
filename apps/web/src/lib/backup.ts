import { cents, creditLedger, computeMetrics, toYm, withLoanDates } from '@hqq/core';
import type { AppState, EduState, WorkbenchState } from '@hqq/core';

/** 备份文件格式。文件名以 hqq-backup- 开头，已在 .gitignore 里排除，避免误提交个人数据。 */
export interface BackupFile {
  app: 'hqq-workbench';
  version: 1;
  exportedAt: string;
  wb: WorkbenchState;
  fin: AppState;
  /** 子女教育；较早的备份里没有 */
  edu?: EduState;
}

export function backupJson(wb: WorkbenchState, fin: AppState, edu?: EduState) {
  const data: BackupFile = { app: 'hqq-workbench', version: 1, exportedAt: new Date().toISOString(), wb, fin, edu };
  return JSON.stringify(data, null, 2);
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** hqq-backup-20261210.json；withTime 时为 hqq-backup-20261210-1430.json */
export function backupFileName(d = new Date(), withTime = false) {
  const day = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
  return `hqq-backup-${day}${withTime ? `-${p2(d.getHours())}${p2(d.getMinutes())}` : ''}.json`;
}

export function downloadBackup(wb: WorkbenchState, fin: AppState, edu?: EduState) {
  const blob = new Blob([backupJson(wb, fin, edu)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = backupFileName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** 读取并检查备份文件；格式不对时抛出带中文说明的错误 */
export async function readBackup(file: File): Promise<BackupFile> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('这不是有效的 JSON 文件');
  }
  const { backupSchema } = await import('./backupSchema');
  const result = backupSchema.safeParse(data);
  if (!result.success) {
    const field = result.error.issues[0]?.path.join('.') || '文件';
    throw new Error(`备份数据缺失或格式不正确（${field}），未覆盖本机数据。`);
  }
  const backup = result.data;
  const fin = withLoanDates(backup.fin, toYm(new Date(backup.exportedAt)));
  const cards = new Map(fin.creditAccounts.map(c => [c.id, c]));
  if (cards.size !== fin.creditAccounts.length || cards.has('cash')) throw new Error('信用账户编号重复或无效');
  const ids = new Set<string>();
  for (const rec of fin.expenses) {
    if (ids.has(rec.id)) throw new Error('备份中存在重复的流水编号');
    ids.add(rec.id);
    if (rec.creditDueDate && (!cards.get(rec.paymentId)?.openingYm || rec.creditDueDate < rec.date)) {
      throw new Error('信用流水的账户或到期日无效');
    }
  }
  for (const card of cards.values()) {
    if ((card.openingAmount == null) !== !card.openingYm || (card.payments && !card.openingYm)) {
      throw new Error('信用账户期初数据不完整');
    }
    if (card.openingYm && cents(creditLedger(fin, card).balance) !== cents(card.usedAmount)) {
      throw new Error('信用账户余额与账单明细不符，请核对备份');
    }
  }
  const metrics = computeMetrics(fin);
  if (Object.values(metrics).some(v => typeof v === 'number' && !Number.isFinite(v))) {
    throw new Error('财务数据超出计算范围，未覆盖本机数据。');
  }
  return { ...backup, fin };
}

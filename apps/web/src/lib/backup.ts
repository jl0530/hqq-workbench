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

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const FIN_LISTS = ['assets', 'goldHoldings', 'fxAccounts', 'loans', 'mortgageSchedule', 'insurancePolicies', 'educationCourses', 'annualExpenses', 'creditAccounts', 'expenses'];
const WB_LISTS = ['diary', 'projects', 'studyItems', 'checkins', 'studyNotes', 'goals', 'habits', 'todos', 'events', 'reviews'];

/** 读取并检查备份文件；格式不对时抛出带中文说明的错误 */
export async function readBackup(file: File): Promise<BackupFile> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('这不是有效的 JSON 文件');
  }
  if (!isObj(data) || data.app !== 'hqq-workbench') throw new Error('这不是红旗旗工作台的备份文件');
  if (data.version !== 1) throw new Error(`不支持的备份版本：${String(data.version)}`);
  const { wb, fin } = data;
  if (!isObj(wb) || !WB_LISTS.every((k) => Array.isArray(wb[k]))) throw new Error('备份里的工作台数据不完整');
  if (!isObj(fin) || !isObj(fin.profile) || !isObj(fin.market) || !FIN_LISTS.every((k) => Array.isArray(fin[k]))) {
    throw new Error('备份里的财智数据不完整');
  }
  const { edu } = data;
  if (edu !== undefined && (!isObj(edu) || !isObj(edu.child) || !Array.isArray(edu.tasks) || !Array.isArray(edu.taskLogs))) {
    throw new Error('备份里的子女教育数据不完整');
  }
  return data as unknown as BackupFile;
}

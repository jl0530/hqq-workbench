import { create } from 'zustand';
import { backupFileName, backupJson } from '../lib/backup';
import { loadKey, saveKey } from './db';
import { isCurrentSnapshot, useStore } from './useStore';

/*
 * 自动备份到用户选择的文件夹。
 * 依赖浏览器的「文件夹访问」能力（Chrome / Edge 86+，含安装后的桌面应用）。
 * 文件夹句柄保存在 IndexedDB 里；浏览器重启后，可能需要用户点一下重新允许访问。
 */

// ---- 浏览器 API 类型（TypeScript 自带的 DOM 类型里还没有这几个） ----
type PermState = 'granted' | 'denied' | 'prompt';
export interface DirHandle extends FileSystemDirectoryHandle {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermState>;
}
declare global {
  interface Window {
    showDirectoryPicker?: (o?: { id?: string; mode?: 'read' | 'readwrite'; startIn?: string }) => Promise<DirHandle>;
  }
}

export const supportsFolderBackup = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

export interface BackupSettings {
  enabled: boolean;
  intervalDays: number; // 1–7
  lastSuccessAt?: string; // ISO
  lastFile?: string;
  lastError?: string;
  lastErrorAt?: string;
}

export type FolderState = 'none' | 'granted' | 'needs-permission' | 'unsupported';

interface BackupStore {
  settings: BackupSettings;
  folderName?: string;
  folder: FolderState;
  running: boolean;
}

const KEY_SETTINGS = 'backupSettings';
const KEY_DIR = 'backupDir';
const DEFAULTS: BackupSettings = { enabled: true, intervalDays: 1 };
const DAY = 86_400_000;

export const useBackup = create<BackupStore>(() => ({ settings: DEFAULTS, folder: 'none', running: false }));

let dir: DirHandle | null = null;

async function persistSettings(patch: Partial<BackupSettings>) {
  const settings = { ...useBackup.getState().settings, ...patch };
  useBackup.setState({ settings });
  await saveKey(KEY_SETTINGS, settings);
}

async function refreshFolderState() {
  if (!supportsFolderBackup()) return useBackup.setState({ folder: 'unsupported' });
  if (!dir) return useBackup.setState({ folder: 'none', folderName: undefined });
  let p: PermState = 'prompt';
  try {
    // 浏览器私有文件系统的句柄没有权限接口，视为已授权
    p = typeof dir.queryPermission === 'function' ? await dir.queryPermission({ mode: 'readwrite' }) : 'granted';
  } catch { /* 句柄失效时按需要重新授权处理 */ }
  useBackup.setState({ folder: p === 'granted' ? 'granted' : 'needs-permission', folderName: dir.name });
}

/** 下次应该备份的时间（没有成功过则为现在） */
export function nextDueAt(s: BackupSettings): number {
  return s.lastSuccessAt ? new Date(s.lastSuccessAt).getTime() + s.intervalDays * DAY : 0;
}

export function isDue(s: BackupSettings, now = Date.now()) {
  return s.enabled && now >= nextDueAt(s);
}

/** 选择文件夹（必须由用户点击触发） */
export async function pickFolder(): Promise<boolean> {
  if (!window.showDirectoryPicker) return false;
  try {
    const h = await window.showDirectoryPicker({ id: 'hqq-backup', mode: 'readwrite', startIn: 'documents' });
    dir = h;
    await saveKey(KEY_DIR, h);
    await refreshFolderState();
    return await runBackup('manual');
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false; // 用户取消
    await persistSettings({ lastError: describe(e), lastErrorAt: new Date().toISOString() });
    return false;
  }
}

/** 重新允许访问已选的文件夹（必须由用户点击触发），成功后如到期立即备份 */
export async function grantPermission(): Promise<boolean> {
  if (!dir) return false;
  try {
    const p = await dir.requestPermission({ mode: 'readwrite' });
    await refreshFolderState();
    if (p === 'granted' && isDue(useBackup.getState().settings)) await runBackup('auto');
    return p === 'granted';
  } catch (e) {
    await persistSettings({ lastError: describe(e), lastErrorAt: new Date().toISOString() });
    return false;
  }
}

export async function setEnabled(enabled: boolean) {
  await persistSettings({ enabled });
  if (enabled) void tick();
}

export async function setIntervalDays(days: number) {
  await persistSettings({ intervalDays: Math.min(7, Math.max(1, Math.round(days))) });
  void tick();
}

function describe(e: unknown) {
  if (e instanceof DOMException) {
    if (e.name === 'NotAllowedError') return '没有写入这个文件夹的权限';
    if (e.name === 'NotFoundError') return '找不到备份文件夹，可能已被移动或删除';
    if (e.name === 'QuotaExceededError') return '磁盘空间不足';
    return `${e.name}: ${e.message}`;
  }
  return e instanceof Error ? e.message : String(e);
}

/** 写一份备份到文件夹。manual 时文件名带时分，避免覆盖当天的自动备份 */
export async function runBackup(kind: 'auto' | 'manual'): Promise<boolean> {
  if (!dir || useBackup.getState().running) return false;
  useBackup.setState({ running: true });
  try {
    if (!await isCurrentSnapshot()) throw new Error('账本已变化或读取异常，请刷新后再备份');
    const { wb, fin, edu } = useStore.getState();
    const name = backupFileName(new Date(), kind === 'manual');
    const content = backupJson(wb, fin, edu);
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(content);
    await w.close();
    // 读回来核对大小，确认真的写进去了
    const written = await (await fh.getFile()).size;
    if (written !== new Blob([content]).size) throw new Error('写入的文件大小不一致，备份可能不完整');
    await persistSettings({ lastSuccessAt: new Date().toISOString(), lastFile: name, lastError: undefined, lastErrorAt: undefined });
    return true;
  } catch (e) {
    await persistSettings({ lastError: describe(e), lastErrorAt: new Date().toISOString() });
    await refreshFolderState();
    return false;
  } finally {
    useBackup.setState({ running: false });
  }
}

/** 到期且已有权限时自动备份 */
async function tick() {
  await refreshFolderState();
  const { settings, folder } = useBackup.getState();
  if (folder === 'granted' && isDue(settings)) await runBackup('auto');
}

/** 启动：读取设置与文件夹，立即检查一次，之后每 30 分钟检查一次，回到窗口时也检查 */
export async function startAutoBackup() {
  const [s, h] = await Promise.all([loadKey<BackupSettings>(KEY_SETTINGS), loadKey<DirHandle>(KEY_DIR)]);
  useBackup.setState({ settings: { ...DEFAULTS, ...s } });
  dir = h ?? null;
  await tick();
  window.setInterval(() => void tick(), 30 * 60_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void tick(); });
}

/** 让浏览器把本应用的数据标记为「持久」，磁盘紧张时不会被自动清理 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

/** 仅开发时用于自动化测试：用浏览器私有文件系统模拟「已选文件夹」 */
export async function __devUsePrivateFolder() {
  if (!import.meta.env.DEV) return;
  dir = (await navigator.storage.getDirectory()) as DirHandle;
  await refreshFolderState();
}

if (import.meta.env.DEV) {
  (window as unknown as { __hqqBackup: object }).__hqqBackup = { usePrivateFolder: __devUsePrivateFolder, runBackup, tick, state: useBackup };
}

import Dexie, { type Table } from 'dexie';

/** 本地数据库：数据只存在这台设备的浏览器里（IndexedDB），不上传任何服务器。 */
interface KvRow {
  key: string;
  value: unknown;
  updatedAt: number;
}

class WealthDb extends Dexie {
  kv!: Table<KvRow, string>;
  constructor() {
    super('hqq-workbench');
    this.version(1).stores({ kv: 'key' });
    // 旧客户端不能将新版大账本的分块头当成完整财务状态写回。
    this.version(2).stores({ kv: 'key' });
    // 防止未实现整库版本检测的旧窗口继续覆盖新版数据。
    this.version(3).stores({ kv: 'key' });
  }
}

export const db = new WealthDb();

export async function loadKey<T>(key: string): Promise<T | undefined> {
  const row = await db.kv.get(key);
  return row?.value as T | undefined;
}

export async function saveKey(key: string, value: unknown) {
  await db.kv.put({ key, value, updatedAt: Date.now() });
}

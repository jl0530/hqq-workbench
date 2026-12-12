/** 仅保留在当前标签页会话中。禁用会话存储时退回内存。 */
const keys = ['hqq-ai-vision', 'hqq-ai-chat', 'hqq-voice'] as const;
type CloudKey = typeof keys[number];
const memory = new Map<CloudKey, string | null>();

export function readCloud(key: CloudKey) {
  if (memory.has(key)) return memory.get(key) ?? null;
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export function saveCloud(key: CloudKey, config: unknown) {
  const value = config == null ? null : JSON.stringify(config);
  memory.set(key, value);
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch { /* 仍可在当前页面使用 */ }
  try { localStorage.removeItem(key); } catch { /* 旧配置不可访问 */ }
}

export function migrateCloudSettings() {
  let migrated = false;
  for (const key of keys) {
    try {
      const legacy = localStorage.getItem(key);
      if (!legacy) continue;
      if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, legacy);
      localStorage.removeItem(key);
      migrated = true;
    } catch { /* 无法迁移时保留原配置，避免丢失 */ }
  }
  return migrated;
}

export function clearCloudSettings() {
  for (const key of keys) saveCloud(key, null);
  return keys.every(key => !sessionStorage.getItem(key) && !localStorage.getItem(key));
}

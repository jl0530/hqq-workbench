import { useSyncExternalStore } from 'react';

/** 手账风里五只小动物的名字。和界面风格一样只是显示偏好：存在 localStorage，不进备份。 */
export type PetKey = 'golden' | 'tabby' | 'calico' | 'cow' | 'yiyi';
export const PET_INFO: { key: PetKey; breed: string; name: string }[] = [
  { key: 'golden', breed: '金渐层', name: '金宝' },
  { key: 'tabby', breed: '中华狸花猫', name: '狸花猫' },
  { key: 'calico', breed: '三花猫', name: '三花猫' },
  { key: 'cow', breed: '黑白花奶牛猫', name: '奶牛猫' },
  { key: 'yiyi', breed: '小体马尔济斯', name: '一一' },
];
export const PET_NAME_MAX = 8;
export type PetNames = Record<PetKey, string>;

const KEY = 'hqq-pet-names';
const DEFAULTS = Object.fromEntries(PET_INFO.map((p) => [p.key, p.name])) as PetNames;
const listeners = new Set<() => void>();

let cacheRaw: string | null | undefined;
let cache: PetNames = DEFAULTS;

function raw(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** 读出来的名字：没改过或留空的用默认名 */
function read(): PetNames {
  const r = raw();
  if (r === cacheRaw) return cache;
  cacheRaw = r;
  let saved: Partial<Record<string, unknown>> = {};
  try { saved = r ? (JSON.parse(r) as Record<string, unknown>) : {}; } catch { /* 坏数据就当没改过 */ }
  cache = Object.fromEntries(PET_INFO.map((p) => {
    const v = typeof saved[p.key] === 'string' ? (saved[p.key] as string).trim().slice(0, PET_NAME_MAX) : '';
    return [p.key, v || p.name];
  })) as PetNames;
  return cache;
}

/** 改一只的名字；传空字符串就恢复默认名 */
export function setPetName(key: PetKey, name: string) {
  const next: Partial<PetNames> = { ...read() };
  const v = name.trim().slice(0, PET_NAME_MAX);
  if (v && v !== DEFAULTS[key]) next[key] = v;
  else delete next[key];
  for (const p of PET_INFO) if (next[p.key] === DEFAULTS[p.key]) delete next[p.key];
  try {
    if (Object.keys(next).length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch { /* 无痕模式等情况下改不了 */ }
  listeners.forEach((l) => l());
}

export function resetPetNames() {
  try { localStorage.removeItem(KEY); } catch { /* 同上 */ }
  listeners.forEach((l) => l());
}

export function usePetNames(): PetNames {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      // 另一个窗口改了名字时也跟着变
      const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) l(); };
      window.addEventListener('storage', onStorage);
      return () => { listeners.delete(l); window.removeEventListener('storage', onStorage); };
    },
    read,
    () => DEFAULTS,
  );
}

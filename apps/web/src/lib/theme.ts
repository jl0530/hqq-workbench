import { useSyncExternalStore } from 'react';

/** 界面风格：手账风（默认，日式手账，内部 key 仍叫 sketch，兼容已保存的选择）/ 清爽（圆角卡片）。只是显示偏好，存在 localStorage，不进备份。 */
export type Theme = 'default' | 'sketch';
export const THEMES: { key: Theme; name: string; desc: string }[] = [
  { key: 'sketch', name: '手账风', desc: '旗旗的小红旗、彩旗串、和纸胶带、小兔小猫' },
  { key: 'default', name: '清爽', desc: '圆角卡片、柔和配色' },
];

const KEY = 'hqq-theme';
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'default' ? 'default' : 'sketch';
  } catch {
    return 'sketch';
  }
}

function apply(t: Theme) {
  if (t === 'default') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* 无痕模式等情况下只在本次生效 */ }
  apply(t);
  listeners.forEach((l) => l());
}

/** 启动时调用：读取保存的风格；地址里带 ?theme=sketch / ?theme=default 时以它为准（方便预览） */
export function initTheme() {
  const q = new URLSearchParams(location.search).get('theme');
  if (q === 'sketch' || q === 'default') setTheme(q);
  else apply(read());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    read,
    () => 'sketch',
  );
}

import { useSyncExternalStore } from 'react';

/** 界面风格：默认（清爽圆角）/ 手绘风。只是显示偏好，存在 localStorage，不进备份。 */
export type Theme = 'default' | 'sketch';
export const THEMES: { key: Theme; name: string; desc: string }[] = [
  { key: 'default', name: '清爽', desc: '圆角卡片、柔和配色' },
  { key: 'sketch', name: '手绘风', desc: '手写字体、铅笔线条、纸张和胶带' },
];

const KEY = 'hqq-theme';
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'sketch' ? 'sketch' : 'default';
  } catch {
    return 'default';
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
    () => 'default',
  );
}

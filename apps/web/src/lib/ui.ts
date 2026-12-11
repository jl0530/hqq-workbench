import type { Mood, Tone, TodoTag } from '@hqq/core';

export const MOOD_STYLE: Record<Mood, { bg: string; ring: string; fg: string }> = {
  happy: { bg: '#FDF4DA', ring: '#F3E0A6', fg: '#86651A' },
  calm: { bg: '#E6EFF8', ring: '#C7DAEE', fg: '#456A92' },
  soso: { bg: 'var(--card)', ring: '#E3D6D3', fg: '#73636A' },
  tired: { bg: 'var(--card)', ring: '#F2C9D0', fg: '#A8506A' },
  low: { bg: '#F1ECF4', ring: '#DDD2E4', fg: '#6E5A80' },
};

export const TAG_TONE: Record<TodoTag, Tone> = { 学习: 'blue', 日记: 'pink', 计划: 'yellow', 财智: 'lilac' };

export const TONE_BAR: Record<Tone, string> = {
  blue: 'var(--blue-strong)', pink: 'var(--pink-strong)', yellow: 'var(--yellow-strong)', lilac: 'var(--lilac-strong)',
};

/** 学习热力 0–3 级的颜色 */
export const HEAT = ['var(--card)', '#DCE8F3', '#B5CDE6', '#8FB1D6'];

/** 日历里 4 类事项的颜色 */
export const KIND_COLOR = {
  diary: { dot: 'var(--pink-strong)', bg: 'var(--pink)', fg: 'var(--pink-ink)', label: '日记' },
  study: { dot: 'var(--blue-strong)', bg: 'var(--blue)', fg: 'var(--blue-ink)', label: '学习' },
  plan: { dot: 'var(--yellow-strong)', bg: 'var(--yellow)', fg: 'var(--yellow-ink)', label: '计划' },
  kids: { dot: 'var(--green-strong)', bg: 'var(--green)', fg: 'var(--green-ink)', label: '孩子' },
  wealth: { dot: 'var(--pink-ink)', bg: 'var(--lilac)', fg: 'var(--lilac-ink)', label: '财智还款' },
} as const;

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 6) return '夜深啦旗旗，快去睡觉觉';
  if (h < 11) return '旗旗早上好，今天也要元气满满';
  if (h < 14) return '旗旗中午好，记得好好吃饭';
  if (h < 18) return '旗旗下午好，喝口水再冲';
  return '旗旗晚上好，今天也超棒的';
}

export function longDate(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  const w = '日一二三四五六'[new Date(y!, m! - 1, d!).getDay()];
  return `${y}年${m}月${d}日 · 星期${w}`;
}

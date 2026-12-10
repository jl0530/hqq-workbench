import { describe, expect, it } from 'vitest';
import {
  addMonths,
  createWorkbenchSeed,
  dayItems,
  goalPct,
  monthGrid,
  monthProgress,
  moodCounts,
  studyLevel,
  studyStreak,
  todayItems,
  toYm,
  toYmd,
  weekOf,
  weekdayIndex,
} from '../src/index.js';

const NOW = new Date(2026, 11, 10); // 2026-12-10 周四
const TODAY = toYmd(NOW);

describe('dates', () => {
  it('周一为一周第一天', () => {
    expect(weekdayIndex('2026-12-10')).toBe(3);
    expect(weekdayIndex('2026-12-13')).toBe(6);
    expect(weekOf('2026-12-10')).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
    ]);
  });

  it('2026-12 月历：1 号在周二，补齐到整周', () => {
    const g = monthGrid('2026-12');
    expect(g.length % 7).toBe(0);
    expect(g.length).toBe(35);
    expect(g[0]!.date).toBeNull();
    expect(g[1]!.date).toBe('2026-12-01');
    expect(g[31]!.day).toBe(31);
  });

  it('跨年加减月', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});

describe('workbench stats（基于演示数据）', () => {
  const s = createWorkbenchSeed(NOW);

  it('连续打卡 12 天（第 12 天前断签）', () => {
    expect(studyStreak(s, TODAY)).toBe(12);
  });

  it('今天还没打卡时不算断签', () => {
    const noToday = { ...s, checkins: s.checkins.filter((c) => c.date !== TODAY) };
    expect(studyStreak(noToday, TODAY)).toBe(11);
  });

  it('今日学习项：只完成英语', () => {
    expect(todayItems(s, TODAY).map((i) => i.done)).toEqual([true, false, false]);
  });

  it('热力等级', () => {
    expect([0, 20, 50, 90].map(studyLevel)).toEqual([0, 1, 2, 3]);
  });

  it('目标百分比限制在 0–100', () => {
    expect(goalPct({ id: 'x', month: '2026-12', category: '学习', name: '', current: 24, target: 20 })).toBe(100);
    expect(goalPct({ id: 'x', month: '2026-12', category: '学习', name: '', current: 1, target: 0 })).toBe(0);
  });

  it('本月计划 10 项、完成 2 项', () => {
    const p = monthProgress(s, toYm(NOW));
    expect(p.total).toBe(10);
    expect(p.done).toBe(2);
    expect(p.pct).toBeGreaterThan(0);
  });

  it('本月日记心情统计与日记条数一致', () => {
    const c = moodCounts(s, '2026-12');
    const total = Object.values(c).reduce((a, b) => a + b, 0);
    expect(total).toBe(s.diary.filter((e) => e.date.startsWith('2026-12')).length);
  });

  it('日历某天汇总：计划、学习、日记、财智', () => {
    const items = dayItems(s, '2026-12-09', [{ date: '2026-12-09', title: '信用卡', amount: 100, note: '' }]);
    const kinds = items.map((i) => i.kind);
    expect(kinds).toContain('study');
    expect(kinds).toContain('diary');
    expect(kinds).toContain('wealth');
  });

  it('演示数据随打开日期移动', () => {
    const other = createWorkbenchSeed(new Date(2027, 2, 5));
    expect(studyStreak(other, '2027-03-05')).toBe(12);
    expect(other.todos.every((t) => t.date === '2027-03-05')).toBe(true);
  });
});

describe('空白工作台', () => {
  it('所有统计在空数据上都能算，不报错', async () => {
    const { createEmptyWorkbench, monthProgress, moodCounts, studyStreak, longestStreak, monthCalendar, habitWeek, todayItems } = await import('../src/index.js');
    const s = createEmptyWorkbench();
    expect(studyStreak(s, TODAY)).toBe(0);
    expect(longestStreak(s)).toBe(0);
    expect(monthProgress(s, '2026-12')).toEqual({ pct: 0, done: 0, total: 0 });
    expect(Object.values(moodCounts(s, '2026-12')).every((n) => n === 0)).toBe(true);
    expect(monthCalendar(s, '2026-12').every((c) => c.items.length === 0)).toBe(true);
    expect(habitWeek(s, TODAY)).toEqual([]);
    expect(todayItems(s, TODAY)).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  createEducationSeed, createEmptyEducation, dayItems, createEmptyWorkbench, dayProgress, eduDayItems, eduMonthSummary, eduStreak, eduWeek, readingStreak, scoreSummary,
  starBalance, starsEarned, type EduState,
} from '../src/index.js';

const T = '2026-12-10';
const NOW = new Date(2026, 11, 10);

const log = (s: EduState, date: string, taskIds: string[]) => {
  for (const id of taskIds) s.taskLogs.push({ id: `${date}-${id}`, date, taskId: id, stars: s.tasks.find((t) => t.id === id)!.stars });
};

describe('子女教育', () => {
  it('空白数据带推荐打卡项和奖励，统计都能算', () => {
    const s = createEmptyEducation();
    expect(s.tasks.length).toBeGreaterThan(5);
    expect(s.rewards.length).toBeGreaterThan(0);
    expect(dayProgress(s, T)).toEqual({ done: 0, total: s.tasks.length, pct: 0 });
    expect(starBalance(s)).toBe(0);
    expect(eduStreak(s, T)).toBe(0);
    expect(readingStreak(s, T)).toBe(0);
    expect(scoreSummary(s, '数学').avg).toBeNull();
    expect(eduWeek(s, T)).toHaveLength(7);
  });

  it('星星：按打卡时的星数累计，兑换扣减', () => {
    const s = createEmptyEducation();
    log(s, T, ['kt-hw', 'kt-read']); // 3 + 2
    expect(starsEarned(s)).toBe(5);
    s.tasks[0]!.stars = 10; // 之后改了星数，不影响已得的
    expect(starsEarned(s)).toBe(5);
    s.redemptions.push({ id: 'r', date: T, name: 'x', cost: 4 });
    expect(starBalance(s)).toBe(1);
  });

  it('连续达标：完成 80% 以上算达标，今天未达标时从昨天数起', () => {
    const s = createEmptyEducation();
    const all = s.tasks.map((t) => t.id);
    log(s, '2026-12-08', all);
    log(s, '2026-12-09', all.slice(0, 8)); // 8/9 = 89%
    log(s, T, all.slice(0, 2));
    expect(eduStreak(s, T)).toBe(2);
    log(s, T, all.slice(2));
    expect(eduStreak(s, T)).toBe(3);
  });

  it('成绩趋势与平均', () => {
    const s = createEducationSeed(NOW);
    const m = scoreSummary(s, '数学');
    expect(m.pcts).toEqual([92, 86, 94]);
    expect(m.avg).toBe(91);
    expect(m.trend).toBe(8);
  });

  it('演示数据随日期生成，今天有作业和部分打卡', () => {
    const s = createEducationSeed(NOW);
    expect(s.homework.filter((h) => h.date === T)).toHaveLength(3);
    const p = dayProgress(s, T);
    expect(p.done).toBe(4);
    expect(readingStreak(s, T)).toBeGreaterThan(0);
    expect(starBalance(s)).toBeGreaterThan(0);
  });

  it('日历条目：作业和打卡汇总成两条', () => {
    const s = createEducationSeed(NOW);
    const items = eduDayItems(s, T);
    expect(items.map((x) => x.title)).toEqual(['作业 1/3', '孩子打卡 4/9']);
    expect(eduDayItems(s, '2026-12-09')[0]!.note).toContain('家长已检查');
    expect(eduDayItems(createEmptyEducation(), T)).toEqual([]);
    const all = dayItems(createEmptyWorkbench(), T, [], (d) => eduDayItems(s, d));
    expect(all.filter((x) => x.kind === 'kids')).toHaveLength(2);
  });

  it('月度汇总：只统计到今天，空月份标记为空', () => {
    const s = createEducationSeed(NOW);
    const m = eduMonthSummary(s, '2026-12', T);
    expect(m.days).toBe(10);
    expect(m.homework).toEqual({ total: 5, done: 3, checked: 2 });
    expect(m.checkin.starsIn).toBeGreaterThan(0);
    expect(m.checkin.goodDays).toBeLessThanOrEqual(10);
    expect(m.scores.every((x) => x.date.startsWith('2026-12'))).toBe(true);
    expect(m.checkin.perTask[0]!.pct).toBeGreaterThanOrEqual(m.checkin.perTask.at(-1)!.pct);
    expect(eduMonthSummary(s, '2026-06', T).empty).toBe(true);
    expect(eduMonthSummary(createEmptyEducation(), '2026-12', T).empty).toBe(true);
  });
});

it('新增和删除打卡项不改变此前完成率，月报按有效日数统计', () => {
  const s = createEmptyEducation();
  const a = s.tasks[0]!;
  const b = { ...s.tasks[1]!, startDate: '2027-01-02' };
  s.tasks = [b];
  s.archivedTasks = [{ ...a, endDate: '2027-01-02' }];
  s.taskLogs = [a, b].map((t, i) => ({ id: t.id, taskId: t.id, date: '2027-01-0' + (i + 1), stars: t.stars }));
  expect(dayProgress(s, '2027-01-01')).toEqual({ done: 1, total: 1, pct: 100 });
  expect(eduStreak(s, '2027-01-02')).toBe(2);
  const { checkin } = eduMonthSummary(s, '2027-01', '2027-01-02');
  expect(checkin.avgPct).toBe(100);
  expect(checkin.perTask.map(x => x.pct)).toEqual([100, 100]);
  s.tasks = [];
  expect(eduMonthSummary(s, '2027-01', '2027-01-03').checkin).toMatchObject({ goodDays: 1, eligibleDays: 1 });
});

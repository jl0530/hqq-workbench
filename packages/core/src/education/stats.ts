import { addDays, weekOf, type Ymd } from '../workbench/dates.js';
import type { DayItem } from '../workbench/stats.js';
import type { EduState, Subject } from './types.js';

export const tasksDoneOn = (s: EduState, date: Ymd) => new Set(s.taskLogs.filter((l) => l.date === date).map((l) => l.taskId));

/** 某天完成情况（只算现有的打卡项） */
export function dayProgress(s: EduState, date: Ymd) {
  const done = tasksDoneOn(s, date);
  const n = s.tasks.filter((t) => done.has(t.id)).length;
  return { done: n, total: s.tasks.length, pct: s.tasks.length ? Math.round((n / s.tasks.length) * 100) : 0 };
}

export function starsEarned(s: EduState) {
  return s.taskLogs.reduce((a, l) => a + l.stars, 0);
}

export function starBalance(s: EduState) {
  return starsEarned(s) - s.redemptions.reduce((a, r) => a + r.cost, 0);
}

export function starsOn(s: EduState, date: Ymd) {
  return s.taskLogs.filter((l) => l.date === date).reduce((a, l) => a + l.stars, 0);
}

/**
 * 连续「达标」天数：完成至少 80% 的打卡项算达标。
 * 今天还没达标时从昨天往前数（今天还没过完）。
 */
export function eduStreak(s: EduState, today: Ymd, threshold = 80) {
  if (!s.tasks.length) return 0;
  const ok = (d: Ymd) => dayProgress(s, d).pct >= threshold;
  let d = ok(today) ? today : addDays(today, -1);
  let n = 0;
  while (ok(d) && n < 3660) { n++; d = addDays(d, -1); }
  return n;
}

/** 本周（周一至周日）每天的完成率、阅读分钟和屏幕时间 */
export function eduWeek(s: EduState, today: Ymd) {
  return weekOf(today).map((date) => ({
    date,
    future: date > today,
    ...dayProgress(s, date),
    reading: readingOn(s, date),
    screen: s.screen[date] ?? 0,
  }));
}

export function readingOn(s: EduState, date: Ymd) {
  return s.readingLogs.filter((l) => l.date === date).reduce((a, l) => a + l.minutes, 0);
}

/** 最近 n 天（含今天）每天的阅读分钟 */
export function readingDays(s: EduState, today: Ymd, n = 14) {
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - n + 1);
    return { date, minutes: readingOn(s, date) };
  });
}

/** 连续阅读天数（今天还没读时从昨天往前数） */
export function readingStreak(s: EduState, today: Ymd) {
  let d = readingOn(s, today) > 0 ? today : addDays(today, -1);
  let n = 0;
  while (readingOn(s, d) > 0 && n < 3660) { n++; d = addDays(d, -1); }
  return n;
}

/** 各科最近几次成绩（按日期升序）与平均得分率 */
export function scoreSummary(s: EduState, subject: Subject, last = 5) {
  const list = s.scores.filter((x) => x.subject === subject).sort((a, b) => a.date.localeCompare(b.date)).slice(-last);
  const pcts = list.map((x) => (x.full > 0 ? Math.round((x.score / x.full) * 100) : 0));
  const avg = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
  const trend = pcts.length >= 2 ? pcts[pcts.length - 1]! - pcts[pcts.length - 2]! : 0;
  return { list, pcts, avg, trend };
}

export function homeworkOn(s: EduState, date: Ymd) {
  return s.homework.filter((h) => h.date === date);
}

/** 日历用：某天的孩子作业和打卡情况 */
export function eduDayItems(s: EduState, date: Ymd): DayItem[] {
  const out: DayItem[] = [];
  const hw = homeworkOn(s, date);
  if (hw.length) {
    const done = hw.filter((h) => h.done).length;
    const checked = hw.filter((h) => h.checked).length;
    out.push({
      kind: 'kids',
      title: `作业 ${done}/${hw.length}`,
      note: `${hw.map((h) => `${h.subject}：${h.content}${h.done ? '' : '（未完成）'}`).join('；')}${checked === hw.length ? ' · 家长已检查' : ''}`,
    });
  }
  const p = dayProgress(s, date);
  if (p.done > 0) out.push({ kind: 'kids', title: `孩子打卡 ${p.done}/${p.total}`, note: `得到 ${starsOn(s, date)} 颗星星` });
  return out;
}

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

/** 月度总结用：某月孩子的打卡、作业、阅读、成绩等汇总（只统计到 today 为止的天数） */
export function eduMonthSummary(s: EduState, ym: string, today: Ymd) {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const last = new Date(y, m, 0).getDate();
  const days: Ymd[] = [];
  for (let d = 1; d <= last; d++) {
    const date = `${ym}-${String(d).padStart(2, '0')}`;
    if (date <= today) days.push(date);
  }
  const inMonth = (date: Ymd) => date.startsWith(ym) && date <= today;

  const progress = days.map((d) => dayProgress(s, d));
  const activeDays = progress.filter((p) => p.done > 0).length;
  const goodDays = s.tasks.length ? progress.filter((p) => p.pct >= 80).length : 0;
  const avgPct = days.length && s.tasks.length ? Math.round(progress.reduce((a, p) => a + p.pct, 0) / days.length) : 0;

  const logs = s.taskLogs.filter((l) => inMonth(l.date));
  const starsIn = logs.reduce((a, l) => a + l.stars, 0);
  const starsOut = s.redemptions.filter((r) => inMonth(r.date)).reduce((a, r) => a + r.cost, 0);
  const perTask = s.tasks.map((t) => {
    const n = new Set(logs.filter((l) => l.taskId === t.id).map((l) => l.date)).size;
    return { id: t.id, name: t.name, days: n, pct: days.length ? Math.round((n / days.length) * 100) : 0 };
  }).sort((a, b) => b.pct - a.pct);

  const hw = s.homework.filter((h) => inMonth(h.date));
  const reading = s.readingLogs.filter((l) => inMonth(l.date));
  const readingDaysN = new Set(reading.map((l) => l.date)).size;
  const scores = s.scores.filter((x) => inMonth(x.date)).sort((a, b) => a.date.localeCompare(b.date));
  const mistakes = s.mistakes.filter((x) => inMonth(x.date));
  const screenDays = days.filter((d) => s.screen[d] != null);
  const screenAvg = screenDays.length ? Math.round(screenDays.reduce((a, d) => a + (s.screen[d] ?? 0), 0) / screenDays.length) : 0;
  const notes = s.notes.filter((n) => inMonth(n.date)).sort((a, b) => b.date.localeCompare(a.date));

  return {
    days: days.length,
    checkin: { activeDays, goodDays, avgPct, starsIn, starsOut, perTask },
    homework: { total: hw.length, done: hw.filter((h) => h.done).length, checked: hw.filter((h) => h.checked).length },
    reading: { minutes: reading.reduce((a, l) => a + l.minutes, 0), days: readingDaysN },
    scores,
    mistakes: { total: mistakes.length, mastered: mistakes.filter((x) => x.mastered).length },
    screen: { avg: screenAvg, overDays: screenDays.filter((d) => (s.screen[d] ?? 0) > s.child.screenLimit).length, recorded: screenDays.length },
    notes,
    empty: logs.length + hw.length + reading.length + scores.length + mistakes.length + notes.length === 0,
  };
}

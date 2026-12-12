import { onDate } from './dateIndex.js';
import { addDays, diffDays, monthGrid, weekOf, ymOf, type Ym, type Ymd } from './dates.js';
import { MOOD_ORDER, type Goal, type GoalCategory, type Mood, type WorkbenchState } from './types.js';

/* ---------- 日记 ---------- */

export function diaryInMonth(s: WorkbenchState, ym: Ym) {
  return s.diary.filter((e) => ymOf(e.date) === ym).sort((a, b) => b.date.localeCompare(a.date));
}

export function moodCounts(s: WorkbenchState, ym: Ym): Record<Mood, number> {
  const out = Object.fromEntries(MOOD_ORDER.map((m) => [m, 0])) as Record<Mood, number>;
  for (const e of s.diary) if (ymOf(e.date) === ym) out[e.mood]++;
  return out;
}

export function topMood(s: WorkbenchState, ym: Ym): Mood | null {
  const c = moodCounts(s, ym);
  let best: Mood | null = null;
  for (const m of MOOD_ORDER) if (c[m] > 0 && (best === null || c[m] > c[best])) best = m;
  return best;
}

export function hasDiary(s: WorkbenchState, date: Ymd) {
  return onDate(s.diary, date).length > 0;
}

/* ---------- 学习打卡 ---------- */

export function studyMinutesOn(s: WorkbenchState, date: Ymd) {
  return onDate(s.checkins, date).reduce((sum, c) => sum + c.minutes, 0);
}

export function studiedOn(s: WorkbenchState, date: Ymd) {
  return onDate(s.checkins, date).length > 0;
}

const streaks = new WeakMap<WorkbenchState['checkins'], { date: Ymd; length: number; value: number }>();

/** 连续打卡天数：今天还没打卡时，从昨天往前数，不算断签 */
export function studyStreak(s: WorkbenchState, today: Ymd) {
  const cached = streaks.get(s.checkins);
  if (cached && cached.date === today && cached.length === s.checkins.length) return cached.value;
  let day = studiedOn(s, today) ? today : addDays(today, -1);
  let n = 0;
  while (studiedOn(s, day)) {
    n++;
    day = addDays(day, -1);
  }
  streaks.set(s.checkins, { date: today, length: s.checkins.length, value: n });
  return n;
}

export function longestStreak(s: WorkbenchState) {
  const days = [...new Set(s.checkins.map((c) => c.date))].sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && diffDays(days[i]!, days[i - 1]!) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

/** 热力等级 0–3 */
export function studyLevel(minutes: number) {
  if (minutes <= 0) return 0;
  if (minutes < 40) return 1;
  if (minutes < 70) return 2;
  return 3;
}

export function studyDaysInMonth(s: WorkbenchState, ym: Ym, upTo?: Ymd) {
  return new Set(s.checkins.filter((c) => ymOf(c.date) === ym && (!upTo || c.date <= upTo)).map((c) => c.date)).size;
}

export function studyHoursInMonth(s: WorkbenchState, ym: Ym) {
  const m = s.checkins.filter((c) => ymOf(c.date) === ym).reduce((sum, c) => sum + c.minutes, 0);
  return Math.round((m / 60) * 10) / 10;
}

export function weekStudy(s: WorkbenchState, today: Ymd) {
  return weekOf(today).map((date) => ({ date, minutes: studyMinutesOn(s, date), future: date > today }));
}

export function todayItems(s: WorkbenchState, today: Ymd) {
  return s.studyItems.map((it) => ({ ...it, done: onDate(s.checkins, today).some(c => c.itemId === it.id) }));
}

/* ---------- 计划 ---------- */

export function goalPct(g: Goal) {
  if (g.target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((g.current / g.target) * 100)));
}

export function goalDone(g: Goal) {
  return g.current >= g.target;
}

export function goalsInMonth(s: WorkbenchState, ym: Ym) {
  return s.goals.filter((g) => g.month === ym);
}

export function monthProgress(s: WorkbenchState, ym: Ym) {
  const gs = goalsInMonth(s, ym);
  if (gs.length === 0) return { pct: 0, done: 0, total: 0 };
  const pct = Math.round(gs.reduce((sum, g) => sum + goalPct(g), 0) / gs.length);
  return { pct, done: gs.filter(goalDone).length, total: gs.length };
}

export function goalsByCategory(s: WorkbenchState, ym: Ym) {
  const map = new Map<GoalCategory, Goal[]>();
  for (const g of goalsInMonth(s, ym)) map.set(g.category, [...(map.get(g.category) ?? []), g]);
  return map;
}

export function todosOn(s: WorkbenchState, date: Ymd) {
  return onDate(s.todos, date).slice();
}

export function habitWeek(s: WorkbenchState, today: Ymd) {
  const week = weekOf(today);
  return s.habits.map((h) => ({
    ...h,
    days: week.map((date) => ({ date, done: (s.habitLogs[h.id] ?? []).includes(date), future: date > today })),
  }));
}

/* ---------- 日历 ---------- */

export type DayKind = 'diary' | 'study' | 'plan' | 'kids' | 'wealth';

export interface DayItem {
  eventId?: string;
  kind: DayKind;
  title: string;
  note?: string;
  amount?: number;
}

export interface WealthDue {
  date: Ymd;
  title: string;
  amount: number;
  note: string;
}

/** 某天的日程条目；传入 kids（子女教育的当天条目函数）时一起列出 */
export function dayItems(s: WorkbenchState, date: Ymd, wealth: WealthDue[] = [], kids?: (date: Ymd) => DayItem[]): DayItem[] {
  const out: DayItem[] = [];
  for (const e of onDate(s.events, date)) out.push({ kind: 'plan', eventId: e.id, title: e.title, note: e.note });
  for (const t of onDate(s.todos, date)) if (t.tag === '计划') out.push({ kind: 'plan', title: t.text, note: t.done ? '已完成' : '待办' });
  const mins = studyMinutesOn(s, date);
  if (mins > 0) {
    const names = onDate(s.checkins, date).map((c) => s.studyItems.find((i) => i.id === c.itemId)?.title ?? '学习');
    out.push({ kind: 'study', title: names.join('、'), note: `学习 ${mins} 分钟` });
  }
  if (kids) out.push(...kids(date));
  const d = onDate(s.diary, date)[0];
  if (d) out.push({ kind: 'diary', title: d.title, note: '日记' });
  for (const w of wealth) if (w.date === date) out.push({ kind: 'wealth', title: w.title, note: w.note, amount: w.amount });
  return out;
}

export function monthCalendar(s: WorkbenchState, ym: Ym, wealth: WealthDue[] = [], kids?: (date: Ymd) => DayItem[]) {
  return monthGrid(ym).map((cell) => ({ ...cell, items: cell.date ? dayItems(s, cell.date, wealth, kids) : [] }));
}

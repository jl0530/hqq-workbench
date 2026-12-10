/** 本地日期工具：一律使用本地时区的 YYYY-MM-DD / YYYY-MM 字符串，避免 toISOString 的 UTC 偏移。 */

export type Ymd = string; // YYYY-MM-DD
export type Ym = string; // YYYY-MM

export const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

export function toYmd(d: Date): Ymd {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toYm(d: Date): Ym {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function parseYmd(ymd: Ymd): Date {
  const [y = 1970, m = 1, d = 1] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(ymd: Ymd, n: number): Ymd {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + n);
  return toYmd(d);
}

export function addMonths(ym: Ym, n: number): Ym {
  const [y = 1970, m = 1] = ym.split('-').map(Number);
  return toYm(new Date(y, m - 1 + n, 1));
}

export function ymOf(ymd: Ymd): Ym {
  return ymd.slice(0, 7);
}

export function daysInMonth(ym: Ym): number {
  const [y = 1970, m = 1] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** 周一 = 0 … 周日 = 6 */
export function weekdayIndex(ymd: Ymd): number {
  return (parseYmd(ymd).getDay() + 6) % 7;
}

export function weekdayLabel(ymd: Ymd): string {
  return WEEK_LABELS[weekdayIndex(ymd)] ?? '';
}

export function diffDays(a: Ymd, b: Ymd): number {
  return Math.round((parseYmd(a).getTime() - parseYmd(b).getTime()) / 86_400_000);
}

/** 包含某天的那一周（周一开始）的 7 个日期 */
export function weekOf(ymd: Ymd): Ymd[] {
  const start = addDays(ymd, -weekdayIndex(ymd));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export interface MonthCell {
  date: Ymd | null;
  day: number | null;
  weekday: number;
}

/** 月历网格：周一开始，前后用空格补齐到整周 */
export function monthGrid(ym: Ym): MonthCell[] {
  const first = `${ym}-01`;
  const lead = weekdayIndex(first);
  const total = daysInMonth(ym);
  const cells: MonthCell[] = [];
  for (let i = 0; i < lead; i++) cells.push({ date: null, day: null, weekday: i });
  for (let d = 1; d <= total; d++) {
    const date = `${ym}-${pad(d)}`;
    cells.push({ date, day: d, weekday: weekdayIndex(date) });
  }
  while (cells.length % 7 !== 0) cells.push({ date: null, day: null, weekday: cells.length % 7 });
  return cells;
}

export function formatMonthDay(ymd: Ymd): string {
  const d = parseYmd(ymd);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatYm(ym: Ym): string {
  return ym.replace('-', '.');
}

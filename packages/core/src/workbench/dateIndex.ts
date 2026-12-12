/** Store 通过替换数组更新记录。索引随数组释放，兼容构造数据时追加记录。 */
type Dated = { date: string };
type Groups = { length: number; days: Map<string, Dated[]> };
const cache = new WeakMap<Dated[], Groups>();

export function onDate<T extends Dated>(rows: T[], date: string): readonly T[] {
  let index = cache.get(rows);
  if (!index || index.length !== rows.length) {
    const days = new Map<string, Dated[]>();
    for (const row of rows) {
      const bucket = days.get(row.date);
      if (bucket) bucket.push(row);
      else days.set(row.date, [row]);
    }
    index = { length: rows.length, days };
    cache.set(rows, index);
  }
  return (index.days.get(date) ?? []) as T[];
}

import { create } from 'zustand';
import {
  createDemoState,
  createEducationSeed,
  createEmptyEducation,
  createEmptyFinanceState,
  createEmptyWorkbench,
  createWorkbenchSeed,
  deleteExpense as opDeleteExpense,
  removeItem,
  saveExpense as opSaveExpense, saveExpenses, reconcileCredit, setCreditPaid, creditLedger, cents,
  upsertItem,
  type ExpenseRecord,
  type FinListKey,
  type MarketRates,
  type UserProfile,
  toYmd, toYm, withLoanDates,
  type AppState,
  type DiaryEntry,
  type EduState,
  type Goal,
  type StudyItem,
  type StudyProject,
  type MonthReview,
  type Todo,
  type WorkbenchState,
  type Ym,
  type Ymd,
} from '@hqq/core';
import { loadFinance, writeFinance } from './financeStorage';
import { db, loadKey, saveKey } from './db';

const KEY_WB = 'workbench';
const KEY_EDU = 'education';

export const uid = (p = 'id') => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

interface Actions {
  // 日记
  saveDiary: (entry: Omit<DiaryEntry, 'id'> & { id?: string }) => string;
  deleteDiary: (id: string) => void;
  // 学习
  toggleCheckin: (itemId: string, date: Ymd) => void;
  addStudyNote: (projectId: string, text: string, date: Ymd) => void;
  updateStudyNote: (id: string, text: string, projectId?: string) => void;
  deleteStudyNote: (id: string) => void;
  upsertProject: (p: StudyProject) => void;
  /** 删除项目及其每日打卡项；历史打卡记录和笔记保留 */
  deleteProject: (id: string) => void;
  upsertStudyItem: (it: StudyItem) => void;
  deleteStudyItem: (id: string) => void;
  addHabit: (name: string) => void;
  renameHabit: (id: string, name: string) => void;
  /** 删除习惯及其打卡记录 */
  deleteHabit: (id: string) => void;
  // 计划
  addGoal: (g: Omit<Goal, 'id'>) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  toggleHabit: (habitId: string, date: Ymd) => void;
  addTodo: (t: Omit<Todo, 'id' | 'done'>) => void;
  toggleTodo: (id: string) => void;
  deleteTodo: (id: string) => void;
  addEvent: (date: Ymd, title: string, note: string) => void;
  // 总结
  saveReview: (r: MonthReview) => void;
  setMonthKeyword: (ym: Ym, text: string) => void;
  // 财智
  payCredit: (id: string, ym: string, amount: number) => void;
  togglePaid: (calendarKey: string) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateMarket: (patch: Partial<MarketRates>) => void;
  setIncludeSavingsPolicy: (on: boolean) => void;
  upsertFin: <K extends FinListKey>(key: K, item: AppState[K][number]) => void;
  removeFin: (key: FinListKey, id: string) => void;
  saveExpense: (rec: ExpenseRecord) => void;
  deleteExpense: (id: string) => void;
  /** 批量导入花销（一次写入） */
  importExpenses: (recs: ExpenseRecord[]) => void;
  /** 'empty'：清空财智数据开始录入；'demo'：恢复演示数据 */
  resetFinance: (to: 'empty' | 'demo') => void;
  // 子女教育
  updateEdu: (fn: (e: EduState) => Partial<EduState>) => void;
  // 数据
  /** 'empty'：清空工作台（日记、学习、计划、总结、日程、子女教育）；'demo'：恢复演示数据 */
  resetWorkbench: (to: 'empty' | 'demo') => void;
  importBackup: (data: { wb: WorkbenchState; fin: AppState; edu?: EduState; exportedAt?: string }) => Promise<void>;
}

export interface Store extends Actions {
  ready: boolean;
  hydrateError?: string;
  saveError?: string;
  wb: WorkbenchState;
  fin: AppState;
  edu: EduState;
}

type Set = (fn: (s: Store) => Partial<Store>) => void;

/** 修改工作台数据的小工具 */
const wbUpdate = (set: Set, fn: (wb: WorkbenchState) => Partial<WorkbenchState>) => set((s) => ({ wb: { ...s.wb, ...fn(s.wb) } }));

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

const finUpdate = (set: Set, fn: (fin: AppState) => AppState) => set((s) => ({ fin: fn(s.fin) }));

export const useStore = create<Store>((set, get) => ({
  ready: false,
  wb: createWorkbenchSeed(),
  fin: createDemoState(),
  edu: createEducationSeed(),

  saveDiary: (entry) => {
    const id = entry.id ?? uid('dy');
    wbUpdate(set, (wb) => {
      const rest = wb.diary.filter((e) => e.id !== id);
      return { diary: [{ ...entry, id }, ...rest] };
    });
    return id;
  },
  deleteDiary: (id) => wbUpdate(set, (wb) => ({ diary: wb.diary.filter((e) => e.id !== id) })),

  toggleCheckin: (itemId, date) =>
    wbUpdate(set, (wb) => {
      const has = wb.checkins.find((c) => c.itemId === itemId && c.date === date);
      if (has) return { checkins: wb.checkins.filter((c) => c !== has) };
      const minutes = wb.studyItems.find((i) => i.id === itemId)?.minutes ?? 20;
      return { checkins: [...wb.checkins, { id: uid('ck'), itemId, date, minutes }] };
    }),
  addStudyNote: (projectId, text, date) =>
    wbUpdate(set, (wb) => ({ studyNotes: [{ id: uid('sn'), projectId, text, date }, ...wb.studyNotes] })),
  updateStudyNote: (id, text, projectId) =>
    wbUpdate(set, (wb) => ({
      studyNotes: wb.studyNotes.map((n) => (n.id === id ? { ...n, text, ...(projectId ? { projectId } : {}) } : n)),
    })),
  deleteStudyNote: (id) =>
    wbUpdate(set, (wb) => ({ studyNotes: wb.studyNotes.filter((n) => n.id !== id) })),

  upsertProject: (p) => wbUpdate(set, (wb) => ({ projects: upsertById(wb.projects, p) })),
  deleteProject: (id) => wbUpdate(set, (wb) => ({
    projects: wb.projects.filter((p) => p.id !== id),
    studyItems: wb.studyItems.filter((i) => i.projectId !== id),
  })),
  upsertStudyItem: (it) => wbUpdate(set, (wb) => ({ studyItems: upsertById(wb.studyItems, it) })),
  deleteStudyItem: (id) => wbUpdate(set, (wb) => ({ studyItems: wb.studyItems.filter((i) => i.id !== id) })),
  addHabit: (name) => wbUpdate(set, (wb) => ({ habits: [...wb.habits, { id: uid('hb'), name }] })),
  renameHabit: (id, name) => wbUpdate(set, (wb) => ({ habits: wb.habits.map((h) => (h.id === id ? { ...h, name } : h)) })),
  deleteHabit: (id) => wbUpdate(set, (wb) => {
    const { [id]: _drop, ...logs } = wb.habitLogs;
    return { habits: wb.habits.filter((h) => h.id !== id), habitLogs: logs };
  }),

  addGoal: (g) => wbUpdate(set, (wb) => ({ goals: [...wb.goals, { ...g, id: uid('g') }] })),
  updateGoal: (id, patch) => wbUpdate(set, (wb) => ({ goals: wb.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) })),
  deleteGoal: (id) => wbUpdate(set, (wb) => ({ goals: wb.goals.filter((g) => g.id !== id) })),
  toggleHabit: (habitId, date) =>
    wbUpdate(set, (wb) => {
      const days = wb.habitLogs[habitId] ?? [];
      const next = days.includes(date) ? days.filter((d) => d !== date) : [...days, date];
      return { habitLogs: { ...wb.habitLogs, [habitId]: next } };
    }),
  addTodo: (t) => wbUpdate(set, (wb) => ({ todos: [...wb.todos, { ...t, id: uid('td'), done: false }] })),
  toggleTodo: (id) => wbUpdate(set, (wb) => ({ todos: wb.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) })),
  deleteTodo: (id) => wbUpdate(set, (wb) => ({ todos: wb.todos.filter((t) => t.id !== id) })),
  addEvent: (date, title, note) => wbUpdate(set, (wb) => ({ events: [...wb.events, { id: uid('ev'), date, title, note }] })),

  saveReview: (r) => wbUpdate(set, (wb) => ({ reviews: [r, ...wb.reviews.filter((x) => x.month !== r.month)] })),
  setMonthKeyword: (ym, text) => wbUpdate(set, (wb) => ({ monthKeywords: { ...wb.monthKeywords, [ym]: text } })),

  payCredit: (id, ym, amount) => finUpdate(set, f => setCreditPaid(f, id, ym, amount)),
  togglePaid: (key) =>
    set((s) => {
      const ym = key.slice(0, 7);
      const card = s.fin.creditAccounts.find(c => key === ym + '__ev-cc-' + c.id);
      if (card) {
        const bill = creditLedger(s.fin, card).bills.find(b => b.ym === ym);
        if (!bill) return {};
        const amount = bill.outstanding ? (cents(bill.paid) + cents(bill.outstanding)) / 100 : 0;
        const fin = setCreditPaid(s.fin, card.id, ym, amount);
        // 保留用户在日历手动勾选的标记；自动结清状态由账单推导。
        return { fin: amount ? { ...fin, paidCalendarItems: { ...fin.paidCalendarItems, [key]: true } } : fin };
      }
      const paid = { ...(s.fin.paidCalendarItems || {}) };
      if (paid[key]) delete paid[key];
      else paid[key] = true;
      return { fin: { ...s.fin, paidCalendarItems: paid } };
    }),

  updateProfile: (patch) => finUpdate(set, (f) => ({ ...f, profile: { ...f.profile, ...patch } })),
  updateMarket: (patch) => finUpdate(set, (f) => ({ ...f, market: { ...f.market, ...patch } })),
  setIncludeSavingsPolicy: (on) => finUpdate(set, (f) => ({ ...f, settings: { ...f.settings, includeSavingsPolicyInAssets: on } })),
  upsertFin: (key, item) => finUpdate(set, (f) => upsertItem(f, key, item)),
  removeFin: (key, id) => finUpdate(set, (f) => removeItem(f, key, id)),
  saveExpense: (rec) => finUpdate(set, (f) => opSaveExpense(f, rec)),
  deleteExpense: (id) => finUpdate(set, (f) => opDeleteExpense(f, id)),
  importExpenses: (recs) => finUpdate(set, (f) => saveExpenses(f, recs)),
  resetFinance: (to) => set(() => ({ fin: to === 'empty' ? createEmptyFinanceState() : reconcileCredit(createDemoState()) })),
  importBackup: async (data) => {
    if (restoring || get().hydrateError) throw new Error('请先刷新并确认本机数据库可正常读取。');
    if (!await flushPendingSaves() || restoring) throw new Error('当前修改尚未保存，已取消恢复。');
    restoring = true;
    try {
      const before = snapshot(get());
      const next = { wb: data.wb, fin: reconcileCredit(data.fin, data.exportedAt ? toYm(new Date(data.exportedAt)) : undefined), edu: data.edu ?? before.edu };
      await writeSnapshot(next, before);
      committed = next;
      set(next);
    } finally {
      restoring = false;
      if (committed && !same(committed, get())) void flushPendingSaves();
    }
  },
  updateEdu: (fn) => set((s) => ({ edu: { ...s.edu, ...fn(s.edu) } })),

  resetWorkbench: (to) => set(() => (to === 'empty'
    ? { wb: createEmptyWorkbench(), edu: createEmptyEducation() }
    : { wb: createWorkbenchSeed(), edu: createEducationSeed() })),
}));

type Snapshot = Pick<Store, 'wb' | 'fin' | 'edu'>;
const snapshot = ({ wb, fin, edu }: Store): Snapshot => ({ wb, fin, edu });
const same = (a: Snapshot, b: Snapshot) => a.wb === b.wb && a.fin === b.fin && a.edu === b.edu;
const PREVIOUS = 'before-restore';
export const hasRestoreSnapshot = async () => (await db.kv.where('key').equals(PREVIOUS).count()) > 0;
export const beforeRestore = () => loadKey<Snapshot>(PREVIOUS);

// 初次落盘与整库恢复写全量，常规编辑仅写引用发生变化的模块。
let needsInitialization = false;
async function writeSnapshot(s: Snapshot, before?: Snapshot) {
  const previous = before || needsInitialization ? undefined : committed;
  const commitRevision = await db.transaction('rw', db.kv, async () => {
    if (before) await saveKey(PREVIOUS, before);
    if (previous?.wb !== s.wb) await saveKey(KEY_WB, s.wb);
    const commit = previous?.fin !== s.fin ? await writeFinance(s.fin, previous?.fin) : undefined;
    if (previous?.edu !== s.edu) await saveKey(KEY_EDU, s.edu);
    if (before) {
      const rows = await db.kv.bulkGet([KEY_WB, KEY_EDU]);
      if ((await loadFinance())?.expenses.length !== s.fin.expenses.length) throw new Error('流水恢复校验失败');
      if (rows.some(row => !row?.value)) throw new Error('恢复校验失败');
      if (!same(before, useStore.getState())) throw new Error('恢复期间数据发生变化，请重试。');
    }
    return commit;
  });
  commitRevision?.();
  needsInitialization = false;
}

let saveTimer: number | undefined;
let committed: Snapshot | undefined;
let restoring = false;
let writing: Promise<boolean> | undefined;

async function drainChanges() {
  try {
    while (committed && !same(committed, useStore.getState())) {
      const next = snapshot(useStore.getState());
      await writeSnapshot(next);
      committed = next;
    }
    if (useStore.getState().saveError) useStore.setState({ saveError: undefined });
    return true;
  } catch (e) {
    useStore.setState({ saveError: e instanceof Error ? e.message : '本机数据库写入失败' });
    return false;
  }
}

/** 合并并发刷新请求，并等待保存过程中产生的修改。 */
export async function flushPendingSaves() {
  window.clearTimeout(saveTimer);
  if (!committed || restoring) return false;
  writing ??= drainChanges().finally(() => { writing = undefined; });
  return writing;
}

/** 启动时从本地数据库读取；之后每次变化自动保存。返回是否成功读取真实数据 */
export async function hydrate(): Promise<boolean> {
  try {
    const [wb, fin, edu] = await db.transaction('r', db.kv, () => Promise.all([
      loadKey<WorkbenchState>(KEY_WB), loadFinance(), loadKey<EduState>(KEY_EDU),
    ]));
    // 已有工作台数据但还没有教育数据（老用户升级）时：工作台若是演示数据就给演示，否则给空白
    const eduInit = edu ?? (wb && !wb.diary.some((d) => d.id === 'dy-1') ? createEmptyEducation() : undefined);
    const migrated = fin && reconcileCredit(withLoanDates(fin, toYm(new Date())));
    useStore.setState((s) => ({ ready: true, hydrateError: undefined, wb: wb ?? s.wb, fin: migrated ?? reconcileCredit(s.fin), edu: eduInit ?? s.edu }));
    needsInitialization = !wb || !fin || !edu;
    committed = snapshot(useStore.getState());
    if (fin && migrated !== fin) committed.fin = fin;
    useStore.subscribe((s, prev) => {
      if (same(s, prev) || (committed && same(s, committed))) return;
      window.clearTimeout(saveTimer);
      // 财智操作在表单提交时触发，无需等输入停顿；日记等连续编辑仍合并写入。
      const delay = s.fin !== prev.fin ? 0 : 300;
      saveTimer = window.setTimeout(() => { void flushPendingSaves(); }, delay);
    });
    window.addEventListener('pagehide', () => { void flushPendingSaves(); });
    if (migrated !== fin) await flushPendingSaves();
    return true;
  } catch (e) {
    useStore.setState({
      ready: true,
      hydrateError: e instanceof Error ? e.message : '读取本机数据库失败',
    });
    return false;
  }
}

/** 今天（本地日期） */
export function today(): Ymd {
  return toYmd(new Date());
}

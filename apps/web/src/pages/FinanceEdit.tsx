import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  createDemoState, reconcileCredit, creditLedger, creditDueDate, cents, addMonths, computeInstallmentIRR, EXPENSE_CATEGORIES, expenseCount, expenseSummary, expensesInMonth, formatMonthDay, ymOf,
  type AppState, type ExpenseNature, type ExpenseRecord, type FinListKey,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import { ConfirmButton, ItemForm } from '../components/Form';
import { MARKET_FIELDS, PROFILE_FIELDS, SECTIONS, type Section } from '../lib/finSchema';
import { fmtYuan, fmtYuan2, canScoreFinance, hasFinanceData, isDemoFinance, wealthOverview } from '../lib/wealth';
import { today, uid, useStore } from '../store/useStore';
import ImportPanel from './ImportPanel';
import css from './FinanceEdit.module.css';

type TabKey = 'income' | 'expense' | 'import' | FinListKey | 'settings';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'income', label: '收入与现金' },
  { key: 'expense', label: '日常记账' },
  { key: 'import', label: '上传导入' },
  ...SECTIONS.map((s) => ({ key: s.key as TabKey, label: s.title })),
  { key: 'settings', label: '参数与重置' },
];


export default function FinanceEdit() {
  const fin = useStore((s) => s.fin);
  const resetFinance = useStore((s) => s.resetFinance);
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get('s')) ? params.get('s') : 'income') as TabKey;
  const setTab = (k: TabKey) => setParams({ s: k }, { replace: true, preventScrollReset: true });
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const activeBtn = tabsRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeBtn?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [tab]);
  const { metrics } = wealthOverview(fin, today());
  const pureDemo = useMemo(() => isDemoFinance(fin) && !fin.expenses.length &&
    JSON.stringify(fin) === JSON.stringify(reconcileCredit(createDemoState())), [fin]);
  const section = SECTIONS.find((s) => s.key === tab);

  return (
    <>
      <header className="page-head">
        <div>
          <Link to="/wealth" className={css.back}><Icon name="left" size={16} stroke={2.2} />财智总览</Link>
          <h1 className="page-title">财智录入</h1>
        </div>
        <div className={css.headStats}>
          <div><span>净资产</span><b className="num">{fmtYuan(metrics.netWorth)}</b></div>
          <div><span>财商评分</span><b className="num">{canScoreFinance(fin) ? metrics.iqScore : '—'}</b></div>
          <div><span>应急金</span><b className="num">{metrics.emergencyMonths.toFixed(1)} 个月</b></div>
        </div>
      </header>

      {isDemoFinance(fin) && !pureDemo && <p role="note">当前账本含示例和已修改的数据。请逐项核对，完整重置会删除全部 {fin.expenses.length} 笔流水。</p>}
      {pureDemo && (
        <div className={css.demo} role="note">
          <div>
            <b>现在显示的是演示数据。</b>
            准备录入自己的数据时，先清空演示数据（工作台的日记、计划等不受影响）。
          </div>
          <ConfirmButton label="清空演示，开始录入" confirmLabel="再点一次确认清空" onConfirm={() => resetFinance('empty')} />
        </div>
      )}

      <div className={css.layout}>
        <nav ref={tabsRef} className={css.tabs} data-slot="pill-tabs" aria-label="录入分类">
          {TABS.map((t) => (
            <button key={t.key} type="button" aria-current={tab === t.key ? 'page' : undefined}
              className={tab === t.key ? css.tabOn : undefined} onClick={() => setTab(t.key)}>
              <span>{t.label}</span>
              <small className="num">{countOf(fin, t.key)}</small>
            </button>
          ))}
        </nav>

        <div className={css.panel}>
          {tab === 'income' && <IncomePanel />}
          {tab === 'expense' && <ExpensePanel />}
          {tab === 'import' && <ImportPanel />}
          {section && <ListPanel key={section.key} section={section} />}
          {tab === 'settings' && <SettingsPanel />}
          <p className={css.disclaimer}>所有数据只保存在这台电脑的浏览器里。评分和建议仅供参考，不构成投资建议。</p>
        </div>
      </div>
    </>
  );
}

function countOf(fin: AppState, key: TabKey) {
  if (key === 'expense') return expenseCount(fin, ymOf(today())) || '';
  if (key === 'income' || key === 'settings' || key === 'import') return '';
  return (fin[key] as unknown[]).length || '';
}

/* ---------- 收入与现金 ---------- */

function IncomePanel() {
  const profile = useStore((s) => s.fin.profile);
  const updateProfile = useStore((s) => s.updateProfile);
  const fin = useStore((s) => s.fin);
  const { metrics } = wealthOverview(fin, today());
  return (
    <section className="card">
      <div className="card-head"><span className="card-title">收入与现金</span></div>
      <p className={css.desc}>这些数字决定月收入、应急金和年度缺口的计算。不确定的可以先填个大概。</p>
      <ItemForm fields={PROFILE_FIELDS} value={profile} onSave={(v) => updateProfile(v)} />
      {hasFinanceData(fin) && <div className={css.calc}>
        <span>算下来：月收入约 <b className="num">{fmtYuan(metrics.monthlyIncome)}</b></span>
        <span>每月刚性支出约 <b className="num">{fmtYuan(metrics.monthlyRigidOutflow)}</b></span>
        <span>按预算每月结余约 <b className="num">{fmtYuan(metrics.budgetSurplus)}</b></span>
      </div>}
    </section>
  );
}

/* ---------- 通用列表 ---------- */

function ListPanel({ section }: { section: Section }) {
  const fin = useStore((s) => s.fin);
  const upsertFin = useStore((s) => s.upsertFin);
  const removeFin = useStore((s) => s.removeFin);
  const items = fin[section.key] as AppState[FinListKey][number][];
  const [editing, setEditing] = useState<string | null>(null);
  const [draftNew, setDraftNew] = useState<AppState[FinListKey][number] | null>(null);

  const validate = (item: AppState[FinListKey][number]): Record<string, string> => {
    if ('method' in item && item.method === '组合还款') {
      const c = item.comboConfig;
      if (!c?.totalPeriods || c.interestOnlyPeriods >= c.totalPeriods)
        return { 'comboConfig.interestOnlyPeriods': '只还利息期数必须小于总期数' };
    }
    return {};
  };
  const save = (item: AppState[FinListKey][number]) => {
    const v = section.normalize ? section.normalize(item) : item;
    upsertFin(section.key, v as never);
    setEditing(null);
    setDraftNew(null);
  };

  return (
    <section className="card">
      <div className="card-head">
        <span className="card-title">{section.title}</span>
        {!draftNew && <button type="button" className="btn primary" onClick={() => { setEditing(null); setDraftNew(section.create()); }}>+ {section.addLabel}</button>}
      </div>
      <p className={css.desc}>{section.desc}</p>

      {draftNew && (
        <div className={css.editBox}>
          <ItemForm title={section.addLabel} fields={section.fields} validate={validate} value={draftNew} saveLabel="添加" onSave={save} onCancel={() => setDraftNew(null)} />
        </div>
      )}

      {items.length === 0 && !draftNew && <div className={css.empty}>还没有记录。点右上角「{section.addLabel}」开始。</div>}

      <ul className={css.list}>
        {items.map((item) => {
          const s = section.summary(item, fin);
          if (editing === item.id) {
            return (
              <li key={item.id} className={css.editBox}>
                <ItemForm title={`编辑：${s.title}`} fields={section.fields} validate={validate} value={item} onSave={save} onCancel={() => setEditing(null)} />
              </li>
            );
          }
          return (
            <li key={item.id} className={css.row}>
              <div className={css.rowMain}>
                <div className={css.rowTitle}>{s.title || '（未命名）'}{item.id.startsWith('demo-') && <span className="pill tone-lilac">演示</span>}</div>
                <div className={css.rowSub}>{s.sub}</div>
              </div>
              <b className={`num ${css.rowValue}`}>{s.value}</b>
              <div className={css.rowActions}>
                <button type="button" className={css.ghost} onClick={() => { setDraftNew(null); setEditing(item.id); }} aria-label={`编辑 ${s.title}`}>编辑</button>
                <ConfirmButton ariaLabel={`删除 ${s.title}`} onConfirm={() => removeFin(section.key, item.id)} />
              </div>
            </li>
          );
        })}
      </ul>

      {section.key === 'creditAccounts' && <><CreditBills /><IrrCalculator /></>}
    </section>
  );
}

/* ---------- 信用账单 ---------- */

function CreditBills() {
  const fin = useStore(s => s.fin);
  const pay = useStore(s => s.payCredit);
  const [filter, setFilter] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [limit, setLimit] = useState(12);
  const [draft, setDraft] = useState<{ key: string; amount: string } | null>(null);
  const t = today();
  const selected = fin.creditAccounts.some(c => c.id === filter) ? filter : '';
  const accounts = useMemo(() => fin.creditAccounts.filter(c => !selected || selected === c.id)
    .map(c => ({ c, ...creditLedger(fin, c) })), [fin, selected]);
  const rows = accounts.flatMap(({ c, bills }) => bills.map(b => ({ c, b })))
    .filter(({ b }) => showAll || b.outstanding > 0)
    .sort((a, b) => showAll ? b.b.due.localeCompare(a.b.due) : a.b.due.localeCompare(b.b.due));
  const surplus = accounts.reduce((s, a) => s + a.surplus, 0);
  const total = accounts.reduce((s, a) => s + a.balance, 0);
  if (!fin.creditAccounts.length) return null;
  return <div className={css.bills}>
    <div className="card-head">
      <span className="card-title">信用账单 · 待还 {fmtYuan2(total)}</span>
      <select className="input" aria-label="筛选信用账户" value={selected} onChange={e => { setFilter(e.target.value); setLimit(12); }}>
        <option value="">全部账户</option>
        {fin.creditAccounts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button className={css.ghost} onClick={() => { setShowAll(!showAll); setLimit(12); }}>{showAll ? '只看待还' : '全部账单'}</button>
    </div>
    <p className={css.desc}>还款仅冲减信用负债，不重复记支出。修改已还消费产生的多付款会抵扣同卡最早的欠款。{surplus > 0 && ' 剩余溢缴款 ' + fmtYuan2(surplus)}</p>
    {!rows.length && <p className={css.rowSub}>{showAll ? '暂无账单' : '没有待还账单'}</p>}
    {rows.slice(0, limit).map(({ c, b }) => {
      const key = c.id + ':' + b.ym;
      const paying = draft?.key === key;
      const amount = paying ? Number(draft.amount) : 0;
      const valid = amount > 0 && cents(amount) <= cents(b.outstanding) && cents(amount) / 100 === amount;
      const settle = (sum: number) => { pay(c.id, b.ym, sum); setDraft(null); };
      return <div key={key} className={css.row}>
        <div className={css.rowMain}>
          <div className={css.rowTitle}>{c.name} · {b.due} {b.outstanding === 0 ? '已结清' : b.due < t ? '已逾期' : '到期'}</div>
          <div className={css.rowSub}>账单 {fmtYuan2(b.amount)} · 已还 {fmtYuan2(b.paid)}{b.offset > 0 && ' · 抵扣 ' + fmtYuan2(b.offset)}</div>
        </div>
        <b className="num">{fmtYuan2(b.outstanding)}</b>
        <div className={css.rowActions}>
          {paying ? <>
            <input className="input" aria-label="本次还款金额" type="number" min="0.01" step="0.01" max={b.outstanding}
              value={draft.amount} onChange={e => setDraft({ key, amount: e.target.value })} />
            <button className="btn primary" disabled={!valid} onClick={() => settle((cents(amount) + cents(b.paid)) / 100)}>确认还款</button>
            <button className={css.ghost} onClick={() => setDraft(null)}>取消</button>
          </> : <>
            {b.outstanding > 0 && <button className={css.ghost} onClick={() => setDraft({ key, amount: b.outstanding.toFixed(2) })}>登记还款</button>}
            {b.paid > 0 && <ConfirmButton label="撤销还款" confirmLabel="撤销本期全部还款？" onConfirm={() => settle(0)} />}
          </>}
        </div>
      </div>;
    })}
    {rows.length > limit && <button className="card-link" onClick={() => setLimit(limit + 24)}>查看更多账单</button>}
  </div>;
}

/* ---------- 分期真实年化计算 ---------- */
function IrrCalculator() {
  const [p, setP] = useState('12000');
  const [n, setN] = useState('12');
  const [f, setF] = useState('0.6');
  const r = computeInstallmentIRR(Number(p), Number(n), Number(f));
  return (
    <div className={css.irr}>
      <div className={css.irrTitle}>分期计算：手续费的真实年化是多少？</div>
      <div className={css.irrRow}>
        <label>分期金额<input className="input" type="number" min={0} value={p} onChange={(e) => setP(e.target.value)} /></label>
        <label>期数<input className="input" type="number" min={1} step={1} value={n} onChange={(e) => setN(e.target.value)} /></label>
        <label>每期手续费率 %<input className="input" type="number" min={0} step={0.01} value={f} onChange={(e) => setF(e.target.value)} /></label>
      </div>
      <div className={css.irrOut}>
        每期还 <b className="num">{fmtYuan2(r.monthlyPayment)}</b>，总手续费 <b className="num">{fmtYuan2(r.totalFee)}</b>。
        表面年化 <b className="num">{r.nominalApr.toFixed(2)}%</b>，真实年化 <b className={`num ${r.trueApr > 6 ? css.hot : ''}`}>{r.trueApr.toFixed(2)}%</b>
        {r.trueApr > 6 && '，比一般消费贷贵不少。'}
      </div>
    </div>
  );
}

/* ---------- 日常记账 ---------- */

const NATURES: ExpenseNature[] = ['必要刚性', '品质改善', '非必要消费'];
const NATURE_TONE: Record<ExpenseNature, string> = { 必要刚性: 'tone-blue', 品质改善: 'tone-yellow', 非必要消费: 'tone-pink' };

function ExpensePanel() {
  const fin = useStore((s) => s.fin);
  const saveExpense = useStore((s) => s.saveExpense);
  const deleteExpense = useStore((s) => s.deleteExpense);
  const t = today();
  const [ym, setYm] = useState(ymOf(t));
  const [editId, setEditId] = useState<string | null>(null);
  const payments = useMemo(() => [{ id: 'cash', name: '现金 / 借记卡' }, ...fin.creditAccounts.map((c) => ({ id: c.id, name: c.name }))], [fin.creditAccounts]);

  const blank = { date: t, amount: '', category: '餐饮', nature: '必要刚性' as ExpenseNature, paymentId: 'cash', note: '' };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  const list = useMemo(() => expensesInMonth(fin, ym), [fin, ym]);
  const sum = useMemo(() => expenseSummary(fin, ym), [fin, ym]);
  const [shown, setShown] = useState(50);
  useEffect(() => setShown(50), [ym]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(form.amount) * 100) / 100;
    if (!(amount > 0) || !Number.isSafeInteger(cents(amount)) || amount !== Number(form.amount)) { setError('请填写大于 0 的金额，最多两位小数'); amountRef.current?.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) { setError('请选择日期'); return; }
    const pay = payments.find((p) => p.id === form.paymentId) ?? payments[0]!;
    const rec: ExpenseRecord = {
      id: editId ?? uid('ex'), date: form.date, amount, category: form.category, nature: form.nature,
      paymentId: pay.id, paymentName: pay.name, ...(form.note.trim() ? { note: form.note.trim() } : {}),
    };
    saveExpense(rec);
    setError('');
    setEditId(null);
    setForm({ ...blank, date: form.date, category: form.category, paymentId: form.paymentId });
    setYm(ymOf(rec.date));
    amountRef.current?.focus();
  };

  const startEdit = (r: ExpenseRecord) => {
    setEditId(r.id);
    setForm({ date: r.date, amount: String(r.amount), category: r.category, nature: r.nature, paymentId: payments.some((p) => p.id === r.paymentId) ? r.paymentId : 'cash', note: r.note ?? '' });
    amountRef.current?.focus();
  };

  const credit = form.paymentId !== 'cash';
  const card = fin.creditAccounts.find(c => c.id === form.paymentId);
  const original = useMemo(() => editId ? fin.expenses.find(e => e.id === editId) : undefined, [editId, fin.expenses]);
  const creditHint = !card || !form.date ? '' : original?.paymentId === card.id && !original.creditDueDate
    ? '旧流水已计入期初余额' : '预计还款日 ' + (original?.paymentId === card.id && original.date === form.date
      ? original.creditDueDate : creditDueDate(form.date, card));

  return (
    <>
      <section className="card">
        <div className="card-head">
          <span className="card-title">{editId ? '修改这笔' : '记一笔'}</span>
          <Link to="/wealth/edit?s=import" replace className="card-link">批量上传导入（表格 / 截图）›</Link>
        </div>
        <form className={css.quick} onSubmit={submit} noValidate>
          <label className={css.amount}>
            <span>金额</span>
            <span className={css.amountBox}>¥<input ref={amountRef} type="number" inputMode="decimal" min={0} step={0.01} value={form.amount}
              aria-invalid={error ? true : undefined} placeholder="0.00" onChange={(e) => setForm({ ...form, amount: e.target.value })} autoFocus /></span>
          </label>
          <div className={css.cats} role="group" aria-label="分类">
            {EXPENSE_CATEGORIES.map((c) => (
              <button key={c} type="button" aria-pressed={form.category === c} className={form.category === c ? css.catOn : undefined}
                onClick={() => setForm({ ...form, category: c })}>{c}</button>
            ))}
          </div>
          <div className={css.quickRow}>
            <label>日期<input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label>性质
              <select className="input" value={form.nature} onChange={(e) => setForm({ ...form, nature: e.target.value as ExpenseNature })}>
                {NATURES.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <label>支付方式
              <select className="input" value={form.paymentId} onChange={(e) => setForm({ ...form, paymentId: e.target.value })}>
                {payments.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className={css.noteField}>备注<input className="input" value={form.note} placeholder="可不填" onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          </div>
          <div className={css.quickFoot}>
            <span className={error ? css.errText : css.hintText} role={error ? 'alert' : undefined}>
              {error || (credit ? creditHint : '')}
            </span>
            {editId && <button type="button" className="btn" onClick={() => { setEditId(null); setForm(blank); }}>取消修改</button>}
            <button type="submit" className="btn primary">{editId ? '保存修改' : '记下'}</button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <div className={css.month}>
            <button type="button" aria-label="上个月" onClick={() => setYm(addMonths(ym, -1))}><Icon name="left" size={16} stroke={2.2} /></button>
            <span className="num">{ym.replace('-', '.')}</span>
            <button type="button" aria-label="下个月" onClick={() => setYm(addMonths(ym, 1))}><Icon name="right" size={16} stroke={2.2} /></button>
          </div>
          <span className={css.total}>共 {sum.count} 笔 · <b className="num">{fmtYuan2(sum.total)}</b></span>
        </div>
        {sum.budget > 0 && (
          <div className={css.budget}>
            <div><span>预算 {fmtYuan(sum.budget)}</span><span className="num">{sum.budgetPct}%</span></div>
            <Bar pct={sum.budgetPct} color={sum.budgetPct > 100 ? 'var(--pink-ink)' : sum.budgetPct > 80 ? 'var(--yellow-strong)' : 'var(--blue-strong)'} />
          </div>
        )}
        {sum.byCategory.length > 0 && (
          <div className={css.breakdown}>
            {sum.byCategory.map(([c, v]) => (
              <div key={c}><span>{c}</span><Bar pct={(v / sum.total) * 100} color="var(--pink-strong)" /><b className="num">{fmtYuan(v)}</b></div>
            ))}
          </div>
        )}
        {list.length === 0 ? <div className={css.empty}>这个月还没有记账。</div> : (
          <ul className={css.list}>
            {list.slice(0, shown).map((r) => (
              <li key={r.id} className={`${css.row} ${editId === r.id ? css.rowEditing : ''}`}>
                <div className={css.rowMain}>
                  <div className={css.rowTitle}>{r.category}<span className={`pill ${NATURE_TONE[r.nature]}`}>{r.nature}</span></div>
                  <div className={css.rowSub}>{formatMonthDay(r.date)} · {r.paymentName}{r.creditDueDate && ' · ' + r.creditDueDate + ' 到期'}{r.note ? ` · ${r.note}` : ''}</div>
                </div>
                <b className={`num ${css.rowValue}`}>{fmtYuan2(r.amount)}</b>
                <div className={css.rowActions}>
                  <button type="button" className={css.ghost} onClick={() => startEdit(r)} aria-label={`修改 ${formatMonthDay(r.date)} ${r.category}`}>修改</button>
                  <ConfirmButton ariaLabel={`删除 ${formatMonthDay(r.date)} ${r.category}`} onConfirm={() => { deleteExpense(r.id); if (editId === r.id) { setEditId(null); setForm(blank); } }} />
                </div>
              </li>
            ))}
            {shown < list.length && <li><button className="card-link" onClick={() => setShown(shown + 100)}>
              显示更多（已显示 {shown} / {list.length} 笔）</button></li>}
          </ul>
        )}
      </section>
    </>
  );
}

/* ---------- 参数与备份 ---------- */

function SettingsPanel() {
  const fin = useStore((s) => s.fin);
  const updateMarket = useStore((s) => s.updateMarket);
  const setIncludeSavingsPolicy = useStore((s) => s.setIncludeSavingsPolicy);
  const resetFinance = useStore((s) => s.resetFinance);
  return (
    <>
      <section className="card">
        <div className="card-head"><span className="card-title">金价与汇率</span></div>
        <p className={css.desc}>用来算黄金市值和外币保单、外币账户折合人民币。需要时手动更新。</p>
        <ItemForm fields={MARKET_FIELDS} value={fin.market} onSave={(v) => updateMarket(v)} />
        <label className={css.toggle}>
          <input type="checkbox" checked={fin.settings.includeSavingsPolicyInAssets} onChange={(e) => setIncludeSavingsPolicy(e.target.checked)} />
          储蓄 / 年金型保单的已缴金额计入总资产
        </label>
      </section>

      <section className="card">
        <div className="card-head"><span className="card-title">备份与恢复</span><Link to="/settings" className="card-link">去设置 ›</Link></div>
        <p className={css.desc}>自动备份、手动导出和从备份恢复都在「设置」页。</p>
      </section>

      <section className="card">
        <div className="card-head"><span className="card-title">重置财智数据</span></div>
        <p className={css.desc}>清空或恢复演示会覆盖全部财智数据，包括 {fin.expenses.length} 笔流水。请先导出备份。</p>
        <div className={css.btnRow}>
          <ConfirmButton label="清空财智数据" confirmLabel="再点一次确认清空" onConfirm={() => resetFinance('empty')} />
          <ConfirmButton label="恢复演示数据" confirmLabel="再点一次确认恢复" onConfirm={() => resetFinance('demo')} />
        </div>
      </section>
    </>
  );
}

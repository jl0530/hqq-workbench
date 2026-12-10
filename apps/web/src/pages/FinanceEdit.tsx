import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addMonths, computeInstallmentIRR, EXPENSE_CATEGORIES, expenseSummary, expensesInMonth, formatMonthDay, ymOf,
  type AppState, type ExpenseNature, type ExpenseRecord, type FinListKey,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import { ConfirmButton, ItemForm } from '../components/Form';
import { MARKET_FIELDS, PROFILE_FIELDS, SECTIONS, type Section } from '../lib/finSchema';
import { fmtYuan, fmtYuan2, hasFinanceData, isDemoFinance, wealthOverview } from '../lib/wealth';
import { downloadBackup, readBackup, type BackupFile } from '../lib/backup';
import { today, uid, useStore } from '../store/useStore';
import css from './FinanceEdit.module.css';

type TabKey = 'income' | 'expense' | FinListKey | 'settings';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'income', label: '收入与现金' },
  { key: 'expense', label: '日常记账' },
  ...SECTIONS.map((s) => ({ key: s.key as TabKey, label: s.title })),
  { key: 'settings', label: '参数与备份' },
];


export default function FinanceEdit() {
  const fin = useStore((s) => s.fin);
  const resetFinance = useStore((s) => s.resetFinance);
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.key === params.get('s')) ? params.get('s') : 'income') as TabKey;
  const setTab = (k: TabKey) => setParams({ s: k }, { replace: true });
  const { metrics } = wealthOverview(fin, today());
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
          <div><span>财商评分</span><b className="num">{hasFinanceData(fin) ? metrics.iqScore : '—'}</b></div>
          <div><span>应急金</span><b className="num">{metrics.emergencyMonths.toFixed(1)} 个月</b></div>
        </div>
      </header>

      {isDemoFinance(fin) && (
        <div className={css.demo} role="note">
          <div>
            <b>现在显示的是演示数据。</b>
            准备录入自己的数据时，先清空演示数据（工作台的日记、计划等不受影响）。
          </div>
          <ConfirmButton label="清空演示，开始录入" confirmLabel="再点一次确认清空" onConfirm={() => resetFinance('empty')} />
        </div>
      )}

      <div className={css.layout}>
        <nav className={css.tabs} aria-label="录入分类">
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
          {section && <ListPanel key={section.key} section={section} />}
          {tab === 'settings' && <SettingsPanel />}
          <p className={css.disclaimer}>所有数据只保存在这台电脑的浏览器里。评分和建议仅供参考，不构成投资建议。</p>
        </div>
      </div>
    </>
  );
}

function countOf(fin: AppState, key: TabKey) {
  if (key === 'expense') return expensesInMonth(fin, ymOf(today())).length || '';
  if (key === 'income' || key === 'settings') return '';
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
        <span>每月结余约 <b className="num">{fmtYuan(metrics.monthlySurplus)}</b></span>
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
          <ItemForm title={section.addLabel} fields={section.fields} value={draftNew} saveLabel="添加" onSave={save} onCancel={() => setDraftNew(null)} />
        </div>
      )}

      {items.length === 0 && !draftNew && <div className={css.empty}>还没有记录。点右上角「{section.addLabel}」开始。</div>}

      <ul className={css.list}>
        {items.map((item) => {
          const s = section.summary(item, fin);
          if (editing === item.id) {
            return (
              <li key={item.id} className={css.editBox}>
                <ItemForm title={`编辑：${s.title}`} fields={section.fields} value={item} onSave={save} onCancel={() => setEditing(null)} />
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

      {section.key === 'creditAccounts' && <IrrCalculator />}
    </section>
  );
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

  const list = expensesInMonth(fin, ym);
  const sum = expenseSummary(fin, ym);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(form.amount) * 100) / 100;
    if (!(amount > 0)) { setError('请填写大于 0 的金额'); amountRef.current?.focus(); return; }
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

  return (
    <>
      <section className="card">
        <div className="card-head"><span className="card-title">{editId ? '修改这笔' : '记一笔'}</span></div>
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
              {error || (credit ? '用信用账户支付，会自动加到它的待还金额里。' : '')}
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
            {list.map((r) => (
              <li key={r.id} className={`${css.row} ${editId === r.id ? css.rowEditing : ''}`}>
                <div className={css.rowMain}>
                  <div className={css.rowTitle}>{r.category}<span className={`pill ${NATURE_TONE[r.nature]}`}>{r.nature}</span></div>
                  <div className={css.rowSub}>{formatMonthDay(r.date)} · {r.paymentName}{r.note ? ` · ${r.note}` : ''}</div>
                </div>
                <b className={`num ${css.rowValue}`}>{fmtYuan2(r.amount)}</b>
                <div className={css.rowActions}>
                  <button type="button" className={css.ghost} onClick={() => startEdit(r)} aria-label={`修改 ${formatMonthDay(r.date)} ${r.category}`}>修改</button>
                  <ConfirmButton ariaLabel={`删除 ${formatMonthDay(r.date)} ${r.category}`} onConfirm={() => { deleteExpense(r.id); if (editId === r.id) { setEditId(null); setForm(blank); } }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ---------- 参数与备份 ---------- */

function SettingsPanel() {
  const fin = useStore((s) => s.fin);
  const wb = useStore((s) => s.wb);
  const updateMarket = useStore((s) => s.updateMarket);
  const setIncludeSavingsPolicy = useStore((s) => s.setIncludeSavingsPolicy);
  const resetFinance = useStore((s) => s.resetFinance);
  const importBackup = useStore((s) => s.importBackup);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = await readBackup(file);
      setPending(data);
      setMsg(null);
    } catch (e) {
      setPending(null);
      setMsg({ ok: false, text: e instanceof Error ? e.message : '读取失败' });
    }
  };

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
        <div className="card-head"><span className="card-title">备份与恢复</span></div>
        <p className={css.desc}>数据只在这台电脑的浏览器里，清理浏览器数据会丢失。建议定期导出备份文件，妥善保存，不要发给别人。</p>
        <div className={css.btnRow}>
          <button type="button" className="btn primary" onClick={() => { downloadBackup(wb, fin); setMsg({ ok: true, text: '备份文件已下载（含工作台和财智全部数据）。' }); }}>导出备份</button>
          <label className="btn">
            选择备份文件恢复…
            <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        {pending && (
          <div className={css.confirmBox} role="alert">
            <div>这个备份导出于 <b>{new Date(pending.exportedAt).toLocaleString('zh-CN')}</b>，包含 {pending.wb.diary.length} 篇日记、{pending.fin.expenses.length} 笔记账。恢复后会<b>覆盖</b>现在的全部数据。</div>
            <div className={css.btnRow}>
              <button type="button" className="btn" onClick={() => setPending(null)}>取消</button>
              <button type="button" className="btn primary" onClick={() => { importBackup({ wb: pending.wb, fin: pending.fin }); setPending(null); setMsg({ ok: true, text: '已恢复备份。' }); }}>确认恢复</button>
            </div>
          </div>
        )}
        {msg && <p className={msg.ok ? css.okText : css.errText} role="status">{msg.text}</p>}
      </section>

      <section className="card">
        <div className="card-head"><span className="card-title">重置财智数据</span></div>
        <p className={css.desc}>只影响财智部分，日记、学习、计划不受影响。操作前建议先导出备份。</p>
        <div className={css.btnRow}>
          <ConfirmButton label="清空财智数据" confirmLabel="再点一次确认清空" onConfirm={() => resetFinance('empty')} />
          <ConfirmButton label="恢复演示数据" confirmLabel="再点一次确认恢复" onConfirm={() => resetFinance('demo')} />
        </div>
      </section>
    </>
  );
}

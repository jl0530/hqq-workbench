import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addMonths, daysInMonth, diffDays, formatMonthDay, formatYm, goalDone, goalPct, goalsByCategory, goalsInMonth,
  habitWeek, monthProgress, todosOn, WEEK_LABELS, ymOf, GOAL_CATEGORIES,
  type Goal, type GoalCategory, type TodoTag, type Ym, type Ymd,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { ConfirmButton } from '../components/Form';
import { Bar, Ring } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { TAG_TONE } from '../lib/ui';
import { wealthDues } from '../lib/wealth';
import css from './Plan.module.css';

type Unit = NonNullable<Goal['unit']>;
const UNITS: Unit[] = ['次', '天', '本', '节', '项', '%'];
const TODO_TAGS: TodoTag[] = ['学习', '日记', '计划', '财智'];

const CAT_STYLE: Record<GoalCategory, { bg: string; ring: string; fg: string; bar: string }> = {
  健康: { bg: 'var(--blue)', ring: 'var(--blue-line)', fg: 'var(--blue-ink)', bar: 'var(--blue-strong)' },
  学习: { bg: 'var(--lilac)', ring: 'var(--lilac-line)', fg: 'var(--lilac-ink)', bar: 'var(--lilac-strong)' },
  财务: { bg: 'var(--pink)', ring: 'var(--pink-line)', fg: 'var(--pink-ink)', bar: 'var(--pink-strong)' },
  生活: { bg: 'var(--yellow)', ring: 'var(--yellow-line)', fg: 'var(--yellow-ink)', bar: 'var(--yellow-strong)' },
};

const EVENT_TONES = [
  { bg: 'var(--pink)', fg: 'var(--pink-ink)' },
  { bg: 'var(--blue)', fg: 'var(--blue-ink)' },
  { bg: 'var(--yellow)', fg: 'var(--yellow-ink)' },
  { bg: 'var(--lilac)', fg: 'var(--lilac-ink)' },
];

function goalValue(g: Goal) {
  if (g.unit === '%') return `${goalPct(g)}%`;
  if (g.target === 1) return g.current >= 1 ? '已完成' : '未开始';
  return `${g.current} / ${g.target}`;
}

export default function Plan() {
  const wb = useStore((s) => s.wb);
  const fin = useStore((s) => s.fin);
  const addGoal = useStore((s) => s.addGoal);
  const updateGoal = useStore((s) => s.updateGoal);
  const deleteGoal = useStore((s) => s.deleteGoal);
  const setMonthKeyword = useStore((s) => s.setMonthKeyword);
  const toggleHabit = useStore((s) => s.toggleHabit);
  const addTodo = useStore((s) => s.addTodo);
  const toggleTodo = useStore((s) => s.toggleTodo);
  const deleteTodo = useStore((s) => s.deleteTodo);

  const t = today();
  const curYm = ymOf(t);
  const [params, setParams] = useSearchParams();
  const qm = params.get('m');
  const ym: Ym = qm && /^\d{4}-\d{2}$/.test(qm) ? qm : curYm;
  const setYm = (next: Ym) => setParams(next === curYm ? {} : { m: next }, { replace: true });
  const [, m] = ym.split('-').map(Number);

  // 概览
  const progress = monthProgress(wb, ym);
  const goals = goalsInMonth(wb, ym);
  const doing = goals.filter((g) => g.current > 0 && !goalDone(g)).length;
  const byCat = goalsByCategory(wb, ym);
  const total = daysInMonth(ym);
  const dayLeft = ym === curYm ? total - Number(t.slice(8)) : 0;
  const timeText = ym === curYm ? `剩 ${dayLeft} 天` : ym < curYm ? '已结束' : `共 ${total} 天`;
  const keyword = wb.monthKeywords[ym] ?? '';

  // 添加目标
  const [formOpen, setFormOpen] = useState(false);
  const [cat, setCat] = useState<GoalCategory>('健康');
  const openForm = (c?: GoalCategory) => { if (c) setCat(c); setFormOpen(true); };

  // 重要事项
  const dues = wealthDues(fin, ym, t);
  const events = [
    ...wb.events.filter((e) => ymOf(e.date) === ym).map((e) => ({ id: e.id, date: e.date, title: e.title })),
    ...dues.filter((d) => d.note !== '已还').map((d, i) => ({ id: `due-${i}`, date: d.date, title: d.title })),
  ].filter((e) => ym !== curYm || e.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);

  // 预算
  const budget = Number(fin.profile.monthlyExpenseBudget) || 0;
  const spent = fin.expenses.filter((e) => e.date.startsWith(ym)).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const usedPct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
  const passedPct = ym === curYm ? Math.round((Number(t.slice(8)) / total) * 100) : ym < curYm ? 100 : 0;
  const pace = budget <= 0 ? '还没设置预算' : usedPct > 100 ? '已超出预算' : usedPct > passedPct + 5 ? '花得略快一点' : '节奏刚刚好';

  // 待办 / 习惯
  const todos = todosOn(wb, t);
  const habits = habitWeek(wb, t);
  const [habitEdit, setHabitEdit] = useState(false);

  return (
    <>
      <header className={css.head}>
        <div className={css.headLeft}>
          <h1 className="page-title" style={{ marginTop: 0 }}>月度计划</h1>
          <div className={css.switcher}>
            <button aria-label="上个月" onClick={() => setYm(addMonths(ym, -1))}><Icon name="left" size={16} stroke={2.2} /></button>
            <span className="num">{formatYm(ym)}</span>
            <button aria-label="下个月" onClick={() => setYm(addMonths(ym, 1))}><Icon name="right" size={16} stroke={2.2} /></button>
          </div>
          {ym !== curYm && <button className="card-link yellow" onClick={() => setYm(curYm)}>回到本月</button>}
        </div>
        <button className={`btn ${css.yellowBtn}`} onClick={() => openForm()}>+ 新增目标</button>
      </header>

      <section className={css.summary}>
        <Ring pct={progress.pct} size={84} width={8} label={`${progress.pct}%`} fontSize={20} ariaLabel={`目标完成度 ${progress.pct}%`} />
        <div className={css.sumText}>
          <div className={css.sumSub}>本月关键词</div>
          <Keyword key={ym} value={keyword} onSave={(v) => setMonthKeyword(ym, v)} />
          <div className={css.sumSub}>{progress.total} 个目标 · 进行中 {doing} · 已完成 {progress.done} · {timeText}</div>
        </div>
        <div className={css.catSums}>
          {GOAL_CATEGORIES.map((c) => (
            <div key={c}>
              <div style={{ color: CAT_STYLE[c].fg }}>{c}</div>
              <b className="num">{byCat.get(c)?.length ?? 0} 项</b>
            </div>
          ))}
        </div>
      </section>

      <div className={css.layout}>
        <div className={css.main}>
          {formOpen && (
            <GoalForm cat={cat} setCat={setCat} onCancel={() => setFormOpen(false)}
              onAdd={(g) => { addGoal({ ...g, month: ym, current: 0 }); setFormOpen(false); }} />
          )}
          <div className={css.cats}>
            {GOAL_CATEGORIES.map((c) => {
              const st = CAT_STYLE[c];
              const list = byCat.get(c) ?? [];
              return (
                <section key={c} className={`card ${css.catCard}`}>
                  <div className={css.catHead}>
                    <span className={css.catName}><i style={{ background: st.bg, borderColor: st.ring }} />{c}</span>
                    <button className={css.round} aria-label={`为${c}添加目标`} onClick={() => openForm(c)}><Icon name="plus" size={16} stroke={2} /></button>
                  </div>
                  {list.map((g) => (
                    <div key={g.id} className={css.goal}>
                      <div className={css.goalTop}>
                        <span>{g.name}</span>
                        <b className="num">{goalValue(g)}</b>
                      </div>
                      <Bar pct={goalPct(g)} color={st.bar} />
                      <div className={css.goalOps}>
                        {g.linkedToWealth && <Link to="/wealth" className={`pill tone-lilac ${css.linked}`}>来自财智</Link>}
                        <span style={{ flex: 1 }} />
                        <button className={css.small} aria-label={`${g.name} 减少`} disabled={g.current <= 0}
                          onClick={() => updateGoal(g.id, { current: Math.max(0, g.current - (g.unit === '%' ? 5 : 1)) })}>−</button>
                        <button className={css.small} aria-label={`${g.name} 增加`}
                          onClick={() => updateGoal(g.id, { current: g.current + (g.unit === '%' ? 5 : 1) })}>+</button>
                        <ConfirmButton label="删除" confirmLabel="确认？" ariaLabel={`删除目标 ${g.name}`} onConfirm={() => deleteGoal(g.id)} />
                      </div>
                    </div>
                  ))}
                  {list.length === 0 && <p className={css.empty}>还没有{c}目标</p>}
                </section>
              );
            })}
          </div>

          <div className={css.bottomRow}>
            <section className={`card ${css.events}`} style={{ padding: '12px 16px', gap: 0 }}>
              <div className="card-head" style={{ paddingBottom: 8 }}>
                <span className="card-title">重要事项</span>
                <Link to="/calendar" className="card-link yellow">在日历中查看</Link>
              </div>
              <div className={css.eventList}>
              {events.map((e, i) => {
                const tone = EVENT_TONES[i % EVENT_TONES.length]!;
                const n = diffDays(e.date, t);
                return (
                  <Link key={e.id} to={`/calendar?d=${e.date}`} className={css.event}>
                    <span className="num" style={{ background: tone.bg, color: tone.fg }}>{Number(e.date.slice(5, 7))}/{Number(e.date.slice(8))}</span>
                    <span style={{ flex: 1 }}>{e.title}</span>
                    <span className={css.meta}>{n === 0 ? '今天' : n > 0 ? `还有 ${n} 天` : formatMonthDay(e.date)}</span>
                  </Link>
                );
              })}
              </div>
              {events.length === 0 && <p className={css.empty} style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 12 }}>本月没有待办的重要事项</p>}
            </section>
            <Link to="/wealth" className={`card pink ${css.budget}`}>
              <span className={css.budgetHead}><span>{m}月日常花销预算</span><span>财智 ›</span></span>
              <span className={css.budgetBar}><i style={{ width: `${Math.min(100, usedPct)}%` }} /></span>
              <span className={css.budgetNote}>
                {budget > 0 ? `已用 ${usedPct}% · 本月过去 ${passedPct}%，${pace}` : pace}
              </span>
            </Link>
          </div>
        </div>

        <div className={css.side}>
          <section className="card" style={{ padding: '12px 16px', gap: 4 }}>
            <div className="card-head" style={{ paddingBottom: 6 }}>
              <span className="card-title">今日待办</span>
              <span className={css.meta}>{todos.filter((x) => x.done).length} / {todos.length}</span>
            </div>
            {todos.map((x) => (
              <div key={x.id} className={css.todo}>
                <label className={css.todoLabel}>
                  <input type="checkbox" className="sr-only" checked={x.done} onChange={() => toggleTodo(x.id)} />
                  <span className={`${css.box} ${x.done ? css.boxOn : ''}`} data-slot="check-circle" aria-hidden="true">{x.done && <Icon name="check" size={12} stroke={2.6} />}</span>
                  <span className={x.done ? css.done : undefined} style={{ flex: 1 }}>{x.text}</span>
                  <span className={`pill tone-${TAG_TONE[x.tag]}`}>{x.tag}</span>
                </label>
                <button className={css.small} aria-label={`删除待办 ${x.text}`} onClick={() => deleteTodo(x.id)}><Icon name="close" size={14} /></button>
              </div>
            ))}
            {todos.length === 0 && <p className={css.empty} style={{ padding: '8px 0' }}>今天还没有待办</p>}
            <TodoForm onAdd={(text, tag) => addTodo({ date: t, text, tag })} />
          </section>

          <section className="card" style={{ padding: '12px 16px', gap: 10 }}>
            <div className="card-head">
              <span className="card-title">习惯追踪 · 本周</span>
              <button type="button" className={css.manageBtn} aria-expanded={habitEdit} onClick={() => setHabitEdit((v) => !v)}>{habitEdit ? '完成' : '管理'}</button>
            </div>
            {habitEdit ? <HabitManager /> : habits.length === 0 ? (
              <p className={css.empty} style={{ padding: '8px 0' }}>还没有习惯 · <button type="button" className={css.linkBtn} onClick={() => setHabitEdit(true)}>添加一个</button></p>
            ) : (
              <div className={css.habits}>
                <span />{WEEK_LABELS.map((w) => <span key={w}>{w}</span>)}
                {habits.map((h) => (
                  <HabitRow key={h.id} name={h.name} days={h.days} onToggle={(d) => toggleHabit(h.id, d)} />
                ))}
              </div>
            )}
          </section>

        </div>
      </div>
    </>
  );
}

function Keyword({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  if (!editing) {
    return (
      <button className={css.keyword} onClick={() => { setDraft(value); setEditing(true); }} aria-label="编辑本月关键词">
        <span>{value || '写下这个月的关键词'}</span>
        <Icon name="edit" size={16} />
      </button>
    );
  }
  const commit = () => { onSave(draft.trim()); setEditing(false); };
  return (
    <input className={`input ${css.keywordInput}`} autoFocus value={draft} aria-label="本月关键词" maxLength={30}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setEditing(false);
      }} />
  );
}

function GoalForm({ cat, setCat, onAdd, onCancel }: {
  cat: GoalCategory; setCat: (c: GoalCategory) => void;
  onAdd: (g: Pick<Goal, 'category' | 'name' | 'target' | 'unit'>) => void; onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState<Unit>('次');
  const n = Number(target);
  const ok = name.trim() !== '' && Number.isFinite(n) && n > 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ok) onAdd({ category: cat, name: name.trim(), target: n, unit });
  };
  return (
    <form className={`card yellow ${css.form}`} onSubmit={submit}>
      <div className="card-head"><span className="card-title">添加目标</span></div>
      <div className={css.formRow}>
        <label className={css.field}><span>分类</span>
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value as GoalCategory)}>
            {GOAL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className={css.field} style={{ flex: '3 1 200px' }}><span>目标名称</span>
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：每周跑步 3 次" />
        </label>
        <label className={css.field}><span>目标数</span>
          <input className="input" type="number" min={1} inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={unit === '%' ? '100' : '10'} />
        </label>
        <label className={css.field}><span>单位</span>
          <select className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </label>
      </div>
      <div className={css.formBtns}>
        <button type="button" className="btn" onClick={onCancel}>取消</button>
        <button type="submit" className={`btn ${css.yellowBtn}`} disabled={!ok}>添加</button>
      </div>
    </form>
  );
}

function TodoForm({ onAdd }: { onAdd: (text: string, tag: TodoTag) => void }) {
  const [text, setText] = useState('');
  const [tag, setTag] = useState<TodoTag>('计划');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim(), tag);
    setText('');
  };
  return (
    <form className={css.todoForm} onSubmit={submit}>
      <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="添加一件今天的小事…" aria-label="新待办内容" />
      <select className="input" value={tag} onChange={(e) => setTag(e.target.value as TodoTag)} aria-label="待办标签">
        {TODO_TAGS.map((x) => <option key={x}>{x}</option>)}
      </select>
      <button type="submit" className={css.round} aria-label="添加待办" disabled={!text.trim()}><Icon name="plus" size={16} stroke={2} /></button>
    </form>
  );
}

function HabitRow({ name, days, onToggle }: { name: string; days: { date: Ymd; done: boolean; future: boolean }[]; onToggle: (d: Ymd) => void }) {
  return (
    <>
      <span className={css.habitName}>{name}</span>
      {days.map((d) => (
        <button key={d.date} type="button" disabled={d.future} onClick={() => onToggle(d.date)} aria-pressed={d.done}
          aria-label={`${name} ${formatMonthDay(d.date)}${d.done ? ' 已完成' : ''}`}
          data-slot="check-circle"
          className={`${css.dot} ${d.done ? css.dotOn : ''} ${d.future ? css.dotFuture : ''}`} />
      ))}
    </>
  );
}

/** 习惯的新建、改名、删除 */
function HabitManager() {
  const habits = useStore((s) => s.wb.habits);
  const addHabit = useStore((s) => s.addHabit);
  const renameHabit = useStore((s) => s.renameHabit);
  const deleteHabit = useStore((s) => s.deleteHabit);
  const [name, setName] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (!v) return;
    addHabit(v);
    setName('');
  };
  return (
    <div className={css.habitManage}>
      {habits.map((h) => (
        <div key={h.id} className={css.habitEditRow}>
          <input className="input" defaultValue={h.name} aria-label={`习惯名称：${h.name}`} maxLength={20}
            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== h.name) renameHabit(h.id, v); else e.target.value = h.name; }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          <ConfirmButton ariaLabel={`删除习惯 ${h.name}`} onConfirm={() => deleteHabit(h.id)} />
        </div>
      ))}
      <form className={css.habitEditRow} onSubmit={submit}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="新习惯，如：早睡、喝 8 杯水" aria-label="新习惯名称" maxLength={20} />
        <button type="submit" className={css.round} aria-label="添加习惯" disabled={!name.trim()}><Icon name="plus" size={16} stroke={2} /></button>
      </form>
      <p className={css.hint}>改名后按回车或点别处保存。删除习惯会一起删除它的打卡记录。</p>
    </div>
  );
}

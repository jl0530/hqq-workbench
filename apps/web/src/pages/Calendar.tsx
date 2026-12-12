import { ConfirmButton } from '../components/Form';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  addDays, addMonths, diaryInMonth, formatMonthDay, formatYm, monthCalendar, parseYmd, studyDaysInMonth,
  WEEK_LABELS, weekdayLabel, weekOf, ymOf, dayItems, eduDayItems, type DayItem, type DayKind, type Ymd,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { today, useStore } from '../store/useStore';
import { KIND_COLOR } from '../lib/ui';
import { fmtYuan2, wealthDues, wealthMonth } from '../lib/wealth';
import css from './Calendar.module.css';

const KINDS: DayKind[] = ['diary', 'study', 'plan', 'kids', 'wealth'];
const SHORT: Record<DayKind, string> = { diary: '日记', study: '学习', plan: '计划', kids: '孩子', wealth: '还款' };
type View = 'month' | 'week' | 'day';
const VIEWS: { id: View; label: string }[] = [{ id: 'month', label: '月' }, { id: 'week', label: '周' }, { id: 'day', label: '日' }];

const isYmd = (s: string | null): s is Ymd => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseYmd(s).getTime());

export default function Calendar() {
  const wb = useStore((s) => s.wb);
  const fin = useStore((s) => s.fin);
  const addEvent = useStore((s) => s.addEvent);
  const togglePaid = useStore((s) => s.togglePaid);
  const [params, setParams] = useSearchParams();

  const t = today();
  const dParam = params.get('d');
  const sel: Ymd = isYmd(dParam) ? dParam : t;
  const mParam = params.get('m');
  const ym = mParam && /^\d{4}-\d{2}$/.test(mParam) ? mParam : ymOf(sel);
  const [, month] = ym.split('-').map(Number);

  const [view, setView] = useState<View>('month');
  const [hidden, setHidden] = useState<Set<DayKind>>(new Set());
  const deleteEvent = useStore(s => s.deleteEvent);
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => { setAdding(false); setEditing(undefined); setNote(''); setTitle(''); }, [sel]);
  const eventActions = (id: string) => {
    const e = wb.events.find(row => row.id === id);
    if (!e) return null;
    return <>
      <button className="btn" type="button" onClick={() => {
        setTitle(e.title); setNote(e.note ?? ''); setEditing(e.id); setAdding(true);
      }}>编辑日程</button>
      <ConfirmButton ariaLabel={'删除日程 ' + e.title} onConfirm={() => {
        deleteEvent(e.id);
        if (editing === e.id) { setAdding(false); setEditing(undefined); }
      }} />
    </>;
  };

  const edu = useStore((s) => s.edu);
  const kids = (d: Ymd) => eduDayItems(edu, d);
  const visible = (items: DayItem[]) => items.filter((x) => !hidden.has(x.kind));

  const dues = wealthDues(fin, ym, t);
  const cells = monthCalendar(wb, ym, dues, kids);
  const wm = wealthMonth(fin, ym, t);

  // 选中日（可能在其他月份）
  const selDues = ymOf(sel) === ym ? dues : wealthDues(fin, ymOf(sel), t);
  const selItems = visible(dayItems(wb, sel, selDues, kids));

  // 本月统计
  const planCount = cells.reduce((n, c) => n + c.items.filter((x) => x.kind === 'plan').length, 0);
  const stats = [
    { label: '日记', value: `${diaryInMonth(wb, ym).length} 篇`, color: 'var(--pink-ink)' },
    { label: '学习', value: `${studyDaysInMonth(wb, ym)} 天`, color: 'var(--blue-ink)' },
    { label: '计划事项', value: `${planCount} 项`, color: 'var(--yellow-ink)' },
    { label: '还款', value: `${wm.events.length} 笔`, color: 'var(--lilac-ink)' },
  ];
  const payTotal = wm.events.reduce((s, e) => s + e.amount, 0);
  const unpaid = wm.events.filter((e) => !e.paid).length;

  const pick = (d: Ymd) => setParams((p) => { const n = new URLSearchParams(p); n.set('d', d); n.delete('m'); return n; }, { preventScrollReset: true });
  const shiftMonth = (k: number) => {
    if (view === 'month') {
      setParams((p) => { const n = new URLSearchParams(p); n.set('m', addMonths(ym, k)); return n; }, { preventScrollReset: true });
    } else {
      pick(addDays(sel, (view === 'week' ? 7 : 1) * k));
    }
  };
  const goToday = () => setParams(() => new URLSearchParams(), { preventScrollReset: true });
  const toggleKind = (k: DayKind) => setHidden((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addEvent(sel, title.trim(), note.trim(), editing);
    setEditing(undefined);
    setTitle(''); setNote(''); setAdding(false);
  };

  const prevLabel = view === 'month' ? '上个月' : view === 'week' ? '上一周' : '前一天';
  const nextLabel = view === 'month' ? '下个月' : view === 'week' ? '下一周' : '后一天';
  const headLabel = view === 'month' ? formatYm(ym) : view === 'week' ? `${formatYm(ymOf(weekOf(sel)[0]!))} 第${weekNo(sel)}周` : sel.replace(/-/g, '.');

  return (
    <>
      <header className={css.head}>
        <div className={css.group}>
          <h1 className={`page-title ${css.title}`}>日历总览</h1>
          <div className={css.switcher}>
            <button type="button" aria-label={prevLabel} onClick={() => shiftMonth(-1)}><Icon name="left" size={16} stroke={2.2} /></button>
            <span className="num" aria-live="polite">{headLabel}</span>
            <button type="button" aria-label={nextLabel} onClick={() => shiftMonth(1)}><Icon name="right" size={16} stroke={2.2} /></button>
          </div>
          <button type="button" className={css.todayBtn} onClick={goToday}>今天</button>
        </div>
        <div className={css.group}>
          <div className={css.legend}>
            {KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={!hidden.has(k)} onClick={() => toggleKind(k)} title={hidden.has(k) ? '点击显示' : '点击隐藏'}
                className={hidden.has(k) ? css.legendOff : undefined}>
                <i style={{ background: KIND_COLOR[k].dot, borderRadius: k === 'wealth' ? 2 : 999 }} />{KIND_COLOR[k].label}
              </button>
            ))}
          </div>
          <div role="tablist" aria-label="视图" className={css.tabs} data-slot="pill-tabs">
            {VIEWS.map((v) => (
              <button key={v.id} type="button" role="tab" aria-selected={view === v.id} className={view === v.id ? css.tabOn : undefined} onClick={() => setView(v.id)}>{v.label}</button>
            ))}
          </div>
        </div>
      </header>

      <div className={css.layout}>
        <div className={css.main}>
          {view === 'month' && (
            <section className={css.board} data-slot="cal-board" aria-label={`${month}月月历`}>
              <div className={css.weekHead}>
                {WEEK_LABELS.map((w, i) => <span key={w} className={i >= 5 ? css.weekend : undefined}><em className={css.wkPrefix}>周</em>{w}</span>)}
              </div>
              <div className={css.grid}>
                {cells.map((c, i) => {
                  if (!c.date) return <div key={i} className={`${css.cell} ${css.blank}`} aria-hidden="true" />;
                  const items = visible(c.items);
                  const isSel = c.date === sel;
                  const isToday = c.date === t;
                  return (
                    <button key={c.date} type="button" onClick={() => pick(c.date!)} aria-pressed={isSel}
                      data-slot="cal-cell"
                      aria-label={`${formatMonthDay(c.date)}${isToday ? '（今天）' : ''}${items.length ? `，${items.length} 项：${items.map((x) => x.title).join('、')}` : ''}`}
                      className={`${css.cell} ${isSel ? css.sel : ''}`}>
                      <span className={`num ${css.dayNum} ${isToday ? css.today : c.weekday >= 5 ? css.weekend : ''}`} data-slot={isToday ? 'today' : undefined}>{c.day}</span>
                      {/* 桌面/宽屏显示事项胶囊，窄屏自动切换为彩色圆点指示 */}
                      {items.slice(0, 2).map((x, j) => (
                        <span key={j} className={css.chip} style={{ background: KIND_COLOR[x.kind].bg, color: KIND_COLOR[x.kind].fg }}>{x.title}</span>
                      ))}
                      {items.length > 2 && <span className={css.more}>+{items.length - 2} 项</span>}
                      {items.length > 0 && (
                        <span className={css.dots} aria-hidden="true">
                          {items.slice(0, 4).map((x, j) => (
                            <i key={j} style={{ background: KIND_COLOR[x.kind].dot, borderRadius: x.kind === 'wealth' ? 2 : 999 }} />
                          ))}
                          {items.length > 4 && <small className="num">+{items.length - 4}</small>}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {view === 'week' && (
            <section className={css.board} data-slot="cal-board" aria-label="周视图">
              <div className={css.weekCols}>
                {weekOf(sel).map((d, i) => {
                  const items = visible(dayItems(wb, d, ymOf(d) === ym ? dues : wealthDues(fin, ymOf(d), t), kids));
                  return (
                    <div key={d} className={`${css.weekCol} ${d === sel ? css.sel : ''}`}>
                      <button type="button" className={css.weekColHead} onClick={() => pick(d)} aria-pressed={d === sel}>
                        <span className={i >= 5 ? css.weekend : undefined}>周{WEEK_LABELS[i]}</span>
                        <span className={`num ${css.dayNum} ${d === t ? css.today : i >= 5 ? css.weekend : ''}`} data-slot={d === t ? 'today' : undefined}>{parseYmd(d).getDate()}</span>
                      </button>
                      <div className={css.weekBody}>
                        {items.map((x, j) => (
                          <span key={j} className={css.weekChip} style={{ background: KIND_COLOR[x.kind].bg, color: KIND_COLOR[x.kind].fg }}>
                            <span>{x.title}</span>{x.amount !== undefined && <b className="num">{fmtYuan2(x.amount)}</b>}
                          </span>
                        ))}
                        {items.length === 0 && <span className={css.weekEmpty}>空闲</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {view === 'day' && (
            <section className="card" aria-label="日视图">
              <div className="card-title">{dayTitle(sel, t)}</div>
              <ItemList date={sel} actions={eventActions} items={selItems} />
            </section>
          )}

          <section className={`card pink ${css.pay}`} aria-label="本月还款">
            <div className={css.payHead}>
              <span className="card-title">
                {wm.events.length === 0 ? '本月没有还款' : `本月还款 ${wm.events.length} 笔${unpaid === 0 ? '，已全部还清' : `，待还 ${unpaid} 笔`}`}
              </span>
              {wm.events.length > 0 && <span className={css.payTotal}>合计 <b className="num">{fmtYuan2(payTotal)}</b></span>}
              <Link to="/wealth" className="card-link">打开财智 ›</Link>
            </div>
            {wm.events.length > 0 && (
              <div className={css.payList}>
                {wm.events.map((e) => (
                  <div key={e.key} className={`${css.payItem} ${e.paid ? css.payItemDone : ''}`}>
                    <span className={css.payTitle} title={e.title}>
                      <b className={`num ${css.payDay}`}>{e.day}日</b>
                      <span className={e.paid ? css.paidText : undefined}>{e.title}</span>
                    </span>
                    <span className={css.payMeta}><b className="num">{fmtYuan2(e.amount)}</b> · {e.category}</span>
                    <button type="button" className={`${css.payBtn} ${e.paid ? css.payBtnOn : ''}`} aria-pressed={e.paid} onClick={() => togglePaid(e.key)}
                      aria-label={`${e.title} ${e.paid ? '已还，点击撤销' : '标记已还'}`}>
                      {e.paid ? <><Icon name="check" size={13} stroke={2.6} />已还</> : '标记已还'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className={css.side}>
          <section className={`card ${css.dayCard}`}>
            <div className="card-head">
              <span className={css.dayHead}>{dayTitle(sel, t)}</span>
              <button type="button" className={`card-link blue ${css.linkBtn}`} aria-expanded={adding} onClick={() => { setEditing(undefined); setTitle(''); setNote(''); setAdding(a => !a); }}>{adding ? '收起' : '+ 添加'}</button>
            </div>
            {adding && (
              <form className={css.form} onSubmit={submit}>
                <label className="sr-only" htmlFor="ev-title">日程标题</label>
                <input id="ev-title" className="input" placeholder={`${formatMonthDay(sel)}要做什么？`} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
                <label className="sr-only" htmlFor="ev-note">备注</label>
                <input id="ev-note" className="input" placeholder="备注（可选）" value={note} onChange={(e) => setNote(e.target.value)} />
                <button type="submit" className="btn primary block" disabled={!title.trim()}>{editing ? '保存日程' : '添加日程'}</button>
              </form>
            )}
            {view !== 'day' && <ItemList date={sel} actions={eventActions} items={selItems} />}
            {view === 'day' && selItems.length > 0 && <div className={css.hint}>共 {selItems.length} 项，已在日视图中完整展开</div>}
          </section>

          <section className={`card yellow ${css.statCard}`}>
            <div className="card-title">{month}月统计</div>
            <div className={css.stats}>
              {stats.map((s) => (
                <div key={s.label}><span>{s.label}</span><b className="num" style={{ color: s.color }}>{s.value}</b></div>
              ))}
            </div>
          </section>

        </aside>
      </div>
    </>
  );
}

function ItemList({ items, date, actions }: { items: DayItem[]; date: string; actions: (id: string) => React.ReactNode }) {
  if (items.length === 0) return <div className={css.empty}>这一天还空着，留给自己好好休息吧</div>;
  return (
    <ul className={css.items}>
      {items.map((x, i) => (
        <li key={x.eventId ?? i}>
          <span className={css.badge} style={{ background: KIND_COLOR[x.kind].bg, color: KIND_COLOR[x.kind].fg }}>{SHORT[x.kind]}</span>
          <span className={css.itemText}>
            <span>{x.kind === 'kids' ? <Link to={x.title.startsWith('作业') ? '/kids?t=homework&d=' + date : '/kids'} className={css.kidsLink}>{x.title}</Link> : x.title}</span>
            <span className={css.meta}>{x.kind === 'wealth' ? `财智 · ${x.note ?? ''}` : x.note}</span>
          </span>
          {x.eventId && actions(x.eventId)}
          {x.amount !== undefined && <b className={`num ${css.amount}`}>{fmtYuan2(x.amount)}</b>}
        </li>
      ))}
    </ul>
  );
}

function dayTitle(d: Ymd, t: Ymd) {
  return `${formatMonthDay(d)} · 周${weekdayLabel(d)}${d === t ? '（今天）' : ''}`;
}

/** 所在周（周一开始）是当月第几周 */
function weekNo(d: Ymd) {
  const monday = weekOf(d)[0]!;
  const first = `${ymOf(monday)}-01`;
  const lead = (parseYmd(first).getDay() + 6) % 7;
  return Math.floor((parseYmd(monday).getDate() - 1 + lead) / 7) + 1;
}

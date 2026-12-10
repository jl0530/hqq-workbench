import { Link, useNavigate } from 'react-router-dom';
import {
  addDays, addMonths, diaryInMonth, formatMonthDay, goalPct, goalsInMonth, habitWeek, hasDiary, longestStreak,
  MOOD_LABEL, MOOD_ORDER, monthGrid, monthProgress, studyLevel, studyMinutesOn, studyDaysInMonth, studyStreak,
  todayItems, todosOn, WEEK_LABELS, ymOf, dayItems, eduDayItems, type Ymd,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { Bar, Ring } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { HEAT, KIND_COLOR, MOOD_STYLE, TAG_TONE, greeting, longDate } from '../lib/ui';
import { hasFinanceData, scoreLight, wealthDues, wealthOverview } from '../lib/wealth';
import css from './Home.module.css';
import { KidsTodayCard } from './KidsTodayCard';

const BAR_COLORS = ['var(--blue-strong)', 'var(--lilac-strong)', 'var(--pink-strong)', 'var(--yellow-strong)'];

export function Home() {
  const wb = useStore((s) => s.wb);
  const fin = useStore((s) => s.fin);
  const edu = useStore((s) => s.edu);
  const toggleTodo = useStore((s) => s.toggleTodo);
  const toggleHabit = useStore((s) => s.toggleHabit);
  const navigate = useNavigate();

  const t = today();
  const ym = ymOf(t);
  const prev = addMonths(ym, -1);
  const [, m] = ym.split('-').map(Number);
  const [, pm] = prev.split('-').map(Number);

  // 今日进度
  const todos = todosOn(wb, t);
  const items = todayItems(wb, t);
  const wroteToday = hasDiary(wb, t);
  const doneCount = todos.filter((x) => x.done).length + items.filter((x) => x.done).length + (wroteToday ? 1 : 0);
  const allCount = todos.length + items.length + 1;
  const dayPct = Math.round((doneCount / allCount) * 100);
  const left = allCount - doneCount;

  // 学习
  const streak = studyStreak(wb, t);
  const heat = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13)).map((d) => HEAT[studyLevel(studyMinutesOn(wb, d))]);
  const weekMinutes = Array.from({ length: 7 }, (_, i) => studyMinutesOn(wb, addDays(t, -i))).reduce((a, b) => a + b, 0);

  // 计划
  const progress = monthProgress(wb, ym);
  const goals = goalsInMonth(wb, ym).filter((g) => g.current < g.target).slice(0, 4);

  // 日历
  const dues = wealthDues(fin, ym, t);
  const cells = monthGrid(ym).map((c) => {
    const first = c.date ? dayItems(wb, c.date, dues, (d) => eduDayItems(edu, d))[0] : undefined;
    return { ...c, dot: first ? KIND_COLOR[first.kind].dot : 'transparent' };
  });

  // 日记
  const monthDiary = diaryInMonth(wb, ym);
  const last = wb.diary.filter((e) => e.date < t).sort((a, b) => b.date.localeCompare(a.date))[0];

  // 上月
  const prevProgress = monthProgress(wb, prev);

  // 财智
  const { metrics } = wealthOverview(fin, t);
  const light = scoreLight(metrics.iqScore);
  const nextDue = dues.filter((d) => d.date >= t && d.note !== '已还').sort((a, b) => a.date.localeCompare(b.date))[0];

  const habits = habitWeek(wb, t);

  return (
    <>
      <header className="page-head">
        <div>
          <div className="page-sub">{longDate(t)}</div>
          <h1 className="page-title">{greeting()}</h1>
        </div>
        <div className={css.tools}>
          <label className={css.search}>
            <Icon name="search" size={16} stroke={2} />
            <input aria-label="搜索日记" placeholder="搜索日记…" onKeyDown={(e) => {
              if (e.key === 'Enter') navigate(`/diary?q=${encodeURIComponent(e.currentTarget.value)}`);
            }} />
          </label>
          <button className="btn primary" onClick={() => navigate('/diary?new=1')}>+ 写日记</button>
        </div>
      </header>

      <div className="grid-auto">
        <section className="card yellow" style={{ gap: 16 }}>
          <div className="card-title">今日进度</div>
          <div className={css.row}>
            <Ring pct={dayPct} label={`${dayPct}%`} ariaLabel={`今日完成度 ${dayPct}%`} />
            <div className={css.kv}>
              <div><span>待办</span><b className="num">{todos.filter((x) => x.done).length} / {todos.length}</b></div>
              <div><span>学习打卡</span><b className="num">{items.filter((x) => x.done).length} / {items.length}</b></div>
              <div><span>今日日记</span>{wroteToday ? <b>已写</b> : <span style={{ color: 'var(--yellow-ink)' }}>还没写</span>}</div>
            </div>
          </div>
          <div className={css.dashed}>{left === 0 ? '今天圆满完成，好好休息吧' : `再完成 ${left} 件小事，今天就圆满啦`}</div>
        </section>

        <section className="card blue" style={{ gap: 14 }}>
          <div className="card-head"><span className="card-title">学习打卡</span><Link to="/study" className="card-link blue">去打卡 ›</Link></div>
          <div className={css.big}><span className="num" style={{ color: 'var(--blue-deep)' }}>{streak}</span><span>天连续 · 最长 {longestStreak(wb)} 天</span></div>
          <div className={css.heat}>{heat.map((c, i) => <span key={i} style={{ background: c }} />)}</div>
          <div className={css.foot} style={{ color: 'var(--blue-ink)' }}><span>近 14 天</span><span>近 7 天 {(weekMinutes / 60).toFixed(1)} 小时</span></div>
        </section>

        <section className="card">
          <div className="card-head"><span className="card-title">{m}月计划</span><Link to="/plan" className="card-link yellow">{progress.pct}% · 查看 ›</Link></div>
          {goals.map((g, i) => (
            <div key={g.id} className={css.goal}>
              <div><span>{g.name}</span><b className="num">{g.unit === '%' ? `${goalPct(g)}%` : `${g.current} / ${g.target}`}</b></div>
              <Bar pct={goalPct(g)} color={BAR_COLORS[i % 4]!} />
            </div>
          ))}
          {goals.length === 0 && (
            <p className={css.empty}>{progress.total > 0 ? '本月目标都完成啦' : <>这个月还没有目标 · <Link to="/plan">去定一个 ›</Link></>}</p>
          )}
        </section>

        <section className="card" style={{ padding: '18px 16px', gap: 10 }}>
          <div className="card-head" style={{ padding: '0 4px' }}><span className="card-title">日历总览 · {m}月</span><Link to="/calendar" className="card-link blue">展开 ›</Link></div>
          <div className={css.cal}>
            {WEEK_LABELS.map((w, i) => <span key={w} className={css.wk} style={i >= 5 ? { color: 'var(--pink-ink)' } : undefined}>{w}</span>)}
            {cells.map((c, i) => (
              <Link key={i} to={c.date ? `/calendar?d=${c.date}` : '/calendar'} className={css.cell} tabIndex={c.date ? 0 : -1} aria-label={c.date ? formatMonthDay(c.date) : undefined}>
                <span className={`num ${c.date === t ? css.today : ''}`} style={!c.date ? undefined : c.weekday >= 5 && c.date !== t ? { color: 'var(--pink-ink)' } : undefined}>{c.day ?? ''}</span>
                <i style={{ background: c.dot }} />
              </Link>
            ))}
          </div>
        </section>

        <section className="card" style={{ padding: '12px 16px', gap: 4 }}>
          <div className="card-head" style={{ paddingBottom: 6 }}><span className="card-title">今日待办</span><Link to="/plan" className="card-link">全部</Link></div>
          {todos.map((x) => (
            <label key={x.id} className={css.todo}>
              <input type="checkbox" className="sr-only" checked={x.done} onChange={() => toggleTodo(x.id)} />
              <span className={`${css.box} ${x.done ? css.boxOn : ''}`} aria-hidden="true">{x.done && <Icon name="check" size={12} stroke={2.6} />}</span>
              <span className={x.done ? css.done : undefined} style={{ flex: 1 }}>{x.text}</span>
              <span className={`pill tone-${TAG_TONE[x.tag]}`}>{x.tag}</span>
            </label>
          ))}
          {todos.length === 0 && <p className={css.empty}>今天还没有待办</p>}
        </section>

        <KidsTodayCard t={t} />

        <section className="card pink" style={{ gap: 14 }}>
          <div className="card-head"><span className="card-title">日记本</span><Link to="/diary" className="card-link">本月 {monthDiary.length} 篇 ›</Link></div>
          <div style={{ fontSize: 14 }}>今天过得怎么样？</div>
          <div className={css.moods}>
            {MOOD_ORDER.map((mood) => {
              const st = MOOD_STYLE[mood];
              return <button key={mood} onClick={() => navigate(`/diary?new=1&mood=${mood}`)} style={{ background: st.bg, borderColor: st.ring, color: st.fg }}>{MOOD_LABEL[mood]}</button>;
            })}
          </div>
          {last && (
            <Link to={`/diary?id=${last.id}`} className={css.lastDiary}>
              <div>{last.date === addDays(t, -1) ? '昨天' : formatMonthDay(last.date)} · {last.title}</div>
              {last.body.split('\n')[0]}
            </Link>
          )}
          <Link to="/diary?new=1" className="btn primary block">{wroteToday ? '再写一点' : '写今天的日记'}</Link>
        </section>

        <section className="card">
          <div className="card-head"><span className="card-title">习惯追踪 · 本周</span><Link to="/plan" className="card-link yellow">{habits.length ? '编辑' : '添加'}</Link></div>
          {habits.length === 0 ? <p className={css.empty}>还没有习惯，到「月度计划」里添加</p> : (
            <div className={css.habits}>
              <span />{WEEK_LABELS.map((w) => <span key={w}>{w}</span>)}
              {habits.map((h) => (
                <HabitRow key={h.id} name={h.name} days={h.days} onToggle={(d) => toggleHabit(h.id, d)} />
              ))}
            </div>
          )}
        </section>

        <section className="card lilac">
          <div className="card-head"><span className="card-title">{pm}月总结</span><Link to={`/review?m=${prev}`} className="card-link lilac">去复盘 ›</Link></div>
          <div className={css.stats}>
            <div><span>日记</span><b className="num" style={{ color: 'var(--pink-ink)' }}>{diaryInMonth(wb, prev).length} 篇</b></div>
            <div><span>学习打卡</span><b className="num" style={{ color: 'var(--blue-ink)' }}>{studyDaysInMonth(wb, prev)} 天</b></div>
            <div><span>目标完成</span><b className="num" style={{ color: 'var(--yellow-ink)' }}>{prevProgress.done} / {prevProgress.total}</b></div>
            <div><span>计划完成度</span><b className="num" style={{ color: 'var(--lilac-ink)' }}>{prevProgress.pct}%</b></div>
          </div>
        </section>

        <Link to="/wealth" className="card">
          <div className="card-head"><span className="card-title">财智提醒</span><span className="card-link">打开财智 ›</span></div>
          {!hasFinanceData(fin) ? <div style={{ fontSize: 13, color: 'var(--sub)', lineHeight: 1.6 }}>还没有录入财务数据。<br />填好收入和资产后，这里会显示财商评分和还款提醒。</div> : <div className={css.row} style={{ gap: 14 }}>
            <Ring pct={metrics.iqScore} size={72} width={7} track="var(--yellow)" label={String(metrics.iqScore)} fontSize={21} ariaLabel={`财商评分 ${metrics.iqScore} 分`} />
            <div style={{ fontSize: 13, color: 'var(--sub)', lineHeight: 1.6 }}>财商评分 · {light.label}<br />应急金约可撑 {metrics.emergencyMonths.toFixed(1)} 个月</div>
          </div>}
          {nextDue && (
            <div className={css.due}>{formatMonthDay(nextDue.date)} {nextDue.title} · {dueText(nextDue.date, t)}</div>
          )}
        </Link>
      </div>
    </>
  );
}

function dueText(date: Ymd, t: Ymd) {
  const n = Math.round((new Date(date).getTime() - new Date(t).getTime()) / 86_400_000);
  return n === 0 ? '今天到期' : `还有 ${n} 天`;
}

function HabitRow({ name, days, onToggle }: { name: string; days: { date: Ymd; done: boolean; future: boolean }[]; onToggle: (d: Ymd) => void }) {
  return (
    <>
      <span className={css.habitName}>{name}</span>
      {days.map((d) => (
        <button key={d.date} disabled={d.future} onClick={() => onToggle(d.date)} aria-pressed={d.done}
          aria-label={`${name} ${formatMonthDay(d.date)}${d.done ? ' 已完成' : ''}`}
          className={`${css.dot} ${d.done ? css.dotOn : ''} ${d.future ? css.dotFuture : ''}`} />
      ))}
    </>
  );
}

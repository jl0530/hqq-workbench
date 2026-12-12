import { Link, useNavigate } from 'react-router-dom';
import {
  addDays, addMonths, dayItems, dayProgress, diaryInMonth, eduDayItems, formatMonthDay, goalPct, goalsInMonth, habitWeek,
  hasDiary, longestStreak, MOOD_LABEL, MOOD_ORDER, monthGrid, monthProgress, starBalance, starsOn, studyLevel,
  studyMinutesOn, studyStreak, todayItems, todosOn, WEEK_LABELS, ymOf, type Ymd,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { HEAT, KIND_COLOR, MOOD_STYLE, TAG_TONE, greeting, longDate } from '../lib/ui';
import { canScoreFinance, hasFinanceData, scoreLight, wealthDues, wealthOverview, wealthUpcoming } from '../lib/wealth';
import css from './Home.module.css';
import { KidsScoresCard, KidsTodayCard } from './KidsTodayCard';

const BAR_COLORS = ['var(--blue-strong)', 'var(--lilac-strong)', 'var(--pink-strong)', 'var(--yellow-strong)'];

/** 工作台：一屏看全今天和本月的关键信息 */
export function Home() {
  const wb = useStore((s) => s.wb);
  const fin = useStore((s) => s.fin);
  const edu = useStore((s) => s.edu);
  const toggleTodo = useStore((s) => s.toggleTodo);
  const toggleHabit = useStore((s) => s.toggleHabit);
  const toggleCheckin = useStore((s) => s.toggleCheckin);
  const navigate = useNavigate();

  const t = today();
  const ym = ymOf(t);
  const prev = addMonths(ym, -1);
  const [, m] = ym.split('-').map(Number);
  const [, pm] = prev.split('-').map(Number);

  // 今日
  const todos = todosOn(wb, t);
  const items = todayItems(wb, t);
  const wroteToday = hasDiary(wb, t);
  const doneCount = todos.filter((x) => x.done).length + items.filter((x) => x.done).length + (wroteToday ? 1 : 0);
  const allCount = todos.length + items.length + 1;
  const dayPct = Math.round((doneCount / allCount) * 100);

  // 学习
  const streak = studyStreak(wb, t);
  const heat = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13)).map((d) => HEAT[studyLevel(studyMinutesOn(wb, d))]);
  const weekMinutes = Array.from({ length: 7 }, (_, i) => studyMinutesOn(wb, addDays(t, -i))).reduce((a, b) => a + b, 0);

  // 计划 / 总结
  const progress = monthProgress(wb, ym);
  const goals = goalsInMonth(wb, ym).filter((g) => g.current < g.target).slice(0, 4);
  const prevProgress = monthProgress(wb, prev);
  const habits = habitWeek(wb, t);

  // 日历
  const dues = wealthDues(fin, ym, t);
  const cells = monthGrid(ym).map((c) => {
    const first = c.date ? dayItems(wb, c.date, dues, (d) => eduDayItems(edu, d))[0] : undefined;
    return { ...c, dot: first ? KIND_COLOR[first.kind].dot : 'transparent' };
  });

  // 日记
  const monthDiary = diaryInMonth(wb, ym);
  const last = wb.diary.filter((e) => e.date < t).sort((a, b) => b.date.localeCompare(a.date))[0];

  // 孩子
  const kp = dayProgress(edu, t);

  // 财智
  const hasFin = hasFinanceData(fin);
  const canScore = canScoreFinance(fin);
  const { metrics } = wealthOverview(fin, t);
  const light = scoreLight(metrics.iqScore);
  const nextDue = wealthUpcoming(fin, t, 35)[0];

  return (
    <>
      <header className={css.head}>
        <div className={css.hello} data-slot="hello">
          <h1>{greeting()}</h1>
          <span>{longDate(t)}</span>
        </div>
        <div className={css.tools}>
          <label className={css.search} data-slot="search">
            <Icon name="search" size={15} stroke={2} />
            <input aria-label="搜索日记" placeholder="搜索日记…" onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                navigate(`/diary?q=${encodeURIComponent(e.currentTarget.value)}`);
              }
            }} />
          </label>
          <button type="button" className="btn primary" onClick={() => navigate('/diary?new=1')}>+ 写日记</button>
        </div>
      </header>

      {/* ---------- 主区域 ---------- */}
      <div className={css.grid} data-slot="card-grid" data-fill>
        <section className="card">
          <div className="card-head"><span className="card-title">今日待办</span><Link to="/plan" className="card-link">全部 ›</Link></div>
          <div className={css.list}>
            {todos.map((x) => (
              <label key={x.id} className={css.todo}>
                <input type="checkbox" className="sr-only" checked={x.done} onChange={() => toggleTodo(x.id)} />
                <span className={`${css.box} ${x.done ? css.boxOn : ''}`} data-slot="check-circle" aria-hidden="true">{x.done && <Icon name="check" size={11} stroke={2.6} />}</span>
                <span className={x.done ? `${css.grow} ${css.done}` : css.grow}>{x.text}</span>
                <span className={`pill tone-${TAG_TONE[x.tag]}`}>{x.tag}</span>
              </label>
            ))}
            {todos.length === 0 && <p className={css.empty}>今天还没有待办</p>}
          </div>
        </section>

        <section className="card blue">
          <div className="card-head"><span className="card-title">今日学习</span><Link to="/study" className="card-link blue">学习打卡 ›</Link></div>
          <div className={css.list}>
            {items.map((it) => (
              <div key={it.id} className={css.todo}>
                <span className={it.done ? `${css.grow} ${css.done}` : css.grow}>{it.title}<small className={css.sub}> · {it.minutes} 分钟</small></span>
                <button type="button" className={it.done ? css.chkOn : css.chk} aria-pressed={it.done}
                  aria-label={it.done ? `${it.title} 已打卡，点击取消` : `${it.title} 打卡`} onClick={() => toggleCheckin(it.id, t)}>
                  {it.done ? <><Icon name="check" size={11} stroke={2.6} />已打卡</> : '打卡'}
                </button>
              </div>
            ))}
            {items.length === 0 && <p className={css.empty}>还没有每日打卡项 · <Link to="/study">去添加 ›</Link></p>}
          </div>
        </section>

        <KidsTodayCard t={t} />

        <section className="card">
          <div className="card-head"><span className="card-title">日历 · {m}月</span><Link to="/calendar" className="card-link blue">展开 ›</Link></div>
          <div className={css.cal}>
            {WEEK_LABELS.map((w, i) => <span key={w} className={css.wk} style={i >= 5 ? { color: 'var(--pink-ink)' } : undefined}>{w}</span>)}
            {cells.map((c, i) => (
              <Link key={i} to={c.date ? `/calendar?d=${c.date}` : '/calendar'} className={css.cell} data-slot="cal-cell" tabIndex={c.date ? 0 : -1} aria-label={c.date ? formatMonthDay(c.date) : undefined}>
                <span className={`num ${c.date === t ? css.today : ''}`} data-slot={c.date === t ? 'today' : undefined} style={!c.date ? undefined : c.weekday >= 5 && c.date !== t ? { color: 'var(--pink-ink)' } : undefined}>{c.day ?? ''}</span>
                <i style={{ background: c.dot }} />
              </Link>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><span className="card-title">{m}月计划 · 进行中</span><Link to="/plan" className="card-link yellow">查看 ›</Link></div>
          <div className={`${css.list} ${css.planList}`}>
            {goals.map((g, i) => (
              <div key={g.id} className={css.goal}>
                <div><span>{g.name}</span><b className="num">{g.unit === '%' ? `${goalPct(g)}%` : `${g.current}/${g.target}`}</b></div>
                <Bar pct={goalPct(g)} color={BAR_COLORS[i % 4]!} />
              </div>
            ))}
            {goals.length === 0 && (
              <p className={css.empty}>{progress.total > 0 ? '旗开得胜！本月的 flag 全部达成' : <>这个月还没立 flag · <Link to="/plan">去立一个 ›</Link></>}</p>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><span className="card-title">习惯 · 本周</span><Link to="/plan" className="card-link yellow">{habits.length ? '编辑' : '添加'}</Link></div>
          {habits.length === 0 ? <p className={css.empty}>还没有习惯，到「月度计划」里添加</p> : (
            <div className={css.habits}>
              <span />{WEEK_LABELS.map((w) => <span key={w}>{w}</span>)}
              {habits.map((h) => (
                <HabitRow key={h.id} name={h.name} days={h.days} onToggle={(d) => toggleHabit(h.id, d)} />
              ))}
            </div>
          )}
        </section>

        <KidsScoresCard />

        <section className="card pink">
          <div className="card-head"><span className="card-title">今天过得怎么样？</span><Link to="/diary" className="card-link">日记本 ›</Link></div>
          <div className={css.moods}>
            {MOOD_ORDER.map((mood) => {
              const st = MOOD_STYLE[mood];
              return <button key={mood} onClick={() => navigate(`/diary?new=1&mood=${mood}`)} style={{ background: st.bg, borderColor: st.ring, color: st.fg }}>{MOOD_LABEL[mood]}</button>;
            })}
          </div>
          {last && (
            <Link to={`/diary?id=${last.id}`} className={css.lastDiary}>
              <div>{last.date === addDays(t, -1) ? '昨天' : formatMonthDay(last.date)} · {last.title}</div>
              <p>{last.body.split('\n')[0]}</p>
            </Link>
          )}
        </section>
      </div>

      {/* ---------- 信息栏（页面下方）：每格一个关键数字 ---------- */}
      <nav className={css.kpis} data-slot="kpis" data-nofill aria-label="今日概览">
        <Link to="/plan" className={`${css.kpi} ${css.kYellow}`} data-slot="kpi" data-win={dayPct === 100 ? '' : undefined}>
          <span>今日进度</span>
          <b className="num">{dayPct}%</b>
          <Bar pct={dayPct} color="var(--yellow-strong)" />
          <small>待办 {todos.filter((x) => x.done).length}/{todos.length} · 日记{wroteToday ? '已写' : '未写'}</small>
        </Link>
        <Link to="/study" className={`${css.kpi} ${css.kBlue}`} data-slot="kpi">
          <span>学习连续</span>
          <b className="num">{streak}<em> 天</em></b>
          <div className={css.heat} aria-hidden="true">{heat.map((c, i) => <i key={i} style={{ background: c }} />)}</div>
          <small>最长 {longestStreak(wb)} 天 · 近 7 天 {(weekMinutes / 60).toFixed(1)}h</small>
        </Link>
        <Link to="/plan" className={css.kpi} data-slot="kpi">
          <span>{m}月计划</span>
          <b className={`num ${css.planPct}`}>{progress.pct}%</b>
          <Bar pct={progress.pct} color="var(--yellow-strong)" />
          <small>{progress.done} / {progress.total} 个目标完成</small>
        </Link>
        <Link to="/diary" className={`${css.kpi} ${css.kPink}`} data-slot="kpi">
          <span>{m}月日记</span>
          <b className="num">{monthDiary.length}<em> 篇</em></b>
          <small>{wroteToday ? '今天已经写了' : '今天还没写'}</small>
        </Link>
        <Link to="/kids" className={`${css.kpi} ${css.kGreen}`} data-slot="kpi">
          <span>{edu.child.nickname}今日打卡</span>
          <b className="num">{kp.done}<em> / {kp.total}</em></b>
          <Bar pct={kp.pct} color="var(--green-strong)" />
          <small>今天 +{starsOn(edu, t)} ★ · 共 {starBalance(edu)} ★</small>
        </Link>
        <Link to={`/review?m=${prev}`} className={`${css.kpi} ${css.kLilac}`} data-slot="kpi">
          <span>{pm}月总结</span>
          <b className="num">{prevProgress.pct}%</b>
          <small>日记 {diaryInMonth(wb, prev).length} 篇 · 目标 {prevProgress.done}/{prevProgress.total}</small>
        </Link>
        <Link to="/wealth" className={css.kpi} data-slot="kpi">
          <span>财商评分</span>
          {canScore
            ? <b className="num" style={{ color: light.textColor }}>{metrics.iqScore}<em> · {light.label}</em></b>
            : <b className={css.kEmpty}>{hasFin ? '待完善' : '未录入'}</b>}
          <small>{canScore ? `应急金可撑 ${metrics.emergencyMonths.toFixed(1)} 个月` : hasFin ? '补充收入、资产或贷款' : '去财智录入数据'}</small>
        </Link>
        <Link to={nextDue ? `/calendar?d=${nextDue.date}` : '/calendar'} className={`${css.kpi} ${nextDue && nextDue.daysLeft <= 7 ? css.kPink : ''}`} data-slot="kpi">
          <span>下一笔还款</span>
          {nextDue
            ? <b className="num">{nextDue.daysLeft === 0 ? '今天' : <>{nextDue.daysLeft}<em> 天后</em></>}</b>
            : <b className={css.kEmpty}>近期无</b>}
          <small title={nextDue?.title}>{nextDue ? `${formatMonthDay(nextDue.date)} ${nextDue.title}` : '近一个月账单都处理好了'}</small>
        </Link>
      </nav>
    </>
  );
}

function HabitRow({ name, days, onToggle }: { name: string; days: { date: Ymd; done: boolean; future: boolean }[]; onToggle: (d: Ymd) => void }) {
  return (
    <>
      <span className={css.habitName} title={name}>{name}</span>
      {days.map((d) => (
        <button key={d.date} type="button" disabled={d.future} onClick={() => onToggle(d.date)} aria-pressed={d.done}
          aria-label={`${name} ${formatMonthDay(d.date)}${d.done ? ' 已完成' : ''}`}
          data-slot="check-circle"
          className={`${css.dot} ${d.done ? css.dotOn : ''} ${d.future ? css.dotFuture : ''}`} />
      ))}
    </>
  );
}

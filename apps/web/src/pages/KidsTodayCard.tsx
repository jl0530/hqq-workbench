import { Link } from 'react-router-dom';
import { dayProgress, formatMonthDay, homeworkOn, scoreSummary, starBalance, starsOn, SUBJECTS, type KidTask } from '@hqq/core';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import { uid, useStore } from '../store/useStore';
import { SUBJECT_TONE } from './EducationGuide';
import css from './Home.module.css';

/** 首页：孩子今日打卡和作业 */
export function KidsTodayCard({ t }: { t: string }) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const p = dayProgress(edu, t);
  const hw = homeworkOn(edu, t);
  const doneIds = new Set(edu.taskLogs.filter((l) => l.date === t).map((l) => l.taskId));
  const todo = edu.tasks.filter((x) => !doneIds.has(x.id)).slice(0, 3);

  const check = (task: KidTask) => updateEdu((e) => (e.taskLogs.some((l) => l.date === t && l.taskId === task.id)
    ? {}
    : { taskLogs: [...e.taskLogs, { id: uid('kl'), date: t, taskId: task.id, stars: task.stars }] }));
  const flip = (id: string, k: 'done' | 'checked') => updateEdu((e) => ({ homework: e.homework.map((h) => (h.id === id ? { ...h, [k]: !h[k] } : h)) }));

  return (
    <section className="card">
      <div className="card-head">
        <span className="card-title">{edu.child.nickname}的今天</span>
        <Link to="/kids" className="card-link" style={{ color: 'var(--green-ink)' }}>子女教育 ›</Link>
      </div>
      <div className={css.kidsTop}>
        <span>打卡 <b className="num">{p.done} / {p.total}</b></span>
        <span className={css.kidsStar}><Icon name="star" size={14} stroke={2.2} />今天 +{starsOn(edu, t)} · 共 {starBalance(edu)}</span>
      </div>
      <Bar pct={p.pct} color="var(--green-strong)" />

      {todo.length > 0 && (
        <div className={css.kidsTodo}>
          {todo.map((task) => (
            <button key={task.id} type="button" className={css.kidsChip} onClick={() => check(task)} aria-label={`${task.name} 打卡`}>
              <Icon name="plus" size={12} stroke={2.4} />{task.name}
            </button>
          ))}
          {p.total - p.done > todo.length && <Link to="/kids" className={css.kidsMore}>还有 {p.total - p.done - todo.length} 项 ›</Link>}
        </div>
      )}
      {p.total > 0 && p.done === p.total && <p className={css.empty}>今天的打卡全部完成啦</p>}

      <div className={css.kidsHwHead}>作业 {hw.filter((h) => h.done).length}/{hw.length} 完成 · {hw.filter((h) => h.checked).length} 已检查</div>
      {hw.slice(0, 4).map((h) => (
        <div key={h.id} className={css.kidsHw}>
          <span className={`pill ${SUBJECT_TONE[h.subject]}`}>{h.subject}</span>
          <span className={h.done ? css.done : undefined} style={{ flex: 1 }} title={h.content}>{h.content}</span>
          {!h.done
            ? <button type="button" className={css.kidsBtn} onClick={() => flip(h.id, 'done')} aria-label={`${h.content} 完成`}>完成</button>
            : <button type="button" className={h.checked ? css.kidsBtnOn : css.kidsBtn} aria-pressed={h.checked} onClick={() => flip(h.id, 'checked')}
                aria-label={h.checked ? `${h.content} 已检查，点击取消` : `${h.content} 检查`}>{h.checked ? '已检查' : '检查'}</button>}
        </div>
      ))}
      {hw.length === 0 && <p className={css.empty}>今天还没登记作业 · <Link to="/kids" style={{ textDecoration: 'underline' }}>去登记</Link></p>}
    </section>
  );
}

/** 首页：孩子各科成绩趋势（最近 5 次得分率的折线） */
export function KidsScoresCard() {
  const edu = useStore((s) => s.edu);
  const subjects = SUBJECTS.filter((s) => s !== '其他').map((s) => ({ s, ...scoreSummary(edu, s) }));
  const latest = [...edu.scores].sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <section className="card">
      <div className="card-head">
        <span className="card-title">{edu.child.nickname}的成绩趋势</span>
        <Link to="/kids?t=scores" className="card-link" style={{ color: 'var(--green-ink)' }}>全部成绩 ›</Link>
      </div>
      {edu.scores.length === 0 ? <p className={css.empty}>还没有成绩记录 · <Link to="/kids?t=scores">去记录 ›</Link></p> : (
        <div>
          {subjects.map(({ s, pcts, avg, trend, list }) => (
            <div key={s} className={css.scoreRow}>
              <span className={`pill ${SUBJECT_TONE[s]}`}>{s}</span>
              {pcts.length ? <Spark values={pcts} /> : <span className={css.empty}>暂无</span>}
              <div className={css.scoreVal}>
                <b className="num">{list.length ? list[list.length - 1]!.score : '—'}</b>
                <small className={trend > 0 ? css.up : trend < 0 ? css.down : css.flat}>
                  {pcts.length >= 2 ? `${trend > 0 ? '↑' : trend < 0 ? '↓' : '→'} ${Math.abs(trend)}` : avg != null ? `均 ${avg}` : ''}
                </small>
              </div>
            </div>
          ))}
        </div>
      )}
      {latest && <div className={css.scoreLast}>最近：{formatMonthDay(latest.date)} {latest.subject}{latest.name} {latest.score}/{latest.full}</div>}
    </section>
  );
}

/** 得分率折线：纵轴按本科目分数范围自动缩放（至少 16 分的跨度） */
function Spark({ values }: { values: number[] }) {
  const W = 100, H = 30;
  const mid = (Math.max(...values) + Math.min(...values)) / 2;
  const span = Math.max(16, Math.max(...values) - Math.min(...values) + 6);
  const lo = mid - span / 2, hi = mid + span / 2;
  const y = (v: number) => H - 3 - ((v - lo) / (hi - lo)) * (H - 6);
  const x = (i: number) => (values.length === 1 ? W / 2 : 3 + (i / (values.length - 1)) * (W - 6));
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ex = x(values.length - 1), ey = y(values[values.length - 1]!);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`最近 ${values.length} 次得分率：${values.join('、')}`}>
      <polyline points={pts} fill="none" stroke="var(--blue-strong)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {/* 零长度线段 + 圆头 = 不随拉伸变形的圆点 */}
      <line x1={ex} y1={ey} x2={ex} y2={ey} stroke="var(--blue-ink)" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

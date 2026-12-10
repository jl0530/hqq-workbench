import { Link } from 'react-router-dom';
import { dayProgress, homeworkOn, starBalance, starsOn, type KidTask } from '@hqq/core';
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
  const todo = edu.tasks.filter((x) => !doneIds.has(x.id)).slice(0, 4);

  const check = (task: KidTask) => updateEdu((e) => (e.taskLogs.some((l) => l.date === t && l.taskId === task.id)
    ? {}
    : { taskLogs: [...e.taskLogs, { id: uid('kl'), date: t, taskId: task.id, stars: task.stars }] }));
  const flip = (id: string, k: 'done' | 'checked') => updateEdu((e) => ({ homework: e.homework.map((h) => (h.id === id ? { ...h, [k]: !h[k] } : h)) }));

  return (
    <section className="card" style={{ gap: 8 }}>
      <div className="card-head">
        <span className="card-title">{edu.child.nickname}的今天</span>
        <Link to="/kids" className="card-link" style={{ color: '#3D7259' }}>子女教育 ›</Link>
      </div>
      <div className={css.kidsTop}>
        <span>打卡 <b className="num">{p.done} / {p.total}</b></span>
        <span className={css.kidsStar}><Icon name="star" size={14} stroke={2.2} />今天 +{starsOn(edu, t)} · 共 {starBalance(edu)}</span>
      </div>
      <Bar pct={p.pct} color="#8FC4AC" />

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

      <div className={css.kidsHwHead}>今日作业 · {hw.filter((h) => h.done).length}/{hw.length} 完成 · {hw.filter((h) => h.checked).length} 已检查</div>
      {hw.map((h) => (
        <div key={h.id} className={css.kidsHw}>
          <span className={`pill ${SUBJECT_TONE[h.subject]}`}>{h.subject}</span>
          <span className={h.done ? css.done : undefined} style={{ flex: 1 }}>{h.content}</span>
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

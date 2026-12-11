import { useState } from 'react';
import { Link } from 'react-router-dom';
import { eduMonthSummary, formatMonthDay, type Ym } from '@hqq/core';
import { Bar } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { SUBJECT_TONE } from './EducationGuide';
import css from './Review.module.css';

const GREEN = '#3D7259';
const KIND_TONE = { 成长: 'tone-pink', 老师沟通: 'tone-blue', 需关注: 'tone-yellow' } as const;

export function useKidsMonth(ym: Ym) {
  const edu = useStore((s) => s.edu);
  return { edu, sum: eduMonthSummary(edu, ym, today()) };
}

/** 月度总结里的「子女教育」部分 */
export function KidsReviewCard({ ym }: { ym: Ym }) {
  const { edu, sum } = useKidsMonth(ym);
  const m = Number(ym.split('-')[1]);
  const name = edu.child.nickname;
  // 默认只看六个汇总数字，明细按需展开，月度总结整页能一屏看完
  const [open, setOpen] = useState(false);

  if (sum.empty) {
    return (
      <section className="card" style={{ gap: 6 }}>
        <div className="card-head"><span className="card-title">{name}的{m}月</span><Link to="/kids" className="card-link" style={{ color: GREEN }}>子女教育 ›</Link></div>
        <p className={css.empty}>{m}月还没有{name}的打卡、作业或阅读记录。</p>
      </section>
    );
  }

  const { checkin, homework, reading, scores, mistakes, screen, notes } = sum;
  const best = checkin.perTask.slice(0, 3).filter((x) => x.days > 0);
  const weak = checkin.perTask.length > 3 ? checkin.perTask.slice(-2).reverse() : [];
  const highlights = notes.slice(0, 3);

  return (
    <section className="card" style={{ gap: 12 }}>
      <div className="card-head">
        <span className="card-title">{name}的{m}月 · 子女教育</span>
        <span className={css.kidHeadLinks}>
          <button type="button" className={css.kidToggle} aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? '收起明细' : '展开明细'}</button>
          <Link to="/kids" className="card-link" style={{ color: GREEN }}>查看详情 ›</Link>
        </span>
      </div>

      <div className={css.kidStats}>
        <div><span>打卡达标</span><b className="num">{checkin.goodDays}<small> / {sum.days} 天</small></b><em>平均完成 {checkin.avgPct}%</em></div>
        <div><span>星星</span><b className="num">+{checkin.starsIn}</b><em>兑换用掉 {checkin.starsOut}</em></div>
        <div><span>作业</span><b className="num">{homework.done}<small> / {homework.total}</small></b><em>家长检查 {homework.checked} 项</em></div>
        <div><span>课外阅读</span><b className="num">{reading.days}<small> 天</small></b><em>共 {reading.minutes} 分钟</em></div>
        <div><span>错题</span><b className="num">{mistakes.total}<small> 道</small></b><em>已掌握 {mistakes.mastered} 道</em></div>
        <div><span>屏幕时间</span><b className="num">{screen.avg}<small> 分/天</small></b><em>{screen.recorded ? `超出上限 ${screen.overDays} 天` : '没有记录'}</em></div>
      </div>

      {open && <div className={css.kidCols}>
        <div>
          <div className={css.subhead}>坚持得最好的</div>
          {best.map((x) => (
            <div key={x.id} className={css.kidTask}><span>{x.name}</span><b className="num">{x.days} 天</b><Bar pct={x.pct} color="#8FC4AC" /></div>
          ))}
          {best.length === 0 && <p className={css.empty}>这个月还没有打卡</p>}
          {weak.length > 0 && <>
            <div className={css.subhead} style={{ marginTop: 10 }}>下个月可以加把劲</div>
            {weak.map((x) => (
              <div key={x.id} className={css.kidTask}><span>{x.name}</span><b className="num">{x.days} 天</b><Bar pct={x.pct} color="var(--yellow-strong)" /></div>
            ))}
          </>}
        </div>

        <div>
          <div className={css.subhead}>测验成绩</div>
          {scores.map((x) => (
            <div key={x.id} className={css.kidScore}>
              <span className={`pill ${SUBJECT_TONE[x.subject]}`}>{x.subject}</span>
              <span style={{ flex: 1 }}>{x.name}<small> · {formatMonthDay(x.date)}</small></span>
              <b className="num">{x.score}<small> / {x.full}</small></b>
            </div>
          ))}
          {scores.length === 0 && <p className={css.empty}>这个月没有记录成绩</p>}

          {highlights.length > 0 && <>
            <div className={css.subhead} style={{ marginTop: 10 }}>成长记录</div>
            {highlights.map((n) => (
              <p key={n.id} className={css.kidNote}><span className={`pill ${KIND_TONE[n.kind]}`}>{n.kind}</span>{n.text}</p>
            ))}
          </>}
        </div>
      </div>}
    </section>
  );
}

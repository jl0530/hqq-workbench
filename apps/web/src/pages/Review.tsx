import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router-dom';
import {
  addMonths, daysInMonth, diaryInMonth, formatYm, goalDone, goalsInMonth, MOOD_LABEL, MOOD_ORDER, moodCounts,
  monthProgress, studyDaysInMonth, studyHoursInMonth, topMood, ymOf,
  type GoalCategory, type MonthReview, type Tone, type Ym,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { today, useStore } from '../store/useStore';
import { MOOD_STYLE } from '../lib/ui';
import { financeDemoKind, fmtYuan, wealthMonth } from '../lib/wealth';
import css from './Review.module.css';
import { KidsReviewCard, useKidsMonth } from './KidsReviewCard';
import { LeaveConfirm } from '../components/LeaveConfirm';

const CAT_TONE: Record<GoalCategory, Tone> = { 健康: 'blue', 学习: 'lilac', 财务: 'pink', 生活: 'yellow' };
const EMPTY_DAY = '#FBF8F7';

type Field = 'good' | 'improve' | 'next';
const QUESTIONS: { key: Field; n: string; title: string; tone: Tone; placeholder: string }[] = [
  { key: 'good', n: '1', title: '这个月做得好的', tone: 'yellow', placeholder: '每行写一件，比如：坚持了 20 天学习打卡' },
  { key: 'improve', n: '2', title: '可以做得更好的', tone: 'blue', placeholder: '每行写一件，比如：有几天睡得太晚' },
  { key: 'next', n: '3', title: '下个月最想做的', tone: 'pink', placeholder: '每行写一件，会用来生成下月计划' },
];

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const monthNum = (ym: Ym) => Number(ym.split('-')[1]);

export default function Review() {
  const wb = useStore((s) => s.wb);
  const fin = useStore((s) => s.fin);
  const [params, setParams] = useSearchParams();
  const [copied, setCopied] = useState('');

  const t = today();
  const current = ymOf(t);
  const raw = params.get('m');
  const ym: Ym = raw && /^\d{4}-\d{2}$/.test(raw) && raw <= current ? raw : addMonths(current, -1);
  const prev = addMonths(ym, -1);
  const next = addMonths(ym, 1);
  const m = monthNum(ym);
  const goMonth = (target: Ym) => setParams(target === addMonths(current, -1) ? {} : { m: target }, { preventScrollReset: true });

  // 日记 & 心情
  const diary = diaryInMonth(wb, ym);
  const diaryDelta = diary.length - diaryInMonth(wb, prev).length;
  const counts = moodCounts(wb, ym);
  const moodTotal = MOOD_ORDER.reduce((s, k) => s + counts[k], 0);
  const top = topMood(wb, ym);
  const moods = MOOD_ORDER.map((k) => ({ key: k, count: counts[k], pct: moodTotal ? Math.round((counts[k] / moodTotal) * 100) : 0 }));
  const moodByDate = new Map(diary.map((e) => [e.date, e.mood]));
  const days = Array.from({ length: daysInMonth(ym) }, (_, i) => {
    const date = `${ym}-${String(i + 1).padStart(2, '0')}`;
    const mood = moodByDate.get(date);
    return { n: i + 1, date, mood, c: mood ? MOOD_STYLE[mood].ring : EMPTY_DAY };
  });

  // 学习
  const studyDays = studyDaysInMonth(wb, ym);
  const studyHours = studyHoursInMonth(wb, ym);

  // 目标
  const progress = monthProgress(wb, ym);
  const goals = [...goalsInMonth(wb, ym)].sort((a, b) => Number(goalDone(b)) - Number(goalDone(a)));

  // 财智
  const demoKind = financeDemoKind(fin);
  const budget = Number(fin.profile.monthlyExpenseBudget) || 0;
  const spent = fin.expenses.filter((e) => ymOf(e.date) === ym).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const fixed = wealthMonth(fin, ym, t);
  const money = spent > 0 && budget > 0
    ? { label: '日常花销 · 财智', big: `${Math.round((spent / budget) * 100)}%`, sub: ` 预算已用 · ${fmtYuan(spent)}` }
    : { label: '固定支出 · 财智', big: fmtYuan(fixed.grandTotal), sub: ' 还款与保单' };

  const review = wb.reviews.find((r) => r.month === ym);
  const kids = useKidsMonth(ym);

  const headline = diary.length + studyDays + progress.total === 0
    ? `${m}月还没有留下记录`
    : progress.pct >= 70 || studyDays >= 20 ? `${m}月，你把日子过得很认真` : `${m}月，一步一步慢慢来`;

  async function share() {
    const text = [
      `${formatYm(ym)} 月度总结`,
      `日记 ${diary.length} 篇 · 学习打卡 ${studyDays} 天（${studyHours} 小时）· 目标完成 ${progress.done}/${progress.total}`,
      kids.sum.empty ? '' : `${kids.edu.child.nickname}：打卡达标 ${kids.sum.checkin.goodDays} 天 · 作业完成 ${kids.sum.homework.done}/${kids.sum.homework.total} · 阅读 ${kids.sum.reading.days} 天（${kids.sum.reading.minutes} 分钟）· 得星星 ${kids.sum.checkin.starsIn} 颗`,
      top ? `最常见的心情：${MOOD_LABEL[top]}` : '',
      review ? `\n做得好的：\n${review.good}\n\n可以更好的：\n${review.improve}\n\n下个月最想做的：\n${review.next}` : '',
      review?.keywords.length ? `\n关键词：${review.keywords.join('、')}` : '',
    ].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied('总结已复制，可以粘贴分享');
    } catch {
      setCopied('复制失败，请稍后再试');
    }
    window.setTimeout(() => setCopied(''), 2400);
  }

  return (
    <>
      <header className={css.head}>
        <div className={css.title}>
          <h1 className="page-title" style={{ marginTop: 0 }}>月度总结</h1>
          <div className={css.switcher}>
            <button className={css.arrow} aria-label="上一个月" onClick={() => goMonth(prev)}><Icon name="left" size={16} stroke={2} /></button>
            <span className={`num ${css.month}`}>{formatYm(ym)}</span>
            <button className={css.arrow} aria-label="下一个月" disabled={next > current} onClick={() => goMonth(next)}><Icon name="right" size={16} stroke={2} /></button>
          </div>
        </div>
        <div className={css.tools}>
          <span className={css.toast} aria-live="polite">{copied}</span>
          <button className="btn" onClick={() => window.print()}>打印 / 导出</button>
          <button className={`btn ${css.share}`} onClick={share}>分享总结</button>
        </div>
      </header>

      <section className="card lilac" style={{ padding: '14px 18px', gap: 14 }}>
        <h2 className={css.hero}>{headline}</h2>
        <div className={css.tiles}>
          <Link to="/diary" className={css.tile} data-slot="tile">
            <div>写了日记</div>
            <p><b className="num" style={{ color: 'var(--pink-ink)' }}>{diary.length}</b><span> 篇 · {diaryDelta === 0 ? '与上月持平' : `比上月 ${diaryDelta > 0 ? '+' : ''}${diaryDelta}`}</span></p>
          </Link>
          <Link to="/study" className={css.tile} data-slot="tile">
            <div>学习打卡</div>
            <p><b className="num" style={{ color: 'var(--blue-ink)' }}>{studyDays}</b><span> 天 · 共 {studyHours} 小时</span></p>
          </Link>
          <Link to="/plan" className={css.tile} data-slot="tile">
            <div>目标完成</div>
            <p><b className="num" style={{ color: 'var(--yellow-ink)' }}>{progress.done}</b><span> / {progress.total} 个 · 完成度 {progress.pct}%</span></p>
          </Link>
          <Link to="/kids" className={css.tile} data-slot="tile">
            <div>{kids.edu.child.nickname} · 打卡达标</div>
            <p><b className="num" style={{ color: 'var(--green-ink)' }}>{kids.sum.checkin.goodDays}</b><span> 天 · 得 {kids.sum.checkin.starsIn} 颗星星</span></p>
          </Link>
          <Link to="/wealth" className={css.tile} data-slot="tile">
            <div>{money.label}</div>
            <p><b className="num" style={{ color: 'var(--lilac-ink)' }}>{money.big}</b><span>{money.sub}</span></p>
            {demoKind !== 'none' && <small>{demoKind === 'mixed' ? '含财智演示数据' : '财智演示数据'}</small>}
          </Link>
        </div>
      </section>

      <div className={css.board}>
        <section className={`card ${css.aMood}`} style={{ gap: 14 }}>
          <div className="card-head">
            <span className="card-title">心情分布</span>
            <span className={css.meta}>{moodTotal ? `记录了 ${moodTotal} 天${top ? ` · 最多是${MOOD_LABEL[top]}` : ''}` : '这个月还没有心情记录'}</span>
          </div>
          <div className={css.moodBar} role="img" aria-label={moods.filter((x) => x.count).map((x) => `${MOOD_LABEL[x.key]} ${x.pct}%`).join('，') || '暂无心情记录'}>
            {moods.filter((x) => x.count).map((x) => <span key={x.key} style={{ flexGrow: x.count, background: MOOD_STYLE[x.key].ring }} />)}
          </div>
          <div className={css.legend}>
            {moods.map((x) => (
              <span key={x.key}><i style={{ background: MOOD_STYLE[x.key].ring }} />{MOOD_LABEL[x.key]} <b className="num">{x.pct}%</b></span>
            ))}
          </div>
          <div className={css.subhead}>每一天的心情</div>
          <div className={css.days} data-slot="pill-tabs">
            {days.map((d) => (
              <span key={d.n} className="num" style={{ background: d.c }} title={d.mood ? `${d.n}日 · ${MOOD_LABEL[d.mood]}` : `${d.n}日 · 没有日记`}>{d.n}</span>
            ))}
          </div>
        </section>

        <section className={`card ${css.aGoals}`} style={{ padding: '12px 16px', gap: 0 }}>
          <div className="card-head" style={{ paddingBottom: 8 }}>
            <span className="card-title">{m}月目标完成情况</span>
            <span className={css.meta}>{progress.done} 完成 · {progress.total - progress.done} 未完成</span>
          </div>
          <div className={css.goalList}>
          {goals.map((g) => {
            const done = goalDone(g);
            return (
              <div key={g.id} className={css.goal}>
                <span className={`${css.box} ${done ? css.boxOn : ''}`} data-slot="check-circle" aria-hidden="true">{done && <Icon name="check" size={11} stroke={2.6} />}</span>
                <span style={{ flex: 1, color: done ? 'var(--ink)' : 'var(--sub)' }}>
                  {g.name}<span className="sr-only">{done ? '（已完成）' : '（未完成）'}</span>
                </span>
                <span className={`pill tone-${CAT_TONE[g.category]}`}>{g.category}</span>
              </div>
            );
          })}
          </div>
          {goals.length === 0 && <p className={css.empty}>{m}月没有设定目标。<Link to="/plan" className="card-link">去计划页看看 ›</Link></p>}
        </section>

        <div className={css.aKids}><KidsReviewCard ym={ym} /></div>

        <div className={css.aNotes}><ReviewNotes key={ym} ym={ym} next={next} review={review} /></div>
      </div>
    </>
  );
}

function ReviewNotes({ ym, next, review }: { ym: Ym; next: Ym; review: MonthReview | undefined }) {
  const saveReview = useStore((s) => s.saveReview);
  const addGoal = useStore((s) => s.addGoal);
  const goals = useStore((s) => s.wb.goals);
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [askCancel, setAskCancel] = useState(false);
  const initDraft = {
    good: review?.good ?? '', improve: review?.improve ?? '', next: review?.next ?? '',
    keywords: review?.keywords.join('、') ?? '',
  };
  const [draft, setDraft] = useState(initDraft);
  const isDirty = editing && (
    draft.good !== initDraft.good ||
    draft.improve !== initDraft.improve ||
    draft.next !== initDraft.next ||
    draft.keywords !== initDraft.keywords
  );
  const blocker = useBlocker(isDirty);
  useEffect(() => {
    if (!isDirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [isDirty]);

  const refs = useRef<Partial<Record<Field | 'keywords', HTMLTextAreaElement | HTMLInputElement | null>>>({});
  const m = monthNum(ym);
  const nm = monthNum(next);

  function startEdit(focus: Field | 'keywords' = 'good') {
    setDraft(initDraft);
    setAskCancel(false);
    setEditing(true);
    window.setTimeout(() => refs.current[focus]?.focus(), 0);
  }

  function save() {
    saveReview({
      month: ym,
      good: draft.good.trim(), improve: draft.improve.trim(), next: draft.next.trim(),
      keywords: draft.keywords.split(/[,，、;；\s]+/).map((x) => x.trim()).filter(Boolean),
    });
    setAskCancel(false);
    setEditing(false);
  }

  const nextLines = review ? lines(review.next) : [];
  const existing = new Set(goals.filter((g) => g.month === next).map((g) => g.name));
  const toAdd = nextLines.filter((x) => !existing.has(x));

  function generate() {
    for (const name of toAdd) addGoal({ month: next, category: '生活', name, current: 0, target: 1, unit: '项' });
    navigate(`/plan?m=${next}`);
  }

  if (!review && !editing) {
    return (
      <section className={`card pink ${css.emptyCard}`}>
        <div className="card-title">还没有写{m}月的复盘</div>
        <p>花几分钟想一想：这个月做得好的、可以更好的，还有下个月最想做的事。写下来，下个月的计划就有方向了。</p>
        <button className="btn primary" onClick={() => startEdit()}>写{m}月的复盘</button>
      </section>
    );
  }

  return (
    <>
      <div className={css.qs}>
        {QUESTIONS.map((q) => (
          <section key={q.key} className="card" style={{ padding: '12px 16px', gap: 10 }}>
            <div className={css.qHead}>
              <span className={`num tone-${q.tone} ${css.qNum}`}>{q.n}</span>
              <label htmlFor={`rv-${q.key}`} style={{ flex: 1 }} className="card-title">{q.title}</label>
              {!editing && (
                <button className={css.iconBtn} aria-label={`编辑：${q.title}`} onClick={() => startEdit(q.key)}>
                  <Icon name="edit" size={15} stroke={2} />
                </button>
              )}
            </div>
            {editing ? (
              <textarea id={`rv-${q.key}`} className={`input ${css.area}`} rows={5} placeholder={q.placeholder}
                ref={(el) => { refs.current[q.key] = el; }}
                value={draft[q.key]} onChange={(e) => setDraft({ ...draft, [q.key]: e.target.value })} />
            ) : (
              <div className={css.qText}>{review?.[q.key] || <span style={{ color: 'var(--muted)' }}>还没写</span>}</div>
            )}
          </section>
        ))}
      </div>

      <section className={css.kwBar}>
        <span className="card-title">带去 {nm} 月的关键词</span>
        {editing ? (
          <div className={css.kwEdit}>
            <input className="input" aria-label="关键词，用顿号或逗号分隔" placeholder="用顿号或逗号分隔，比如：早睡、少点外卖"
              ref={(el) => { refs.current.keywords = el; }}
              value={draft.keywords} onChange={(e) => setDraft({ ...draft, keywords: e.target.value })}
              onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
          </div>
        ) : (
          <div className={css.kws}>
            {review?.keywords.map((k) => <span key={k} className={css.kw}>{k}</span>)}
            <button className={css.kwAdd} onClick={() => startEdit('keywords')}>+ 添加</button>
          </div>
        )}
        {editing ? (
          <div className={css.actions}>
            {blocker.state === 'blocked' && (
              <LeaveConfirm
                message="复盘还没保存，离开会丢失这次的修改。"
                onStay={blocker.reset}
                onLeave={() => { setEditing(false); blocker.proceed(); }}
              />
            )}
            {askCancel ? (
              <>
                <span className={css.toast} role="alert">复盘尚未保存，确认放弃修改？</span>
                <button type="button" className="btn" onClick={() => setAskCancel(false)}>继续写</button>
                <button type="button" className="btn primary" onClick={() => {
                  setAskCancel(false);
                  setEditing(false);
                }}>放弃修改</button>
              </>
            ) : (
              <>
                <button type="button" className="btn" onClick={() => { if (isDirty) setAskCancel(true); else setEditing(false); }}>取消</button>
                <button type="button" className="btn primary" onClick={save}>保存复盘</button>
              </>
            )}
          </div>
        ) : nextLines.length > 0 && toAdd.length === 0 ? (
          <Link to={`/plan?m=${next}`} className={`btn primary ${css.cta}`}>已加入 {nm} 月计划 · 去看看 ›</Link>
        ) : (
          <button className={`btn primary ${css.cta}`} disabled={toAdd.length === 0} onClick={generate}
            title={toAdd.length === 0 ? '先在「下个月最想做的」里写几件事' : `把 ${toAdd.length} 件事加入 ${nm} 月目标`}>
            用这些生成 {nm} 月计划
          </button>
        )}
      </section>
    </>
  );
}

import { useRef, useState } from 'react';
import {
  addMonths, formatMonthDay, longestStreak, monthGrid, studyDaysInMonth, studyHoursInMonth, studyLevel,
  studyMinutesOn, studyStreak, todayItems, WEEK_LABELS, weekStudy, ymOf, type Ym,
} from '@hqq/core';
import { ConfirmButton } from '../components/Form';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { HEAT, TONE_BAR } from '../lib/ui';
import css from './Study.module.css';
import { StudyManager } from './StudyManager';

/** 热力格子：0 级（已过去但没学）用浅蓝底，1–3 级用 HEAT */
const HEAT_FG = ['var(--sub)', 'var(--blue-deep)', 'var(--blue-deep)', '#1F3550'];
const HEAT_RING = ['#E3EBF4', HEAT[1], HEAT[2], HEAT[3]];
const HEAT_ZERO = '#F4F7FB';

export default function Study() {
  const wb = useStore((s) => s.wb);
  const toggleCheckin = useStore((s) => s.toggleCheckin);
  const addStudyNote = useStore((s) => s.addStudyNote);
  const updateStudyNote = useStore((s) => s.updateStudyNote);
  const deleteStudyNote = useStore((s) => s.deleteStudyNote);

  const t = today();
  const thisYm = ymOf(t);
  const [ym, setYm] = useState<Ym>(thisYm);
  const [y, m] = ym.split('-').map(Number);
  const [ty] = thisYm.split('-').map(Number);

  // 连续打卡
  const streak = studyStreak(wb, t);
  const longest = longestStreak(wb);
  const week = weekStudy(wb, t);
  const weekHours = week.reduce((s, w) => s + w.minutes, 0) / 60;
  const dayOfMonth = Number(t.slice(8, 10));
  const monthDays = studyDaysInMonth(wb, thisYm, t);
  const activeProjects = wb.projects.filter((p) => p.done < p.total).length;
  const encourage = streak === 0
    ? '今天打个卡，重新出发吧'
    : streak >= longest
      ? '正在刷新最长纪录，继续保持'
      : `再坚持 ${longest - streak + 1} 天就打破最长纪录啦`;

  // 今日打卡
  const items = todayItems(wb, t);
  const doneItems = items.filter((x) => x.done).length;
  const toneOf = (projectId: string) => wb.projects.find((p) => p.id === projectId)?.tone ?? 'blue';

  // 本周时长
  const weekMax = Math.max(80, ...week.map((w) => w.minutes));

  // 热力图
  const cells = monthGrid(ym).map((c) => {
    if (!c.date) return { ...c, minutes: 0, level: -1, future: false };
    const minutes = studyMinutesOn(wb, c.date);
    return { ...c, minutes, level: studyLevel(minutes), future: c.date > t };
  });
  const viewDays = studyDaysInMonth(wb, ym);
  const viewHours = studyHoursInMonth(wb, ym);
  const canNext = ym < thisYm;

  // 笔记
  const allNotes = [...wb.studyNotes].sort((a, b) => b.date.localeCompare(a.date));
  const [showAllNotes, setShowAllNotes] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const notes = showAllNotes ? allNotes : allNotes.slice(0, 6);
  const projectName = (id: string) => wb.projects.find((p) => p.id === id)?.name ?? '学习';
  const [noteProject, setNoteProject] = useState(wb.projects[0]?.id ?? '');
  const [noteText, setNoteText] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [managing, setManaging] = useState(false);
  const project = wb.projects.some((p) => p.id === noteProject) ? noteProject : wb.projects[0]?.id ?? '';

  const submitNote = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    const text = noteText.trim();
    if (!text || !project) return;
    addStudyNote(project, text, t);
    setNoteText('');
  };

  return (
    <>
      <header className="page-head">
        <div>
          <div className="page-sub">每天一点点，就很了不起</div>
          <h1 className="page-title">学习打卡</h1>
        </div>
        <div className={css.tools}>
          <button className="btn" aria-expanded={managing} onClick={() => setManaging((v) => !v)}>管理项目和打卡项</button>
          <button className={`btn ${css.blueBtn}`} onClick={() => noteRef.current?.focus()}>+ 记学习笔记</button>
        </div>
      </header>

      {managing && <div style={{ marginBottom: 'var(--gap)' }}><StudyManager onClose={() => setManaging(false)} /></div>}
      <div className={css.grid} data-slot="card-grid">
        <section className={`card blue ${css.aStreak}`} style={{ gap: 16 }}>
          <div className="card-title">连续打卡</div>
          <div className={css.big}>
            <span className="num">{streak}</span>
            <span>天 · 最长 {longest} 天</span>
          </div>
          <div className={css.strip}>
            <div><b className="num">{weekHours.toFixed(1)}h</b><span>本周时长</span></div>
            <div><b className="num">{monthDays} / {dayOfMonth}</b><span>本月打卡天</span></div>
            <div><b className="num">{activeProjects}</b><span>进行中项目</span></div>
          </div>
          <div className={css.dashed}>{encourage}</div>
        </section>

        <section className={`card ${css.aToday}`} style={{ padding: '12px 16px', gap: 0 }}>
          <div className="card-head" style={{ paddingBottom: 8 }}>
            <span className="card-title">今日打卡</span>
            <span className={css.meta}>{doneItems} / {items.length} 已完成</span>
          </div>
          {items.map((it) => (
            <div key={it.id} className={css.item}>
              <span className={css.stripe} style={{ background: TONE_BAR[toneOf(it.projectId)] }} />
              <div className={css.itemText}>
                <div className={it.done ? css.itemDone : undefined}>{it.title}</div>
                <div className={css.meta}>{it.meta}</div>
              </div>
              <button
                className={it.done ? css.checked : css.go}
                aria-pressed={it.done}
                aria-label={it.done ? `${it.title} 已打卡，点击取消` : `${it.title} 去打卡`}
                onClick={() => toggleCheckin(it.id, t)}
              >
                {it.done ? <><Icon name="check" size={13} stroke={2.4} />已打卡</> : '去打卡'}
              </button>
            </div>
          ))}
          {items.length === 0 && (
            <p className={css.empty}>还没有每日打卡项 · <button type="button" className={css.linkBtn} onClick={() => setManaging(true)}>去添加</button></p>
          )}
        </section>

        <section className={`card ${css.aWeek}`}>
          <div className="card-head">
            <span className="card-title">本周学习时长</span>
            <span className={css.meta}>单位：分钟</span>
          </div>
          <div className={css.chart} role="img" aria-label={`本周学习 ${week.map((w, i) => `周${WEEK_LABELS[i]} ${w.minutes} 分钟`).join('，')}`}>
            {week.map((w) => (
              <div key={w.date}>
                <span className="num">{w.future ? '' : w.minutes}</span>
                <span className={css.col} style={{
                  height: `${(w.minutes / weekMax) * 85}%`,
                  background: w.date === t ? 'var(--blue-strong)' : 'var(--blue-line)',
                }} />
              </div>
            ))}
          </div>
          <div className={css.chartLabels}>
            {WEEK_LABELS.map((d, i) => <span key={d} className={week[i]?.date === t ? css.todayLabel : undefined}>{d}</span>)}
          </div>
        </section>

        <section className={`card ${css.aHeat}`}>
          <div className="card-head">
            <div className={css.switcher}>
              <button aria-label="上个月" onClick={() => setYm(addMonths(ym, -1))}><Icon name="left" size={16} stroke={2} /></button>
              <span className="card-title">{y !== ty ? `${y}年` : ''}{m}月打卡热力图</span>
              <button aria-label="下个月" disabled={!canNext} onClick={() => setYm(addMonths(ym, 1))}><Icon name="right" size={16} stroke={2} /></button>
            </div>
            <span className={css.legend} aria-hidden="true">少
              <i style={{ background: HEAT_ZERO, borderColor: HEAT_RING[0] }} />
              <i style={{ background: HEAT[1] }} /><i style={{ background: HEAT[2] }} /><i style={{ background: HEAT[3] }} />多
            </span>
          </div>
          <div className={css.heat}>
            {WEEK_LABELS.map((w) => <span key={w} className={css.wk}>{w}</span>)}
            {cells.map((c, i) => {
              if (!c.date) return <span key={i} />;
              const isToday = c.date === t;
              const style = c.future
                ? undefined
                : { background: c.level === 0 ? HEAT_ZERO : HEAT[c.level], borderColor: isToday ? 'var(--blue-ink)' : HEAT_RING[c.level], color: HEAT_FG[c.level] };
              return (
                <span key={c.date} className={`num ${css.day} ${c.future ? css.future : ''} ${isToday ? css.dayToday : ''}`} style={style}
                  title={c.future ? formatMonthDay(c.date) : `${formatMonthDay(c.date)} · ${c.minutes ? `学习 ${c.minutes} 分钟` : '未打卡'}`}>
                  {c.day}
                </span>
              );
            })}
          </div>
          <div className={css.heatFoot}>
            <span>{ym === thisYm ? '本月' : `${m}月`}打卡 <b className="num">{viewDays}</b> 天</span>
            <span>共 <b className="num">{viewHours}</b> 小时</span>
          </div>
        </section>

        <section className={`card ${css.aProj}`} style={{ padding: '12px 16px', gap: 0 }}>
          <div className="card-head" style={{ paddingBottom: 8 }}>
            <span className="card-title">学习项目</span>
            <span className={css.meta}>{activeProjects} 个进行中</span>
          </div>
          <div className={css.projList}>
          {wb.projects.map((p) => {
            const pct = p.total > 0 ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0;
            const verb = p.unit === '本' ? '已读' : '已学';
            return (
              <div key={p.id} className={css.project}>
                <div className={css.projectHead}>
                  <span className={`pill tone-${p.tone}`}>{p.tag}</span>
                  <span className={css.projectName}>{p.name}</span>
                  <span className={`num ${css.pct}`}>{pct}%</span>
                </div>
                <Bar pct={pct} color={TONE_BAR[p.tone]} />
                <div className={css.meta}>{verb} {p.done} / {p.total} {p.unit}{p.note ? ` · ${p.note}` : ''}</div>
              </div>
            );
          })}
          </div>
          {wb.projects.length === 0 && (
            <p className={css.empty}>还没有学习项目 · <button type="button" className={css.linkBtn} onClick={() => setManaging(true)}>新建一个</button></p>
          )}
        </section>

        <section className={`card yellow ${css.aNotes}`} style={{ gap: 10 }}>
          <div className="card-title">最近的学习笔记</div>
          <form className={css.noteForm} onSubmit={submitNote}>
            <div className={css.noteRow}>
              <label className="sr-only" htmlFor="note-project">笔记所属项目</label>
              <select id="note-project" className={`input ${css.select}`} value={project} onChange={(e) => setNoteProject(e.target.value)}>
                {wb.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button type="submit" className={`btn ${css.saveBtn}`} disabled={!noteText.trim() || !project}>记下</button>
            </div>
            <label className="sr-only" htmlFor="note-text">笔记内容</label>
            <textarea id="note-text" ref={noteRef} className={`input ${css.textarea}`} rows={2} placeholder="今天学到了什么？"
              value={noteText} onChange={(e) => setNoteText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submitNote(e); }} />
          </form>
          <div className={css.noteList}>
          {notes.map((n) => (
            <div key={n.id} className={css.note}>
              <div className={css.noteHead}>
                <span>{projectName(n.projectId)} · {formatMonthDay(n.date)}</span>
                <span className={css.noteOps}>
                  {editingNoteId !== n.id && (
                    <button type="button" className={css.noteBtn} onClick={() => { setEditingNoteId(n.id); setEditingNoteText(n.text); }}>编辑</button>
                  )}
                  <ConfirmButton label="删除" confirmLabel="确认？" ariaLabel="删除这条学习笔记" onConfirm={() => {
                    deleteStudyNote(n.id);
                    if (editingNoteId === n.id) setEditingNoteId(null);
                  }} />
                </span>
              </div>
              {editingNoteId === n.id ? (
                <div className={css.noteEdit}>
                  <textarea className={`input ${css.textarea}`} rows={2} value={editingNoteText} onChange={(e) => setEditingNoteText(e.target.value)} aria-label="编辑笔记内容" />
                  <div className={css.noteEditBtns}>
                    <button type="button" className="btn" onClick={() => setEditingNoteId(null)}>取消</button>
                    <button type="button" className={`btn ${css.saveBtn}`} disabled={!editingNoteText.trim()} onClick={() => {
                      updateStudyNote(n.id, editingNoteText.trim());
                      setEditingNoteId(null);
                    }}>保存</button>
                  </div>
                </div>
              ) : (
                <p>{n.text}</p>
              )}
            </div>
          ))}
          {allNotes.length > 6 && (
            <button type="button" className={css.moreNotes} onClick={() => setShowAllNotes((v) => !v)}>
              {showAllNotes ? '收起历史笔记' : `查看全部笔记（共 ${allNotes.length} 条）`}
            </button>
          )}
          {allNotes.length === 0 && <p className={css.empty}>还没有笔记，写下第一条吧</p>}
          </div>
        </section>
      </div>
    </>
  );
}

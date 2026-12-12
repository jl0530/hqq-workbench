import { useState, type FormEvent } from 'react';
import {
  addDays, BOOK_STATUS, formatMonthDay, homeworkOn, NOTE_KINDS, RECOMMENDED_BOOKS, readingDays, readingStreak,
  scoreSummary, starBalance, starsEarned, SUBJECTS, weekdayLabel,
  type Book, type Mistake, type NoteKind, type Reward, type ScoreRecord, type Subject,
} from '@hqq/core';
import { ConfirmButton, ItemForm } from '../components/Form';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import type { Field } from '../lib/finSchema';
import { uid, useStore } from '../store/useStore';
import { SUBJECT_TONE } from './EducationGuide';
import css from './Education.module.css';

type P = { t: string };

/* ---------------- 作业与错题 ---------------- */

const MISTAKE_FIELDS: Field[] = [
  { key: 'subject', label: '科目', type: 'select', options: SUBJECTS },
  { key: 'date', label: '日期', type: 'date', required: true },
  { key: 'content', label: '错题 / 知识点', type: 'text', required: true, wide: true, hint: '如：208 × 4 中间的 0 漏乘' },
  { key: 'reason', label: '错在哪里', type: 'text', wide: true, hint: '粗心、概念不清、审题不仔细……让孩子自己说' },
];

export function HomeworkTab({ t, initial }: P & { initial: string | null }) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const [day, setDay] = useState(initial && /^\d{4}-\d{2}-\d{2}$/.test(initial) ? initial : t);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [draft, setDraft] = useState<Mistake | null>(null);
  const list = homeworkOn(edu, day);
  const mistakes = edu.mistakes.filter((m) => filter === 'all' || !m.mastered).sort((a, b) => b.date.localeCompare(a.date));

  const flip = (id: string, k: 'done' | 'checked') => updateEdu((x) => ({ homework: x.homework.map((h) => (h.id === id ? { ...h, [k]: !h[k], checked: k === 'done' ? false : h.done && !h.checked } : h)) }));

  return (
    <div className={css.cols}>
      <section className={`card yellow ${css.cardGap10}`}>
        <div className="card-head">
          <div className={css.switcher}>
            <button type="button" aria-label="前一天" onClick={() => setDay(addDays(day, -1))}><Icon name="left" size={16} stroke={2} /></button>
            <span className="card-title">{day === t ? '今天' : formatMonthDay(day)} · 周{weekdayLabel(day)} 作业</span>
            <button type="button" aria-label="后一天" disabled={day >= t} onClick={() => setDay(addDays(day, 1))}><Icon name="right" size={16} stroke={2} /></button>
          </div>
          <span className={css.meta}>{list.filter((h) => h.done).length} / {list.length} 完成</span>
        </div>
        {list.map((h) => (
          <div key={h.id} className={css.hw}>
            <span className={`pill ${SUBJECT_TONE[h.subject]}`}>{h.subject}</span>
            <span className={`${css.hwText} ${h.done ? css.taskDone : ''}`}>{h.content}</span>
            <button type="button" className={h.done ? css.chipOn : css.chip} aria-pressed={h.done} onClick={() => flip(h.id, 'done')}>{h.done ? '已完成' : '完成'}</button>
            <button type="button" className={h.checked ? css.chipOn : css.chip} aria-pressed={h.checked} disabled={!h.done} onClick={() => flip(h.id, 'checked')}>{h.checked ? '已检查' : '检查'}</button>
            <ConfirmButton ariaLabel={`删除作业 ${h.content}`} onConfirm={() => updateEdu((x) => ({ homework: x.homework.filter((y) => y.id !== h.id) }))} />
          </div>
        ))}
        {list.length === 0 && <p className={css.empty}>这一天没有登记作业{day === t ? '，可以在「今日」页添加' : ''}</p>}
        <p className={css.hint}>建议流程：孩子独立做完 → 自己检查一遍 → 家长只圈出有错的题、不直接说答案 → 孩子自己改。</p>
      </section>

      <section className={`card ${css.cardGap10}`}>
        <div className="card-head">
          <span className="card-title">错题本</span>
          <div className={css.seg} data-slot="pill-tabs" role="radiogroup" aria-label="显示哪些错题">
            <button type="button" role="radio" aria-checked={filter === 'open'} className={filter === 'open' ? css.segOn : undefined} onClick={() => setFilter('open')}>没掌握</button>
            <button type="button" role="radio" aria-checked={filter === 'all'} className={filter === 'all' ? css.segOn : undefined} onClick={() => setFilter('all')}>全部</button>
          </div>
        </div>
        {draft ? (
          <div className={css.formBox}>
            <ItemForm title="记一道错题" fields={MISTAKE_FIELDS} value={draft} saveLabel="记下"
              onSave={(m) => { updateEdu((x) => ({ mistakes: [m, ...x.mistakes] })); setDraft(null); }} onCancel={() => setDraft(null)} />
          </div>
        ) : (
          <button type="button" className="btn primary" onClick={() => setDraft({ id: uid('ms'), date: t, subject: '数学', content: '', reason: '', mastered: false })}>+ 记一道错题</button>
        )}
        {mistakes.map((m) => (
          <div key={m.id} className={css.row}>
            <span className={`pill ${SUBJECT_TONE[m.subject]}`}>{m.subject}</span>
            <div className={css.rowMain}>
              <div className={m.mastered ? css.taskDone : undefined}>{m.content}</div>
              <div className={css.taskTip}>{formatMonthDay(m.date)}{m.reason ? ` · ${m.reason}` : ''}</div>
            </div>
            <button type="button" className={m.mastered ? css.chipOn : css.chip} aria-pressed={m.mastered}
              onClick={() => updateEdu((x) => ({ mistakes: x.mistakes.map((y) => (y.id === m.id ? { ...y, mastered: !y.mastered } : y)) }))}>
              {m.mastered ? '已掌握' : '掌握了'}
            </button>
            <ConfirmButton ariaLabel={`删除错题 ${m.content}`} onConfirm={() => updateEdu((x) => ({ mistakes: x.mistakes.filter((y) => y.id !== m.id) }))} />
          </div>
        ))}
        {mistakes.length === 0 && <p className={css.empty}>{filter === 'open' ? '没有待复习的错题' : '错题本还是空的'}</p>}
        <p className={css.hint}>周末挑 3–5 道没掌握的错题重新做一遍，做对了就点「掌握了」。</p>
      </section>
    </div>
  );
}

/* ---------------- 阅读 ---------------- */

const BOOK_FIELDS: Field[] = [
  { key: 'title', label: '书名', type: 'text', required: true },
  { key: 'author', label: '作者', type: 'text' },
  { key: 'status', label: '状态', type: 'select', options: BOOK_STATUS },
  { key: 'pagesRead', label: '读到第几页', type: 'number', min: 0, step: 1, optional: true },
  { key: 'totalPages', label: '总页数', type: 'number', min: 1, step: 1, optional: true },
];

export function ReadingTab({ t }: P) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const reading = edu.books.filter((b) => b.status === '在读');
  const [bookId, setBookId] = useState(reading[0]?.id ?? '');
  const [minutes, setMinutes] = useState('20');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Book | null>(null);
  const [loggedNote, setLoggedNote] = useState('');
  const days = readingDays(edu, t, 14);
  const max = Math.max(30, ...days.map((d) => d.minutes));
  const total14 = days.reduce((a, d) => a + d.minutes, 0);
  const recentLogs = [...edu.readingLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const bookTitle = (id?: string) => (id ? edu.books.find((b) => b.id === id)?.title : undefined);

  const log = (e: FormEvent) => {
    e.preventDefault();
    const m = Number(minutes);
    if (!(m > 0 && m <= 300)) return;
    updateEdu((x) => ({ readingLogs: [...x.readingLogs, { id: uid('rl'), date: t, bookId: bookId || undefined, minutes: m }] }));
    setLoggedNote(`已记录阅读 ${m} 分钟`);
    window.setTimeout(() => setLoggedNote(''), 2000);
  };
  const saveBook = (b: Book) => updateEdu((x) => ({ books: x.books.some((y) => y.id === b.id) ? x.books.map((y) => (y.id === b.id ? b : y)) : [...x.books, b] }));
  const has = (title: string) => edu.books.some((b) => b.title === title);

  return (
    <div className={`${css.cols} ${css.cols3}`}>
      <div className={css.stack}>
        <section className={`card lilac ${css.cardGap12}`}>
          <div className="card-head"><span className="card-title">阅读打卡</span><span className={css.meta}>连续 {readingStreak(edu, t)} 天 · 近两周 {total14} 分钟</span></div>
          <form className={css.addRow} onSubmit={log}>
            <select className="input" value={bookId} onChange={(e) => setBookId(e.target.value)} aria-label="读的哪本书">
              <option value="">（不指定书）</option>
              {edu.books.filter((b) => b.status !== '读完').map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <input type="number" min={1} max={300} value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-label="阅读分钟" className={`input ${css.minutesInput}`} />
            <span className={css.meta}>分钟</span>
            <button type="submit" className="btn primary">记一次</button>
          </form>
          {loggedNote && <div className={`${css.meta} ${css.loggedNote}`} role="status">{loggedNote}</div>}
          <div className={css.bars14} role="img" aria-label={`近 14 天阅读分钟：${days.map((d) => `${formatMonthDay(d.date)} ${d.minutes}`).join('，')}`}>
            {days.map((d) => (
              <div key={d.date} title={`${formatMonthDay(d.date)} · ${d.minutes} 分钟`}>
                <i style={{ height: `${(d.minutes / max) * 100}%`, background: d.date === t ? 'var(--lilac-ink)' : 'var(--lilac-strong)' }} />
              </div>
            ))}
          </div>
          {recentLogs.length > 0 && (
            <div className={`${css.group} ${css.logList}`}>
              <div className={css.groupName}>最近阅读记录</div>
              {recentLogs.map((l) => {
                const bt = bookTitle(l.bookId);
                return (
                  <div key={l.id} className={css.row}>
                    <div className={css.rowMain}>
                      <div>{bt ? `《${bt}》` : '自由阅读'} · <b className="num">{l.minutes}</b> 分钟</div>
                      <div className={css.taskTip}>{formatMonthDay(l.date)}</div>
                    </div>
                    <ConfirmButton label="撤销" confirmLabel="确认撤销？" ariaLabel={`撤销 ${formatMonthDay(l.date)} ${l.minutes} 分钟阅读记录`}
                      onConfirm={() => updateEdu((x) => ({ readingLogs: x.readingLogs.filter((y) => y.id !== l.id) }))} />
                  </div>
                );
              })}
            </div>
          )}
          <p className={css.hint}>每天 20 分钟就很好。读完可以问一句「最喜欢哪个人物？为什么？」，比让孩子写读后感更有用。</p>
        </section>

        <section className={`card ${css.cardGap8}`}>
          <div className="card-head"><span className="card-title">三年级推荐书单</span><span className={css.meta}>仅供参考</span></div>
          <div className={css.recList}>
          {RECOMMENDED_BOOKS.map((b) => (
            <div key={b.title} className={css.row}>
              <div className={css.rowMain}><div>《{b.title}》{b.author && <span className={css.taskTip}> {b.author}</span>}</div><div className={css.taskTip}>{b.why}</div></div>
              <button type="button" className={css.chip} disabled={has(b.title)}
                onClick={() => saveBook({ id: uid('bk'), title: b.title, author: b.author || undefined, status: '想读' })}>{has(b.title) ? '在书架上' : '加入书架'}</button>
            </div>
          ))}
          </div>
        </section>
      </div>

      <section className={`card ${css.cardGap10}`}>
        <div className="card-head">
          <span className="card-title">书架</span>
          <span className={css.meta}>读完 {edu.books.filter((b) => b.status === '读完').length} 本</span>
        </div>
        {draft ? (
          <div className={css.formBox}><ItemForm title="添加一本书" fields={BOOK_FIELDS} value={draft} saveLabel="添加" onSave={(b) => { saveBook(b); setDraft(null); }} onCancel={() => setDraft(null)} /></div>
        ) : (
          <button type="button" className="btn primary" onClick={() => setDraft({ id: uid('bk'), title: '', status: '在读' })}>+ 添加一本书</button>
        )}
        {BOOK_STATUS.map((st) => {
          const books = edu.books.filter((b) => b.status === st);
          if (!books.length) return null;
          return (
            <div key={st} className={css.group}>
              <div className={css.groupName}>{st}</div>
              {books.map((b) => editing === b.id ? (
                <div key={b.id} className={css.formBox}><ItemForm title={`编辑：${b.title}`} fields={BOOK_FIELDS} value={b} onSave={(v) => { saveBook(v); setEditing(null); }} onCancel={() => setEditing(null)} /></div>
              ) : (
                <div key={b.id} className={css.row}>
                  <div className={css.rowMain}>
                    <div>《{b.title}》{b.author && <span className={css.taskTip}> {b.author}</span>}</div>
                    {b.totalPages ? <><Bar pct={Math.min(100, ((b.pagesRead ?? 0) / b.totalPages) * 100)} color="var(--lilac-strong)" /><div className={css.taskTip}>{b.pagesRead ?? 0} / {b.totalPages} 页</div></> : null}
                  </div>
                  <button type="button" className={css.small} onClick={() => setEditing(b.id)} aria-label={`编辑 ${b.title}`}>编辑</button>
                  <ConfirmButton ariaLabel={`删除 ${b.title}`} onConfirm={() => updateEdu((x) => ({ books: x.books.filter((y) => y.id !== b.id) }))} />
                </div>
              ))}
            </div>
          );
        })}
        {edu.books.length === 0 && !draft && <p className={css.empty}>书架还是空的，可以从左边的推荐书单里挑</p>}
      </section>
    </div>
  );
}

/* ---------------- 成绩 ---------------- */

const SCORE_FIELDS: Field[] = [
  { key: 'subject', label: '科目', type: 'select', options: SUBJECTS },
  { key: 'date', label: '日期', type: 'date', required: true },
  { key: 'name', label: '考试名称', type: 'text', required: true, hint: '如：第三单元测验、期中' },
  { key: 'score', label: '得分', type: 'number', min: 0, step: 0.5, required: true },
  { key: 'full', label: '满分', type: 'number', min: 1, step: 1, required: true },
];

export function ScoresTab({ t }: P) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const [draft, setDraft] = useState<ScoreRecord | null>(null);
  const list = [...edu.scores].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className={css.scoresWrap}>
      <div className={css.subjects}>
        {SUBJECTS.filter((s) => s !== '其他').map((s: Subject) => {
          const sum = scoreSummary(edu, s);
          return (
            <section key={s} className={`card ${css.cardGap8}`}>
              <div className="card-head"><span className={`pill ${SUBJECT_TONE[s]}`}>{s}</span><span className={css.meta}>最近 {sum.list.length} 次</span></div>
              <div className={css.avg}><b className="num">{sum.avg ?? '—'}</b><span>{sum.avg != null ? '平均得分率 %' : '还没有成绩'}</span></div>
              {sum.pcts.length >= 2 && <div className={sum.trend >= 0 ? css.up : css.down}>比上次 {sum.trend >= 0 ? '↑' : '↓'} {Math.abs(sum.trend)}</div>}
              <div className={css.spark} aria-hidden="true">{sum.pcts.map((p, i) => <i key={i} style={{ height: `${Math.max(8, p - 50) * 2}%` }} />)}</div>
            </section>
          );
        })}
      </div>

      <section className={`card ${css.cardGap10}`}>
        <div className="card-head"><span className="card-title">测验与考试记录</span></div>
        {draft ? (
          <div className={css.formBox}>
            <ItemForm title="记一次成绩" fields={SCORE_FIELDS} value={draft} saveLabel="记下"
              validate={(v) => (v.score > v.full ? { score: '得分不能高于满分' } : {})}
              onSave={(v) => { updateEdu((x) => ({ scores: [...x.scores, v] })); setDraft(null); }}
              onCancel={() => setDraft(null)} />
          </div>
        ) : (
          <button type="button" className="btn primary" onClick={() => setDraft({ id: uid('sc'), date: t, subject: '数学', name: '', score: 0, full: 100 })}>+ 记一次成绩</button>
        )}
        <div className={css.scoreList}>
        {list.map((s) => (
          <div key={s.id} className={css.row}>
            <span className={`pill ${SUBJECT_TONE[s.subject]}`}>{s.subject}</span>
            <div className={css.rowMain}><div>{s.name}</div><div className={css.taskTip}>{formatMonthDay(s.date)}</div></div>
            <b className="num">{s.score}<span className={css.taskTip}> / {s.full}</span></b>
            <ConfirmButton ariaLabel={`删除成绩 ${s.subject} ${s.name}`} onConfirm={() => updateEdu((x) => ({ scores: x.scores.filter((y) => y.id !== s.id) }))} />
          </div>
        ))}
        </div>
        {list.length === 0 && !draft && <p className={css.empty}>还没有成绩记录</p>}
        <p className={css.hint}>看趋势比看单次分数更重要。考得不好时先一起找错因，再说分数。</p>
      </section>
    </div>
  );
}

/* ---------------- 星星奖励 ---------------- */

export function RewardsTab({ t }: P) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const balance = starBalance(edu);
  const [name, setName] = useState('');
  const [cost, setCost] = useState('10');
  const [manage, setManage] = useState(false);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const c = Number(cost);
    if (!name.trim() || !(c > 0 && Number.isInteger(c))) return;
    updateEdu((x) => ({ rewards: [...x.rewards, { id: uid('rw'), name: name.trim(), cost: c }] }));
    setName('');
  };
  const redeem = (r: Reward) => updateEdu((x) => starBalance(x) < r.cost ? {} : ({ redemptions: [{ id: uid('rd'), date: t, name: r.name, cost: r.cost }, ...x.redemptions] }));

  return (
    <div className={css.cols}>
      <section className={`card yellow ${css.cardGap12}`}>
        <div className="card-head">
          <span className="card-title">兑换奖励</span>
          <button type="button" className={css.small} aria-expanded={manage} onClick={() => setManage((v) => !v)}>{manage ? '完成' : '管理奖励'}</button>
        </div>
        <div className={css.balance}><Icon name="star" size={28} stroke={2} /><b className="num">{balance}</b><span>颗可用 · 累计得到 {starsEarned(edu)} 颗</span></div>
        {edu.rewards.map((r) => (
          <div key={r.id} className={css.row}>
            <div className={css.rowMain}><div>{r.name}</div><div className={css.taskTip}>{r.cost} 颗星星{!manage && balance < r.cost ? ` · 还差 ${r.cost - balance} 颗` : ''}</div></div>
            {manage
              ? <ConfirmButton ariaLabel={`删除奖励 ${r.name}`} onConfirm={() => updateEdu((x) => ({ rewards: x.rewards.filter((y) => y.id !== r.id) }))} />
              : balance >= r.cost
                ? <ConfirmButton className={css.redeem} label="兑换" confirmLabel="确认兑换？" ariaLabel={`兑换 ${r.name}`} onConfirm={() => redeem(r)} />
                : <button type="button" className={css.chip} disabled>星星不够</button>}
          </div>
        ))}
        {edu.rewards.length === 0 && <p className={css.empty}>还没有奖励，点「管理奖励」添加</p>}
        {manage && (
          <form className={css.addRow} onSubmit={add}>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="奖励内容，如：周末去图书馆" aria-label="奖励内容" maxLength={30} />
            <input className={`input ${css.costInput}`} type="number" min={1} step={1} value={cost} onChange={(e) => setCost(e.target.value)} aria-label="需要几颗星星" />
            <span className={css.meta}>颗</span>
            <button type="submit" className={css.round} aria-label="添加奖励" disabled={!name.trim()}><Icon name="plus" size={16} stroke={2} /></button>
          </form>
        )}
        <p className={css.hint}>奖励尽量选陪伴和体验（一起玩、出去走走），少用零食和电子产品；和孩子一起商量定价，他会更有动力。</p>
      </section>

      <section className={`card ${css.cardGap8}`}>
        <div className="card-head"><span className="card-title">兑换记录</span></div>
        {edu.redemptions.map((r) => (
          <div key={r.id} className={css.row}>
            <div className={css.rowMain}><div>{r.name}</div><div className={css.taskTip}>{formatMonthDay(r.date)}</div></div>
            <span className="num">−{r.cost} ★</span>
            <ConfirmButton label="撤销" confirmLabel="撤销并退回星星？" ariaLabel={`撤销兑换 ${r.name}`} onConfirm={() => updateEdu((x) => ({ redemptions: x.redemptions.filter((y) => y.id !== r.id) }))} />
          </div>
        ))}
        {edu.redemptions.length === 0 && <p className={css.empty}>还没有兑换过</p>}
      </section>
    </div>
  );
}

/* ---------------- 成长记录 ---------------- */

const KIND_TONE: Record<NoteKind, string> = { 成长: 'tone-pink', 老师沟通: 'tone-blue', 需关注: 'tone-yellow' };

export function NotesTab({ t }: P) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const [kind, setKind] = useState<NoteKind>('成长');
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<NoteKind | 'all'>('all');
  const notes = edu.notes.filter((n) => filter === 'all' || n.kind === filter).sort((a, b) => b.date.localeCompare(a.date));

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    updateEdu((x) => ({ notes: [{ id: uid('kn'), date: t, kind, text: text.trim() }, ...x.notes] }));
    setText('');
  };

  return (
    <section className={`card ${css.cardGap12}`}>
      <div className="card-head">
        <span className="card-title">成长记录</span>
        <div className={css.seg} data-slot="pill-tabs" role="radiogroup" aria-label="筛选">
          {(['all', ...NOTE_KINDS] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={filter === k} className={filter === k ? css.segOn : undefined} onClick={() => setFilter(k)}>{k === 'all' ? '全部' : k}</button>
          ))}
        </div>
      </div>
      <form className={css.noteForm} onSubmit={add}>
        <div className={css.seg} data-slot="pill-tabs" role="radiogroup" aria-label="记录类型">
          {NOTE_KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? css.segOn : undefined} onClick={() => setKind(k)}>{k}</button>
          ))}
        </div>
        <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="记录内容" maxLength={500}
          placeholder={kind === '成长' ? '今天孩子做了什么让你骄傲的事？' : kind === '老师沟通' ? '老师说了什么？需要家里配合什么？' : '最近发现的问题，打算怎么帮他？'} />
        <div className={css.formFoot}><button type="submit" className="btn primary" disabled={!text.trim()}>记下</button></div>
      </form>
      {notes.map((n) => (
        <div key={n.id} className={css.note}>
          <div className={css.noteHead}><span className={`pill ${KIND_TONE[n.kind]}`}>{n.kind}</span><span className={css.taskTip}>{formatMonthDay(n.date)}</span>
            <ConfirmButton ariaLabel="删除这条记录" onConfirm={() => updateEdu((x) => ({ notes: x.notes.filter((y) => y.id !== n.id) }))} /></div>
          <p>{n.text}</p>
        </div>
      ))}
      {notes.length === 0 && <p className={css.empty}>还没有记录</p>}
    </section>
  );
}

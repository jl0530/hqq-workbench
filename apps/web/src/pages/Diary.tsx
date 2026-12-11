import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useBlocker, useSearchParams } from 'react-router-dom';
import {
  addDays, addMonths, diaryInMonth, formatMonthDay, moodCounts, MOOD_LABEL, MOOD_ORDER, topMood, weekdayLabel,
  weekOf, ymOf, type DiaryEntry, type Mood, type Ym, type Ymd,
} from '@hqq/core';
import { Icon } from '../components/Icon';
import { ConfirmButton } from '../components/Form';
import { Bar } from '../components/Ring';
import { today, useStore } from '../store/useStore';
import { MOOD_STYLE } from '../lib/ui';
import css from './Diary.module.css';
import TreeHollow from './TreeHollow';
import VoiceInput from '../components/VoiceInput';
import { LeaveConfirm } from '../components/LeaveConfirm';

/** 心情圆点 / 条形图用的深色（与设计稿一致） */
const MOOD_DOT: Record<Mood, string> = {
  happy: 'var(--yellow-strong)', calm: 'var(--blue-strong)', soso: '#D9C5CA', tired: 'var(--pink-strong)', low: 'var(--lilac-strong)',
};
/** 选中时的底色：疲惫在设计稿里是浅粉 */
const MOOD_ON_BG: Record<Mood, string> = { ...Object.fromEntries(MOOD_ORDER.map((m) => [m, MOOD_STYLE[m].bg])) as Record<Mood, string>, tired: 'var(--pink)' };

type Tab = 'timeline' | 'mood' | 'joy' | 'tag';
const TABS: [Tab, string][] = [['timeline', '时间线'], ['mood', '心情'], ['joy', '小确幸'], ['tag', '标签']];

const isMood = (v: string | null): v is Mood => !!v && (MOOD_ORDER as string[]).includes(v);
const fullDate = (d: Ymd) => `${formatMonthDay(d)} 星期${weekdayLabel(d)}`;
const ymLabel = (ym: Ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${y}年${m}月`;
};
const byNewest = (a: DiaryEntry, b: DiaryEntry) => b.date.localeCompare(a.date);

/** 连续记录天数：今天没写时从昨天往前数 */
function diaryStreak(dates: Set<Ymd>, t: Ymd) {
  let d = dates.has(t) ? t : addDays(t, -1);
  let n = 0;
  while (dates.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export default function Diary() {
  const wb = useStore((s) => s.wb);
  const saveDiary = useStore((s) => s.saveDiary);
  const deleteDiary = useStore((s) => s.deleteDiary);
  const [params, setParams] = useSearchParams();
  const t = today();

  const all = useMemo(() => [...wb.diary].sort(byNewest), [wb.diary]);
  const todayEntry = all.find((e) => e.date === t);

  // 当前选中 / 编辑状态（来自地址栏）
  const isNew = params.get('new') === '1';
  const editId = params.get('edit');
  const paramMood = params.get('mood');
  const selected = all.find((e) => e.id === params.get('id')) ?? all[0];
  const editing: DiaryEntry | null | undefined = isNew ? todayEntry ?? null : editId ? all.find((e) => e.id === editId) : undefined;
  const editorOpen = isNew || editing !== undefined;

  // 列表：月份、搜索、分类
  const [ym, setYm] = useState<Ym>(() => ymOf(isNew ? t : selected?.date ?? t));
  const [tab, setTab] = useState<Tab>('timeline');
  const [moodFilter, setMoodFilter] = useState<Mood | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  // 中等宽度时右栏只放得下一块：在心情树洞和心情统计之间切换
  const [rightPane, setRightPane] = useState<'chat' | 'stats'>('chat');
  const q = params.get('q') ?? '';

  const wrapRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<HTMLElement>(null);
  const focusReaderOnNarrow = () => {
    window.setTimeout(() => {
      const el = readerRef.current;
      const wrap = wrapRef.current;
      if (!el) return;
      if (window.innerWidth <= 860 || (wrap && wrap.clientWidth <= 620)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 30);
  };

  const update = (fn: (p: URLSearchParams) => void, replace = false) => {
    const next = new URLSearchParams(params);
    fn(next);
    setParams(next, { replace, preventScrollReset: true });
  };
  const setQ = (v: string) => update((p) => (v ? p.set('q', v) : p.delete('q')), true);
  const pick = (id: string, date?: Ymd) => {
    if (date) setYm(ymOf(date));
    update((p) => { p.set('id', id); p.delete('new'); p.delete('edit'); p.delete('mood'); });
    focusReaderOnNarrow();
  };
  const openNew = () => {
    update((p) => { p.set('new', '1'); p.delete('edit'); p.delete('mood'); });
    focusReaderOnNarrow();
  };
  const openEdit = (id: string) => {
    update((p) => { p.set('edit', id); p.set('id', id); p.delete('new'); p.delete('mood'); });
    focusReaderOnNarrow();
  };
  const closeEditor = () => update((p) => { p.delete('new'); p.delete('edit'); p.delete('mood'); });

  const monthEntries = diaryInMonth(wb, ym);
  const needle = q.trim().toLowerCase();
  const searching = needle.length > 0;
  let list = searching
    ? all.filter((e) => [e.title, e.body, ...e.joys, ...e.tags].some((s) => s.toLowerCase().includes(needle)))
    : monthEntries;
  if (tab === 'mood' && moodFilter) list = list.filter((e) => e.mood === moodFilter);
  if (tab === 'tag' && tagFilter) list = list.filter((e) => e.tags.includes(tagFilter));

  const monthTags = [...new Set(monthEntries.flatMap((e) => e.tags))];
  if (tagFilter && !monthTags.includes(tagFilter)) monthTags.unshift(tagFilter);

  // 右栏统计（列表所在月份）
  const counts = moodCounts(wb, ym);
  const top = topMood(wb, ym);
  const dates = useMemo(() => new Set(wb.diary.map((e) => e.date)), [wb.diary]);
  const streak = diaryStreak(dates, t);
  const joyCount = monthEntries.reduce((n, e) => n + e.joys.filter((j) => j.trim()).length, 0);
  const week = weekOf(t).map((d) => ({ date: d, entry: all.find((e) => e.date === d), future: d > t }));
  const tagCounts = Object.entries(
    monthEntries.flatMap((e) => e.tags).reduce<Record<string, number>>((acc, tag) => ({ ...acc, [tag]: (acc[tag] ?? 0) + 1 }), {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 8);
  // 全部日记里最常用的标签，阅读时一键给这篇加上，写日记时一键填入
  const commonTags = useMemo(() => Object.entries(
    wb.diary.flatMap((e) => e.tags).reduce<Record<string, number>>((acc, tag) => ({ ...acc, [tag]: (acc[tag] ?? 0) + 1 }), {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag]) => tag), [wb.diary]);
  const addTag = (e: DiaryEntry, tag: string) => {
    if (e.tags.includes(tag)) return;
    saveDiary({ ...e, tags: [...e.tags, tag] });
  };

  const remove = (e: DiaryEntry) => {
    deleteDiary(e.id);
    update((p) => { p.delete('id'); p.delete('edit'); });
  };

  const listHead = searching ? `搜索「${q.trim()}」· ${list.length} 篇` : `${ymLabel(ym)} · ${list.length} 篇`;

  return (
    <div ref={wrapRef} className={css.wrap}>
      <div className={css.layout} data-right={rightPane}>
        {/* ---------- 左：日记列表 ---------- */}
        <section className={css.listPane} aria-label="日记列表">
          <div className={css.listTop}>
            <div className={css.titleRow}>
              <h1 className={css.h1}>日记本</h1>
              <button type="button" className={css.addBtn} aria-label="新建日记" onClick={openNew}><Icon name="plus" size={18} stroke={2.4} /></button>
            </div>
            <label className={css.search} data-slot="search">
              <Icon name="search" size={16} stroke={2} />
              <input aria-label="搜索日记" placeholder="搜索日记、标签" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" className={css.clear} aria-label="清除搜索" onClick={() => setQ('')}><Icon name="close" size={14} stroke={2} /></button>}
            </label>
            <div role="tablist" aria-label="日记分类" className={css.tabs} data-slot="pill-tabs">
              {TABS.map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? css.tabOn : undefined} onClick={() => setTab(k)}>{label}</button>
              ))}
            </div>
            {tab === 'mood' && (
              <div className={css.filters} aria-label="按心情筛选">
                {MOOD_ORDER.map((m) => {
                  const on = moodFilter === m;
                  return (
                    <button key={m} type="button" aria-pressed={on} onClick={() => setMoodFilter(on ? null : m)}
                      style={on ? { background: MOOD_ON_BG[m], borderColor: MOOD_DOT[m], color: MOOD_STYLE[m].fg, fontWeight: 600 } : undefined}>
                      <i style={{ background: MOOD_DOT[m] }} />{MOOD_LABEL[m]}
                    </button>
                  );
                })}
              </div>
            )}
            {tab === 'tag' && (
              <div className={css.filters} aria-label="按标签筛选">
                {monthTags.length === 0 && <span className={css.muted}>这个月还没有标签</span>}
                {monthTags.map((tag) => {
                  const on = tagFilter === tag;
                  return (
                    <button key={tag} type="button" aria-pressed={on} className={on ? css.tagOn : undefined} onClick={() => setTagFilter(on ? null : tag)}>#{tag}</button>
                  );
                })}
              </div>
            )}
          </div>

          <div className={css.list}>
            <div className={css.monthRow}>
              <span>{listHead}</span>
              {!searching && (
                <span className={css.monthNav}>
                  <button type="button" aria-label="上个月" onClick={() => setYm(addMonths(ym, -1))}><Icon name="left" size={16} stroke={2} /></button>
                  <button type="button" aria-label="下个月" onClick={() => setYm(addMonths(ym, 1))}><Icon name="right" size={16} stroke={2} /></button>
                </span>
              )}
            </div>
            {list.length === 0 && (
              <p className={css.empty}>{searching ? '没有找到相关日记' : '这个月还没有日记'}</p>
            )}
            {list.map((e) => {
              const on = !editorOpen && e.id === selected?.id;
              const text = tab === 'joy' ? e.joys.filter((j) => j.trim()).join(' · ') || '没有记录小确幸' : e.body.split('\n')[0];
              return (
                <button key={e.id} type="button" className={`${css.entry} ${on ? css.entryOn : ''}`} aria-current={on || undefined} onClick={() => pick(e.id, e.date)}>
                  <span className={css.entryDate}>
                    <span className="num">{e.date.slice(8)}</span>
                    <span>{searching ? `${Number(e.date.slice(5, 7))}月` : `周${weekdayLabel(e.date)}`}</span>
                  </span>
                  <span className={css.entryMain}>
                    <span className={css.entryTitle}><i style={{ background: MOOD_DOT[e.mood] }} aria-hidden="true" />{e.title}<span className="sr-only">（{MOOD_LABEL[e.mood]}）</span></span>
                    <span className={css.entryText}>{text}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ---------- 中：阅读 / 编辑 ---------- */}
        <section ref={readerRef} className={css.reader} aria-label="日记阅读与编辑">
          {editorOpen ? (
            <Editor
              key={`${isNew ? 'new' : editId}-${editing?.id ?? ''}`}
              entry={editing ?? null}
              date={editing?.date ?? t}
              initialMood={isMood(paramMood) ? paramMood : undefined}
              commonTags={commonTags}
              onCancel={closeEditor}
              onSave={(e) => {
                const id = saveDiary(e);
                setYm(ymOf(e.date));
                update((p) => { p.set('id', id); p.delete('new'); p.delete('edit'); p.delete('mood'); });
              }}
            />
          ) : selected ? (
            <>
              <div className={css.readerBar}>
                <span className={css.readerDate}>{fullDate(selected.date)} · 已自动保存</span>
                <div className={css.actions}>
                  <button type="button" className="btn primary" onClick={openNew}>{todayEntry ? '写今天' : '写日记'}</button>
                  <button type="button" className={css.iconBtn} aria-label="编辑这篇日记" onClick={() => openEdit(selected.id)}><Icon name="edit" size={18} /></button>
                  <ConfirmButton label="删除" confirmLabel="确认删除？" ariaLabel="删除这篇日记" onConfirm={() => remove(selected)} />
                </div>
              </div>
              <article className={css.article}>
                {/* 阅读时不显示心情（列表里已有心情圆点），开始写时心情选择在同一位置弹出 */}
                <h2 className={css.h2}>{selected.title}</h2>
                <p className={css.body}>{selected.body}</p>
                {selected.joys.some((j) => j.trim()) && (
                  <div className={css.joys}>
                    <div className={css.joysTitle}>{selected.date === t ? '今天' : '那天'}的三件小确幸</div>
                    {selected.joys.filter((j) => j.trim()).map((j, i) => (
                      <div key={i} className={css.joy}><span className="num">{i + 1}</span><span>{j}</span></div>
                    ))}
                  </div>
                )}
                {(selected.tags.length > 0 || commonTags.length > 0) && (
                  <div className={css.tags}>
                    {selected.tags.map((tag) => (
                      <button key={tag} type="button" className={css.tag} onClick={() => setQ(tag)} aria-label={`搜索标签 ${tag}`}>#{tag}</button>
                    ))}
                    {commonTags.filter((tag) => !selected.tags.includes(tag)).length > 0 && (
                      <span className={css.tagSuggest}>常用</span>
                    )}
                    {commonTags.filter((tag) => !selected.tags.includes(tag)).map((tag) => (
                      <button key={tag} type="button" className={`${css.tag} ${css.tagAdd}`} onClick={() => addTag(selected, tag)} aria-label={`给这篇日记加上标签 ${tag}`}>+ #{tag}</button>
                    ))}
                  </div>
                )}
              </article>
            </>
          ) : (
            <div className={css.blank}>
              <p>还没有日记，写下第一篇吧</p>
              <button type="button" className="btn primary" onClick={openNew}>+ 写日记</button>
            </div>
          )}
        </section>

        {/* ---------- 中等宽度：右栏切换 ---------- */}
        <div className={css.rightTabs} role="tablist" aria-label="右栏内容" data-slot="pill-tabs">
          <button type="button" role="tab" aria-selected={rightPane === 'chat'} className={rightPane === 'chat' ? css.tabOn : undefined} onClick={() => setRightPane('chat')}>心情树洞</button>
          <button type="button" role="tab" aria-selected={rightPane === 'stats'} className={rightPane === 'stats' ? css.tabOn : undefined} onClick={() => setRightPane('stats')}>心情统计</button>
        </div>

        {/* ---------- 右：心情统计 ---------- */}
        <aside className={css.side} aria-label="心情统计">
          <section className="card pink">
            <div className="card-head"><span className="card-title">本周心情</span><span className={css.small}>{formatMonthDay(week[0]!.date)} – {formatMonthDay(week[6]!.date)}</span></div>
            <div className={css.week}>
              {week.map((d) => (
                <div key={d.date} className={css.weekDay}>
                  <span>{weekdayLabel(d.date)}</span>
                  {d.entry ? (
                    <button type="button" className={css.weekDot} onClick={() => pick(d.entry!.id, d.date)}
                      style={{ background: MOOD_ON_BG[d.entry.mood], borderColor: MOOD_DOT[d.entry.mood] }}
                      aria-label={`${formatMonthDay(d.date)} ${MOOD_LABEL[d.entry.mood]}：${d.entry.title}`}>
                      <i style={{ background: MOOD_DOT[d.entry.mood] }} />
                    </button>
                  ) : (
                    <span className={`${css.weekDot} ${d.future ? css.weekFuture : ''}`} aria-label={`${formatMonthDay(d.date)} 未记录`} role="img" />
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-head"><span className="card-title">{Number(ym.slice(5))}月心情</span><span className={css.small}>{top ? `多数时候${MOOD_LABEL[top]}` : '暂无记录'}</span></div>
            <div className={css.stats}>
              <div><span>本月篇数</span><b className="num">{monthEntries.length}</b></div>
              <div><span>连续记录</span><b className="num">{streak}<small>天</small></b></div>
              <div><span>小确幸</span><b className="num">{joyCount}<small>件</small></b></div>
            </div>
            <div className={css.dist}>
              {MOOD_ORDER.map((m) => (
                <div key={m} className={css.distRow}>
                  <span>{MOOD_LABEL[m]}</span>
                  <Bar pct={monthEntries.length ? (counts[m] / monthEntries.length) * 100 : 0} color={MOOD_DOT[m]} />
                  <b className="num">{counts[m]}</b>
                </div>
              ))}
            </div>
          </section>

          <section className="card yellow">
            <div className="card-title">常用标签</div>
            {tagCounts.length === 0 ? (
              <p className={css.muted}>这个月还没有标签</p>
            ) : (
              <div className={css.tags}>
                {tagCounts.map(([tag, n]) => (
                  <button key={tag} type="button" className={`${css.tag} ${css.tagYellow}`} onClick={() => setQ(tag)} aria-label={`搜索标签 ${tag}，${n} 篇`}>#{tag} <span className="num">{n}</span></button>
                ))}
              </div>
            )}
          </section>
        </aside>

        {/* ---------- 最右：心情树洞 ---------- */}
        <div className={css.chat}>
          <TreeHollow diary={all} />
        </div>
      </div>
    </div>
  );
}

function MoodPills({ value, onPick, pop }: { value: Mood; onPick: (m: Mood) => void; pop?: boolean }) {
  return (
    <div className={`${css.moods} ${pop ? css.moodsPop : ''}`} role="group" aria-label="心情">
      <span>心情</span>
      {MOOD_ORDER.map((m) => {
        const on = m === value;
        return (
          <button key={m} type="button" aria-pressed={on} onClick={() => onPick(m)}
            style={on ? { background: MOOD_ON_BG[m], borderColor: MOOD_DOT[m], color: MOOD_STYLE[m].fg, fontWeight: 600 } : undefined}>
            {MOOD_LABEL[m]}
          </button>
        );
      })}
    </div>
  );
}

function Editor({ entry, date, initialMood, commonTags, onCancel, onSave }: {
  entry: DiaryEntry | null; date: Ymd; initialMood?: Mood; commonTags: string[];
  onCancel: () => void; onSave: (e: Omit<DiaryEntry, 'id'> & { id?: string }) => void;
}) {
  const initMood = initialMood ?? entry?.mood ?? 'calm';
  const initTitle = entry?.title ?? '';
  const initBody = entry?.body ?? '';
  const initJoys = [0, 1, 2].map((i) => entry?.joys[i] ?? '');
  const initTags = (entry?.tags ?? []).join('，');

  const [mood, setMood] = useState<Mood>(initMood);
  const [title, setTitle] = useState(initTitle);
  const [body, setBody] = useState(initBody);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const savingRef = useRef(false);
  const [joys, setJoys] = useState<string[]>(initJoys);
  const [tags, setTags] = useState(initTags);
  const [askCancel, setAskCancel] = useState(false);
  const canSave = title.trim() !== '' || body.trim() !== '';

  const isDirty = (
    mood !== initMood ||
    title !== initTitle ||
    body !== initBody ||
    tags !== initTags ||
    joys.some((j, i) => j !== initJoys[i])
  );

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!isDirty || savingRef.current) return false;
    if (currentLocation.pathname !== nextLocation.pathname) return true;
    const cur = new URLSearchParams(currentLocation.search);
    const nxt = new URLSearchParams(nextLocation.search);
    return cur.get('new') !== nxt.get('new') || cur.get('edit') !== nxt.get('edit') || cur.get('id') !== nxt.get('id');
  });

  useEffect(() => {
    if (!isDirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [isDirty]);

  const splitTags = (s: string) => [...new Set(s.split(/[,，、\s]+/).map((x) => x.replace(/^#/, '').trim()).filter(Boolean))];
  const tagList = splitTags(tags);
  const toggleTag = (tag: string) => {
    setTags((tagList.includes(tag) ? tagList.filter((x) => x !== tag) : [...tagList, tag]).join('，'));
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!canSave) return;
    savingRef.current = true;
    onSave({
      ...(entry ? { id: entry.id } : {}),
      date,
      mood,
      title: title.trim() || body.trim().split('\n')[0]!.slice(0, 20),
      body: body.trim(),
      joys: joys.map((j) => j.trim()).filter(Boolean),
      tags: tagList,
    });
  };

  return (
    <form onSubmit={submit} className={css.editorForm}>
      <div className={css.readerBar}>
        <span className={css.readerDate}>{fullDate(date)} · {entry ? '编辑日记' : '新日记'}</span>
        <div className={css.actions}>
          <button type="button" className="btn" onClick={() => { if (isDirty) setAskCancel(true); else onCancel(); }}>取消</button>
          <button type="submit" className="btn primary" disabled={!canSave}>完成</button>
        </div>
      </div>
      {askCancel && (
        <div className={css.dirtyNotice} role="alert">
          <span>日记还没保存，离开会丢失刚写的内容。</span>
          <div className={css.actions}>
            <button type="button" className="btn" onClick={() => setAskCancel(false)}>继续写</button>
            <button type="button" className="btn primary" onClick={() => {
              setAskCancel(false);
              savingRef.current = true;
              onCancel();
            }}>放弃并离开</button>
          </div>
        </div>
      )}
      {blocker.state === 'blocked' && (
        <LeaveConfirm
          message="日记还没保存，离开会丢失刚写的内容。"
          onStay={blocker.reset}
          onLeave={() => { savingRef.current = true; blocker.proceed(); }}
        />
      )}
      <div className={`${css.article} ${css.editArticle}`}>
        <MoodPills value={mood} onPick={setMood} pop />
        <label>
          <span className="sr-only">标题</span>
          <input className={css.titleInput} placeholder="给今天起个标题" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </label>
        <label className={css.bodyField}>
          <span className="sr-only">正文</span>
          <textarea ref={bodyRef} className={css.bodyInput} placeholder="今天发生了什么？慢慢写…" value={body} onChange={(e) => setBody(e.target.value)} rows={9} />
        </label>
        <fieldset className={`${css.joys} ${css.joysEdit}`}>
          <legend className={css.joysTitle}>今天的三件小确幸</legend>
          {joys.map((j, i) => (
            <label key={i} className={css.joy}>
              <span className="num">{i + 1}</span>
              <input className="input" value={j} placeholder={['一件让你微笑的小事', '一个温暖的瞬间', '一口好吃的东西'][i]}
                aria-label={`小确幸 ${i + 1}`} onChange={(e) => setJoys(joys.map((x, k) => (k === i ? e.target.value : x)))} />
            </label>
          ))}
        </fieldset>
        <div className={css.editFoot}>
          <label className={css.tagField}>
            <span>标签</span>
            <input className="input" placeholder="用逗号分隔，例如：学习，家人" value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          {commonTags.length > 0 && (
            <div className={css.tagPicks} role="group" aria-label="常用标签">
              {commonTags.map((tag) => (
                <button key={tag} type="button" className={css.tag} aria-pressed={tagList.includes(tag)} onClick={() => toggleTag(tag)}>#{tag}</button>
              ))}
            </div>
          )}
          <VoiceInput className={css.voice} target={bodyRef} value={body} onChange={setBody} />
        </div>
      </div>
    </form>
  );
}

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  addDays, dayProgress, eduStreak, eduWeek, homeworkOn, readingOn, starBalance, starsOn, SUBJECTS, TASK_GROUPS, WEEK_LABELS,
  type ChildProfile, type KidTask, type Subject,
} from '@hqq/core';
import { ConfirmButton, ItemForm } from '../components/Form';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Ring';
import type { Field } from '../lib/finSchema';
import { today, uid, useStore } from '../store/useStore';
import { HomeworkTab, NotesTab, ReadingTab, RewardsTab, ScoresTab } from './EducationTabs';
import { GuideTab, SUBJECT_TONE, TIPS } from './EducationGuide';
import css from './Education.module.css';

type TabKey = 'today' | 'homework' | 'reading' | 'scores' | 'rewards' | 'notes' | 'guide';
const TABS: { key: TabKey; label: string }[] = [
  { key: 'today', label: '今日' },
  { key: 'homework', label: '作业与错题' },
  { key: 'reading', label: '阅读' },
  { key: 'scores', label: '成绩' },
  { key: 'rewards', label: '星星奖励' },
  { key: 'notes', label: '成长记录' },
  { key: 'guide', label: '家长指南' },
];

const GRADES = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级'];
const PROFILE_FIELDS: Field[] = [
  { key: 'nickname', label: '孩子的称呼', type: 'text', required: true, hint: '用小名就好，数据只存在本机' },
  { key: 'grade', label: '年级', type: 'select', options: GRADES },
  { key: 'screenLimit', label: '每天屏幕时间上限', type: 'number', min: 0, max: 600, step: 1, suffix: '分钟', required: true, hint: '指看动画、玩游戏等非学习用途' },
  { key: 'bedtime', label: '就寝时间', type: 'text', required: true, hint: '如 21:20' },
];

export default function Education() {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((x) => x.key === params.get('t')) ? params.get('t') : 'today') as TabKey;
  const [editProfile, setEditProfile] = useState(false);
  const t = today();

  return (
    <>
      <header className="page-head">
        <div>
          <div className="page-sub">{edu.child.nickname} · {edu.child.grade} · 陪伴比监督更重要</div>
          <h1 className="page-title">子女教育</h1>
        </div>
        <div className={css.headRight}>
          <div className={css.starBadge} title="可用星星"><Icon name="star" size={18} stroke={2} /><b className="num">{starBalance(edu)}</b><span>颗星星</span></div>
          <button type="button" className="btn" aria-expanded={editProfile} onClick={() => setEditProfile((v) => !v)}>孩子信息</button>
        </div>
      </header>

      {editProfile && (
        <section className="card">
          <ItemForm<ChildProfile> title="孩子信息" fields={PROFILE_FIELDS} value={edu.child}
            onSave={(child) => { updateEdu(() => ({ child })); setEditProfile(false); }} onCancel={() => setEditProfile(false)} />
        </section>
      )}

      <nav className={css.tabs} data-slot="pill-tabs" aria-label="子女教育分类">
        {TABS.map((x) => (
          <button key={x.key} type="button" aria-current={tab === x.key ? 'page' : undefined} className={tab === x.key ? css.tabOn : undefined}
            onClick={() => setParams(x.key === 'today' ? {} : { t: x.key }, { replace: true, preventScrollReset: true })}>{x.label}</button>
        ))}
      </nav>

      {tab === 'today' && <TodayTab t={t} />}
      {tab === 'homework' && <HomeworkTab t={t} initial={params.get('d')} />}
      {tab === 'reading' && <ReadingTab t={t} />}
      {tab === 'scores' && <ScoresTab t={t} />}
      {tab === 'rewards' && <RewardsTab t={t} />}
      {tab === 'notes' && <NotesTab t={t} />}
      {tab === 'guide' && <GuideTab />}
    </>
  );
}

/* ---------------- 今日 ---------------- */

function TodayTab({ t }: { t: string }) {
  const edu = useStore((s) => s.edu);
  const p = dayProgress(edu, t);
  const streak = eduStreak(edu, t);
  const reading = readingOn(edu, t);
  const screen = edu.screen[t] ?? 0;
  const tip = TIPS[Number(t.replaceAll('-', '')) % TIPS.length]!;

  return (
    <>
      <div className={css.todayTop}>
      <div className={css.stats}>
        <div className={css.statPink}><span>今日打卡</span><b className="num">{p.done} / {p.total}</b></div>
        <div className={css.statYellow}><span>今天得到</span><b className="num">{starsOn(edu, t)} ★</b></div>
        <div className={css.statBlue}><span>连续达标</span><b className="num">{streak} 天</b><small>完成 80% 算达标</small></div>
        <div className={css.statLilac}><span>今日阅读</span><b className="num">{reading} 分钟</b></div>
        <div className={screen > edu.child.screenLimit ? css.statWarn : css.statPlain}><span>屏幕时间</span><b className="num">{screen} / {edu.child.screenLimit}</b><small>分钟</small></div>
      </div>

      <div className={css.tipBar} data-slot="tip-bar" role="note"><b>今日家长小贴士</b>{tip}</div>
      </div>

      <div className={`${css.cols} ${css.todayCols}`}>
        <TaskCard t={t} />
        <div className={css.stack}>
          <TodayHomework t={t} />
          <ScreenCard t={t} />
          <WeekCard t={t} />
        </div>
      </div>
    </>
  );
}

const TASK_FIELDS: Field[] = [
  { key: 'name', label: '打卡内容', type: 'text', required: true, hint: '具体、能做到，如「口算练习 10 分钟」' },
  { key: 'group', label: '类别', type: 'select', options: TASK_GROUPS },
  { key: 'stars', label: '完成得几颗星', type: 'number', min: 0, max: 10, step: 1, required: true },
  { key: 'tip', label: '小提示', type: 'text', wide: true, hint: '显示在打卡项下面' },
];

function TaskCard({ t }: { t: string }) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<KidTask | null>(null);
  const availableStars = starBalance(edu);
  const doneLog = (id: string) => edu.taskLogs.find((l) => l.date === t && l.taskId === id);

  const toggle = (task: KidTask) => updateEdu((e) => {
    const has = e.taskLogs.find((l) => l.date === t && l.taskId === task.id);
    if (has && starBalance(e) < has.stars) return {};
    return { taskLogs: has ? e.taskLogs.filter((l) => l !== has) : [...e.taskLogs, { id: uid('kl'), date: t, taskId: task.id, stars: task.stars }] };
  });
  const save = (task: KidTask) => updateEdu((e) => ({
    tasks: e.tasks.some((x) => x.id === task.id) ? e.tasks.map((x) => (x.id === task.id ? task : x)) : [...e.tasks, { ...task, startDate: t }],
  }));

  return (
    <section className={`card ${css.cardGap12}`}>
      <div className="card-head">
        <span className="card-title">今日打卡</span>
        <button type="button" className={css.small} aria-expanded={manage} onClick={() => { setManage((v) => !v); setEditing(null); setDraft(null); }}>{manage ? '完成' : '管理打卡项'}</button>
      </div>
      {!manage && <p className={css.hint}>孩子做完后自己来点，家长看一眼确认。星星可以在「星星奖励」里兑换。</p>}
      {edu.tasks.length === 0 && !draft && <p className={css.empty}>还没有打卡项，点「管理打卡项」添加</p>}

      <div className={css.taskGroups}>
      {TASK_GROUPS.map((g) => {
        const list = edu.tasks.filter((x) => x.group === g);
        if (!list.length) return null;
        return (
          <div key={g} className={css.group}>
            <div className={css.groupName}>{g}</div>
            {list.map((task) => editing === task.id ? (
              <div key={task.id} className={css.formBox}>
                <ItemForm title={`编辑：${task.name}`} fields={TASK_FIELDS} value={task} onSave={(v) => { save(v); setEditing(null); }} onCancel={() => setEditing(null)} />
              </div>
            ) : (
              <div key={task.id} className={css.task}>
                <div className={css.taskText}>
                  <div className={doneLog(task.id) ? css.taskDone : undefined}>{task.name}</div>
                  {task.tip && <div className={css.taskTip}>{task.tip}</div>}
                </div>
                <span className={css.stars} aria-label={`${task.stars} 颗星`}>{'★'.repeat(Math.min(task.stars, 5))}</span>
                {manage ? (
                  <>
                    <button type="button" className={css.small} onClick={() => setEditing(task.id)} aria-label={`编辑 ${task.name}`}>编辑</button>
                    <ConfirmButton ariaLabel={`删除 ${task.name}`} onConfirm={() => updateEdu((e) => ({
                      tasks: e.tasks.filter(x => x.id !== task.id),
                      archivedTasks: [...(e.archivedTasks ?? []), { ...task, endDate: doneLog(task.id) ? addDays(t, 1) : t }],
                    }))} />
                  </>
                ) : (
                  <button type="button" className={doneLog(task.id) ? css.checked : css.go} aria-pressed={Boolean(doneLog(task.id))}
                    disabled={!!doneLog(task.id) && availableStars < doneLog(task.id)!.stars}
                    title={doneLog(task.id) && availableStars < doneLog(task.id)!.stars ? '星星已使用，请先撤销兑换' : undefined}
                    aria-label={doneLog(task.id) ? `${task.name} 已完成，点击取消` : `${task.name} 打卡`} onClick={() => toggle(task)}>
                    {doneLog(task.id) ? <><Icon name="check" size={13} stroke={2.4} />完成</> : '打卡'}
                  </button>
                )}
              </div>
            ))}
          </div>
        );
      })}
      </div>

      {manage && (draft ? (
        <div className={css.formBox}>
          <ItemForm title="新建打卡项" fields={TASK_FIELDS} value={draft} saveLabel="添加" onSave={(v) => { save(v); setDraft(null); }} onCancel={() => setDraft(null)} />
        </div>
      ) : (
        <button type="button" className="btn primary" onClick={() => setDraft({ id: uid('kt'), name: '', group: '学习', stars: 1, tip: '' })}>+ 新建打卡项</button>
      ))}
    </section>
  );
}

function TodayHomework({ t }: { t: string }) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const list = homeworkOn(edu, t);
  const [subject, setSubject] = useState<Subject>('语文');
  const [text, setText] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    updateEdu((x) => ({ homework: [...x.homework, { id: uid('hw'), date: t, subject, content: text.trim(), done: false, checked: false }] }));
    setText('');
  };
  const flip = (id: string, k: 'done' | 'checked') => updateEdu((x) => ({ homework: x.homework.map((h) => (h.id === id ? { ...h, [k]: !h[k], checked: k === 'done' ? false : h.done && !h.checked } : h)) }));
  const done = list.filter((h) => h.done).length;

  return (
    <section className={`card yellow ${css.cardGap10}`}>
      <div className="card-head">
        <span className="card-title">今日作业</span>
        <span className={css.meta}>{done} / {list.length} 完成 · {list.filter((h) => h.checked).length} 已检查</span>
      </div>
      {list.map((h) => (
        <div key={h.id} className={css.hw}>
          <span className={`pill ${SUBJECT_TONE[h.subject]}`}>{h.subject}</span>
          <span className={`${css.hwText} ${h.done ? css.taskDone : ''}`}>{h.content}</span>
          <button type="button" className={h.done ? css.chipOn : css.chip} aria-pressed={h.done} onClick={() => flip(h.id, 'done')}>{h.done ? '已完成' : '完成'}</button>
          <button type="button" className={h.checked ? css.chipOn : css.chip} aria-pressed={h.checked} onClick={() => flip(h.id, 'checked')} disabled={!h.done}
            title={h.done ? undefined : '孩子完成后再检查'}>{h.checked ? '已检查' : '检查'}</button>
        </div>
      ))}
      {list.length === 0 && <p className={css.empty}>今天还没登记作业</p>}
      <form className={css.addRow} onSubmit={add}>
        <select className="input" value={subject} onChange={(e) => setSubject(e.target.value as Subject)} aria-label="科目">
          {SUBJECTS.map((x) => <option key={x}>{x}</option>)}
        </select>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="作业内容，如：练习册第 34 页" aria-label="作业内容" maxLength={60} />
        <button type="submit" className={css.round} aria-label="添加作业" disabled={!text.trim()}><Icon name="plus" size={16} stroke={2} /></button>
      </form>
    </section>
  );
}


function ScreenCard({ t }: { t: string }) {
  const edu = useStore((s) => s.edu);
  const updateEdu = useStore((s) => s.updateEdu);
  const v = edu.screen[t] ?? 0;
  const limit = edu.child.screenLimit;
  const set = (n: number) => updateEdu((e) => ({ screen: { ...e.screen, [t]: Math.max(0, Math.min(600, n)) } }));
  const over = v > limit;
  return (
    <section className={`card ${css.cardGap10}`}>
      <div className="card-head">
        <span className="card-title">屏幕时间</span>
        <span className={css.meta}>上限 {limit} 分钟 · 就寝 {edu.child.bedtime}</span>
      </div>
      <div className={css.screenRow}>
        <b className={`num ${over ? css.over : ''}`}>{v}</b><span>分钟</span>
        <div className={css.screenBtns}>
          <button type="button" className={css.chip} onClick={() => set(v - 15)} disabled={v === 0} aria-label="减 15 分钟">−15</button>
          <button type="button" className={css.chip} onClick={() => set(v + 15)} aria-label="加 15 分钟">+15</button>
          <button type="button" className={css.chip} onClick={() => set(v + 30)} aria-label="加 30 分钟">+30</button>
        </div>
      </div>
      <Bar pct={limit > 0 ? Math.min(100, (v / limit) * 100) : 100} color={over ? 'var(--pink-ink)' : 'var(--blue-strong)'} />
      <p className={css.hint}>{over ? `今天超出 ${v - limit} 分钟，明天可以约定少一点。` : '看动画、玩游戏等非学习用途。单次最好不超过 15 分钟，看完远眺休息一下。'}</p>
    </section>
  );
}

function WeekCard({ t }: { t: string }) {
  const edu = useStore((s) => s.edu);
  const week = eduWeek(edu, t);
  return (
    <section className={`card ${css.cardGap10}`}>
      <div className="card-head"><span className="card-title">本周打卡</span><span className={css.meta}>每天完成比例</span></div>
      <div className={css.week} role="img" aria-label={`本周打卡完成率：${week.map((d, i) => `周${WEEK_LABELS[i]} ${d.future ? '未到' : `${d.pct}%`}`).join('，')}`}>
        {week.map((d, i) => (
          <div key={d.date} className={d.date === t ? css.weekToday : undefined}>
            <span className="num">{d.future ? '' : `${d.pct}%`}</span>
            <i style={{ height: `${d.future ? 0 : Math.max(4, d.pct)}%`, background: d.pct >= 80 ? 'var(--blue-strong)' : 'var(--blue-line)' }} />
            <small>{WEEK_LABELS[i]}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

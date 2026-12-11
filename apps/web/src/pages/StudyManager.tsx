import { useMemo, useState } from 'react';
import type { StudyItem, StudyProject } from '@hqq/core';
import { ConfirmButton, ItemForm } from '../components/Form';
import { Icon } from '../components/Icon';
import type { Field } from '../lib/finSchema';
import { TONE_BAR } from '../lib/ui';
import { uid, useStore } from '../store/useStore';
import css from './StudyManager.module.css';

const TONES = [
  { value: 'blue', label: '淡蓝' },
  { value: 'pink', label: '粉色' },
  { value: 'yellow', label: '淡黄' },
  { value: 'lilac', label: '淡紫' },
] as const;

const PROJECT_FIELDS: Field[] = [
  { key: 'name', label: '项目名称', type: 'text', required: true, hint: '如：英语 B2 计划、今年读 12 本书' },
  { key: 'tag', label: '标签', type: 'text', hint: '如：语言、阅读、理财' },
  { key: 'tone', label: '颜色', type: 'select', choices: TONES },
  { key: 'unit', label: '计量单位', type: 'select', options: ['天', '节', '本', '章', '次', '小时'] },
  { key: 'total', label: '目标数量', type: 'number', min: 1, step: 1, required: true },
  { key: 'done', label: '已完成', type: 'number', min: 0, step: 1 },
  { key: 'note', label: '备注', type: 'text', wide: true, hint: '如：预计下月底完成' },
];

const newProject = (): StudyProject => ({ id: uid('sp'), name: '', tag: '', tone: 'blue', done: 0, total: 30, unit: '天', note: '' });

/** 学习项目 + 每日打卡项 的管理面板 */
export function StudyManager({ onClose }: { onClose: () => void }) {
  const wb = useStore((s) => s.wb);
  const upsertProject = useStore((s) => s.upsertProject);
  const deleteProject = useStore((s) => s.deleteProject);
  const upsertStudyItem = useStore((s) => s.upsertStudyItem);
  const deleteStudyItem = useStore((s) => s.deleteStudyItem);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftProject, setDraftProject] = useState<StudyProject | null>(null);
  const [draftItem, setDraftItem] = useState<StudyItem | null>(null);

  const itemFields = useMemo<Field[]>(() => [
    { key: 'title', label: '打卡内容', type: 'text', required: true, hint: '如：英语听力、阅读 20 页' },
    { key: 'projectId', label: '属于哪个项目', type: 'select', choices: wb.projects.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'minutes', label: '每次大约', type: 'number', min: 1, max: 600, step: 1, suffix: '分钟', required: true, hint: '打卡时按这个时长计入学习时间' },
    { key: 'meta', label: '说明', type: 'text', wide: true, hint: '显示在打卡项下面的小字' },
  ], [wb.projects]);

  const newItem = (): StudyItem => ({ id: uid('si'), projectId: wb.projects[0]?.id ?? '', title: '', minutes: 30, meta: '' });
  const projectName = (id: string) => wb.projects.find((p) => p.id === id)?.name ?? '（项目已删除）';

  const closeForms = () => { setEditing(null); setDraftProject(null); setDraftItem(null); };

  return (
    <section className={`card ${css.panel}`} aria-label="管理学习项目和打卡项">
      <div className="card-head">
        <span className="card-title">管理学习项目和每日打卡项</span>
        <button type="button" className="btn" onClick={onClose}>完成</button>
      </div>
      <p className={css.desc}>先建学习项目（长期目标），再给它加每日打卡项（每天要做的小事）。删除项目会一起删除它的打卡项，但过去的打卡记录和笔记会保留。</p>

      <div className={css.cols}>
        {/* ---- 学习项目 ---- */}
        <div className={css.col}>
          <div className={css.colHead}>
            <b>学习项目</b>
            {!draftProject && <button type="button" className="btn primary" onClick={() => { closeForms(); setDraftProject(newProject()); }}>+ 新建项目</button>}
          </div>
          {draftProject && (
            <div className={css.formBox}>
              <ItemForm title="新建学习项目" fields={PROJECT_FIELDS} value={draftProject} saveLabel="添加"
                onSave={(p) => { upsertProject(p); setDraftProject(null); }} onCancel={() => setDraftProject(null)} />
            </div>
          )}
          {wb.projects.length === 0 && !draftProject && <div className={css.empty}>还没有学习项目</div>}
          <ul className={css.list}>
            {wb.projects.map((p) => editing === p.id ? (
              <li key={p.id} className={css.formBox}>
                <ItemForm title={`编辑：${p.name}`} fields={PROJECT_FIELDS} value={p} onSave={(v) => { upsertProject(v); setEditing(null); }} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <li key={p.id} className={css.row}>
                <span className={css.dot} data-slot="check-circle" style={{ background: TONE_BAR[p.tone] }} />
                <div className={css.main}>
                  <div className={css.title}>{p.name}{p.tag && <span className={`pill tone-${p.tone}`}>{p.tag}</span>}</div>
                  <div className={css.sub}>{p.done} / {p.total} {p.unit} · {wb.studyItems.filter((i) => i.projectId === p.id).length} 个打卡项</div>
                </div>
                <button type="button" className={css.ghost} onClick={() => { closeForms(); setEditing(p.id); }} aria-label={`编辑项目 ${p.name}`}>编辑</button>
                <ConfirmButton ariaLabel={`删除项目 ${p.name}`} onConfirm={() => deleteProject(p.id)} />
              </li>
            ))}
          </ul>
        </div>

        {/* ---- 每日打卡项 ---- */}
        <div className={css.col}>
          <div className={css.colHead}>
            <b>每日打卡项</b>
            {!draftItem && (
              <button type="button" className="btn primary" disabled={wb.projects.length === 0}
                title={wb.projects.length === 0 ? '先新建一个学习项目' : undefined}
                onClick={() => { closeForms(); setDraftItem(newItem()); }}>+ 新建打卡项</button>
            )}
          </div>
          {draftItem && (
            <div className={css.formBox}>
              <ItemForm title="新建每日打卡项" fields={itemFields} value={draftItem} saveLabel="添加"
                onSave={(it) => { upsertStudyItem(it); setDraftItem(null); }} onCancel={() => setDraftItem(null)} />
            </div>
          )}
          {wb.studyItems.length === 0 && !draftItem && (
            <div className={css.empty}>{wb.projects.length === 0 ? '先在左边新建一个学习项目，再来添加打卡项' : '还没有每日打卡项'}</div>
          )}
          <ul className={css.list}>
            {wb.studyItems.map((it) => editing === it.id ? (
              <li key={it.id} className={css.formBox}>
                <ItemForm title={`编辑：${it.title}`} fields={itemFields} value={it} onSave={(v) => { upsertStudyItem(v); setEditing(null); }} onCancel={() => setEditing(null)} />
              </li>
            ) : (
              <li key={it.id} className={css.row}>
                <Icon name="study" size={18} />
                <div className={css.main}>
                  <div className={css.title}>{it.title}</div>
                  <div className={css.sub}>{projectName(it.projectId)} · 约 {it.minutes} 分钟</div>
                </div>
                <button type="button" className={css.ghost} onClick={() => { closeForms(); setEditing(it.id); }} aria-label={`编辑打卡项 ${it.title}`}>编辑</button>
                <ConfirmButton ariaLabel={`删除打卡项 ${it.title}`} onConfirm={() => deleteStudyItem(it.id)} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

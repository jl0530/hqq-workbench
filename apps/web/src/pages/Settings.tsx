import { createEmptyWorkbench, createEmptyEducation } from '@hqq/core';
import { useEffect, useState } from 'react';
import { ConfirmButton } from '../components/Form';
import { Icon } from '../components/Icon';
import { downloadBackup, readBackup, type BackupFile } from '../lib/backup';
import {
  grantPermission, nextDueAt, pickFolder, requestPersistentStorage, runBackup, setEnabled, setIntervalDays,
  supportsFolderBackup, useBackup,
} from '../store/autoBackup';
import { setTheme, THEMES, useTheme } from '../lib/theme';
import { PET_INFO, PET_NAME_MAX, resetPetNames, setPetName, usePetNames, type PetKey } from '../lib/petNames';
import { PETS } from '../components/Pets';
import { clearCloudSettings } from '../lib/cloudSession';
import { beforeRestore, hasRestoreSnapshot, useStore } from '../store/useStore';
import css from './Settings.module.css';

const fmtTime = (iso?: string | number) =>
  iso ? new Date(iso).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export default function Settings() {
  return (
    <>
      <header className="page-head">
        <div>
          <div className="page-sub">红旗旗工作台 · HQQ Workbench</div>
          <h1 className="page-title">设置</h1>
        </div>
      </header>
      {/* 三栏：备份与存储 / 外观与示例数据 / 小动物名字，宽屏一屏放下 */}
      <div className={css.cols}>
        <div className={css.side}>
          <AutoBackupCard />
          <ManualBackupCard />
          <StorageCard />
        </div>
        <div className={css.side}>
          <ThemeCard />
          <CloudCard />
          <DemoDataCard />
        </div>
        <div className={css.side}>
          <PetNamesCard />
        </div>
      </div>
    </>
  );
}

/* ---------- 自动备份 ---------- */

function AutoBackupCard() {
  const { settings, folder, folderName, running } = useBackup();
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState('');
  const supported = supportsFolderBackup();
  const due = nextDueAt(settings);

  const act = async (fn: () => Promise<boolean>, okText: string) => {
    setBusy(true);
    setFlash('');
    const ok = await fn();
    setBusy(false);
    if (ok) setFlash(okText);
  };

  return (
    <section className="card">
      <div className="card-head">
        <span className="card-title">自动备份</span>
        <label className={css.switch}>
          <input type="checkbox" role="switch" checked={settings.enabled} onChange={(e) => void setEnabled(e.target.checked)} />
          <span aria-hidden="true" />
          {settings.enabled ? '已开启' : '已关闭'}
        </label>
      </div>
      <p className={css.desc}>
        按设定的周期，把工作台和财智的全部数据保存成一个备份文件，放到你选择的文件夹里。
        建议选网盘同步的文件夹（如 OneDrive、坚果云），这样电脑出问题也不会丢。
      </p>

      {!supported ? (
        <div className={css.warn}>
          当前浏览器不支持写入指定文件夹。请用 Chrome 或 Edge 打开（安装到桌面后的窗口也可以），或者使用右侧的「导出备份」手动保存。
        </div>
      ) : (
        <>
          <div className={css.step}>
            <span className={`num ${css.stepNo}`}>1</span>
            <div className={css.stepBody}>
              <div className={css.stepTitle}>备份文件存放位置</div>
              {folder === 'none' && <div className={css.stepHint}>还没有选择。选好后会立即做第一次备份。</div>}
              {folder !== 'none' && (
                <div className={css.folder}>
                  <Icon name="folder" size={18} />
                  <b>{folderName}</b>
                  {folder === 'granted' && <span className="pill tone-blue">可以写入</span>}
                  {folder === 'needs-permission' && <span className="pill tone-yellow">需要重新允许访问</span>}
                </div>
              )}
              <p className={css.small}>出于安全原因，浏览器只显示文件夹名称，不显示完整路径。</p>
              <div className={css.btnRow}>
                <button type="button" className={`btn ${folder === 'none' ? 'primary' : ''}`} disabled={busy} onClick={() => void act(pickFolder, '已选好文件夹，并完成第一次备份。')}>
                  {folder === 'none' ? '选择文件夹…' : '更换文件夹…'}
                </button>
                {folder === 'needs-permission' && (
                  <button type="button" className="btn primary" disabled={busy} onClick={() => void act(grantPermission, '已重新允许访问。')}>允许访问</button>
                )}
              </div>
            </div>
          </div>

          <div className={css.step}>
            <span className={`num ${css.stepNo}`}>2</span>
            <div className={css.stepBody}>
              <div className={css.stepTitle} id="interval-label">备份周期</div>
              <div className={css.days} data-slot="pill-tabs" role="radiogroup" aria-labelledby="interval-label">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <button key={d} type="button" role="radio" aria-checked={settings.intervalDays === d}
                    className={settings.intervalDays === d ? css.dayOn : undefined} onClick={() => void setIntervalDays(d)}>
                    {d === 1 ? '每天' : `${d} 天`}
                  </button>
                ))}
              </div>
              <p className={css.small}>同一天的自动备份会覆盖成一个文件，文件名如 hqq-backup-20261210.json；旧文件不会被删除。</p>
            </div>
          </div>

          <div className={css.status} role="status">
            <div><span>上次备份</span><b>{settings.lastSuccessAt ? `${fmtTime(settings.lastSuccessAt)} · ${settings.lastFile}` : '还没有'}</b></div>
            <div><span>下次备份</span><b>{!settings.enabled ? '自动备份已关闭' : folder !== 'granted' ? '选好文件夹并允许访问后开始' : due <= Date.now() ? '马上' : fmtTime(due)}</b></div>
            {settings.lastError && <div className={css.error}><span>上次失败</span><b>{fmtTime(settings.lastErrorAt)} · {settings.lastError}</b></div>}
          </div>

          <div className={css.btnRow}>
            {flash && <span className={css.ok}>{flash}</span>}
            <button type="button" className="btn" disabled={folder !== 'granted' || running || busy}
              onClick={() => void act(() => runBackup('manual'), '已备份到文件夹。')}>{running ? '正在备份…' : '立即备份一次'}</button>
          </div>
          <p className={css.small}>应用打开时会按周期自动备份（每 30 分钟检查一次）。关闭应用期间不会备份，下次打开时补上。</p>
        </>
      )}
    </section>
  );
}

/* ---------- 手动备份与恢复 ---------- */

function CloudCard() {
  const [message, setMessage] = useState('');
  const clear = () => {
    try {
      if (clearCloudSettings()) {
        setMessage('当前标签页的云端配置已清除。');
        return;
      }
    } catch { /* 存储不可访问 */ }
    setMessage('无法确认清除结果，请检查浏览器存储权限。');
  };
  return <section className="card">
    <div className="card-head"><span className="card-title">云端模型</span></div>
    <p className={css.desc}>识图、树洞和语音的 API Key 仅用于当前标签页会话。其他已打开的标签页需单独清除。</p>
    <button type="button" className="btn" onClick={clear}>清除本页云端配置和密钥</button>
    {message && <p role="status">{message}</p>}
  </section>;
}

export function ManualBackupCard({ rescue = false }: { rescue?: boolean }) {
  const wb = useStore((s) => s.wb);
  const fin = useStore((s) => s.fin);
  const edu = useStore((s) => s.edu);
  const importBackup = useStore((s) => s.importBackup);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  useEffect(() => {
    if (!hasPrevious) void hasRestoreSnapshot().then(setHasPrevious).catch(() => {});
  }, [wb, edu, fin, hasPrevious]);
  const exportPrevious = async () => {
    setBusy(true);
    try {
      const previous = await beforeRestore();
      if (!previous) throw new Error('找不到恢复前快照');
      downloadBackup(previous.wb, previous.fin, previous.edu);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : '读取快照失败' });
    } finally {
      setBusy(false);
    }
  };
  const restore = async (backup: BackupFile) => {
    setBusy(true);
    setMsg(null);
    try {
      await importBackup(backup);
      setHasPrevious(true);
      setPending(null);
      setMsg({ ok: true, text: '已恢复备份。可导出恢复前的数据，下一次恢复将替换该快照。' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : '恢复失败，未覆盖本机数据。' });
    } finally {
      setBusy(false);
    }
  };
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPending(await readBackup(file));
      setMsg(null);
    } catch (e) {
      setPending(null);
      setMsg({ ok: false, text: e instanceof Error ? e.message : '读取失败' });
    }
  };

  return (
    <section className="card">
      <div className="card-head"><span className="card-title">手动备份与恢复</span></div>
      <p className={css.desc}>导出的文件保存到浏览器的下载文件夹。恢复会覆盖备份中包含的模块。重置或恢复前自动留存一份快照，可通过下方恢复前数据按钮导出。</p>
      <div className={`${css.btnRow} ${css.btnRowStart}`}>
        {!rescue && <button type="button" className="btn" onClick={() => { downloadBackup(wb, fin, edu); setMsg({ ok: true, text: '备份文件已下载。' }); }}>导出备份</button>}
        <label className="btn">
          从备份恢复…
          <input type="file" disabled={busy} accept="application/json,.json" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      {hasPrevious && <button type="button" className="card-link" disabled={busy}
        onClick={() => void exportPrevious()}>导出上次恢复前的数据</button>}
      {pending && (
        <div className={css.confirm} role="alert">
          <div>这个备份导出于 <b>{new Date(pending.exportedAt).toLocaleString('zh-CN')}</b>，包含 {pending.wb.diary.length} 篇日记、{pending.fin.expenses.length} 笔记账。{rescue ? '救援将保留损坏的原始数据并重新加载页面，需完整备份。随后' : '操作将替换上次快照并保留当前快照，随后'}<b>覆盖</b>{pending.edu ? '全部三个模块。' : '工作台和财智。此旧备份不含子女教育记录，将保留本机教育数据。'}</div>
          <div className={css.btnRow}>
            <button type="button" className="btn" disabled={busy} onClick={() => setPending(null)}>取消</button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => void restore(pending)}>{busy ? '正在恢复…' : '确认恢复'}</button>
          </div>
        </div>
      )}
      {msg && <p className={msg.ok ? css.ok : css.errText} role="status">{msg.text}</p>}
    </section>
  );
}

/* ---------- 演示数据 ---------- */

function DemoDataCard() {
  const wb = useStore((s) => s.wb);
  const resetWorkbench = useStore((s) => s.resetWorkbench);
  const [msg, setMsg] = useState('');
  // 演示数据使用固定编号（如 dy-1、sp-en），用户新建的编号带时间戳
  const isDemo = wb.diary.some((d) => d.id === 'dy-1') || wb.projects.some((p) => p.id === 'sp-en');
  const edu = useStore(s => s.edu);
  const isEmpty = JSON.stringify(wb) === JSON.stringify(createEmptyWorkbench()) &&
    JSON.stringify(edu) === JSON.stringify(createEmptyEducation());
  return (
    <section className="card">
      <div className="card-head"><span className="card-title">工作台数据</span></div>
      <p className={css.desc}>
        {isDemo ? '当前含演示记录，可能同时有个人数据。' : isEmpty ? '工作台是空的，可以开始记录了。' : '工作台里是你自己的数据。'}
        清空或换回演示均会覆盖工作台和子女教育，包括 {wb.diary.length} 篇日记、{edu.homework.length} 条作业。财智的数据在「财智录入 → 参数与重置」里单独清空。
      </p>
      <p className={css.small}>操作前建议先点上面的「导出备份」留一份。</p>
      <div className={`${css.btnRow} ${css.btnRowStart}`}>
        {!isEmpty && (
          <ConfirmButton className="btn" label="清空工作台数据" confirmLabel="确认清空？再点一次"
            onConfirm={() => { resetWorkbench('empty'); setMsg('已请求清空，请检查保存状态。'); }} />
        )}
        {!isDemo && (
          <ConfirmButton className="btn" label="换回演示数据" confirmLabel={isEmpty ? '确认换回？再点一次' : '会覆盖你的数据，确认？'}
            onConfirm={() => { resetWorkbench('demo'); setMsg('已请求恢复演示，请检查保存状态。'); }} />
        )}
      </div>
      {msg && <p className={css.ok} role="status">{msg}</p>}
    </section>
  );
}

/* ---------- 本机存储 ---------- */

function StorageCard() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => { if (e.usage != null) setUsage(`${(e.usage / 1024 / 1024).toFixed(1)} MB`); });
  }, []);
  return (
    <section className="card">
      <div className="card-head"><span className="card-title">本机存储</span></div>
      <div className={css.status}>
        <div><span>防清理保护</span><b>{persisted == null ? '浏览器不支持' : persisted ? '已开启' : '未开启'}</b></div>
        {usage && <div><span>已用空间</span><b className="num">{usage}</b></div>}
      </div>
      <p className={css.small}>开启后，浏览器在磁盘紧张时不会自动清理本应用的数据。安装到桌面后通常会直接批准。</p>
      {persisted === false && (
        <div className={`${css.btnRow} ${css.btnRowStart}`}>
          <button type="button" className="btn" onClick={() => void requestPersistentStorage().then((v) => setPersisted(Boolean(v)))}>开启防清理保护</button>
        </div>
      )}
    </section>
  );
}

/* ---------- 界面风格 ---------- */
function ThemeCard() {
  const theme = useTheme();
  return (
    <section className="card">
      <div className="card-head"><span className="card-title">界面风格</span></div>
      <div className={css.themes} role="radiogroup" aria-label="界面风格">
        {THEMES.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={theme === t.key}
            className={`${css.themeOpt} ${theme === t.key ? css.themeOn : ''}`} onClick={() => setTheme(t.key)}>
            <span className={`${css.swatch} ${t.key === 'sketch' ? css.swSketch : css.swDefault}`} aria-hidden="true"><i /><i /><i /></span>
            <b>{t.name}</b>
            <small>{t.desc}</small>
          </button>
        ))}
      </div>
      <p className={css.small}>只改变外观，数据不受影响；侧栏底部也有快捷开关。</p>
    </section>
  );
}

/* ---------- 小动物的名字（手账风里的四只小猫和一只小狗） ---------- */

function PetNamesCard() {
  const names = usePetNames();
  const [draft, setDraft] = useState(names);
  useEffect(() => setDraft(names), [names]);
  const isDefault = PET_INFO.every((p) => names[p.key] === p.name);

  const change = (key: PetKey, v: string) => {
    setDraft((d) => ({ ...d, [key]: v }));
    if (v.trim()) setPetName(key, v); // 留空时先不存，离开输入框再恢复默认名
  };
  const blur = (key: PetKey) => {
    if (!draft[key].trim()) setPetName(key, '');
    setDraft(names);
  };

  return (
    <section className="card">
      <div className="card-head">
        <span className="card-title">小动物的名字</span>
        {!isDefault && <button type="button" className="card-link" onClick={resetPetNames}>恢复默认</button>}
      </div>
      <div className={css.pets}>
        {PET_INFO.map((p) => {
          const Art = PETS.find((x) => x.key === p.key)!.Art;
          const id = `pet-name-${p.key}`;
          return (
            <div key={p.key} className={css.petRow}>
              <span className={css.petArt} aria-hidden="true"><Art /></span>
              <label htmlFor={id} className={css.petBreed}>{p.breed}</label>
              <input id={id} className="input" value={draft[p.key]} maxLength={PET_NAME_MAX} placeholder={p.name}
                onChange={(e) => change(p.key, e.target.value)} onBlur={() => blur(p.key)} />
            </div>
          );
        })}
      </div>
      <p className={css.small}>改完立即生效，点小动物时它会用新名字说话。最多 {PET_NAME_MAX} 个字，留空恢复默认名。只在手账风里出现。</p>
    </section>
  );
}

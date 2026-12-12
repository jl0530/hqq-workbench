/**
 * 语音输入按钮：点一下开始说，再点一下结束。说话时把临时文字实时显示在按钮旁边，
 * 每说完一句就把定下来的文字插到输入框的光标处（不覆盖已有内容）。
 *
 * 用法：<VoiceInput target={ref} value={body} onChange={setBody} />，target 指向对应的 textarea / input。
 * 默认本机识别（声音不出本机）；云端识别只有用户在这里的设置里填了接口并选中时才会用。
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ASR_CACHE, CLOUD_ASR_PRESETS, LOCAL_DOWNLOAD_MB, hostOf, loadVoiceConfig, localModelReady, markLocalModelReady, saveVoiceConfig,
  type CloudAsrConfig, type VoiceConfig,
} from '../lib/voice/voiceConfig';
import { finishSentence, insertText, micSupported, startCloud, startLocal, type VoiceEvent, type VoiceSession } from '../lib/voice/voiceEngine';
import css from './VoiceInput.module.css';

type Status =
  | { s: 'idle' }
  | { s: 'confirm' }
  | { s: 'download'; loaded: number; total: number }
  | { s: 'loading' }
  | { s: 'listening' }
  | { s: 'transcribing' }
  | { s: 'error'; message: string };

interface Props {
  target: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

const mb = (n: number) => (n / 1048576).toFixed(0);

export default function VoiceInput({ target, value, onChange, className }: Props) {
  const [status, setStatus] = useState<Status>({ s: 'idle' });
  const [partial, setPartial] = useState('');
  const [config, setConfig] = useState<VoiceConfig>(loadVoiceConfig);
  const [showSettings, setShowSettings] = useState(false);
  const session = useRef<VoiceSession | null>(null);
  const valueRef = useRef(value);
  const caretRef = useRef(0);
  const touched = useRef(false);
  const onChangeRef = useRef(onChange);
  valueRef.current = value;
  onChangeRef.current = onChange;

  // 用户点过、打过字的输入框才按光标位置插入；没碰过就接在末尾
  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const mark = () => { touched.current = true; };
    el.addEventListener('focus', mark);
    el.addEventListener('pointerdown', mark);
    return () => { el.removeEventListener('focus', mark); el.removeEventListener('pointerdown', mark); };
  }, [target]);

  // 离开页面（比如点了「完成」）时停止录音，不再改输入框
  useEffect(() => () => { session.current?.cancel(); session.current = null; }, []);

  const active = status.s === 'download' || status.s === 'loading' || status.s === 'listening' || status.s === 'transcribing';

  const placeCaret = () => {
    const el = target.current;
    if (!el || window.matchMedia?.('(pointer: coarse)').matches) return; // 手机上不弹键盘
    const c = caretRef.current;
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(c, c); });
  };

  const onEvent = (e: VoiceEvent) => {
    switch (e.type) {
      case 'progress': setStatus({ s: 'download', loaded: e.loaded, total: e.total }); break;
      case 'loading': setStatus({ s: 'loading' }); break;
      case 'listening': setStatus({ s: 'listening' }); break;
      case 'transcribing': setStatus({ s: 'transcribing' }); break;
      case 'partial': setPartial(e.text); break;
      case 'final': {
        setPartial('');
        const r = insertText(valueRef.current, caretRef.current, finishSentence(e.text));
        valueRef.current = r.value;
        caretRef.current = r.caret;
        onChangeRef.current(r.value);
        break;
      }
      case 'done':
        session.current = null;
        setPartial('');
        setStatus({ s: 'idle' });
        placeCaret();
        break;
      case 'error':
        session.current = null;
        setPartial('');
        setStatus({ s: 'error', message: e.message });
        break;
    }
  };

  const begin = () => {
    if (!micSupported()) { setStatus({ s: 'error', message: '这个浏览器不能用麦克风（需要 https 或本机地址打开）。' }); return; }
    const el = target.current;
    const len = valueRef.current.length;
    caretRef.current = el && touched.current ? Math.min(el.selectionEnd ?? len, len) : len;
    setPartial('');
    setShowSettings(false);
    if (config.engine === 'cloud' && config.cloud) {
      setStatus({ s: 'loading' });
      session.current = startCloud(config.cloud, onEvent);
    } else {
      setStatus({ s: 'loading' });
      session.current = startLocal(onEvent);
    }
  };

  const toggle = () => {
    if (session.current) {
      if (status.s === 'listening') session.current.stop();
      else { session.current.cancel(); }
      return;
    }
    if (config.engine === 'local' && !localModelReady()) { setStatus({ s: 'confirm' }); return; }
    begin();
  };

  const label = active ? (status.s === 'listening' ? '结束语音输入' : '取消') : '语音输入';
  const cloudHost = config.cloud ? hostOf(config.cloud.baseUrl) : '';

  let line: ReactNode = null;
  if (status.s === 'download') {
    const pct = status.total ? Math.round((status.loaded / status.total) * 100) : 0;
    line = (
      <span className={css.progress}>
        正在准备语音模型 {mb(status.loaded)} / {mb(status.total)} MB
        <span className={css.track}><span className={css.fill} style={{ width: `${pct}%` }} /></span>
      </span>
    );
  } else if (status.s === 'loading') line = <span className={css.hint}>{config.engine === 'cloud' ? '正在打开麦克风…' : '正在准备语音识别…'}</span>;
  else if (status.s === 'listening') {
    line = partial
      ? <span className={css.partial}>{partial}<span className={css.caret} /></span>
      : <span className={css.hint}>{config.engine === 'cloud' ? `正在录音，说完点一下话筒发给 ${cloudHost} 识别` : '在听呢，说吧～ 说完点一下话筒'}</span>;
  } else if (status.s === 'transcribing') line = <span className={css.hint}>正在由 {cloudHost} 识别…</span>;
  else if (status.s === 'error') line = <span className={css.error} role="alert">{status.message}</span>;
  else if (config.engine === 'cloud') line = <span className={css.hint}>云端识别 · {cloudHost}</span>;

  return (
    <div className={`${css.wrap} ${className ?? ''}`}>
      <div className={css.bar}>
        <button
          type="button"
          className={`btn ${css.mic}`}
          data-on={status.s === 'listening' || undefined}
          data-busy={status.s === 'download' || status.s === 'loading' || status.s === 'transcribing' || undefined}
          aria-label={label}
          aria-pressed={status.s === 'listening'}
          title={label}
          onClick={toggle}
        >
          {active && status.s !== 'listening' ? <Spinner /> : <MicIcon />}
        </button>
        <div className={css.line} aria-live="polite">{line}</div>
        <button type="button" className={css.gear} aria-label="语音输入设置" aria-expanded={showSettings} title="语音输入设置" onClick={() => setShowSettings((v) => !v)} disabled={active}>
          <GearIcon />
        </button>
      </div>

      {status.s === 'confirm' && (
        <div className={css.panel}>
          <p>第一次用语音输入，需要下载本机识别模型（约 {LOCAL_DOWNLOAD_MB} MB，建议连 Wi-Fi）。下载后存在这台设备上，断网也能用，说的话不会发到任何地方。</p>
          <div className={css.row}>
            <button type="button" className="btn" onClick={() => setStatus({ s: 'idle' })}>先不用</button>
            <button type="button" className="btn primary" onClick={begin}>下载并开始</button>
          </div>
        </div>
      )}

      {showSettings && !active && (
        <VoiceSettings
          config={config}
          onSave={(c) => { saveVoiceConfig(c); setConfig(c); setShowSettings(false); setStatus({ s: 'idle' }); }}
          onCancel={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

function VoiceSettings({ config, onSave, onCancel }: { config: VoiceConfig; onSave: (c: VoiceConfig) => void; onCancel: () => void }) {
  const [engine, setEngine] = useState(config.engine);
  const [cloud, setCloud] = useState<CloudAsrConfig>(config.cloud ?? { preset: 'siliconflow', baseUrl: CLOUD_ASR_PRESETS[0]!.baseUrl, model: CLOUD_ASR_PRESETS[0]!.model, apiKey: '' });
  const [cleared, setCleared] = useState(false);
  const preset = CLOUD_ASR_PRESETS.find((p) => p.id === cloud.preset) ?? CLOUD_ASR_PRESETS[CLOUD_ASR_PRESETS.length - 1]!;
  const cloudOk = !!(cloud.baseUrl.trim() && cloud.model.trim() && cloud.apiKey.trim());

  const pickPreset = (id: string) => {
    const p = CLOUD_ASR_PRESETS.find((x) => x.id === id)!;
    setCloud((c) => ({ ...c, apiKey: '', preset: id, baseUrl: p.baseUrl || c.baseUrl, model: p.model || '' }));
  };

  const clearLocal = async () => {
    try { await caches.delete(ASR_CACHE); } catch { /* 无所谓 */ }
    markLocalModelReady(false);
    setCleared(true);
  };

  return (
    <div className={css.panel}>
      <div className={css.choices} role="radiogroup" aria-label="识别方式">
        <label className={css.choice}>
          <input type="radio" name="voice-engine" checked={engine === 'local'} onChange={() => setEngine('local')} />
          <span><b>本机识别</b>（推荐）<small>在这台设备上识别，断网也能用，说的话不会发出去。第一次用要下载约 {LOCAL_DOWNLOAD_MB} MB。</small></span>
        </label>
        <label className={css.choice}>
          <input type="radio" name="voice-engine" checked={engine === 'cloud'} onChange={() => setEngine('cloud')} />
          <span><b>云端识别</b><small>用你自己的 API Key。说完后录音会发给你选的服务商识别，要联网，可能产生费用。</small></span>
        </label>
      </div>

      {engine === 'cloud' && (
        <div className={css.fields}>
          <label>服务商
            <select className="input" value={preset.id} onChange={(e) => pickPreset(e.target.value)}>
              {CLOUD_ASR_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>接口地址
            <input className="input" value={cloud.baseUrl} placeholder="https://…/v1" onChange={(e) => setCloud({ ...cloud, apiKey: '', baseUrl: e.target.value })} />
          </label>
          <label>模型
            <input className="input" value={cloud.model} placeholder="服务商的语音识别模型名" onChange={(e) => setCloud({ ...cloud, model: e.target.value })} />
          </label>
          <label>API Key
            <input className="input" type="password" autoComplete="off" value={cloud.apiKey} onChange={(e) => setCloud({ ...cloud, apiKey: e.target.value })} />
          </label>
          {preset.hint && <small className={css.note}>{preset.hint}</small>}
          <small className={css.warn}>选了云端识别后，每次说的话都会录音发给 {hostOf(cloud.baseUrl) || '你填的服务商'}。API Key 仅用于当前标签页会话，不进备份文件。</small>
        </div>
      )}

      <div className={css.row}>
        {engine === 'local' && localModelReady() && !cleared && (
          <button type="button" className={css.link} onClick={() => void clearLocal()}>删除已下载的本机模型</button>
        )}
        {cleared && <small className={css.note}>已删除，下次用语音时会重新下载。</small>}
        <span className={css.grow} />
        <button type="button" className="btn" onClick={onCancel}>取消</button>
        <button type="button" className="btn primary" disabled={engine === 'cloud' && !cloudOk} onClick={() => onSave({ engine, cloud: cloudOk ? cloud : config.cloud })}>保存</button>
      </div>
    </div>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

function Spinner() {
  return <span className={css.spinner} aria-hidden="true" />;
}

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type { DiaryEntry } from '@hqq/core';
import { hostOf, type AiConfig } from '../lib/aiVision';
import {
  CHAT_PRESETS, loadHistory, loadOwnChatConfig, providerName, resolveChatConfig, saveHistory,
  saveOwnChatConfig, streamChat, systemPrompt, type ChatMsg,
} from '../lib/treeChat';
import css from './TreeHollow.module.css';

const DIARY_N = 5;
const CONTEXT_N = 20;
const GREETING = '我在这儿，安安静静地听着。今天心里有什么，开心的、委屈的、说不清的，都可以悄悄告诉我。';

/** 心情树洞：日记本页面最下方，和大模型聊心事 */
export default function TreeHollow({ diary }: { diary: DiaryEntry[] }) {
  const [resolved, setResolved] = useState(resolveChatConfig);
  const [msgs, setMsgs] = useState<ChatMsg[]>(loadHistory);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [consent, setConsent] = useState<typeof resolved>(null);
  const useDiary = !!resolved && consent === resolved;
  const [askDiary, setAskDiary] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);
  const stickBottomRef = useRef(true);
  const [showJumpBottom, setShowJumpBottom] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // 别的页面（识图模型设置）改了配置，回到这里时重新读取
  useEffect(() => {
    const sync = () => {
      const next = resolveChatConfig();
      setResolved(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
      setAskDiary(false);
    };
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('focus', sync); };
  }, []);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => { if (!busy) saveHistory(msgs); }, [msgs, busy]);
  useEffect(() => {
    const el = listRef.current;
    if (!el || showSettings) return;
    if (stickBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setShowJumpBottom(false);
    }
  }, [msgs, showSettings]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    stickBottomRef.current = near;
    setShowJumpBottom(!near && msgs.length > 0);
  };

  const jumpToBottom = () => {
    const el = listRef.current;
    if (!el) return;
    stickBottomRef.current = true;
    el.scrollTop = el.scrollHeight;
    setShowJumpBottom(false);
  };

  const provider = resolved ? providerName(resolved.cfg) : '';
  const host = resolved ? hostOf(resolved.cfg.baseUrl) : '';

  const run = async (history: ChatMsg[]) => {
    if (!resolved) return;
    const reqId = ++reqIdRef.current;
    const targetAt = Date.now();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    stickBottomRef.current = true;
    setBusy(true);
    setMsgs([...history, { role: 'assistant', content: '', at: targetAt }]);
    const patchTarget = (fn: (m: ChatMsg) => ChatMsg) => {
      if (reqIdRef.current !== reqId) return;
      setMsgs((list) => {
        const idx = list.findIndex((x) => x.role === 'assistant' && x.at === targetAt);
        if (idx < 0) return list;
        const copy = [...list];
        copy[idx] = fn(copy[idx]!);
        return copy;
      });
    };
    try {
      const context = toContext(history);
      const text = await streamChat(resolved.cfg, systemPrompt(useDiary ? diary.slice(0, DIARY_N) : null), context,
        (piece) => patchTarget((m) => ({ ...m, content: m.content + piece })), ctrl.signal);
      if (reqIdRef.current === reqId && !text.trim()) {
        patchTarget((m) => ({ ...m, content: '（大树没有回应，可以再说一次试试）', error: true }));
      }
    } catch (e) {
      if (reqIdRef.current !== reqId) return;
      if ((e as Error).name === 'AbortError') {
        patchTarget((m) => (m.content ? { ...m, content: `${m.content}…（已停止）` } : { ...m, content: '（已停止）', error: true }));
      } else {
        patchTarget((m) => ({ ...m, content: (e as Error).message || '出了点问题，请稍后再试', error: true }));
      }
    } finally {
      if (reqIdRef.current === reqId) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  const send = (ev?: FormEvent) => {
    ev?.preventDefault();
    const text = draft.trim();
    if (!text || busy || !resolved) return;
    setDraft('');
    void run([...msgs, { role: 'user', content: text, at: Date.now() }]);
  };

  const retry = () => {
    if (busy) return;
    // 去掉最后一条出错的回复，重新发送
    const lastUser = msgs.map((m) => m.role).lastIndexOf('user');
    if (lastUser >= 0) void run(msgs.slice(0, lastUser + 1));
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const clear = () => {
    reqIdRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setShowJumpBottom(false);
    stickBottomRef.current = true;
    setMsgs([]);
    saveHistory([]);
  };

  const toggleDiary = () => {
    if (useDiary) { setConsent(null); setAskDiary(false); } else setAskDiary(true);
  };

  return (
    <section className={css.hollow} aria-labelledby="tree-hollow-title">
      <TreeCrown />
      <div className={css.trunk}>
        <Bark side="l" />
        <div className={css.inner}>
          <header className={css.head}>
            <div className={css.sign}>
              <h2 id="tree-hollow-title">心情树洞</h2>
              <span>把心事悄悄说给大树听</span>
            </div>
            <div className={css.tools}>
              <button type="button" className={`${css.toolBtn} ${showSettings ? css.toolOn : ''}`} aria-expanded={showSettings} onClick={() => setShowSettings((v) => !v)}>
                {showSettings ? '返回对话' : '模型设置'}
              </button>
              {msgs.length > 0 && !showSettings && <ClearButton onConfirm={clear} />}
            </div>
          </header>

          {showSettings ? (
            <div className={css.scroller}>
              <ChatSettings
                onSaved={() => { setAskDiary(false); setConsent(null); setResolved(resolveChatConfig()); setShowSettings(false); }}
                onCancel={() => setShowSettings(false)}
              />
            </div>
          ) : (
            <div className={`${css.scroller} ${css.msgs}`} ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-label="树洞对话">
              <Bubble role="assistant" text={GREETING} />
              {msgs.map((m, i) => {
                const isLast = i === msgs.length - 1;
                const waiting = isLast && busy && m.role === 'assistant' && !m.content;
                return (
                  <Bubble key={m.at + '-' + i} role={m.role} text={m.content} error={m.error} waiting={waiting}
                    streaming={isLast && busy && !waiting && m.role === 'assistant'}
                    onRetry={isLast && m.error && !busy && resolved ? retry : undefined} />
                );
              })}
            </div>
          )}

          {showJumpBottom && !showSettings && (
            <button type="button" className={css.jumpBottom} onClick={jumpToBottom}>↓ 回到最新消息</button>
          )}

          {askDiary && (
            <div className={css.consent} role="region" aria-label="确认发送日记">
              <span>打开后，最近 {DIARY_N} 篇日记的日期、心情、标题和正文摘要会随每条消息一起发给{resolved ? `「${provider} · ${host}」` : '模型服务商'}。确定吗？</span>
              <span className={css.consentBtns}>
                <button type="button" className={css.toolBtn} onClick={() => setAskDiary(false)}>先不要</button>
                <button type="button" className={`${css.toolBtn} ${css.toolOn}`} onClick={() => { setConsent(resolved); setAskDiary(false); }}>同意发送</button>
              </span>
            </div>
          )}

          {resolved ? (
            <form className={css.compose} onSubmit={send}>
              <label className="sr-only" htmlFor="tree-hollow-input">想对大树说的话</label>
              <textarea id="tree-hollow-input" className={css.input} rows={1} value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey} placeholder="想说什么都可以…" maxLength={2000} />
              <div className={css.composeBar}>
                <label className={`${css.chip} ${useDiary ? css.chipOn : ''}`} title="把最近几篇日记的心情一起发给模型，默认关闭">
                  <input type="checkbox" checked={useDiary} onChange={toggleDiary} disabled={busy} />
                  参考最近 {DIARY_N} 篇日记
                </label>
                <span className={css.keys}>Enter 发送 · Shift+Enter 换行</span>
                {busy ? (
                  <button type="button" className={css.sendBtn} aria-label="停止" title="停止" onClick={() => abortRef.current?.abort()}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6" y="6" width="8" height="8" rx="1.5" fill="currentColor" /></svg>
                  </button>
                ) : (
                  <button type="submit" className={css.sendBtn} aria-label="说给树听" title="说给树听" disabled={!draft.trim()}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 15.5V5M5.5 9.5 10 5l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className={css.setup} role="note">
              <p>树洞还没接上大模型，大树暂时听不见 🌱</p>
              <p>
                可以到 <Link to="/wealth/edit?s=import">财智 → 上传导入 → 识图模型设置</Link> 里配置（树洞会沿用它），
                或者 <button type="button" className={css.linkBtn} onClick={() => setShowSettings(true)}>在这里单独设置聊天模型</button>。
              </p>
            </div>
          )}

          <p className={css.privacy}>
            <LeafIcon />
            <span>
              {resolved
                ? <>发送给 <b>{provider}</b>{provider !== host ? `（${host}）` : ''}{resolved.source === 'vision' ? '，沿用识图模型' : ''} · 记录只存本机，不进备份</>
                : <>聊天内容会发给你设置的服务商 · 记录只存本机，不进备份</>}
            </span>
          </p>
        </div>
        <Bark side="r" />
      </div>
      <TreeRoots />
    </section>
  );
}

/** 发给模型的上下文：去掉出错的回复，合并相邻同角色的消息，并以用户消息开头（有些接口要求轮流发言） */
function toContext(history: ChatMsg[]) {
  const out: { role: ChatMsg['role']; content: string }[] = [];
  for (const m of history.filter((x) => !x.error && x.content.trim()).slice(-CONTEXT_N)) {
    const prev = out[out.length - 1];
    if (prev?.role === m.role) prev.content += `\n\n${m.content}`;
    else if (out.length || m.role === 'user') out.push({ role: m.role, content: m.content });
  }
  return out;
}

function ClearButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={`${css.toolBtn} ${armed ? css.toolWarn : ''}`}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? '确认清空？' : '清空对话'}
    </button>
  );
}

function Bubble({ role, text, error, waiting, streaming, onRetry }: {
  role: ChatMsg['role']; text: string; error?: boolean; waiting?: boolean; streaming?: boolean; onRetry?: () => void;
}) {
  const tree = role === 'assistant';
  return (
    <div className={`${css.row} ${tree ? css.rowTree : css.rowMe}`}>
      {tree && <span className={css.avatar} aria-hidden="true"><LeafIcon /></span>}
      <div className={`${css.bubble} ${tree ? css.bubbleTree : css.bubbleMe} ${error ? css.bubbleErr : ''}`}>
        <span className="sr-only">{tree ? '大树：' : '我：'}</span>
        {waiting ? (
          <span className={css.typing} aria-label="大树正在想">
            <i /><i /><i /><em>大树在想…</em>
          </span>
        ) : (
          <span className={css.text}>{text}{streaming && <span className={css.caret} aria-hidden="true" />}</span>
        )}
        {onRetry && <button type="button" className={css.retry} onClick={onRetry}>再试一次</button>}
      </div>
    </div>
  );
}

/* ---------- 聊天模型设置（仅当前标签页会话） ---------- */
function ChatSettings({ onSaved, onCancel }: { onSaved: () => void; onCancel: () => void }) {
  const own = loadOwnChatConfig();
  const first = CHAT_PRESETS[0]!;
  const [form, setForm] = useState<AiConfig>(() => own ?? { preset: first.id, protocol: first.protocol, baseUrl: first.baseUrl, model: first.model, apiKey: '' });
  const preset = CHAT_PRESETS.find((p) => p.id === form.preset);
  const ok = form.baseUrl.trim() && form.model.trim() && form.apiKey.trim();
  const set = (patch: Partial<AiConfig>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <form className={css.settings} onSubmit={(e) => {
      e.preventDefault();
      if (!ok) return;
      saveOwnChatConfig({ ...form, baseUrl: form.baseUrl.trim(), model: form.model.trim(), apiKey: form.apiKey.trim() });
      onSaved();
    }}>
      <p className={css.settingsTip}>
        {own ? '树洞正在用单独设置的聊天模型。' : '没单独设置时，树洞沿用「识图模型设置」。'}
        API Key 仅用于当前标签页会话，不进备份。
      </p>
      <label>
        <span>服务商</span>
        <select className="input" value={form.preset} onChange={(e) => {
          const p = CHAT_PRESETS.find((x) => x.id === e.target.value)!;
          set({ apiKey: '', preset: p.id, protocol: p.protocol, baseUrl: p.baseUrl || form.baseUrl, model: p.model });
        }}>
          {CHAT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label>
        <span>接口地址</span>
        <input className="input" value={form.baseUrl} onChange={(e) => set({ apiKey: '', baseUrl: e.target.value })} placeholder="https://…/v1" />
      </label>
      <label>
        <span>模型</span>
        <input className="input" value={form.model} onChange={(e) => set({ model: e.target.value })} placeholder={preset?.hint ?? '模型名'} />
      </label>
      <label>
        <span>API Key</span>
        <input className="input" type="password" autoComplete="off" value={form.apiKey} onChange={(e) => set({ apiKey: e.target.value })} placeholder="sk-…" />
      </label>
      {preset?.hint && <p className={css.settingsTip}>{preset.hint}</p>}
      <div className={css.settingsBtns}>
        {own && (
          <button type="button" className="btn" onClick={() => { saveOwnChatConfig(null); onSaved(); }}>改回沿用识图模型</button>
        )}
        <button type="button" className="btn" onClick={onCancel}>取消</button>
        <button type="submit" className="btn primary" disabled={!ok}>保存</button>
      </div>
    </form>
  );
}

/* ---------- 装饰：树冠、树皮、树根（内联 SVG） ---------- */
function LeafIcon() {
  return (
    <svg className={css.leafIcon} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 17C3 9 8 3 17 3c0 9-6 14-14 14Z" className={css.leafFill} />
      <path d="M4 16C8 12 11 9 14 6" className={css.vein} />
    </svg>
  );
}

function TreeCrown() {
  // 树冠：宽度和树干一样（等比缩放，不裁切），所有叶团都画在画布里面，左右两边正好对齐树干
  const back: [number, number, number][] = [
    [26, 70, 24], [62, 52, 30], [112, 42, 34], [170, 40, 36], [230, 40, 36], [288, 42, 34], [338, 52, 30], [374, 70, 24],
  ];
  const front: [number, number, number][] = [
    [40, 80, 20], [85, 70, 26], [140, 64, 28], [200, 60, 30], [260, 64, 28], [315, 70, 26], [360, 80, 20],
  ];
  return (
    <svg className={css.crown} viewBox="0 0 400 96" aria-hidden="true">
      <g className={css.crownBack}>
        {back.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}
      </g>
      <g className={css.crownFront}>
        {front.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}
        <rect x="0" y="72" width="400" height="24" />
      </g>
      <g className={css.crownLeaves}>
        {[[95, 60, -20], [150, 50, 25], [210, 58, -35], [270, 52, 15], [330, 62, -10], [180, 80, 40], [300, 82, -30]].map(([x, y, r], i) => (
          <path key={i} d="M0 0c4-7 13-8 16-6-1 7-9 11-16 6Z" transform={`translate(${x} ${y}) rotate(${r})`} />
        ))}
      </g>
      <g className={css.blossoms}>
        {[[120, 70], [240, 74], [352, 66], [50, 82], [200, 46]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-4" rx="2.6" ry="4" transform={`rotate(${a})`} />)}
            <circle r="1.8" className={css.blossomEye} />
          </g>
        ))}
      </g>
      <g className={css.bird} transform="translate(292 1)">
        <path d="M0 14c0-8 6-13 13-13 6 0 10 4 11 9l6 2-6 2c-2 6-8 9-14 8C4 21 0 18 0 14Z" />
        <circle cx="17" cy="8" r="1.3" className={css.birdEye} />
        <path d="M6 12c4 1 7 0 9-3" className={css.birdWing} />
      </g>
    </svg>
  );
}

function Bark({ side }: { side: 'l' | 'r' }) {
  return (
    <svg className={`${css.bark} ${side === 'l' ? css.barkL : css.barkR}`} viewBox="0 0 40 400" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="40" height="400" className={css.barkFill} />
      <g className={css.barkLines}>
        <path d="M10 0C8 60 14 110 10 170S6 280 11 400" />
        <path d="M24 0c3 50-3 100 1 150s4 90 0 140 2 80 1 110" />
        <path d="M33 30c-2 20 2 40 0 60M30 220c2 20-2 40 0 55" />
      </g>
    </svg>
  );
}

/** 树根：左右两块固定大小的根（不拉伸），中间一条草地 */
function TreeRoots() {
  const root = (cls?: string) => (
    <svg className={`${css.root} ${cls}`} viewBox="0 0 90 44" aria-hidden="true">
      <path className={css.rootFill} d="M90 0v44H0C20 40 40 34 52 22 62 12 70 4 72 0Z" />
      <path className={css.rootEdge} d="M72 0C70 4 62 12 52 22 40 34 20 40 0 44" />
      <path className={css.rootLines} d="M80 4c-6 14-22 26-46 34M86 14c-4 12-12 20-24 26" />
    </svg>
  );
  return (
    <div className={css.roots} aria-hidden="true">
      {root(css.rootL)}
      {root(css.rootR)}
      <svg className={css.ground} viewBox="0 0 400 16" preserveAspectRatio="none">
        <path className={css.grass} d="M10 16l3-10 3 10M24 16l2-7 3 7M370 16l3-10 3 10M384 16l2-7 3 7M150 16l2-6 3 6M250 16l3-8 2 8" />
      </svg>
    </div>
  );
}

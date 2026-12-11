/**
 * 语音输入的主线程部分：打开麦克风、把声音送给本机识别 worker（或录下来发给用户自己配置的云端接口）。
 * worker 第一次用时才创建（才会下载模型），之后整个页面共用一个，换页面不用重新加载模型。
 */
import type { AsrIn, AsrOut } from './asrWorker';
import { markLocalModelReady, type CloudAsrConfig } from './voiceConfig';

export type VoiceEvent =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'loading' }
  | { type: 'listening' }
  | { type: 'partial'; text: string }
  | { type: 'final'; text: string }
  | { type: 'transcribing' }
  | { type: 'done' }
  | { type: 'error'; message: string };

export interface VoiceSession { stop(): void; cancel(): void }

/* ---------- 麦克风 ---------- */

export function micSupported() {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== 'undefined';
}

function micError(e: unknown) {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return '没有麦克风权限。请点地址栏左边的图标，允许这个网站使用麦克风，再点一次话筒。';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '没找到麦克风。请插上耳机或麦克风后再试。';
  if (name === 'NotReadableError' || name === 'AbortError') return '麦克风被别的程序占用了（比如会议软件），关掉它再试。';
  return `打不开麦克风：${e instanceof Error ? e.message : String(e)}`;
}

async function openMic() {
  if (!micSupported()) throw new Error('这个浏览器不能用麦克风（需要 https 或本机地址打开）。');
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    throw new Error(micError(e));
  }
}

// AudioWorklet：把麦克风的声音每 ~100ms 打包送回主线程
const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.b=[];this.n=0}process(i){const c=i[0]&&i[0][0];if(c){this.b.push(c.slice(0));this.n+=c.length;if(this.n>=sampleRate/10){const o=new Float32Array(this.n);let p=0;for(const x of this.b){o.set(x,p);p+=x.length}this.port.postMessage(o,[o.buffer]);this.b=[];this.n=0}}return true}}registerProcessor('hqq-mic',P)`;

async function captureAudio(media: MediaStream, onChunk: (samples: Float32Array, sampleRate: number) => void) {
  const ac = new AudioContext();
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  try { await ac.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const src = ac.createMediaStreamSource(media);
  const node = new AudioWorkletNode(ac, 'hqq-mic');
  node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data, ac.sampleRate);
  src.connect(node);
  if (ac.state === 'suspended') await ac.resume();
  return () => {
    node.port.onmessage = null;
    src.disconnect();
    node.disconnect();
    void ac.close();
  };
}

/* ---------- 本机识别 ---------- */

let worker: Worker | null = null;
let listener: ((m: AsrOut) => void) | null = null;

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./asrWorker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<AsrOut>) => listener?.(e.data);
  worker.onerror = (e) => {
    listener?.({ type: 'error', code: 'engine', message: e.message || '语音识别模块加载失败' });
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function post(m: AsrIn, transfer: Transferable[] = []) {
  getWorker().postMessage(m, transfer);
}

/** 本机识别：先准备好模型（第一次会下载），再打开麦克风边说边出字 */
export function startLocal(on: (e: VoiceEvent) => void): VoiceSession {
  let closed = false;
  let stopMic: (() => void) | null = null;
  let media: MediaStream | null = null;
  let phase: 'loading' | 'listening' | 'stopping' = 'loading';

  const release = () => {
    stopMic?.();
    stopMic = null;
    media?.getTracks().forEach((t) => t.stop());
    media = null;
  };
  const finish = (e: VoiceEvent) => {
    if (closed) return;
    closed = true;
    listener = null;
    release();
    on(e);
  };

  listener = (m) => {
    if (closed) return;
    if (m.type === 'progress') on(m);
    else if (m.type === 'loading') on(m);
    else if (m.type === 'ready') {
      markLocalModelReady(true);
      void (async () => {
        try {
          media = await openMic();
          if (closed) { release(); return; }
          stopMic = await captureAudio(media, (samples, sampleRate) => { if (phase === 'listening') post({ type: 'audio', sampleRate, samples }, [samples.buffer]); });
          if (closed) { release(); return; }
          if (phase === 'stopping') { post({ type: 'stop' }); return; }
          phase = 'listening';
          on({ type: 'listening' });
        } catch (e) {
          finish({ type: 'error', message: e instanceof Error ? e.message : String(e) });
        }
      })();
    } else if (m.type === 'partial') on(m);
    else if (m.type === 'final') on(m);
    else if (m.type === 'stopped') finish({ type: 'done' });
    else if (m.type === 'error') {
      if (m.code !== 'engine') markLocalModelReady(false);
      finish({ type: 'error', message: m.message });
    }
  };
  post({ type: 'load' });

  return {
    stop() {
      if (closed) return;
      if (phase === 'loading') { finish({ type: 'done' }); return; }
      phase = 'stopping';
      release();
      post({ type: 'stop' });
    },
    cancel() {
      if (closed) return;
      if (phase !== 'loading') post({ type: 'cancel' });
      finish({ type: 'done' });
    },
  };
}

/* ---------- 云端识别（用户自己配置的 OpenAI 兼容接口） ---------- */

export function startCloud(cfg: CloudAsrConfig, on: (e: VoiceEvent) => void): VoiceSession {
  let closed = false;
  let rec: MediaRecorder | null = null;
  let media: MediaStream | null = null;
  let aborter: AbortController | null = null;
  const chunks: Blob[] = [];
  let wantStop = false;

  const release = () => { media?.getTracks().forEach((t) => t.stop()); media = null; };
  const finish = (e: VoiceEvent) => { if (closed) return; closed = true; release(); on(e); };

  const upload = async (blob: Blob) => {
    if (blob.size < 2000) { finish({ type: 'done' }); return; }
    on({ type: 'transcribing' });
    const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
    const form = new FormData();
    form.append('file', blob, `voice.${ext}`);
    form.append('model', cfg.model);
    form.append('language', 'zh');
    form.append('response_format', 'json');
    aborter = new AbortController();
    try {
      const res = await fetch(`${cfg.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`, {
        method: 'POST', headers: { Authorization: `Bearer ${cfg.apiKey}` }, body: form, signal: aborter.signal,
      });
      const raw = await res.text();
      if (!res.ok) throw new Error(`服务商返回 ${res.status}：${raw.slice(0, 160)}`);
      let text = raw;
      try { text = (JSON.parse(raw) as { text?: string }).text ?? ''; } catch { /* 有的服务直接回纯文本 */ }
      if (closed) return;
      if (text.trim()) on({ type: 'final', text: text.trim() });
      finish({ type: 'done' });
    } catch (e) {
      if (closed) return;
      const msg = e instanceof TypeError ? '连不上云端识别服务（断网了，或者服务商不允许浏览器直接调用）。' : e instanceof Error ? e.message : String(e);
      finish({ type: 'error', message: `云端识别失败：${msg}` });
    }
  };

  void (async () => {
    try {
      media = await openMic();
      if (closed) { release(); return; }
      rec = new MediaRecorder(media);
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => { release(); if (!closed) void upload(new Blob(chunks, { type: rec?.mimeType || 'audio/webm' })); };
      rec.start();
      if (wantStop) { rec.stop(); return; }
      on({ type: 'listening' });
    } catch (e) {
      finish({ type: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  })();

  return {
    stop() {
      if (closed) return;
      if (rec && rec.state === 'recording') rec.stop();
      else wantStop = true;
    },
    cancel() {
      aborter?.abort();
      if (rec && rec.state === 'recording') { rec.onstop = null; rec.stop(); }
      finish({ type: 'done' });
    },
  };
}

/* ---------- 文字处理 ---------- */

/** 模型句尾没带标点时补一个（「吗/呢/吧」结尾补问号） */
export function finishSentence(text: string) {
  const t = text.trim();
  if (!t) return t;
  if (/[。！？!?…,.，、；;：:）)」”"]$/.test(t)) return t;
  if (/[a-zA-Z0-9]$/.test(t) && !/[一-鿿]/.test(t)) return `${t}.`;
  return /(吗|呢|么|吧|嘛)$/.test(t) ? `${t}？` : `${t}。`;
}

/** 把一段文字插到 value 的 pos 处，中英文交界处补空格；返回新值和插入后光标位置 */
export function insertText(value: string, pos: number, text: string) {
  const p = Math.max(0, Math.min(pos, value.length));
  const before = value.slice(0, p);
  const after = value.slice(p);
  const needSpace = /[A-Za-z0-9]$/.test(before) && /^[A-Za-z0-9]/.test(text);
  const ins = (needSpace ? ' ' : '') + text;
  return { value: before + ins + after, caret: p + ins.length };
}

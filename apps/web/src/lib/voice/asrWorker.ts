/**
 * 本机语音识别（Web Worker 里运行，不卡界面）：sherpa-onnx WebAssembly + X-ASR 中英流式模型（自带标点）。
 * 声音只在这个 worker 的内存里处理，不发到任何地方。
 * 引擎和模型第一次用时才下载（来自本应用自己的地址 /asr/），存进浏览器的离线缓存（Cache Storage），之后断网也能用。
 * 文件由 apps/web/tools/fetch-asr-models.mjs 下载到 public/asr/。
 */

export type AsrIn =
  | { type: 'load' }
  | { type: 'audio'; sampleRate: number; samples: Float32Array }
  | { type: 'stop' }
  | { type: 'cancel' };

export type AsrOut =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'loading' }
  | { type: 'ready' }
  | { type: 'partial'; text: string }
  | { type: 'final'; text: string }
  | { type: 'stopped' }
  | { type: 'error'; code: 'missing' | 'network' | 'engine'; message: string };

import { ASR_CACHE } from './voiceConfig';

const ctx = self as unknown as { postMessage(m: AsrOut): void; onmessage: ((e: MessageEvent<AsrIn>) => void) | null };

const BASE = `${import.meta.env.BASE_URL}asr/`;
const MODEL = `${BASE}x-asr-zh-en-480ms-punct-int8/`;
/** size 只用来显示下载进度 */
const ASSETS = {
  engineJs: { url: `${BASE}sherpa-onnx-wasm-nodejs.js`, size: 103321 },
  asrJs: { url: `${BASE}sherpa-onnx-asr.js`, size: 57659 },
  wasm: { url: `${BASE}sherpa-onnx-wasm-nodejs.wasm`, size: 16553660 },
  encoder: { url: `${MODEL}encoder.onnx`, size: 155278641 },
  decoder: { url: `${MODEL}decoder.onnx`, size: 11309084 },
  joiner: { url: `${MODEL}joiner.onnx`, size: 2581422 },
  tokens: { url: `${MODEL}tokens.txt`, size: 58806 },
};

class AsrError extends Error {
  constructor(public code: 'missing' | 'network' | 'engine', message: string) { super(message); }
}

/** 取一个文件：先查离线缓存，没有再下载并存入缓存；边下边报告进度 */
async function getAsset(url: string, onBytes: (n: number) => void): Promise<Uint8Array> {
  const cache = await caches.open(ASR_CACHE);
  const hit = await cache.match(url);
  if (hit) {
    const buf = new Uint8Array(await hit.arrayBuffer());
    onBytes(buf.byteLength);
    return buf;
  }
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new AsrError('network', '语音模型还没下载过，现在又连不上本应用的服务。请联网后再试一次（只需要一次）。');
  }
  // 开发服务器找不到文件时会回一个网页，也当作缺失
  if (res.status === 404 || (res.headers.get('content-type') ?? '').includes('text/html')) {
    throw new AsrError('missing', '本应用里还没有放语音模型。请在项目目录运行 npm run asr:models，然后刷新页面。');
  }
  if (!res.ok || !res.body) throw new AsrError('network', `语音模型下载失败（${res.status}），请稍后再试。`);
  const chunks: Uint8Array[] = [];
  let got = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.byteLength;
      onBytes(value.byteLength);
    }
  } catch {
    throw new AsrError('network', '语音模型下载到一半断开了，请联网后再试一次。');
  }
  const buf = new Uint8Array(got);
  let p = 0;
  for (const c of chunks) { buf.set(c, p); p += c.byteLength; }
  try {
    await cache.put(url, new Response(buf, { headers: { 'content-type': res.headers.get('content-type') ?? 'application/octet-stream' } }));
  } catch {
    // 存储空间不够时仍可本次使用，只是下次还要再下载
  }
  return buf;
}

/* sherpa-onnx 的 JS 接口（只声明用到的部分） */
interface SherpaModule {
  FS: { writeFile(path: string, data: Uint8Array): void; unlink(path: string): void };
}
interface OnlineStream { acceptWaveform(sr: number, s: Float32Array): void; inputFinished(): void; free(): void }
interface OnlineRecognizer {
  createStream(): OnlineStream;
  isReady(s: OnlineStream): boolean;
  decode(s: OnlineStream): void;
  isEndpoint(s: OnlineStream): boolean;
  reset(s: OnlineStream): void;
  getResult(s: OnlineStream): { text: string };
}

/*
 * npm 包里的 sherpa-onnx wasm 是给 Node.js 编的（NODERAWFS：直接读写本机硬盘），浏览器里不能原样用。
 * 这里做两处最小改动，让它改用内存里的虚拟文件系统（MEMFS）：
 * 1. 去掉「只能在 Node.js 里运行」的检查和把文件操作换成 Node 硬盘读写的那段；
 * 2. 它在顶层无条件 require("path")，给一个够用的 POSIX 路径实现。其余 require 只在 Node 分支里。
 * 升级 sherpa-onnx 版本后如果这段对不上，会明确报错，而不是悄悄出问题。
 */
const RAWFS_BLOCK = /if\(!ENVIRONMENT_IS_NODE\)\{throw new Error\("NODERAWFS is currently only supported on Node\.js environment\."\)\}[\s\S]*?for\(var _key in NODERAWFS\)\{FS\[_key\]=_wrapNodeError\(NODERAWFS\[_key\]\)\}/;

function browserize(code: string) {
  if (!RAWFS_BLOCK.test(code)) throw new Error('sherpa-onnx 引擎脚本和预期的不一样（版本变了？）');
  return code.replace(RAWFS_BLOCK, '');
}

function normalizeParts(path: string) {
  const abs = path.startsWith('/');
  const out: string[] = [];
  for (const p of path.split('/')) {
    if (!p || p === '.') continue;
    if (p === '..') { if (out.length && out[out.length - 1] !== '..') out.pop(); else if (!abs) out.push('..'); } else out.push(p);
  }
  return { abs, out };
}
const posix = {
  isAbsolute: (p: string) => p.startsWith('/'),
  normalize(p: string) {
    if (!p) return '.';
    const { abs, out } = normalizeParts(p);
    const s = (abs ? '/' : '') + out.join('/');
    return (s || (abs ? '/' : '.')) + (p.endsWith('/') && out.length ? '/' : '');
  },
  join: (...ps: string[]) => posix.normalize(ps.filter(Boolean).join('/')),
  dirname(p: string) {
    const s = p.replace(/\/+$/, '');
    const i = s.lastIndexOf('/');
    return i < 0 ? '.' : i === 0 ? '/' : s.slice(0, i);
  },
  basename(p: string, ext?: string) {
    const b = p.replace(/\/+$/, '').split('/').pop() ?? '';
    return ext && b.endsWith(ext) && b !== ext ? b.slice(0, -ext.length) : b;
  },
  resolve(...ps: string[]) {
    let r = '';
    for (let i = ps.length - 1; i >= 0 && !r.startsWith('/'); i--) if (ps[i]) r = r ? `${ps[i]}/${r}` : ps[i]!;
    const { out } = normalizeParts(`/${r}`);
    return `/${out.join('/')}`;
  },
  relative(from: string, to: string) {
    const a = posix.resolve(from).split('/').filter(Boolean);
    const b = posix.resolve(to).split('/').filter(Boolean);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return [...Array(a.length - i).fill('..'), ...b.slice(i)].join('/');
  },
};
function nodeRequireShim(name: string) {
  if (name === 'path') return { ...posix, posix };
  throw new Error(`浏览器里没有 Node 模块 ${name}`);
}

let engine: Promise<OnlineRecognizer> | null = null;

function loadEngine() {
  if (engine) return engine;
  engine = (async () => {
    const list = Object.values(ASSETS);
    const total = list.reduce((s, a) => s + a.size, 0);
    let loaded = 0;
    let last = 0;
    const onBytes = (n: number) => {
      loaded += n;
      const now = Date.now();
      if (now - last > 150) { last = now; ctx.postMessage({ type: 'progress', loaded: Math.min(loaded, total), total }); }
    };
    const [engineJs, asrJs, wasm, encoder, decoder, joiner, tokens] = await Promise.all(list.map((a) => getAsset(a.url, onBytes)));
    ctx.postMessage({ type: 'progress', loaded: total, total });
    ctx.postMessage({ type: 'loading' });
    try {
      const td = new TextDecoder();
      // 两个脚本来自本应用自己的地址（已校验哈希后放进 public/asr/），在 worker 里执行
      const factory = new Function('require', `${browserize(td.decode(engineJs))}\nreturn Module;`)(nodeRequireShim) as (m: object) => Promise<SherpaModule>;
      const api = new Function(`${td.decode(asrJs)}\nreturn { createOnlineRecognizer };`)() as {
        createOnlineRecognizer(m: SherpaModule, config: object): OnlineRecognizer;
      };
      const M = { wasmBinary: wasm, print: () => {}, printErr: () => {} } as unknown as SherpaModule;
      await factory(M);
      const files: [string, Uint8Array][] = [['encoder.onnx', encoder!], ['decoder.onnx', decoder!], ['joiner.onnx', joiner!], ['tokens.txt', tokens!]];
      for (const [name, data] of files) M.FS.writeFile(`/${name}`, data);
      const recognizer = api.createOnlineRecognizer(M, {
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: {
          transducer: { encoder: '/encoder.onnx', decoder: '/decoder.onnx', joiner: '/joiner.onnx' },
          paraformer: { encoder: '', decoder: '' },
          zipformer2Ctc: { model: '' },
          nemoCtc: { model: '' },
          toneCtc: { model: '' },
          tokens: '/tokens.txt',
          numThreads: 1,
          provider: 'cpu',
          debug: 0,
          modelType: '',
          modelingUnit: 'cjkchar',
          bpeVocab: '',
        },
        decodingMethod: 'greedy_search',
        maxActivePaths: 4,
        enableEndpoint: 1,
        // 说完一句停顿约 1 秒就把这句定下来
        rule1MinTrailingSilence: 2.4,
        rule2MinTrailingSilence: 1.0,
        rule3MinUtteranceLength: 30,
        hotwordsFile: '',
        hotwordsScore: 1.5,
        ctcFstDecoderConfig: { graph: '', maxActive: 3000 },
        ruleFsts: '',
        ruleFars: '',
      });
      // 模型已读进引擎，删掉虚拟文件省内存
      for (const [name] of files) { try { M.FS.unlink(`/${name}`); } catch { /* 无所谓 */ } }
      return recognizer;
    } catch (e) {
      throw new AsrError('engine', `语音引擎启动失败：${e instanceof Error ? e.message : String(e)}（可能是内存不够，关掉一些网页再试）`);
    }
  })();
  engine.catch(() => { engine = null; });
  return engine;
}

let stream: OnlineStream | null = null;
let lastPartial = '';
/** 同一个流里采样率不能变（变了 sherpa-onnx 会直接退出），补静音也要用同样的采样率 */
let streamRate = 16000;

/** 模型按词输出，中文和中文标点之间会带空格；只保留英文单词之间的空格 */
const CJK = '\\u3000-\\u303f\\u4e00-\\u9fff\\uff00-\\uffef';
const SPACE_NEAR_CJK = new RegExp(`(?<=[${CJK}])\\s+|\\s+(?=[${CJK}])`, 'g');
function tidy(text: string) {
  return text.replace(SPACE_NEAR_CJK, '').replace(/\s+([,.!?;:])/g, '$1').trim();
}

function drain(rec: OnlineRecognizer, s: OnlineStream, flush: boolean) {
  while (rec.isReady(s)) rec.decode(s);
  const text = tidy(rec.getResult(s).text);
  if (flush || rec.isEndpoint(s)) {
    if (text) ctx.postMessage({ type: 'final', text });
    rec.reset(s);
    lastPartial = '';
  } else if (text !== lastPartial) {
    lastPartial = text;
    ctx.postMessage({ type: 'partial', text });
  }
}

ctx.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      await loadEngine();
      ctx.postMessage({ type: 'ready' });
      return;
    }
    const rec = await loadEngine();
    if (m.type === 'audio') {
      stream ??= rec.createStream();
      streamRate = m.sampleRate;
      stream.acceptWaveform(m.sampleRate, m.samples);
      drain(rec, stream, false);
    } else if (m.type === 'stop' || m.type === 'cancel') {
      if (stream) {
        if (m.type === 'stop') {
          // 补一小段静音，让最后几个字也能识别出来
          stream.acceptWaveform(streamRate, new Float32Array(Math.round(streamRate * 0.8)));
          stream.inputFinished();
          drain(rec, stream, true);
        }
        stream.free();
        stream = null;
        lastPartial = '';
      }
      ctx.postMessage({ type: 'stopped' });
    }
  } catch (err) {
    const code = err instanceof AsrError ? err.code : 'engine';
    // 运行中出错（比如 wasm 退出）后引擎不能再用，下次重新加载
    if (!(err instanceof AsrError)) { engine = null; stream = null; lastPartial = ''; }
    let detail: string;
    if (err instanceof Error) detail = err.message;
    else { try { detail = JSON.stringify(err); } catch { detail = String(err); } }
    ctx.postMessage({ type: 'error', code, message: code === 'engine' && !(err instanceof AsrError) ? `语音识别出错：${detail}` : detail });
  }
};

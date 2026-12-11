/**
 * 本机 OCR（Web Worker 里运行，不卡界面）：PP-OCRv5 mobile 中文检测 + 识别，ONNX Runtime Web（wasm，单线程）。
 * 图片只在这个 worker 的内存里处理，不发到任何地方。
 * 模型和 wasm 第一次用时才下载（来自本应用自己的地址），存进浏览器的离线缓存（Cache Storage），之后断网也能用。
 */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

export interface OcrLine { text: string; score: number; x0: number; y0: number; x1: number; y1: number }
export type WorkerIn = { id: number; image: Blob };
export type WorkerOut =
  | { id: number; type: 'progress'; stage: 'download' | 'load' | 'detect' | 'recognize'; loaded?: number; total?: number }
  | { id: number; type: 'done'; lines: OcrLine[]; width: number; height: number }
  | { id: number; type: 'error'; message: string };

const ctx = self as unknown as { postMessage(m: WorkerOut): void; onmessage: ((e: MessageEvent<WorkerIn>) => void) | null };

const CACHE = 'hqq-ocr-ppocrv5-mobile';
const BASE = `${import.meta.env.BASE_URL}ocr/`;
const ASSETS = [
  { url: `${BASE}ch_PP-OCRv5_det_mobile.onnx`, size: 4819576 },
  { url: `${BASE}ch_PP-OCRv5_rec_mobile.onnx`, size: 16631306 },
  { url: `${BASE}ppocrv5_dict.txt`, size: 74012 },
  { url: wasmUrl, size: 14848852 },
];

class MissingModel extends Error {}

/** 取一个文件：先查离线缓存，没有再下载并存入缓存；边下边报告进度 */
async function getAsset(url: string, onBytes: (n: number) => void): Promise<Uint8Array> {
  const cache = await caches.open(CACHE);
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
    throw new Error('识别模型还没下载过，现在又连不上本应用的服务。请联网后再试一次（只需要一次）。');
  }
  // 开发服务器找不到文件时会回一个网页，也当作缺失
  if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) throw new MissingModel(url);
  const chunks: Uint8Array[] = [];
  let got = 0;
  const reader = res.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.byteLength;
    onBytes(value.byteLength);
  }
  const buf = new Uint8Array(got);
  let p = 0;
  for (const c of chunks) { buf.set(c, p); p += c.byteLength; }
  await cache.put(url, new Response(buf, { headers: { 'content-type': res.headers.get('content-type') ?? 'application/octet-stream' } }));
  return buf;
}

let engine: Promise<{ det: ort.InferenceSession; rec: ort.InferenceSession; chars: string[] }> | null = null;

function loadEngine(report: (m: Omit<Extract<WorkerOut, { type: 'progress' }>, 'id' | 'type'>) => void) {
  if (engine) return engine;
  engine = (async () => {
    const total = ASSETS.reduce((s, a) => s + a.size, 0);
    let loaded = 0;
    let last = 0;
    const onBytes = (n: number) => {
      loaded += n;
      const now = Date.now();
      if (now - last > 150) { last = now; report({ stage: 'download', loaded, total }); }
    };
    const [detBuf, recBuf, dictBuf, wasm] = await Promise.all(ASSETS.map((a) => getAsset(a.url, onBytes)));
    report({ stage: 'load' });
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = wasm!;
    const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const det = await ort.InferenceSession.create(detBuf!, opts);
    const rec = await ort.InferenceSession.create(recBuf!, opts);
    const dict = new TextDecoder().decode(dictBuf!).split(/\r?\n/);
    if (dict.at(-1) === '') dict.pop();
    // CTC：第 0 类是空白，最后补一个空格
    return { det, rec, chars: ['', ...dict, ' '] };
  })();
  engine.catch(() => { engine = null; });
  return engine;
}

/* ---------- 检测 ---------- */

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

function canvas2d(w: number, h: number) {
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('浏览器无法处理图片');
  return { c, g };
}

interface Box { x0: number; y0: number; x1: number; y1: number; score: number }

async function detect(det: ort.InferenceSession, src: OffscreenCanvas): Promise<Box[]> {
  const W = src.width;
  const H = src.height;
  // 宽度不超过 960；特别长的截图高度不超过 4000
  let s = Math.min(1, 960 / W);
  if (H * s > 4000) s = 4000 / H;
  const rw = Math.max(32, Math.round((W * s) / 32) * 32);
  const rh = Math.max(32, Math.round((H * s) / 32) * 32);
  const { g } = canvas2d(rw, rh);
  g.drawImage(src, 0, 0, rw, rh);
  const px = g.getImageData(0, 0, rw, rh).data;
  const n = rw * rh;
  const input = new Float32Array(3 * n);
  // PaddleOCR 按 BGR 顺序归一化
  for (let i = 0; i < n; i++) {
    const r = px[i * 4]! / 255, gg = px[i * 4 + 1]! / 255, b = px[i * 4 + 2]! / 255;
    input[i] = (b - MEAN[0]!) / STD[0]!;
    input[n + i] = (gg - MEAN[1]!) / STD[1]!;
    input[2 * n + i] = (r - MEAN[2]!) / STD[2]!;
  }
  const out = await det.run({ [det.inputNames[0]!]: new ort.Tensor('float32', input, [1, 3, rh, rw]) });
  const prob = out[det.outputNames[0]!]!.data as Float32Array;

  // 二值化 → 连通区域 → 外接矩形 → 按 DB 的 unclip 外扩
  const THRESH = 0.3;
  const BOX_THRESH = 0.6;
  const label = new Int32Array(n);
  const stack = new Int32Array(n);
  const boxes: Box[] = [];
  let cur = 0;
  for (let i = 0; i < n; i++) {
    if (label[i] || prob[i]! <= THRESH) continue;
    cur++;
    let sp = 0;
    stack[sp++] = i;
    label[i] = cur;
    let minx = rw, miny = rh, maxx = 0, maxy = 0, cnt = 0, sum = 0;
    while (sp) {
      const j = stack[--sp]!;
      const x = j % rw, y = (j - x) / rw;
      cnt++; sum += prob[j]!;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
      if (x > 0 && !label[j - 1] && prob[j - 1]! > THRESH) { label[j - 1] = cur; stack[sp++] = j - 1; }
      if (x < rw - 1 && !label[j + 1] && prob[j + 1]! > THRESH) { label[j + 1] = cur; stack[sp++] = j + 1; }
      if (y > 0 && !label[j - rw] && prob[j - rw]! > THRESH) { label[j - rw] = cur; stack[sp++] = j - rw; }
      if (y < rh - 1 && !label[j + rw] && prob[j + rw]! > THRESH) { label[j + rw] = cur; stack[sp++] = j + rw; }
    }
    const w = maxx - minx + 1, h = maxy - miny + 1;
    if (w < 3 || h < 3) continue;
    const score = sum / cnt;
    if (score < BOX_THRESH) continue;
    const d = (w * h * 1.6) / (2 * (w + h));
    boxes.push({
      x0: Math.max(0, (minx - d) / (rw / W)),
      y0: Math.max(0, (miny - d) / (rh / H)),
      x1: Math.min(W, (maxx + 1 + d) / (rw / W)),
      y1: Math.min(H, (maxy + 1 + d) / (rh / H)),
      score,
    });
  }
  return boxes.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

/* ---------- 识别 ---------- */

const REC_H = 48;

async function recognize(rec: ort.InferenceSession, chars: string[], src: OffscreenCanvas, boxes: Box[], onDone: (k: number) => void): Promise<OcrLine[]> {
  const items = boxes.map((b) => {
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    return { b, width: Math.min(REC_H * 50, Math.max(16, Math.round((REC_H * w) / h))) };
  }).filter((it) => it.b.y1 - it.b.y0 >= 6);
  const order = [...items].sort((a, b) => a.width - b.width);
  const lines: OcrLine[] = [];
  const BATCH = 8;
  for (let s = 0; s < order.length; s += BATCH) {
    const batch = order.slice(s, s + BATCH);
    const maxW = Math.max(320, ...batch.map((it) => it.width));
    const plane = REC_H * maxW;
    const input = new Float32Array(batch.length * 3 * plane);
    const { g } = canvas2d(maxW, REC_H);
    batch.forEach((it, k) => {
      g.clearRect(0, 0, maxW, REC_H);
      g.drawImage(src, it.b.x0, it.b.y0, it.b.x1 - it.b.x0, it.b.y1 - it.b.y0, 0, 0, it.width, REC_H);
      const px = g.getImageData(0, 0, it.width, REC_H).data;
      const base = k * 3 * plane;
      for (let y = 0; y < REC_H; y++) {
        for (let x = 0; x < it.width; x++) {
          const p = (y * it.width + x) * 4;
          const o = y * maxW + x;
          input[base + o] = px[p + 2]! / 127.5 - 1;
          input[base + plane + o] = px[p + 1]! / 127.5 - 1;
          input[base + 2 * plane + o] = px[p]! / 127.5 - 1;
        }
      }
    });
    const out = await rec.run({ [rec.inputNames[0]!]: new ort.Tensor('float32', input, [batch.length, 3, REC_H, maxW]) });
    const t = out[rec.outputNames[0]!]!;
    const [, T, C] = t.dims as [number, number, number];
    const data = t.data as Float32Array;
    batch.forEach((it, k) => {
      let text = '';
      let probSum = 0;
      let kept = 0;
      let prev = 0;
      for (let ti = 0; ti < T; ti++) {
        const off = (k * T + ti) * C;
        let best = 0, bp = -1;
        for (let c = 0; c < C; c++) { const v = data[off + c]!; if (v > bp) { bp = v; best = c; } }
        if (best !== 0 && best !== prev) { text += chars[best] ?? ''; probSum += bp; kept++; }
        prev = best;
      }
      const score = kept ? probSum / kept : 0;
      if (text.trim() && score >= 0.5) lines.push({ text: text.trim(), score, x0: it.b.x0, y0: it.b.y0, x1: it.b.x1, y1: it.b.y1 });
    });
    onDone(Math.min(order.length, s + BATCH));
  }
  return lines.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

/* ---------- 入口 ---------- */

ctx.onmessage = async (e) => {
  const { id, image } = e.data;
  const post = (m: Omit<Extract<WorkerOut, { type: 'progress' }>, 'id' | 'type'>) => ctx.postMessage({ id, type: 'progress', ...m });
  try {
    const { det, rec, chars } = await loadEngine(post);
    let bmp: ImageBitmap;
    try { bmp = await createImageBitmap(image); } catch { throw new Error('这张图片打不开：格式不支持（如 HEIC）或文件已损坏。可以另存为 PNG / JPG 再试。'); }
    // 识别用的原图：宽度最多 1600，太长的截图高度最多 8000
    let s = Math.min(1, 1600 / bmp.width);
    if (bmp.height * s > 8000) s = 8000 / bmp.height;
    const W = Math.round(bmp.width * s), H = Math.round(bmp.height * s);
    const { c: src, g } = canvas2d(W, H);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.drawImage(bmp, 0, 0, W, H);
    bmp.close();
    post({ stage: 'detect' });
    const boxes = await detect(det, src);
    post({ stage: 'recognize', loaded: 0, total: boxes.length });
    const lines = await recognize(rec, chars, src, boxes, (k) => post({ stage: 'recognize', loaded: k, total: boxes.length }));
    ctx.postMessage({ id, type: 'done', lines, width: W, height: H });
  } catch (err) {
    const message = err instanceof MissingModel
      ? '本机识别模型还没放到应用里：请在项目目录运行 npm run ocr:models，然后刷新页面。'
      : (err as Error).message || '本机识别出错了';
    ctx.postMessage({ id, type: 'error', message });
  }
};

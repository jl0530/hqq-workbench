/** 本机 OCR 的主线程入口：第一次调用时才创建 worker（才会下载模型）。 */
import type { OcrLine, WorkerIn, WorkerOut } from './ocrWorker';

export type { OcrLine };

export type OcrProgress =
  | { stage: 'download'; loaded: number; total: number }
  | { stage: 'load' }
  | { stage: 'detect' }
  | { stage: 'recognize'; loaded: number; total: number };

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: { lines: OcrLine[]; width: number; height: number }) => void; reject: (e: Error) => void; onProgress?: (p: OcrProgress) => void }>();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./ocrWorker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<WorkerOut>) => {
    const m = e.data;
    const job = pending.get(m.id);
    if (!job) return;
    if (m.type === 'progress') job.onProgress?.({ stage: m.stage, loaded: m.loaded ?? 0, total: m.total ?? 0 } as OcrProgress);
    else if (m.type === 'done') { pending.delete(m.id); job.resolve(m); }
    else { pending.delete(m.id); job.reject(new Error(m.message)); }
  };
  worker.onerror = (e) => {
    for (const job of pending.values()) job.reject(new Error(e.message || '本机识别模块加载失败'));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** 在本机识别图片里的文字，返回一行行文字和位置 */
export function recognizeLocally(image: Blob, onProgress?: (p: OcrProgress) => void) {
  const id = ++seq;
  return new Promise<{ lines: OcrLine[]; width: number; height: number }>((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, image } satisfies WorkerIn);
  });
}

export function progressText(p: OcrProgress) {
  const mb = (n: number) => (n / 1e6).toFixed(1);
  if (p.stage === 'download') return `首次使用，正在准备识别模型 ${mb(p.loaded)} / ${mb(p.total)} MB（之后断网也能用）`;
  if (p.stage === 'load') return '正在加载识别模型…';
  if (p.stage === 'detect') return '正在找图里的文字…';
  return p.total ? `正在识别文字 ${p.loaded} / ${p.total} 行` : '正在识别文字…';
}

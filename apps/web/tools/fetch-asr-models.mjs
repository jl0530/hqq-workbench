/**
 * 下载「语音输入」本机识别用的引擎和模型到 apps/web/public/asr/（该目录不进 git）。
 * 运行（在项目根目录）：node apps/web/tools/fetch-asr-models.mjs
 *
 * 引擎：sherpa-onnx 2.0.4 的 WebAssembly 版（npm 包 sherpa-onnx，k2-fsa / 新一代 Kaldi 团队，Apache-2.0）。
 *       只取其中 3 个文件：sherpa-onnx-wasm-nodejs.js / .wasm（浏览器和 worker 里也能跑）、sherpa-onnx-asr.js。
 * 模型：X-ASR 中英流式识别，480 ms 分块，自带标点，int8 量化（2026-06-05）。
 *       k2-fsa/sherpa-onnx 官方 GitHub release「asr-models」里的转换版，原模型 https://github.com/Gilgamesh-J/X-ASR ，Apache-2.0。
 * 下载包和解出的每个文件都校验哈希，对不上就不使用。解压用系统自带的 tar（Windows 10 起自带）。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'asr');
const MODEL_DIR = 'x-asr-zh-en-480ms-punct-int8';

const PACKAGES = [
  {
    name: 'sherpa-onnx-2.0.4.tgz',
    url: 'https://registry.npmjs.org/sherpa-onnx/-/sherpa-onnx-2.0.4.tgz',
    algo: 'sha512', digest: 'BapG+dmsmJRL8x6xVCneXZa1IL70GaYTNOZApSdrqnubA35y2ysb92vzcvxbKqtHfaoVKq5WgBr+EEBWqSNakQ==', enc: 'base64',
    tarFlag: '-xzf',
    files: [
      { from: 'package/sherpa-onnx-wasm-nodejs.js', to: 'sherpa-onnx-wasm-nodejs.js', sha256: '677afa67e4d3e7ef32bf11af62b62a73fd966b977bf0a25bf52106f87e1a1d3f' },
      { from: 'package/sherpa-onnx-wasm-nodejs.wasm', to: 'sherpa-onnx-wasm-nodejs.wasm', sha256: '9c3a0caf3091c02b0027c5dfae4253bf9acecee3cd239008a46c0d6afe700b6a' },
      { from: 'package/sherpa-onnx-asr.js', to: 'sherpa-onnx-asr.js', sha256: '191ee3602b62191c8d19a9cfa66d5f3a10f454365fafada3b56ed728d70b1302' },
    ],
  },
  {
    name: 'sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05.tar.bz2',
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05.tar.bz2',
    size: 133895136,
    algo: 'sha256', digest: 'fa5f63d618e5a01526e275a358bb7772e403f84808a4769fba52cffd8160bf74', enc: 'hex',
    tarFlag: '-xjf',
    files: [
      { from: 'sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05/encoder.int8.onnx', to: `${MODEL_DIR}/encoder.onnx`, sha256: '908596dcc137a73b95be908ca55e88caa1b3dbbe8027c171615f4b0609c5eb1e' },
      { from: 'sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05/decoder.onnx', to: `${MODEL_DIR}/decoder.onnx`, sha256: 'a1cbc9eac2d5e3fb6617a218c67ad6daaa7f4e0fd225f08b2c22ab0413c8c257' },
      { from: 'sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05/joiner.int8.onnx', to: `${MODEL_DIR}/joiner.onnx`, sha256: 'aedb7fa697b2ab43f20499826fff7c997eea7d67db77be97769aeeeb726e63b3' },
      { from: 'sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05/tokens.txt', to: `${MODEL_DIR}/tokens.txt`, sha256: 'b818a60878b9aae978cbb8ad594acbd403d76d1af2e31ef4197c84e2dbdba27c' },
    ],
  },
];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const mb = (n) => (n / 1048576).toFixed(1);

async function ready(f) {
  if (!f.sha256) return false;
  try { return sha256(await readFile(join(OUT, f.to))) === f.sha256; } catch { return false; }
}

async function download(url, expectSize) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`下载失败 ${res.status}：${url}`);
  const total = Number(res.headers.get('content-length')) || expectSize || 0;
  const chunks = [];
  let got = 0;
  let last = 0;
  for await (const c of res.body) {
    chunks.push(c);
    got += c.byteLength;
    if (total && Date.now() - last > 1000) { last = Date.now(); process.stdout.write(`\r  ${mb(got)} / ${mb(total)} MB`); }
  }
  process.stdout.write('\n');
  return Buffer.concat(chunks);
}

await mkdir(join(OUT, MODEL_DIR), { recursive: true });
const work = join(tmpdir(), `hqq-asr-${process.pid}`);
const newHashes = [];

for (const p of PACKAGES) {
  const all = await Promise.all(p.files.map(ready));
  if (all.every(Boolean)) { console.log(`已有，跳过：${p.name}`); continue; }
  console.log(`下载 ${p.name}${p.size ? `（${mb(p.size)} MB）` : ''}…`);
  const buf = await download(p.url, p.size);
  const got = createHash(p.algo).update(buf).digest(p.enc);
  if (got !== p.digest) throw new Error(`${p.name} 校验失败（${p.algo} 不一致），已放弃`);
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  await writeFile(join(work, 'pkg'), buf);
  // 在临时目录里用相对路径解压，避免 Windows 盘符被 tar 误当成远程主机
  execFileSync('tar', [p.tarFlag, 'pkg', ...p.files.map((f) => f.from)], { cwd: work, stdio: 'inherit' });
  for (const f of p.files) {
    const data = await readFile(join(work, f.from));
    const h = sha256(data);
    if (f.sha256 && h !== f.sha256) throw new Error(`${f.to} 校验失败（SHA-256 不一致），已放弃`);
    if (!f.sha256) newHashes.push(`${f.to}  ${h}`);
    const dest = join(OUT, f.to);
    await copyFile(join(work, f.from), dest + '.part');
    await rename(dest + '.part', dest);
    console.log(`  ${f.to}（${mb(data.byteLength)} MB）完成，已校验`);
  }
  await rm(work, { recursive: true, force: true });
}

await writeFile(join(OUT, 'README.txt'), [
  '「语音输入」本机识别用的引擎和模型，由 apps/web/tools/fetch-asr-models.mjs 下载并校验哈希。',
  '引擎：sherpa-onnx 2.0.4 WebAssembly 版（npm 包 sherpa-onnx），https://github.com/k2-fsa/sherpa-onnx ，Apache-2.0。',
  `模型（${MODEL_DIR}/）：X-ASR 中英流式识别 480ms、带标点、int8（2026-06-05），`,
  '  来自 https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models ，原模型 https://github.com/Gilgamesh-J/X-ASR ，Apache-2.0。',
  '',
].join('\n'));
if (newHashes.length) console.log('以下文件还没有固定哈希（首次运行），请写进脚本：\n' + newHashes.join('\n'));
console.log(`语音模型已就绪：${OUT}`);

/**
 * 下载「账单截图本机识别」用的 OCR 模型到 apps/web/public/ocr/（该目录不进 git）。
 * 运行：npm run ocr:models（在项目根目录）
 *
 * 模型：PP-OCRv5 mobile（中文检测 + 中文识别），PaddleOCR 官方模型的 ONNX 转换版，
 * 来自 RapidOCR 官方仓库 ModelScope RapidAI/RapidOCR，许可证 Apache-2.0。
 * 每个文件都校验 SHA-256，对不上就不使用。
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/master/';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'ocr');

const FILES = [
  { name: 'ch_PP-OCRv5_det_mobile.onnx', src: 'onnx/PP-OCRv5/det/ch_PP-OCRv5_det_mobile.onnx', size: 4819576, sha256: '4d97c44a20d30a81aad087d6a396b08f786c4635742afc391f6621f5c6ae78ae' },
  { name: 'ch_PP-OCRv5_rec_mobile.onnx', src: 'onnx/PP-OCRv5/rec/ch_PP-OCRv5_rec_mobile.onnx', size: 16631306, sha256: '5825fc7ebf84ae7a412be049820b4d86d77620f204a041697b0494669b1742c5' },
  { name: 'ppocrv5_dict.txt', src: 'paddle/PP-OCRv5/rec/ch_PP-OCRv5_rec_mobile/ppocrv5_dict.txt', size: 74012, sha256: 'd1979e9f794c464c0d2e0b70a7fe14dd978e9dc644c0e71f14158cdf8342af1b' },
];

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const mb = (n) => (n / 1048576).toFixed(1);

await mkdir(OUT, { recursive: true });
for (const f of FILES) {
  const path = join(OUT, f.name);
  try {
    if (sha(await readFile(path)) === f.sha256) { console.log(`已有，跳过：${f.name}`); continue; }
  } catch { /* 还没有 */ }
  process.stdout.write(`下载 ${f.name}（${mb(f.size)} MB）… `);
  const res = await fetch(BASE + f.src);
  if (!res.ok) throw new Error(`下载失败 ${res.status}：${BASE + f.src}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== f.sha256) throw new Error(`${f.name} 校验失败（SHA-256 不一致），已放弃`);
  await writeFile(path + '.part', buf);
  await rename(path + '.part', path);
  console.log('完成，已校验');
}
await writeFile(join(OUT, 'README.txt'), [
  'PP-OCRv5 mobile 中文检测 + 识别模型（ONNX），用于财智「上传导入」的账单截图本机识别。',
  '来源：https://www.modelscope.cn/models/RapidAI/RapidOCR （RapidOCR 官方，PaddleOCR 模型转换）',
  '许可证：Apache-2.0。由 apps/web/tools/fetch-ocr-models.mjs 下载并校验 SHA-256。',
  '',
].join('\n'));
console.log(`模型已就绪：${OUT}`);

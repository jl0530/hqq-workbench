/**
 * 账单截图识别：调用用户自己配置的多模态大模型 API。
 * 注意：这是本应用里唯一会把内容发出本机的功能——只发送用户选中的那张图片，发到用户自己填写的接口地址。
 * 接口配置（含 API Key）只存在本机浏览器的 localStorage，不进备份文件。
 */
import { EXPENSE_CATEGORIES } from '@hqq/core';
import type { RawRecord } from './billImport';
import { parseAmount, parseDate } from './billImport';

export type AiProtocol = 'openai' | 'anthropic';

export interface AiConfig {
  preset: string;
  protocol: AiProtocol;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface AiPreset {
  id: string;
  name: string;
  protocol: AiProtocol;
  baseUrl: string;
  model: string;
  hint?: string;
}

/** 常见服务的默认地址和模型名，模型名可以自己改 */
export const AI_PRESETS: AiPreset[] = [
  { id: 'qwen', name: '通义千问（阿里云百炼）', protocol: 'openai', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-max' },
  { id: 'doubao', name: '豆包（火山方舟）', protocol: 'openai', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '', hint: '模型填控制台里的视觉模型名或接入点 ID' },
  { id: 'zhipu', name: '智谱 GLM', protocol: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash' },
  { id: 'openai', name: 'OpenAI', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { id: 'claude', name: 'Claude（Anthropic）', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' },
  { id: 'custom', name: '自定义（OpenAI 兼容接口）', protocol: 'openai', baseUrl: '', model: '' },
];

const KEY = 'hqq-ai-vision';

export function loadAiConfig(): AiConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Partial<AiConfig>;
    if (!c.baseUrl || !c.model || !c.apiKey) return null;
    return { preset: c.preset ?? 'custom', protocol: c.protocol === 'anthropic' ? 'anthropic' : 'openai', baseUrl: c.baseUrl, model: c.model, apiKey: c.apiKey };
  } catch {
    return null;
  }
}

export function saveAiConfig(c: AiConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c));
  else localStorage.removeItem(KEY);
}

export function hostOf(url: string) {
  try { return new URL(url).host; } catch { return url; }
}

/** 截图压缩：长截图保持清晰，但别太大（省流量、省 token） */
async function imageToJpeg(file: File): Promise<{ base64: string; mime: string }> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('这张图片打不开：格式不支持（如 HEIC）或文件已损坏。可以截图另存为 PNG / JPG 再试。');
  }
  const scale = Math.min(1, 1440 / bmp.width, 4800 / bmp.height);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器无法处理这张图片');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const url = canvas.toDataURL('image/jpeg', 0.88);
  return { base64: url.slice(url.indexOf(',') + 1), mime: 'image/jpeg' };
}

function prompt(year: number) {
  return [
    '你是记账助手。请识别这张图片（可能是微信、支付宝、银行 App 的账单截图，或购物小票），提取其中每一笔交易。',
    '只输出 JSON，不要任何其他文字。格式：',
    '{"records":[{"date":"YYYY-MM-DD","amount":12.5,"direction":"支出","merchant":"商户或交易对方","note":"商品说明","category":"餐饮","status":""}]}',
    '规则：',
    '1. amount 填正数，不带货币符号。',
    '2. direction 只能是「支出」「收入」「不计」之一。退款、转入零钱等算收入。',
    `3. 图上没有年份时按 ${year} 年；只有「今天/昨天」时按今天的日期推算；完全看不到日期就填空字符串。`,
    `4. category 从这些里选最接近的一个：${EXPENSE_CATEGORIES.join('、')}。`,
    '5. 交易已关闭、失败或已全额退款的，status 填写对应文字。',
    '6. 看不清的数字不要猜，宁可不输出这一条。图里没有交易就输出 {"records":[]}。',
  ].join('\n');
}

function extractJson(text: string): unknown {
  const t = text.replace(/```(?:json)?/gi, '').trim();
  const start = t.search(/[[{]/);
  const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (start < 0 || end < start) throw new Error('模型没有返回可读的结果');
  return JSON.parse(t.slice(start, end + 1));
}

function toRaw(json: unknown, year: number): RawRecord[] {
  const list = Array.isArray(json) ? json : (json as { records?: unknown }).records;
  if (!Array.isArray(list)) throw new Error('模型返回的格式不对');
  return list.map((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const str = (k: string) => (o[k] == null ? '' : String(o[k]));
    const amt = typeof o.amount === 'number' ? o.amount : parseAmount(str('amount'));
    return {
      date: parseDate(str('date'), year),
      amount: amt,
      direction: str('direction') || '支出',
      status: str('status'),
      category: str('category'),
      merchant: str('merchant'),
      note: str('note'),
      payment: str('payment'),
    };
  });
}

async function readError(res: Response) {
  let msg = '';
  try {
    const j = (await res.json()) as { error?: { message?: string } | string; message?: string };
    msg = typeof j.error === 'string' ? j.error : j.error?.message ?? j.message ?? '';
  } catch { /* 不是 JSON */ }
  if (res.status === 401 || res.status === 403) return `API Key 不对或没有权限（${res.status}）${msg ? `：${msg}` : ''}`;
  if (res.status === 404) return `接口地址或模型名不对（404）${msg ? `：${msg}` : ''}`;
  if (res.status === 429) return `请求太频繁或额度用完了（429）${msg ? `：${msg}` : ''}`;
  return `识别服务返回错误 ${res.status}${msg ? `：${msg}` : ''}`;
}

/** 识别一张账单图片 */
export async function recognizeBillImage(file: File, cfg: AiConfig, year: number, signal?: AbortSignal): Promise<RawRecord[]> {
  const img = await imageToJpeg(file);
  const base = cfg.baseUrl.trim().replace(/\/+$/, '');
  let res: Response;
  try {
    if (cfg.protocol === 'anthropic') {
      res = await fetch(`${base.replace(/\/v1$/, '')}/v1/messages`, {
        method: 'POST', signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: cfg.model, max_tokens: 4096,
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type: img.mime, data: img.base64 } },
            { type: 'text', text: prompt(year) },
          ] }],
        }),
      });
    } else {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({
          model: cfg.model, temperature: 0,
          messages: [{ role: 'user', content: [
            { type: 'image_url', image_url: { url: `data:${img.mime};base64,${img.base64}` } },
            { type: 'text', text: prompt(year) },
          ] }],
        }),
      });
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('连不上识别服务。请检查网络和接口地址；有些服务不允许浏览器直接调用（跨域限制），可换一家试试。');
  }
  if (!res.ok) throw new Error(await readError(res));
  const data = (await res.json()) as Record<string, unknown>;
  let text = '';
  if (cfg.protocol === 'anthropic') {
    const content = (data.content ?? []) as { type?: string; text?: string }[];
    text = content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
  } else {
    const msg = ((data.choices ?? []) as { message?: { content?: unknown } }[])[0]?.message?.content;
    text = typeof msg === 'string' ? msg : Array.isArray(msg) ? msg.map((p: { text?: string }) => p.text ?? '').join('') : '';
  }
  try {
    return toRaw(extractJson(text), year);
  } catch (e) {
    throw new Error(e instanceof SyntaxError ? '模型返回的内容不是有效的 JSON，可以再试一次或换个模型' : (e as Error).message);
  }
}

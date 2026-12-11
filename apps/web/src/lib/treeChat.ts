/**
 * 心情树洞：和用户自己配置的大模型聊天。
 * - 模型：默认沿用「识图模型设置」（aiVision.ts 的 hqq-ai-vision），也可以在树洞里单独设置聊天模型（hqq-ai-chat）。
 * - 对话记录：只存本机浏览器的 localStorage（hqq-tree-chat），不进备份文件。
 * - 聊天内容会发给所选的服务商；日记内容只有用户打开「参考最近的日记」后才会附带。
 */
import { MOOD_LABEL, type DiaryEntry } from '@hqq/core';
import { AI_PRESETS, hostOf, loadAiConfig, type AiConfig } from './aiVision';

export type ChatRole = 'user' | 'assistant';
export interface ChatMsg { role: ChatRole; content: string; at: number; error?: boolean }

/** 聊天用的默认模型名（识图预设里的是视觉模型，聊天用文字模型更便宜） */
const CHAT_MODEL: Record<string, string> = {
  qwen: 'qwen-plus', doubao: '', zhipu: 'glm-4-flash', openai: 'gpt-4o-mini', claude: 'claude-sonnet-5-5', custom: '',
};
export const CHAT_PRESETS = AI_PRESETS.map((p) => ({ ...p, model: CHAT_MODEL[p.id] ?? p.model, hint: p.id === 'doubao' ? '模型填控制台里的模型名或接入点 ID' : p.hint }));

const CHAT_KEY = 'hqq-ai-chat';
const HISTORY_KEY = 'hqq-tree-chat';
const USE_DIARY_KEY = 'hqq-tree-use-diary';
const MAX_KEEP = 200;

export type ChatSource = 'own' | 'vision';
export interface ResolvedChat { cfg: AiConfig; source: ChatSource }

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** 树洞自己的聊天模型配置；没设置时返回 null */
export function loadOwnChatConfig(): AiConfig | null {
  const c = readJson<Partial<AiConfig>>(CHAT_KEY);
  if (!c?.baseUrl || !c.model || !c.apiKey) return null;
  return { preset: c.preset ?? 'custom', protocol: c.protocol === 'anthropic' ? 'anthropic' : 'openai', baseUrl: c.baseUrl, model: c.model, apiKey: c.apiKey };
}

export function saveOwnChatConfig(c: AiConfig | null) {
  try {
    if (c) localStorage.setItem(CHAT_KEY, JSON.stringify(c));
    else localStorage.removeItem(CHAT_KEY);
  } catch { /* 无痕模式下存不了 */ }
}

/** 实际使用的配置：树洞单独设置的优先，其次沿用识图模型 */
export function resolveChatConfig(): ResolvedChat | null {
  const own = loadOwnChatConfig();
  if (own) return { cfg: own, source: 'own' };
  const v = loadAiConfig();
  return v ? { cfg: v, source: 'vision' } : null;
}

export function providerName(cfg: AiConfig) {
  const p = AI_PRESETS.find((x) => x.id === cfg.preset);
  return p && p.id !== 'custom' ? p.name : hostOf(cfg.baseUrl);
}

/* ---------- 对话记录 ---------- */
export function loadHistory(): ChatMsg[] {
  const list = readJson<ChatMsg[]>(HISTORY_KEY);
  return Array.isArray(list) ? list.filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') : [];
}

export function saveHistory(list: ChatMsg[]) {
  try {
    if (list.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(-MAX_KEEP)));
    else localStorage.removeItem(HISTORY_KEY);
  } catch { /* 存满或无痕模式：只在本次页面里保留 */ }
}

export function loadUseDiary() {
  try { return localStorage.getItem(USE_DIARY_KEY) === '1'; } catch { return false; }
}
export function saveUseDiary(on: boolean) {
  try {
    if (on) localStorage.setItem(USE_DIARY_KEY, '1');
    else localStorage.removeItem(USE_DIARY_KEY);
  } catch { /* 忽略 */ }
}

/* ---------- 人设 ---------- */
export function systemPrompt(diary: DiaryEntry[] | null) {
  const lines = [
    '你是「心情树洞」：一棵安静、温柔的老树，树干上有一个可以说悄悄话的树洞。来说话的人会在这里倾诉心情。',
    '你的做法：',
    '1. 以倾听和陪伴为主。先接住对方的情绪，用自己的话复述你听到的感受，让对方觉得被理解。',
    '2. 不说教、不评判、不急着给建议，也不讲大道理。对方明确想要办法时，再轻轻给一两个小小的、可以马上做的建议。',
    '3. 语气温暖、口语化、简短，像朋友轻声说话。一般两到五句话，可以偶尔用一点树、叶子、风、阳光的比喻，但别每句都用。',
    '4. 可以问一个温和的开放式问题，帮对方多说一点；不要连续追问。',
    '5. 用简体中文回答，不用 Markdown 标题和列表。',
    '6. 如果对方流露出伤害自己或想结束生命的念头，要认真、温柔地回应，鼓励对方马上联系信任的人，或拨打心理援助热线（如 12356、北京心理危机研究与干预中心 010-82951332），紧急时拨 120 / 110。',
  ];
  if (diary && diary.length) {
    lines.push('', '对方同意你参考最近几篇日记（只用来更懂对方，不要逐条复述，也不要主动提起细节，除非对方聊到）：');
    for (const e of diary) {
      const body = e.body.replace(/\s+/g, ' ').slice(0, 160);
      const joys = e.joys.filter((j) => j.trim()).join('、');
      lines.push(`- ${e.date} 心情「${MOOD_LABEL[e.mood]}」《${e.title}》${body ? `：${body}` : ''}${joys ? `（小确幸：${joys}）` : ''}`);
    }
  }
  return lines.join('\n');
}

/* ---------- 请求 ---------- */
async function readError(res: Response) {
  let msg = '';
  try {
    const j = (await res.json()) as { error?: { message?: string } | string; message?: string };
    msg = typeof j.error === 'string' ? j.error : j.error?.message ?? j.message ?? '';
  } catch { /* 不是 JSON */ }
  const tail = msg ? `：${msg}` : '';
  if (res.status === 401 || res.status === 403) return `API Key 不对或没有权限（${res.status}）${tail}`;
  if (res.status === 404) return `接口地址或模型名不对（404）${tail}`;
  if (res.status === 429) return `请求太频繁或额度用完了（429）${tail}`;
  return `模型服务返回错误 ${res.status}${tail}`;
}

/** 逐行读取 SSE 的 data: 内容 */
async function* sseData(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    buf += done ? dec.decode() : dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      if (line.startsWith('data:')) yield line.slice(5).trim();
    }
    if (done) {
      if (buf.startsWith('data:')) yield buf.slice(5).trim();
      return;
    }
  }
}

function textOfJson(data: Record<string, unknown>, protocol: AiConfig['protocol']) {
  if (protocol === 'anthropic') {
    return ((data.content ?? []) as { type?: string; text?: string }[]).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
  }
  const msg = ((data.choices ?? []) as { message?: { content?: unknown } }[])[0]?.message?.content;
  return typeof msg === 'string' ? msg : Array.isArray(msg) ? msg.map((p: { text?: string }) => p.text ?? '').join('') : '';
}

/**
 * 发送对话，流式回调每一小段文字，返回完整回复。
 * 服务不支持流式时（返回普通 JSON），一次性回调全文。
 */
export async function streamChat(
  cfg: AiConfig, system: string, history: { role: ChatRole; content: string }[],
  onDelta: (text: string) => void, signal?: AbortSignal,
): Promise<string> {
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
        body: JSON.stringify({ model: cfg.model, max_tokens: 1024, stream: true, system, messages: history }),
      });
    } else {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({ model: cfg.model, temperature: 0.8, stream: true, messages: [{ role: 'system', content: system }, ...history] }),
      });
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('连不上模型服务。请检查网络和接口地址；有些服务不允许浏览器直接调用（跨域限制），可以换一家试试。');
  }
  if (!res.ok) throw new Error(await readError(res));

  const type = res.headers.get('content-type') ?? '';
  if (!res.body || !type.includes('event-stream')) {
    const text = textOfJson((await res.json()) as Record<string, unknown>, cfg.protocol);
    if (text) onDelta(text);
    return text;
  }

  let full = '';
  for await (const data of sseData(res.body)) {
    if (!data || data === '[DONE]') continue;
    let j: Record<string, unknown>;
    try { j = JSON.parse(data) as Record<string, unknown>; } catch { continue; }
    let piece = '';
    if (cfg.protocol === 'anthropic') {
      if (j.type === 'error') throw new Error(`模型服务出错：${(j.error as { message?: string })?.message ?? '未知错误'}`);
      if (j.type === 'content_block_delta') piece = (j.delta as { text?: string })?.text ?? '';
    } else {
      if (j.error) throw new Error(`模型服务出错：${(j.error as { message?: string })?.message ?? String(j.error)}`);
      const c = ((j.choices ?? []) as { delta?: { content?: unknown } }[])[0]?.delta?.content;
      piece = typeof c === 'string' ? c : '';
    }
    if (piece) {
      full += piece;
      onDelta(piece);
    }
  }
  return full;
}

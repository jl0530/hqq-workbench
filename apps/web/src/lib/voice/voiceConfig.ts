/**
 * 语音输入设置：默认本机识别；云端识别只有用户自己填了接口并选中时才用。
 * 设置（含 API Key）只存在当前标签页会话，不进备份文件。
 */

import { readCloud, saveCloud } from '../cloudSession';

export type VoiceEngine = 'local' | 'cloud';

export interface CloudAsrConfig {
  preset: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface VoiceConfig {
  engine: VoiceEngine;
  cloud: CloudAsrConfig | null;
}

export interface CloudAsrPreset { id: string; name: string; baseUrl: string; model: string; hint?: string }

/** OpenAI 兼容的 /audio/transcriptions 接口；模型名可以自己改 */
export const CLOUD_ASR_PRESETS: CloudAsrPreset[] = [
  { id: 'siliconflow', name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'FunAudioLLM/SenseVoiceSmall' },
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini-transcribe' },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'whisper-large-v3-turbo' },
  { id: 'custom', name: '自定义（OpenAI 兼容接口）', baseUrl: '', model: '', hint: '接口地址填到 /v1 为止，会请求 …/audio/transcriptions' },
];

const KEY = 'hqq-voice';
/** 本机模型下载成功过（下次不再询问是否下载） */
const READY_KEY = 'hqq-voice-local-ready';

export function loadVoiceConfig(): VoiceConfig {
  try {
    const c = JSON.parse(readCloud(KEY) ?? 'null') as Partial<VoiceConfig> | null;
    const cloud = c?.cloud && c.cloud.baseUrl && c.cloud.model && c.cloud.apiKey ? c.cloud : null;
    return { engine: c?.engine === 'cloud' && cloud ? 'cloud' : 'local', cloud };
  } catch {
    return { engine: 'local', cloud: null };
  }
}

export function saveVoiceConfig(c: VoiceConfig) {
  saveCloud(KEY, c);
}

export function localModelReady() {
  try { return localStorage.getItem(READY_KEY) === '1'; } catch { return false; }
}

export function markLocalModelReady(v: boolean) {
  try { if (v) localStorage.setItem(READY_KEY, '1'); else localStorage.removeItem(READY_KEY); } catch { /* 无所谓 */ }
}

/** 本机识别的引擎和模型存在这个离线缓存里（换模型时改名字） */
export const ASR_CACHE = 'hqq-asr-sherpa204-xasr480-punct-int8';

/** 本机识别要下载的总大小（引擎 + 模型），用于提示 */
export const LOCAL_DOWNLOAD_MB = 177;

export function hostOf(url: string) {
  try { return new URL(url).host; } catch { return url; }
}

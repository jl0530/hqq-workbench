import { expect, it, vi } from 'vitest';
import { clearCloudSettings, migrateCloudSettings, readCloud, saveCloud } from '../src/lib/cloudSession';

function storage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k,v), removeItem: (k: string) => m.delete(k) };
}
it('将旧密钥移入当前会话，清除三个配置但保留对话记录', () => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  localStorage.setItem('hqq-tree-chat', 'history');
  localStorage.setItem('hqq-ai-vision', 'legacy');
  expect(migrateCloudSettings()).toBe(true);
  expect(readCloud('hqq-ai-vision')).toBe('legacy');
  expect(localStorage.getItem('hqq-ai-vision')).toBeNull();
  saveCloud('hqq-voice', { cloud: { apiKey: 'test' } });
  saveCloud('hqq-ai-chat', { apiKey: 'test' });
  expect(localStorage.getItem('hqq-ai-chat')).toBeNull();
  expect(clearCloudSettings()).toBe(true);
  expect(readCloud('hqq-voice')).toBeNull();
  expect(readCloud('hqq-ai-chat')).toBeNull();
  expect(readCloud('hqq-ai-vision')).toBeNull();
  expect(localStorage.getItem('hqq-tree-chat')).toBe('history');
});

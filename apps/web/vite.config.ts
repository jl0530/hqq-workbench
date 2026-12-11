import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// 开发和正式预览共用 127.0.0.1:5777。正式版会在这个地址装上离线缓存（service worker），
// 之后再跑开发服务器，浏览器仍会从缓存里拿旧的正式版页面。所以开发服务器在 /sw.js 上回一个
// 「自我注销」的脚本：浏览器检查更新时拿到它，旧缓存被清掉并自动刷新成开发版。
// 只清离线缓存（Cache Storage），不碰 IndexedDB 里的数据。
const DEV_SW = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await self.registration.unregister();
  for (const k of await caches.keys()) await caches.delete(k);
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
`;
function devClearsOfflineCache(): Plugin {
  return {
    name: 'hqq-dev-clears-offline-cache',
    configureServer(server) {
      server.middlewares.use('/sw.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript');
        res.setHeader('Cache-Control', 'no-store');
        res.end(DEV_SW);
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    devClearsOfflineCache(),
    VitePWA({
      // 有新版本时先提示，由用户点「刷新」，避免正在填写的表单被打断
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: '红旗旗工作台 · HQQ Workbench',
        short_name: '红旗旗工作台',
        description: '日记、学习打卡、月度计划与总结、日历，以及财智财务管理。数据只保存在本机。',
        lang: 'zh-CN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#FFFCFA',
        theme_color: '#FFFCFA',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: '记一笔', url: '/wealth/edit?s=expense', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: '写日记', url: '/diary?new=1', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: '学习打卡', url: '/study', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // 预缓存全部页面代码、样式、字体和图标，断网也能打开
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // 本机 OCR 在 Web Worker 里运行，worker 需要 ES 模块格式（里面有按需加载）
  worker: { format: 'es' },
  // 把很少变化的第三方库拆成单独文件：页面代码更新时浏览器仍可复用缓存里的库，首屏主文件也更小
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)[\\/]/ },
            { name: 'dexie', test: /node_modules[\\/]dexie[\\/]/ },
          ],
        },
      },
    },
  },
  // 开发和正式预览固定同一个地址；端口被占用时直接报错而不是换端口（数据是按地址存的）
  server: { port: 5777, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5777, strictPort: true, host: '127.0.0.1' },
});

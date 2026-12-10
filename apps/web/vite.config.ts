import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 有新版本时先提示，由用户点「刷新」，避免正在填写的表单被打断
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: '红旗工作台 · HQQ Workbench',
        short_name: '红旗工作台',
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
  server: { port: 5173, host: '127.0.0.1' },
  preview: { port: 4173, host: '127.0.0.1' },
});

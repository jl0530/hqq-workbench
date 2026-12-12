import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './styles/global.css';
import './styles/sketch.css';
import './styles/hqq.css';
import { migrateCloudSettings } from './lib/cloudSession';
import { initTheme } from './lib/theme';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { hydrate } from './store/useStore';
import { requestPersistentStorage, startAutoBackup } from './store/autoBackup';

// 匹配路由时立即加载页面，与 IndexedDB 读取并行。
const page = (load: () => Promise<{ default: ComponentType }>) =>
  async () => ({ Component: (await load()).default });

initTheme();
if (migrateCloudSettings()) {
  window.alert('云端模型配置已从长期存储移到当前标签页会话。关闭后需要重新填写 API Key，请先确认你已另行保管密钥。');
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'diary', lazy: page(() => import('./pages/Diary')) },
      { path: 'study', lazy: page(() => import('./pages/Study')) },
      { path: 'plan', lazy: page(() => import('./pages/Plan')) },
      { path: 'review', lazy: page(() => import('./pages/Review')) },
      { path: 'calendar', lazy: page(() => import('./pages/Calendar')) },
      { path: 'wealth', lazy: page(() => import('./pages/Wealth')) },
      { path: 'wealth/edit', lazy: page(() => import('./pages/FinanceEdit')) },
      { path: 'kids', lazy: page(() => import('./pages/Education')) },
      { path: 'settings', lazy: page(() => import('./pages/Settings')) },
      { path: '*', element: <Home /> },
    ],
  },
]);

void hydrate().then((ok) => {
  // 仅在本地数据库成功读取后再启动自动备份，避免读库异常时把初始演示数据写进备份文件夹
  if (ok) void startAutoBackup();
  void requestPersistentStorage();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});

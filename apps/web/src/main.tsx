import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './styles/global.css';
import './styles/sketch.css';
import './styles/hqq.css';
import { initTheme } from './lib/theme';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { hydrate } from './store/useStore';
import { requestPersistentStorage, startAutoBackup } from './store/autoBackup';

const Diary = lazy(() => import('./pages/Diary'));
const Study = lazy(() => import('./pages/Study'));
const Plan = lazy(() => import('./pages/Plan'));
const Review = lazy(() => import('./pages/Review'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Wealth = lazy(() => import('./pages/Wealth'));
const FinanceEdit = lazy(() => import('./pages/FinanceEdit'));
const Settings = lazy(() => import('./pages/Settings'));
const Education = lazy(() => import('./pages/Education'));

initTheme();

const wrap = (el: React.ReactNode) => <Suspense fallback={null}>{el}</Suspense>;

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'diary', element: wrap(<Diary />) },
      { path: 'study', element: wrap(<Study />) },
      { path: 'plan', element: wrap(<Plan />) },
      { path: 'review', element: wrap(<Review />) },
      { path: 'calendar', element: wrap(<Calendar />) },
      { path: 'wealth', element: wrap(<Wealth />) },
      { path: 'wealth/edit', element: wrap(<FinanceEdit />) },
      { path: 'kids', element: wrap(<Education />) },
      { path: 'settings', element: wrap(<Settings />) },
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

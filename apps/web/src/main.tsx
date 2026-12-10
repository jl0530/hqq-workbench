import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './styles/global.css';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { hydrate } from './store/useStore';

const Diary = lazy(() => import('./pages/Diary'));
const Study = lazy(() => import('./pages/Study'));
const Plan = lazy(() => import('./pages/Plan'));
const Review = lazy(() => import('./pages/Review'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Wealth = lazy(() => import('./pages/Wealth'));
const FinanceEdit = lazy(() => import('./pages/FinanceEdit'));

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
      { path: '*', element: <Home /> },
    ],
  },
]);

void hydrate().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});

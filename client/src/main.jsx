import { StrictMode, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';

const NewPage = lazy(() => import('./pages/NewPage.jsx'));
const SectionPage = lazy(() => import('./pages/SectionPage.jsx'));
const GroupPage = lazy(() => import('./pages/GroupPage.jsx'));
const TitlePage = lazy(() => import('./pages/TitlePage.jsx'));
const SearchPage = lazy(() => import('./pages/SearchPage.jsx'));
const MyList = lazy(() => import('./pages/MyList.jsx'));
const StatusPage = lazy(() => import('./pages/StatusPage.jsx'));
const BrowsePage = lazy(() => import('./pages/BrowsePage.jsx'));
const WatchPage = lazy(() => import('./pages/WatchPage.jsx'));
const LivePage = lazy(() => import('./pages/LivePage.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'new', element: <NewPage /> },
      { path: 'g/:group', element: <GroupPage /> },
      { path: 's/:slug', element: <SectionPage /> },
      { path: 't/:id', element: <TitlePage /> },
      { path: 'watch/:id/:fileId?', element: <WatchPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'my', element: <MyList /> },
      { path: 'status', element: <StatusPage /> },
      { path: 'browse', element: <BrowsePage /> },
      { path: 'live/:id?', element: <LivePage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

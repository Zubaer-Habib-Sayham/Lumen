import { Suspense, useEffect } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import Navbar from './Navbar.jsx';
import CommandPalette from './CommandPalette.jsx';
import PlayerHost from './Player.jsx';
import Footer from './Footer.jsx';
import TabBar from './TabBar.jsx';
import ReachBanner from './ReachBanner.jsx';

function PageFallback() {
  return (
    <div className="mx-auto max-w-[1800px] px-4 pt-28 sm:px-8">
      <div className="skeleton h-10 w-64 rounded-xl" />
      <div className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-5">
        {Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-[2/3] rounded-2xl" />)}
      </div>
    </div>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    const names = { '/': 'Home', '/new': 'New & Today', '/my': 'My List', '/status': 'Status', '/search': 'Search', '/browse': 'Browse' };
    if (names[pathname]) document.title = `${names[pathname]} · Lumen`;
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<PageFallback />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      {/* room for the phone tab bar */}
      <div className="h-[calc(64px+env(safe-area-inset-bottom))] xl:hidden" />
      <TabBar />
      <ReachBanner />
      <CommandPalette />
      <PlayerHost />
      <ScrollRestoration />
    </div>
  );
}

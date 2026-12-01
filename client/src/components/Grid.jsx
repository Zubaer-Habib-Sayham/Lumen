import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import PosterCard, { PosterSkeleton } from './PosterCard.jsx';

export const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-x-4 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(158px,1fr))] sm:gap-x-5';

export default function Grid({ items, loading, skeletons = 18, showSection, onEnd, hasMore, className }) {
  const sentinel = useRef(null);
  useEffect(() => {
    if (!onEnd || !hasMore || !sentinel.current) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && onEnd(), { rootMargin: '1200px 0px' });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [onEnd, hasMore, items?.length]);

  return (
    <>
      <div className={clsx(GRID, className)}>
        {items?.map((it) => <PosterCard key={it.id} item={it} showSection={showSection} change={it.change} className="animate-fade-up" />)}
        {loading && Array.from({ length: skeletons }, (_, i) => <PosterSkeleton key={`s${i}`} />)}
      </div>
      <div ref={sentinel} className="h-px" />
    </>
  );
}

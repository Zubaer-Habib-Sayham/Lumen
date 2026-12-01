import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import clsx from 'clsx';
import PosterCard, { PosterSkeleton } from './PosterCard.jsx';

const CARD_W = 'w-[138px] sm:w-[160px] lg:w-[178px] 2xl:w-[192px]';

export default function Rail({ title, href, items, accent = false, loading = false, showSection = false, subtitle }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { el.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [items?.length]);

  const scroll = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });

  return (
    <section className="group/rail relative cv-auto [contain-intrinsic-size:auto_360px]">
      <div className="mx-auto mb-3 flex max-w-[1800px] items-end justify-between gap-4 px-4 sm:px-8">
        <div>
          <h2 className={clsx('font-display text-xl font-semibold tracking-tight sm:text-2xl', accent && 'flex items-center gap-2')}>
            {accent && <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-ember-500 opacity-60" /><span className="bg-ember relative inline-flex size-2.5 rounded-full" /></span>}
            <span className={accent ? 'text-gradient' : ''}>{title}</span>
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-zinc-500">{subtitle}</p>}
        </div>
        {href && (
          <Link to={href} className="group/all flex shrink-0 items-center gap-1 text-sm font-medium text-zinc-400 transition hover:text-white">
            See all <ArrowRight className="size-4 transition group-hover/all:translate-x-0.5" />
          </Link>
        )}
      </div>
      <div className="relative">
        <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto scroll-smooth px-4 pb-4 pt-1 sm:gap-4 sm:px-8 [scroll-padding-inline:2rem]">
          {loading
            ? Array.from({ length: 10 }, (_, i) => <PosterSkeleton key={i} className={clsx(CARD_W, 'shrink-0')} />)
            : items.map((it) => <PosterCard key={it.id} item={it} showSection={showSection} change={it.change} className={clsx(CARD_W, 'shrink-0 snap-start')} />)}
        </div>
        {!edges.start && (
          <button onClick={() => scroll(-1)} aria-label="Scroll left"
            className="absolute left-0 top-0 z-10 hidden h-[calc(100%-3.5rem)] w-14 items-center justify-center bg-gradient-to-r from-ink-950 to-transparent opacity-0 transition group-hover/rail:opacity-100 sm:flex">
            <span className="grid size-10 place-items-center rounded-full border border-white/10 bg-ink-800/90 shadow-xl hover:bg-ink-700"><ChevronLeft className="size-5" /></span>
          </button>
        )}
        {!edges.end && (
          <button onClick={() => scroll(1)} aria-label="Scroll right"
            className="absolute right-0 top-0 z-10 hidden h-[calc(100%-3.5rem)] w-14 items-center justify-center bg-gradient-to-l from-ink-950 to-transparent opacity-0 transition group-hover/rail:opacity-100 sm:flex">
            <span className="grid size-10 place-items-center rounded-full border border-white/10 bg-ink-800/90 shadow-xl hover:bg-ink-700"><ChevronRight className="size-5" /></span>
          </button>
        )}
      </div>
    </section>
  );
}

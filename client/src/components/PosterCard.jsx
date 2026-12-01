import { memo } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Play, Star } from 'lucide-react';
import clsx from 'clsx';
import Img from './Img.jsx';
import Cover from './Cover.jsx';
import { titleQuery } from '../lib/api.js';
import { isFresh, yearText } from '../lib/format.js';

export function topQuality(q = []) {
  return ['4K', '1080p', '720p', '480p'].find((x) => q.includes(x));
}

function PosterCard({ item, className, showSection = false, change }) {
  const qc = useQueryClient();
  const fresh = isFresh(item.added_at, 48);
  const freshEp = !fresh && item.kind !== 'movie' && isFresh(item.latest_file_at, 72);
  const badge = change === 'episodes' || freshEp ? 'NEW EPISODES' : fresh || change === 'new' ? 'NEW' : null;
  const q = topQuality(item.qualities);
  const year = yearText(item);

  return (
    <Link
      to={`/t/${item.id}`}
      onMouseEnter={() => qc.prefetchQuery(titleQuery(item.id))}
      onFocus={() => qc.prefetchQuery(titleQuery(item.id))}
      className={clsx('group/card block outline-none', className)}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-ink-800 sm:rounded-2xl ring-1 ring-white/[.06] transition duration-300 ease-out-expo group-hover/card:-translate-y-1 group-hover/card:shadow-[0_18px_40px_-12px_rgba(0,0,0,.8),0_0_0_1px_rgba(255,138,107,.35)] group-focus-visible/card:ring-2 group-focus-visible/card:ring-ember-400">
        <Img
          src={item.poster}
          alt={item.title}
          className="size-full"
          imgClassName="transition-transform duration-700 ease-out-expo group-hover/card:scale-[1.06]"
          fallback={<Cover title={item.title} kind={item.kind} year={year} />}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/0 to-black/0 opacity-60 transition group-hover/card:opacity-100" />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {badge && (
            <span className={clsx('rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide shadow-lg',
              badge === 'NEW' ? 'bg-ember text-black' : 'bg-white text-black')}>
              {badge === 'NEW' ? 'NEW' : <><span className="sm:hidden">NEW EP</span><span className="hidden sm:inline">NEW EPISODES</span></>}
            </span>
          )}
        </div>
        {q && (
          <span className={clsx('absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold backdrop-blur-md',
            q === '4K' ? 'bg-gold-400/90 text-black' : 'bg-black/55 text-white/90 ring-1 ring-white/15')}>{q}</span>
        )}
        <div className="absolute inset-x-0 bottom-0 flex translate-y-2 items-end justify-between p-3 opacity-0 transition duration-300 group-hover/card:translate-y-0 group-hover/card:opacity-100">
          <span className="grid size-10 place-items-center rounded-full bg-white text-black shadow-xl">
            <Play className="ml-0.5 size-4 fill-current" />
          </span>
          {item.rating ? (
            <span className="flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold backdrop-blur">
              <Star className="size-3 fill-gold-400 text-gold-400" /> {Number(item.rating).toFixed(1)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="mt-2 px-0.5 sm:mt-2.5">
        <div className="line-clamp-1 text-[12.5px] font-medium text-zinc-100 transition group-hover/card:text-white sm:text-[13.5px]">{item.title}</div>
        <div className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500 sm:text-xs">
          {[showSection ? item.section_name : null, year, item.kind === 'series' && item.season_count > 1 ? `${item.season_count} seasons` : null]
            .filter(Boolean).join(' · ') || item.section_name}
        </div>
      </div>
    </Link>
  );
}

export default memo(PosterCard);

export function PosterSkeleton({ className }) {
  return (
    <div className={className}>
      <div className="skeleton aspect-[2/3] rounded-2xl" />
      <div className="skeleton mt-2.5 h-3.5 w-3/4 rounded" />
      <div className="skeleton mt-1.5 h-3 w-1/2 rounded" />
    </div>
  );
}

import { useEffect, useMemo, useState, useDeferredValue } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Search, ExternalLink, X } from 'lucide-react';
import clsx from 'clsx';
import { useSection, useSectionTitles } from '../lib/api.js';
import Grid from '../components/Grid.jsx';
import { KIND_ICONS } from '../components/Cover.jsx';
import { ago, bytes, hashHue } from '../lib/format.js';

const SORTS = [
  { id: 'new', label: 'Newest' },
  { id: 'updated', label: 'Recently updated' },
  { id: 'az', label: 'A–Z' },
  { id: 'year', label: 'Year' },
  { id: 'rating', label: 'Top rated' },
  { id: 'size', label: 'Largest' },
];
const fmt = new Intl.NumberFormat('en');

function Chip({ active, onClick, children, count }) {
  return (
    <button onClick={onClick}
      className={clsx('flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition',
        active ? 'border-transparent bg-white text-black' : 'border-white/10 bg-white/[.03] text-zinc-300 hover:border-white/25 hover:text-white')}>
      {children}
      {count != null && <span className={clsx('text-[11px] tabular-nums', active ? 'text-black/60' : 'text-zinc-500')}>{fmt.format(count)}</span>}
    </button>
  );
}

export default function SectionPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, isLoading: metaLoading, error } = useSection(slug);
  const [q, setQ] = useState(params.get('q') || '');
  const dq = useDeferredValue(q);

  const filters = useMemo(() => ({
    sort: params.get('sort') || undefined, // server applies the section's default
    year: params.get('year') || undefined,
    genre: params.get('genre') || undefined,
    quality: params.get('quality') || undefined,
    bucket: params.get('bucket') || undefined,
    q: dq.trim() || undefined,
  }), [params, dq]);
  const titles = useSectionTitles(slug, filters);
  const items = useMemo(() => titles.data?.pages.flatMap((p) => p.items) || [], [titles.data]);

  // Chips toggle: clicking the active value clears it.
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v && n.get(k) !== String(v)) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  useEffect(() => {
    const t = setTimeout(() => setParams((p) => {
      const n = new URLSearchParams(p);
      if (q.trim()) n.set('q', q.trim()); else n.delete('q');
      return n.toString() === p.toString() ? p : n;
    }, { replace: true }), 300);
    return () => clearTimeout(t);
  }, [q, setParams]);
  useEffect(() => { if (data?.section) document.title = `${data.section.name} · Lumen`; }, [data]);

  if (error?.status === 404) return <div className="px-8 pt-40 text-center text-zinc-400">This section doesn't exist. <Link className="text-ember-300" to="/">Go home</Link></div>;
  const s = data?.section;
  const Icon = KIND_ICONS[s?.kind] || KIND_ICONS.movie;
  const hue = hashHue(slug);
  const anyFilter = filters.year || filters.genre || filters.quality || filters.bucket || filters.q;

  return (
    <div>
      <header className="relative overflow-hidden pt-16">
        <div className="absolute inset-0">
          {data?.backdrops?.length ? (
            <div className="absolute inset-0 grid grid-cols-3 opacity-40">
              {data.backdrops.slice(0, 3).map((b) => <img key={b} src={b} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />)}
            </div>
          ) : null}
          <div className="absolute inset-0" style={{ background: `radial-gradient(80% 120% at 10% 0%, hsl(${hue} 70% 40% / .45), transparent 60%)` }} />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/80 to-ink-950/40" />
          <div className="grain absolute inset-0" />
        </div>
        <div className="relative mx-auto max-w-[1800px] px-4 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-24">
          {metaLoading ? <div className="skeleton h-14 w-80 rounded-xl" /> : (
            <>
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-400">
                <Icon className="size-4" /> <Link to={`/g/${s.grp}`} className="capitalize hover:text-white">{s.grp === 'apps' ? 'Apps & Learning' : s.grp}</Link>
              </div>
              <h1 className="mt-2 font-display text-[32px] font-bold leading-tight tracking-tight sm:text-6xl">{s.name}</h1>
              <p className="mt-1 text-zinc-400 sm:mt-2 sm:text-lg">{s.tagline}</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-zinc-400">
                <span><b className="font-semibold text-white tabular-nums">{fmt.format(s.title_count)}</b> titles</span>
                <span><b className="font-semibold text-white">{bytes(s.total_size)}</b> on the server</span>
                {s.last_sync_at && <span>synced {ago(s.last_sync_at)}</span>}
                <a href={s.source_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-white">Original folder <ExternalLink className="size-3.5" /></a>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="z-20 border-y border-white/[.06] bg-ink-950/85 backdrop-blur-xl sm:sticky sm:top-16">
        <div className="mx-auto max-w-[1800px] space-y-2.5 px-4 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${s?.name || ''}…`}
                className="h-10 w-full rounded-full border border-white/10 bg-white/[.04] pl-9 pr-8 text-[15px] placeholder:text-zinc-500 focus:border-white/25 focus:outline-none sm:h-9 sm:w-72 sm:text-sm" />
              {q && <button onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"><X className="size-4" /></button>}
            </div>
            <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-full border border-white/10 bg-white/[.03] p-1">
              {SORTS.map((o) => {
                const def = s?.default_sort || 'new';
                const label = o.id === 'az' && def === 'az' && s?.slug === 'imdb-top-250' ? 'Rank' : o.label;
                return (
                  <button key={o.id} onClick={() => setParams((p) => { const n = new URLSearchParams(p); if (o.id === def) n.delete('sort'); else n.set('sort', o.id); return n; }, { replace: true })}
                    className={clsx('shrink-0 rounded-full px-3 py-1 text-[13px] font-medium transition', (filters.sort || def) === o.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white')}>{label}</button>
                );
              })}
            </div>
            {data?.facets.qualities.length > 0 && (
              <div className="flex gap-1.5">
                {data.facets.qualities.slice(0, 4).map((x) => <Chip key={x.name} active={filters.quality === x.name} onClick={() => set('quality', x.name)}>{x.name}</Chip>)}
              </div>
            )}
            {anyFilter && <button onClick={() => { setQ(''); setParams({}, { replace: true }); }} className="ml-auto text-sm text-ember-300 hover:text-ember-400">Clear filters</button>}
          </div>
          {(data?.facets.buckets.length > 0 || data?.facets.genres.length > 0 || data?.facets.years.length > 0) && (
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:-mx-8 sm:px-8">
              {data.facets.buckets.map((b) => <Chip key={b.name} active={filters.bucket === b.name} count={b.n} onClick={() => set('bucket', b.name)}>{b.name.replace(/[-_]+/g, ' ')}</Chip>)}
              {data.facets.genres.map((g) => <Chip key={g.name} active={filters.genre === g.name} count={g.n} onClick={() => set('genre', g.name)}>{g.name}</Chip>)}
              {data.facets.genres.length > 0 && data.facets.years.length > 0 && <span className="mx-1 w-px shrink-0 bg-white/10" />}
              {data.facets.years.slice(0, 40).map((y) => <Chip key={y.year} active={filters.year === String(y.year)} onClick={() => set('year', y.year)}>{y.year}</Chip>)}
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[1800px] px-4 pt-8 sm:px-8">
        {!titles.isLoading && !items.length ? (
          <div className="rounded-3xl border border-dashed border-white/10 px-6 py-20 text-center text-zinc-400">
            {s?.title_count ? 'Nothing matches these filters.' : 'This section is still being indexed. It will fill in automatically.'}
          </div>
        ) : (
          <Grid items={items} loading={titles.isLoading || titles.isFetchingNextPage} skeletons={titles.isLoading ? 24 : 12}
            hasMore={titles.hasNextPage} onEnd={() => !titles.isFetchingNextPage && titles.fetchNextPage()}
            className={clsx(titles.isPlaceholderData && 'opacity-60 transition-opacity')} />
        )}
      </div>
    </div>
  );
}

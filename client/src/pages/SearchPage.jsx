import { useDeferredValue, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Search } from 'lucide-react';
import { useSearch } from '../lib/api.js';
import Grid from '../components/Grid.jsx';

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const dq = useDeferredValue(q);
  const { data, isLoading, isFetching } = useSearch(dq, 60);

  useEffect(() => { setQ(params.get('q') || ''); }, [params]);
  useEffect(() => {
    const t = setTimeout(() => setParams(q.trim() ? { q: q.trim() } : {}, { replace: true }), 350);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-[1800px] px-4 pt-28 sm:px-8">
      <div className="relative mx-auto max-w-3xl">
        <Search className="pointer-events-none absolute left-5 top-1/2 size-6 -translate-y-1/2 text-zinc-500" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search every server…" spellCheck={false}
          className="h-16 w-full rounded-full border border-white/10 bg-white/[.04] pl-14 pr-6 font-display text-xl placeholder:text-zinc-500 focus:border-white/25 focus:outline-none" />
      </div>
      <div className="mt-10">
        {dq.trim() && (
          <p className="mb-6 text-sm text-zinc-500">
            {isFetching ? 'Searching…' : `${data?.items.length || 0} result${data?.items.length === 1 ? '' : 's'} for “${dq}”`}
          </p>
        )}
        {dq.trim() ? <Grid items={data?.items} loading={isLoading} showSection /> : (
          <p className="text-center text-zinc-500">Type to search titles across all sections. Typos are fine.</p>
        )}
      </div>
    </div>
  );
}

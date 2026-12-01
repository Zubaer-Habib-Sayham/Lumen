import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { useNew, useMeta } from '../lib/api.js';
import Grid from '../components/Grid.jsx';
import { dayHeading, dayKey } from '../lib/format.js';

const RANGES = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
];

export default function NewPage() {
  const [params, setParams] = useSearchParams();
  const range = params.get('range') || 'today';
  const section = params.get('section') || '';
  const { data, isLoading, isFetching } = useNew(range, section);
  const { data: meta } = useMeta();
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });

  const groups = useMemo(() => {
    const out = [];
    const idx = new Map();
    for (const it of data?.items || []) {
      const k = dayKey(it.changed_at);
      if (!idx.has(k)) { idx.set(k, out.length); out.push({ key: k, date: it.changed_at, items: [] }); }
      out[idx.get(k)].items.push(it);
    }
    return out;
  }, [data]);

  const sectionsWithItems = useMemo(() => {
    const all = meta?.groups.flatMap((g) => g.sections) || [];
    return all;
  }, [meta]);

  const total = data?.items.length || 0;

  return (
    <div className="mx-auto max-w-[1800px] px-4 pt-28 sm:px-8">
      <div className="relative">
        <div className="absolute -left-20 -top-24 size-80 rounded-full bg-ember-500/20 blur-3xl" />
        <div className="relative flex items-center gap-2 text-sm font-semibold text-ember-300"><Sparkles className="size-4" /> Fresh on the servers</div>
        <h1 className="relative mt-2 font-display text-4xl font-bold tracking-tight sm:text-6xl">New <span className="text-gradient">&amp;</span> Today</h1>
        <p className="relative mt-3 max-w-2xl text-zinc-400">Every new upload and every new episode across all servers, worked out live from the file timestamps, so nothing slips through.</p>
      </div>

      <div className="sticky top-16 z-20 -mx-4 mt-8 border-b border-white/[.06] bg-ink-950/85 px-4 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-full border border-white/10 bg-white/[.03] p-1">
            {RANGES.map((r) => (
              <button key={r.id} onClick={() => set('range', r.id === 'today' ? '' : r.id)}
                className={clsx('rounded-full px-4 py-1.5 text-sm font-medium transition', range === r.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white')}>{r.label}</button>
            ))}
          </div>
          <select value={section} onChange={(e) => set('section', e.target.value)}
            className="h-9 rounded-full border border-white/10 bg-ink-850 px-4 text-sm text-zinc-200 focus:outline-none">
            <option value="">All sections</option>
            {sectionsWithItems.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
          <span className="ml-auto text-sm tabular-nums text-zinc-500">{isFetching ? 'Updating…' : `${total} item${total === 1 ? '' : 's'}`}</span>
        </div>
      </div>

      <div className="mt-8 space-y-12">
        {isLoading && <Grid items={[]} loading />}
        {!isLoading && !total && (
          <div className="rounded-3xl border border-dashed border-white/10 px-6 py-20 text-center">
            <div className="font-display text-2xl font-semibold">Nothing new {range === 'today' ? 'yet today' : 'in this range'}</div>
            <p className="mt-2 text-zinc-500">Uploads usually land through the day. Try “This week”.</p>
            {range === 'today' && <button onClick={() => set('range', 'week')} className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Show this week</button>}
          </div>
        )}
        {groups.map((g) => (
          <section key={g.key}>
            <div className="mb-5 flex items-baseline gap-3">
              <h2 className="font-display text-2xl font-semibold">{dayHeading(g.date)}</h2>
              <span className="text-sm tabular-nums text-zinc-500">{g.items.length} update{g.items.length === 1 ? '' : 's'}</span>
            </div>
            <Grid items={g.items} showSection />
          </section>
        ))}
      </div>
    </div>
  );
}

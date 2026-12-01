import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw, CheckCircle2, Database, ImageIcon, Server, Zap } from 'lucide-react';
import clsx from 'clsx';
import { useStatus, post } from '../lib/api.js';
import { ago, bytes } from '../lib/format.js';

const fmt = new Intl.NumberFormat('en');

function Stat({ icon: Icon, label, value, sub }) {
  return (
    <div className="rounded-3xl border border-white/[.07] bg-ink-900/70 p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500"><Icon className="size-4" />{label}</div>
      <div className="mt-3 font-display text-3xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-sm text-zinc-500">{sub}</div>}
    </div>
  );
}

export default function StatusPage() {
  const [fast, setFast] = useState(true);
  const { data: s } = useStatus(fast);
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');
  const sync = async (mode) => {
    try { await post(`/admin/crawl?mode=${mode}`); setMsg(`Started a ${mode} sync`); setFast(true); qc.invalidateQueries({ queryKey: ['status'] }); }
    catch (e) { setMsg(e.message); }
  };
  if (!s) return <div className="grid place-items-center pt-48"><Loader2 className="size-8 animate-spin text-zinc-500" /></div>;
  const by = s.enrich.byStatus || {};
  const enrichTotal = (by.done || 0) + (by.miss || 0) + (by.pending || 0);
  const enrichPct = enrichTotal ? Math.round((((by.done || 0) + (by.miss || 0)) / enrichTotal) * 100) : 100;

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-28 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Sync status</h1>
          <p className="mt-2 text-zinc-400">Lumen keeps a live copy of the B.net servers: quick check every 10 minutes, deep check every 6 hours, full re-sync weekly.</p>
        </div>
        <div className={clsx('flex gap-2', s.static && 'hidden')}>
          {['quick', 'deep', 'full'].map((m) => (
            <button key={m} disabled={s.crawl.running} onClick={() => sync(m)}
              className="flex h-10 items-center gap-2 rounded-full bg-white/[.07] px-4 text-sm font-medium capitalize transition hover:bg-white/[.14] disabled:opacity-40">
              <RefreshCw className="size-4" />{m} sync
            </button>
          ))}
        </div>
      </div>
      {msg && <p className="mt-3 text-sm text-ember-300">{msg}</p>}

      <div className={clsx('mt-8 flex items-center gap-3 rounded-2xl border px-5 py-4', s.crawl.running ? 'border-ember-500/30 bg-ember-500/10' : 'border-emerald-500/20 bg-emerald-500/5')}>
        {s.crawl.running ? <Loader2 className="size-5 animate-spin text-ember-400" /> : <CheckCircle2 className="size-5 text-emerald-400" />}
        <div className="text-sm">
          {s.static
            ? <>Library snapshot updated <b>{ago(s.generatedAt)}</b>. New uploads appear here automatically.</>
            : s.crawl.running
            ? <>Running a <b>{s.crawl.mode}</b> sync, started {ago(s.crawl.startedAt)}{s.crawl.current.length ? <> · working on {s.crawl.current.slice(0, 4).join(', ')}{s.crawl.current.length > 4 ? ` +${s.crawl.current.length - 4}` : ''}</> : null}</>
            : <>Idle. {s.runs[0]?.finished_at ? <>Last sync ({s.runs[0].mode}) finished {ago(s.runs[0].finished_at)}.</> : null}</>}
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Database} label="Titles" value={fmt.format(s.totals.titles)} sub={`${fmt.format(s.totals.files)} files`} />
        <Stat icon={Server} label="Library size" value={bytes(s.totals.bytes)} sub="across 6 servers" />
        <Stat icon={ImageIcon} label="Artwork" value={`${enrichPct}%`} sub={`${fmt.format(by.done || 0)} matched · ${fmt.format(by.pending || 0)} queued`} />
        <Stat icon={Zap} label="Metadata source" value={s.enrich.tmdb ? 'TMDB' : 'Keyless'} sub={s.enrich.tmdb ? 'Best quality' : 'IMDb · TVmaze · Wikipedia · Steam'} />
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[.06]"><div className="bg-ember h-full transition-all duration-700" style={{ width: `${enrichPct}%` }} /></div>

      <h2 className="mt-12 font-display text-2xl font-semibold">Sections</h2>
      <div className="mt-4 overflow-hidden rounded-3xl border border-white/[.07]">
        <table className="w-full text-sm">
          <thead className="bg-white/[.03] text-left text-xs uppercase tracking-wider text-zinc-500">
            <tr><th className="px-5 py-3 font-semibold">Section</th><th className="px-5 py-3 text-right font-semibold">Titles</th><th className="hidden px-5 py-3 text-right font-semibold sm:table-cell">Size</th><th className="px-5 py-3 text-right font-semibold">Last sync</th></tr>
          </thead>
          <tbody className="divide-y divide-white/[.05]">
            {s.sections.map((x) => (
              <tr key={x.slug} className="hover:bg-white/[.02]">
                <td className="px-5 py-3"><Link to={`/s/${x.slug}`} className="font-medium hover:text-ember-300">{x.name}</Link>
                  {s.crawl.current.includes(x.slug) && <Loader2 className="ml-2 inline size-3.5 animate-spin text-ember-400" />}</td>
                <td className="px-5 py-3 text-right tabular-nums text-zinc-300">{fmt.format(x.title_count)}</td>
                <td className="hidden px-5 py-3 text-right tabular-nums text-zinc-400 sm:table-cell">{bytes(x.total_size)}</td>
                <td className="px-5 py-3 text-right text-zinc-500">{x.last_sync_at ? ago(x.last_sync_at) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-12 font-display text-2xl font-semibold">Recent runs</h2>
      <div className="mt-4 space-y-2">
        {s.runs.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border border-white/[.06] px-5 py-3 text-sm">
            <span className="w-14 font-semibold capitalize">{r.mode}</span>
            <span className="text-zinc-400">{ago(r.started_at)}</span>
            <span className="text-zinc-400">{r.finished_at ? `${Math.round((new Date(r.finished_at) - new Date(r.started_at)) / 1000)}s` : 'running…'}</span>
            <span className="text-zinc-400 tabular-nums">{fmt.format(r.dirs_listed)} folders read</span>
            <span className="text-emerald-400 tabular-nums">+{r.titles_new}</span>
            {r.titles_removed > 0 && <span className="text-red-400 tabular-nums">−{r.titles_removed}</span>}
            {r.errors > 0 && <span className="text-gold-400" title={r.error_sample || ''}>{r.errors} errors</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

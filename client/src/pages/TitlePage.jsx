import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { Play, Download, Star, Bookmark, BookmarkCheck, ExternalLink, FolderOpen, ListVideo, Clock, HardDrive, Calendar, FileVideo, File as FileIcon } from 'lucide-react';
import clsx from 'clsx';
import { useTitle, useRelated } from '../lib/api.js';
import { useWatchlist, toggleWatchlist, useProgress } from '../lib/store.js';
import Img from '../components/Img.jsx';
import Cover from '../components/Cover.jsx';
import Rail from '../components/Rail.jsx';
import { openPlayer, CopyButton } from '../components/Player.jsx';
import { bytes, ago, dateLabel, yearText, isPlayable } from '../lib/format.js';

const fmt = new Intl.NumberFormat('en');

function seasonKey(f) {
  if (f.season != null) return `Season ${f.season}`;
  return f.rel_dir || 'Files';
}

function downloadPlaylist(title, files) {
  const body = ['#EXTM3U', ...files.flatMap((f) => [`#EXTINF:-1,${title} - ${f.name}`, f.url])].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'audio/x-mpegurl' }));
  a.download = `${title.replace(/[^\w\s-]+/g, '').trim() || 'playlist'}.m3u`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function FileRow({ f, title, files, prog }) {
  const playable = isPlayable(f);
  const p = prog[f.id];
  const pct = p?.d ? Math.min(100, (p.t / p.d) * 100) : 0;
  const Icon = playable ? FileVideo : FileIcon;
  return (
    <div className="group relative flex items-center gap-3 rounded-2xl px-3 py-3 transition hover:bg-white/[.04] sm:gap-4 sm:px-4">
      {f.episode != null ? (
        <div className="w-10 shrink-0 text-center font-display text-2xl font-semibold tabular-nums text-zinc-500 group-hover:text-white">{f.episode}</div>
      ) : (
        <Icon className="size-5 shrink-0 text-zinc-500" />
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-zinc-100" title={f.name}>{f.name}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-zinc-500">
          {f.quality && <span className="font-semibold text-zinc-400">{f.quality}</span>}
          <span>{bytes(f.size)}</span>
          {f.mtime && <span>{ago(f.mtime)}</span>}
        </div>
        {pct > 0 && <div className="mt-2 h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/10"><div className="bg-ember h-full" style={{ width: `${pct}%` }} /></div>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {playable && (
          <button onClick={() => openPlayer(title, files, files.indexOf(f))} className="grid size-9 place-items-center rounded-full bg-white text-black transition hover:scale-105" title="Play">
            <Play className="ml-0.5 size-4 fill-current" />
          </button>
        )}
        <a href={f.url} className="grid size-9 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white" title="Download"><Download className="size-4" /></a>
        <CopyButton text={f.url} label="" className="hidden size-9 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white sm:grid [&>span]:hidden" />
      </div>
    </div>
  );
}

export default function TitlePage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: t, isLoading, error } = useTitle(id);
  const list = useWatchlist();
  const prog = useProgress();
  const saved = t && list.some((x) => x.id === t.id);
  const [season, setSeason] = useState(null);
  const autoplayed = useRef(false);
  const related = useRelated(t?.related);

  const groups = useMemo(() => {
    const m = new Map();
    for (const f of t?.files || []) {
      const k = seasonKey(f);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(f);
    }
    return [...m.entries()];
  }, [t]);
  const videos = useMemo(() => (t?.files || []).filter(isPlayable), [t]);
  const active = groups.find(([k]) => k === season) || groups[0];

  // Resume: the most recently watched file of this title, else the first video.
  const resume = useMemo(() => {
    let best = null;
    for (const f of videos) { const p = prog[f.id]; if (p && (!best || p.at > best.at)) best = { ...p, f }; }
    return best;
  }, [videos, prog]);

  useEffect(() => { if (t?.title) document.title = `${t.title} · Lumen`; }, [t?.title]);
  // New title (not a background refetch of this one): reset the season tab and allow ?play=1 again.
  useEffect(() => { setSeason(null); autoplayed.current = false; }, [id]);
  useEffect(() => {
    if (t && params.get('play') && videos.length && !autoplayed.current) {
      autoplayed.current = true;
      openPlayer(t, videos, resume ? videos.indexOf(resume.f) : 0);
      setParams({}, { replace: true });
    }
  }, [t, params, videos, resume, setParams]);

  if (error) return <div className="px-8 pt-40 text-center text-zinc-400">{error.status === 404 ? 'This title is no longer on the server.' : error.message} <Link className="text-ember-300" to="/">Go home</Link></div>;
  if (isLoading || !t) return (
    <div className="mx-auto max-w-[1800px] px-4 pt-32 sm:px-8">
      <div className="flex gap-8"><div className="skeleton hidden aspect-[2/3] w-64 rounded-3xl md:block" /><div className="flex-1 space-y-4"><div className="skeleton h-14 w-2/3 rounded-xl" /><div className="skeleton h-5 w-1/3 rounded" /><div className="skeleton h-24 w-full max-w-2xl rounded-xl" /></div></div>
    </div>
  );

  const year = yearText(t);
  const bg = t.backdrop || t.poster;
  const isSeries = groups.some(([k]) => k.startsWith('Season')) || t.kind === 'series';
  const playFile = resume?.f || videos[0];

  return (
    <div>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {bg ? (
            <motion.img initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2 }}
              src={bg} alt="" referrerPolicy="no-referrer"
              className={clsx('size-full object-cover object-[center_20%]', !t.backdrop && 'scale-125 opacity-60 blur-3xl')} />
          ) : <div className="size-full opacity-60"><Cover title={t.title} kind={t.kind} /></div>}
          <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/80 to-ink-950/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/30 to-ink-950/50" />
          <div className="grain absolute inset-0" />
        </div>

        <div className="relative mx-auto flex max-w-[1800px] flex-col gap-8 px-4 pb-10 pt-24 sm:px-8 md:flex-row md:items-end md:pb-12 md:pt-40">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
            className="hidden w-56 shrink-0 overflow-hidden rounded-3xl shadow-2xl shadow-black/70 ring-1 ring-white/10 md:block lg:w-64">
            <Img src={t.poster} alt={t.title} priority className="aspect-[2/3]" fallback={<div className="aspect-[2/3]"><Cover title={t.title} kind={t.kind} year={year} /></div>} />
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.05 }} className="min-w-0 flex-1">
            <div className="flex items-end gap-4">
              {/* phones: compact poster beside the title so Play stays above the fold */}
              <div className="w-[88px] shrink-0 overflow-hidden rounded-2xl shadow-xl shadow-black/60 ring-1 ring-white/10 md:hidden">
                <Img src={t.poster} alt="" priority className="aspect-[2/3]" fallback={<div className="aspect-[2/3]"><Cover title={t.title} kind={t.kind} compact /></div>} />
              </div>
              <div className="min-w-0">
                <Link to={`/s/${t.section}`} className="text-sm font-semibold text-ember-300 hover:text-ember-400">{t.section_name}</Link>
                <h1 className="mt-1 font-display text-[28px] font-bold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">{t.title}</h1>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-300">
              {t.rating ? <span className="flex items-center gap-1.5 font-semibold text-white"><Star className="size-4 fill-gold-400 text-gold-400" />{Number(t.rating).toFixed(1)}{t.votes ? <span className="font-normal text-zinc-500">({fmt.format(t.votes)})</span> : null}</span> : null}
              {year && <span className="flex items-center gap-1.5"><Calendar className="size-4 text-zinc-500" />{year}</span>}
              {t.runtime ? <span className="flex items-center gap-1.5"><Clock className="size-4 text-zinc-500" />{t.runtime} min</span> : null}
              {isSeries && t.season_count > 0 && <span className="flex items-center gap-1.5"><ListVideo className="size-4 text-zinc-500" />{t.season_count} season{t.season_count > 1 ? 's' : ''} · {videos.length} episodes</span>}
              <span className="flex items-center gap-1.5"><HardDrive className="size-4 text-zinc-500" />{bytes(t.total_size)}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {t.qualities?.map((q) => <span key={q} className={clsx('rounded-md px-2 py-0.5 text-xs font-bold', q === '4K' ? 'bg-gold-400 text-black' : 'bg-white/10 text-white ring-1 ring-white/15')}>{q}</span>)}
              {t.tags?.filter((x) => !t.qualities?.includes(x)).map((x) => <span key={x} className="rounded-md bg-white/5 px-2 py-0.5 text-xs font-medium text-zinc-300 ring-1 ring-white/10">{x}</span>)}
              {t.genres?.map((g) => <Link key={g} to={`/s/${t.section}?genre=${encodeURIComponent(g)}`} className="rounded-full bg-white/[.06] px-3 py-0.5 text-xs text-zinc-300 hover:bg-white/15">{g}</Link>)}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
              {playFile && (
                <button onClick={() => openPlayer(t, videos, videos.indexOf(playFile))}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white px-6 font-semibold text-black shadow-xl transition hover:scale-[1.03] active:scale-95 sm:flex-none">
                  <Play className="size-5 fill-current" />
                  {resume ? `Resume${resume.f.episode != null ? ` E${resume.f.episode}` : ''}` : 'Play'}
                </button>
              )}
              {!isSeries && videos.length === 1 && (
                <a href={videos[0].url} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white/15 px-6 font-semibold backdrop-blur transition hover:bg-white/25 sm:flex-none">
                  <Download className="size-5" /> Download <span className="hidden text-sm font-normal text-white/60 sm:inline">{bytes(videos[0].size)}</span>
                </a>
              )}
              <button onClick={() => toggleWatchlist(t)}
                className={clsx('flex h-12 items-center gap-2 rounded-full px-5 font-semibold transition', saved ? 'bg-ember-500/20 text-ember-300 ring-1 ring-ember-500/40' : 'bg-white/10 hover:bg-white/20')}>
                {saved ? <BookmarkCheck className="size-5" /> : <Bookmark className="size-5" />} {saved ? 'In My List' : 'My List'}
              </button>
              <a href={t.url} target="_blank" rel="noreferrer" title="Open the original folder"
                className="grid size-12 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"><FolderOpen className="size-5" /></a>
              {t.imdb_id && <a href={`https://www.imdb.com/title/${t.imdb_id}/`} target="_blank" rel="noreferrer" className="flex h-12 items-center gap-1.5 rounded-full bg-[#f5c518] px-4 text-sm font-black text-black">IMDb <ExternalLink className="size-3.5" /></a>}
            </div>
            {t.overview && <p className="mt-5 max-w-3xl text-[15px] leading-relaxed text-zinc-300">{t.overview}</p>}
            {t.cast_names && <p className="mt-3 text-sm text-zinc-500"><span className="text-zinc-400">Starring</span> {t.cast_names}</p>}

            {t.versions?.length > 1 && (
              <div className="mt-6">
                <div className="mb-2 text-xs font-semibold uppercase tracking-[.16em] text-zinc-500">Available as</div>
                <div className="flex flex-wrap gap-2">
                  {t.versions.map((v) => {
                    const here = v.id === t.id;
                    const label = [v.qualities?.includes('4K') ? '4K' : v.qualities?.[0], v.tags?.includes('Dual Audio') && v.section !== 'dual-audio' ? 'Dual Audio' : null].filter(Boolean).join(' · ');
                    return (
                      <Link key={v.id} to={`/t/${v.id}`} replace
                        className={clsx('rounded-2xl border px-3.5 py-2 text-left transition',
                          here ? 'border-white/60 bg-white/10' : 'border-white/10 bg-white/[.03] hover:border-white/30')}>
                        <div className="text-sm font-medium text-white">{v.section_name}</div>
                        <div className="text-xs text-zinc-400">{[label, bytes(v.total_size)].filter(Boolean).join(' · ')}</div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="mt-4 text-xs text-zinc-500">Added to the server {dateLabel(t.added_at)}{t.latest_file_at && t.kind !== 'movie' ? ` · last updated ${ago(t.latest_file_at)}` : ''}</p>
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-[1800px] px-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold">{isSeries ? 'Episodes' : 'Files'} <span className="text-base font-normal text-zinc-500">· {fmt.format(t.files.length)}</span></h2>
          {active && active[1].filter(isPlayable).length > 1 && (
            <button onClick={() => downloadPlaylist(`${t.title} ${active[0]}`, active[1].filter(isPlayable))}
              className="flex h-9 items-center gap-2 rounded-full bg-white/[.06] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[.12] hover:text-white">
              <ListVideo className="size-4" /> {active[0]} playlist (.m3u for VLC)
            </button>
          )}
        </div>
        {groups.length > 1 && (
          <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto">
            {groups.map(([k, fs]) => (
              <button key={k} onClick={() => setSeason(k)}
                className={clsx('flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition',
                  active[0] === k ? 'bg-white text-black' : 'bg-white/[.05] text-zinc-300 hover:bg-white/[.1]')}>
                {k.replace(/[-_]+/g, ' ')} <span className={clsx('text-xs tabular-nums', active[0] === k ? 'text-black/50' : 'text-zinc-500')}>{fs.length}</span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-4 divide-y divide-white/[.04] rounded-3xl border border-white/[.06] bg-ink-900/60 p-1.5">
          {active?.[1].map((f) => <FileRow key={f.id} f={f} title={t} files={videos} prog={prog} />)}
          {!t.files.length && <div className="p-8 text-center text-zinc-500">No files in this folder yet.</div>}
        </div>
      </section>

      {related.length > 0 && (
        <div className="mt-16"><Rail title="More like this" items={related} href={`/s/${t.section}`} /></div>
      )}
    </div>
  );
}

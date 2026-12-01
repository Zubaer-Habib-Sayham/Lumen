import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Star, Download, Maximize, Bookmark, BookmarkCheck, Info, SkipBack, SkipForward, AlertTriangle, ChevronDown, Play } from 'lucide-react';
import clsx from 'clsx';
import { useTitle, useRelated, useSearch } from '../lib/api.js';
import { useReach } from '../lib/reach.js';
import { progress, saveProgress, useProgress, useWatchlist, toggleWatchlist } from '../lib/store.js';
import { normalize } from '../lib/static.js';
import { bytes, ago, yearText, isPlayable } from '../lib/format.js';
import CopyButton from '../components/CopyButton.jsx';
import Img from '../components/Img.jsx';
import Cover from '../components/Cover.jsx';
import { topQuality } from '../components/PosterCard.jsx';
import SubtitleMenu, { useSubtitles } from '../components/SubtitleMenu.jsx';

const epLabel = (f) => (f?.episode != null ? `${f.season != null ? `S${String(f.season).padStart(2, '0')} · ` : ''}E${String(f.episode).padStart(2, '0')}` : null);
const seasonKey = (f) => (f.season != null ? `Season ${f.season}` : f.rel_dir || 'Episodes');

/** "The Godfather Part II" -> "The Godfather", "John Wick: Chapter 4" -> "John Wick", "Toy Story 3" -> "Toy Story" */
function franchiseBase(title = '') {
  let s = title
    .replace(/\s+collection$/i, '')
    .split(/\s*[:–—]\s+|\s+-\s+/)[0]
    .replace(/\s+and the\s+.*$/i, '')
    .replace(/\s+(part|chapter|episode|vol\.?|volume)\s+[\divxlc]+.*$/i, '')
    .replace(/\s+([ivx]{1,4}|\d{1,2})$/i, '')
    .trim();
  return normalize(s).length >= 4 ? s : '';
}

/** A compact row for the "Up next" column, like YouTube's sidebar. */
function MiniRow({ to, item, sub, active, replace }) {
  return (
    <Link to={to} replace={replace}
      className={clsx('group flex gap-3 rounded-xl p-1.5 transition', active ? 'bg-white/[.09]' : 'hover:bg-white/[.05]')}>
      <div className="w-[60px] shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
        <Img src={item.thumb || item.poster} alt="" className="aspect-[2/3]"
          fallback={<div className="aspect-[2/3]"><Cover title={item.title} kind={item.kind} compact /></div>} />
      </div>
      <div className="min-w-0 py-0.5">
        <div className="line-clamp-2 text-[13.5px] font-medium leading-snug text-zinc-100 group-hover:text-white">{item.title}</div>
        <div className="mt-1 line-clamp-1 text-xs text-zinc-500">{sub}</div>
      </div>
    </Link>
  );
}

function Panel({ title, children, right }) {
  return (
    <section className="rounded-2xl border border-white/[.06] bg-ink-900/60 p-3">
      <div className="mb-2 flex items-center justify-between px-1.5">
        <h2 className="font-display text-[17px] font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export default function WatchPage() {
  const { id, fileId } = useParams();
  const navigate = useNavigate();
  const { data: t, isLoading, error } = useTitle(id);
  const prog = useProgress();
  const list = useWatchlist();
  const reach = useReach();
  const related = useRelated(t?.related);
  const video = useRef(null);
  const lastSaved = useRef(-1);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [season, setSeason] = useState(null);

  const videos = useMemo(() => (t?.files || []).filter(isPlayable), [t]);
  // The file to play: the one in the URL, else where you left off, else the first.
  const file = useMemo(() => {
    if (!videos.length) return null;
    if (fileId) return videos.find((f) => String(f.id) === fileId) || videos[0];
    let best = null;
    for (const f of videos) { const p = progress.get()[f.id]; if (p && (!best || p.at > best.at)) best = { ...p, f }; }
    return best?.f || videos[0];
  }, [videos, fileId]);
  const idx = file ? videos.indexOf(file) : -1;
  const prev = idx > 0 ? videos[idx - 1] : null;
  const next = idx >= 0 && idx < videos.length - 1 ? videos[idx + 1] : null;
  const isSeries = t && (t.kind !== 'movie' || videos.some((f) => f.episode != null)) && videos.length > 1;
  const subs = useSubtitles(t?.files, file, video);

  const seasons = useMemo(() => {
    const m = new Map();
    for (const f of videos) { const k = seasonKey(f); if (!m.has(k)) m.set(k, []); m.get(k).push(f); }
    return [...m.entries()];
  }, [videos]);
  const activeSeason = seasons.find(([k]) => k === season) || seasons.find(([, fs]) => fs.includes(file)) || seasons[0];

  const base = franchiseBase(t?.folder_title || t?.title);
  const fr = useSearch(base, 40);
  const franchise = useMemo(() => {
    if (!base || !fr.data) return [];
    const nb = normalize(base);
    const seen = new Set([`${normalize(t.title)}|${t.year || ''}`]);
    const out = [];
    for (const x of fr.data.items) {
      const k = `${normalize(x.title)}|${x.year || ''}`;
      if (x.id === t.id || seen.has(k) || x.kind !== t.kind || !normalize(x.title).startsWith(nb)) continue;
      seen.add(k); out.push(x);
    }
    return out.sort((a, b) => (a.year || 9999) - (b.year || 9999)).slice(0, 12);
  }, [fr.data, base, t]);

  useEffect(() => { setFailed(false); lastSaved.current = -1; }, [file?.id]);
  useEffect(() => { if (t) document.title = `${file?.episode != null ? `${epLabel(file)} · ` : ''}${t.title} · Lumen`; }, [t, file]);
  useEffect(() => { setSeason(null); setMore(false); }, [id]);

  const persist = () => {
    const v = video.current;
    if (v && file && v.duration && isFinite(v.duration)) saveProgress(t, file, Math.floor(v.currentTime), Math.floor(v.duration));
  };

  // Episode switches replace history, so Back always returns to where you came from.
  const goTo = (f) => { persist(); navigate(`/watch/${id}/${f.id}`, { replace: true }); };
  const fullscreen = () => {
    const v = video.current;
    if (!v) return;
    if (v.requestFullscreen) v.requestFullscreen().catch(() => {});
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone Safari
  };

  if (error) return <div className="px-8 pt-40 text-center text-zinc-400">{error.status === 404 ? 'This title is no longer on the server.' : error.message} <Link className="text-ember-300" to="/">Go home</Link></div>;
  const saved = t && list.some((x) => x.id === t.id);
  const q = t && topQuality(t.qualities);
  const blocked = reach === 'blocked';

  return (
    <div className="pt-16">
      {/* ---------- player: always fully visible, controls included ---------- */}
      <div className="bg-black">
        <div className="mx-auto aspect-video max-h-[calc(100svh-4rem)] w-full max-w-[1600px] lg:max-h-[72svh]">
          {isLoading || !t ? <div className="size-full animate-pulse bg-ink-900" /> : !file ? (
            <div className="grid size-full place-items-center text-zinc-400">No playable video in this folder. <Link to={`/t/${id}`} className="text-ember-300">See files</Link></div>
          ) : failed || blocked ? (
            <div className="grid size-full place-items-center px-6">
              <div className="max-w-md text-center">
                <AlertTriangle className="mx-auto size-9 text-gold-400" />
                <h3 className="mt-3 font-display text-lg font-semibold sm:text-xl">{blocked ? "The B.net server isn't reachable from here" : "Your browser can't play this file"}</h3>
                <p className="mt-2 text-sm text-zinc-400">{blocked
                  ? 'Its files only stream on Bangladeshi ISPs connected to BDIX. On one of those networks this plays instantly, at full speed.'
                  : 'Some files use codecs browsers don’t support. Download it, or copy the link into VLC (Media → Open Network Stream).'}</p>
                {!blocked && <div className="mt-5 flex justify-center gap-2">
                  <a href={file.url} className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black"><Download className="size-4" />Download</a>
                  <CopyButton text={file.url} className="flex h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/20" />
                </div>}
              </div>
            </div>
          ) : (
            <video
              key={file.id}
              ref={video}
              src={file.url}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="lumen-video size-full bg-black object-contain"
              onLoadedMetadata={(e) => {
                const s = prog[file.id];
                if (s && s.t > 10 && s.t < e.currentTarget.duration - 20) e.currentTarget.currentTime = s.t;
              }}
              onTimeUpdate={(e) => {
                const s = Math.floor(e.currentTarget.currentTime);
                if (s > 0 && s % 5 === 0 && s !== lastSaved.current) { lastSaved.current = s; persist(); }
              }}
              onPause={persist}
              onEnded={() => { persist(); if (next) goTo(next); }}
              onError={() => setFailed(true)}
            >
              {subs.trackEls}
            </video>
          )}
        </div>
      </div>

      {/* ---------- details: scrolls like YouTube ---------- */}
      {t && (
        <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
          <div className="min-w-0">
            {file?.episode != null && <div className="text-sm font-semibold text-ember-300">{epLabel(file)}</div>}
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{t.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-400">
              {t.rating ? <span className="flex items-center gap-1 font-semibold text-white"><Star className="size-4 fill-gold-400 text-gold-400" />{Number(t.rating).toFixed(1)}</span> : null}
              {yearText(t) && <span>{yearText(t)}</span>}
              <Link to={`/s/${t.section}`} className="hover:text-white">{t.section_name}</Link>
              {q && <span className={clsx('rounded px-1.5 text-xs font-bold', q === '4K' ? 'bg-gold-400 text-black' : 'border border-white/25 text-white/90')}>{q}</span>}
              {file?.size ? <span>{bytes(file.size)}</span> : null}
              {t.genres?.slice(0, 3).map((g) => <span key={g} className="text-zinc-500">{g}</span>)}
            </div>

            <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {isSeries && (
                <>
                  <button disabled={!prev} onClick={() => prev && goTo(prev)} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/[.08] px-4 text-sm font-medium transition hover:bg-white/[.14] disabled:opacity-35"><SkipBack className="size-4" />Previous</button>
                  <button disabled={!next} onClick={() => next && goTo(next)} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-35"><SkipForward className="size-4" />Next episode</button>
                </>
              )}
              <button onClick={fullscreen} disabled={!file || failed || blocked} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/[.08] px-4 text-sm font-medium transition hover:bg-white/[.14] disabled:opacity-35"><Maximize className="size-4" />Full screen</button>
              <SubtitleMenu s={subs} disabled={!file || failed || blocked} />
              {file && <a href={file.url} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/[.08] px-4 text-sm font-medium transition hover:bg-white/[.14]"><Download className="size-4" />Download</a>}
              {file && <CopyButton text={file.url} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/[.08] px-4 text-sm font-medium transition hover:bg-white/[.14]" />}
              <button onClick={() => toggleWatchlist(t)} className={clsx('flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition', saved ? 'bg-ember-500/20 text-ember-300' : 'bg-white/[.08] hover:bg-white/[.14]')}>
                {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}{saved ? 'Saved' : 'My List'}
              </button>
              <Link to={`/t/${t.id}`} className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/[.08] px-4 text-sm font-medium transition hover:bg-white/[.14]"><Info className="size-4" />Details</Link>
            </div>

            <div className="mt-4 rounded-2xl bg-white/[.05] p-4 text-sm leading-relaxed text-zinc-300">
              <div className="mb-1 text-xs font-semibold text-zinc-400">Added {ago(t.added_at)}{file?.name ? ` · ${file.name}` : ''}</div>
              {t.overview ? (
                <>
                  <p className={clsx(!more && 'line-clamp-3')}>{t.overview}</p>
                  {t.cast_names && more && <p className="mt-3 text-zinc-400"><span className="text-zinc-500">Starring</span> {t.cast_names}</p>}
                  <button onClick={() => setMore((m) => !m)} className="mt-1 flex items-center gap-1 text-xs font-semibold text-white">
                    {more ? 'Show less' : 'Show more'} <ChevronDown className={clsx('size-3.5 transition', more && 'rotate-180')} />
                  </button>
                </>
              ) : <p className="text-zinc-500">{t.cast_names ? <>Starring {t.cast_names}</> : 'No description yet. Artwork and plots are still being collected.'}</p>}
            </div>

            {t.versions?.length > 1 && (
              <div className="mt-5">
                <div className="mb-2 text-xs font-semibold uppercase tracking-[.16em] text-zinc-500">Also available as</div>
                <div className="flex flex-wrap gap-2">
                  {t.versions.map((v) => (
                    <Link key={v.id} to={`/watch/${v.id}`} replace
                      className={clsx('rounded-2xl border px-3.5 py-2 transition', v.id === t.id ? 'border-white/60 bg-white/10' : 'border-white/10 bg-white/[.03] hover:border-white/30')}>
                      <div className="text-sm font-medium">{v.section_name}</div>
                      <div className="text-xs text-zinc-400">{[v.qualities?.includes('4K') ? '4K' : v.qualities?.[0], bytes(v.total_size)].filter(Boolean).join(' · ')}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ---------- up next column ---------- */}
          <aside className="min-w-0 space-y-4">
            {isSeries && activeSeason && (
              <Panel title="Episodes" right={seasons.length > 1 && (
                <select value={activeSeason[0]} onChange={(e) => setSeason(e.target.value)}
                  className="h-8 rounded-full border border-white/10 bg-ink-850 px-3 text-xs text-zinc-200 focus:outline-none">
                  {seasons.map(([k, fs]) => <option key={k} value={k}>{k.replace(/[-_]+/g, ' ')} ({fs.length})</option>)}
                </select>
              )}>
                <div className="max-h-[420px] space-y-0.5 overflow-y-auto pr-1">
                  {activeSeason[1].map((f) => {
                    const p = prog[f.id];
                    const pct = p?.d ? Math.min(100, (p.t / p.d) * 100) : 0;
                    const here = f.id === file?.id;
                    return (
                      <button key={f.id} onClick={() => goTo(f)}
                        className={clsx('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition', here ? 'bg-white/[.09]' : 'hover:bg-white/[.05]')}>
                        <span className={clsx('grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums', here ? 'bg-white text-black' : 'bg-white/[.06] text-zinc-400')}>
                          {here ? <Play className="ml-0.5 size-3.5 fill-current" /> : f.episode ?? '•'}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] text-zinc-200">{f.episode != null ? `Episode ${f.episode}` : f.name}</span>
                          <span className="block text-[11px] text-zinc-500">{[f.quality, bytes(f.size)].filter(Boolean).join(' · ')}</span>
                          {pct > 0 && <span className="mt-1 block h-0.5 w-full overflow-hidden rounded bg-white/10"><span className="bg-ember block h-full" style={{ width: `${pct}%` }} /></span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Panel>
            )}

            {franchise.length > 0 && (
              <Panel title="Sequels & prequels">
                <div className="space-y-0.5">
                  {franchise.map((x) => <MiniRow key={x.id} to={`/watch/${x.id}`} item={x} sub={[x.year, x.section_name].filter(Boolean).join(' · ')} />)}
                </div>
              </Panel>
            )}

            {related.length > 0 && (
              <Panel title="More like this">
                <div className="space-y-0.5">
                  {related.slice(0, 12).map((x) => <MiniRow key={x.id} to={`/t/${x.id}`} item={x} sub={[x.year, x.section_name, x.rating ? `★ ${Number(x.rating).toFixed(1)}` : null].filter(Boolean).join(' · ')} />)}
                </div>
              </Panel>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

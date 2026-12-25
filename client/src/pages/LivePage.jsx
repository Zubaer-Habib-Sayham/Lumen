import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AlertTriangle, ExternalLink, Loader2, Maximize, Play, Radio, RefreshCw, Search, X } from 'lucide-react';
import clsx from 'clsx';
import { STATIC, useLive } from '../lib/api.js';
import Img from '../components/Img.jsx';

// The public site is HTTPS and the TV server is HTTP only, which browsers refuse to mix. So channels
// play inside Lumen on a local (http) copy, and open on the FTPBD LIVE site from the public one.
const EMBED = !STATIC && window.location.protocol === 'http:';
export const channelUrl = (live, c) => `${live.site}/watch?id=${c.id}&cat_id=${c.cat}`;

export function ChannelLogo({ channel, className }) {
  return (
    <div className={clsx('grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1.5', className)}>
      <Img src={channel.logo} alt="" className="size-full bg-white" imgClassName="!object-contain"
        fallback={<span className="font-display text-sm font-bold text-ink-900">{channel.name.slice(0, 2)}</span>} />
    </div>
  );
}

/** A channel card: plays here when it can, otherwise opens that channel on FTPBD LIVE. */
export function ChannelCard({ live, channel, active, replace }) {
  const cls = clsx('group flex items-center gap-3 rounded-2xl border p-2.5 text-left transition active:scale-[.98]',
    active ? 'border-white/60 bg-white/10' : 'border-white/[.07] bg-white/[.03] hover:border-white/25 hover:bg-white/[.06]');
  const body = (
    <>
      <ChannelLogo channel={channel} className="size-11 sm:size-12" />
      <span className="line-clamp-3 min-w-0 flex-1 text-[13px] font-medium leading-snug text-zinc-100">{channel.name}</span>
      {active ? <Radio className="hidden size-4 shrink-0 text-ember-300 sm:block" /> : EMBED
        ? <Play className="hidden size-4 shrink-0 text-zinc-600 sm:block transition group-hover:text-white" />
        : <ExternalLink className="hidden size-4 shrink-0 text-zinc-600 sm:block transition group-hover:text-white" />}
    </>
  );
  return EMBED
    ? <Link to={`/live/${channel.id}`} replace={replace} className={cls} aria-current={active || undefined}>{body}</Link>
    : <a href={channelUrl(live, channel)} target="_blank" rel="noreferrer" className={cls}>{body}</a>;
}

function LivePlayer({ live, channel }) {
  const video = useRef(null);
  const [state, setState] = useState('loading'); // loading | playing | failed
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const v = video.current;
    const src = `${live.site}/dvlwebtv.php?action=stream&type=live&id=${channel.id}&ext=m3u8`;
    let hls = null, gone = false, recovered = false;
    setState('loading');
    // Browsers may refuse sound before the first tap: start muted rather than not at all.
    const start = () => v.play().catch((e) => { if (!gone && e.name === 'NotAllowedError') { v.muted = true; v.play().catch(() => {}); } });
    const fail = () => { if (!gone) setState('failed'); hls?.destroy(); hls = null; };
    const giveUp = setTimeout(() => { if (v.readyState < 3) fail(); }, 25_000);
    const onPlaying = () => { clearTimeout(giveUp); setState('playing'); };
    v.addEventListener('playing', onPlaying);

    import('hls.js').then(({ default: Hls }) => {
      if (gone) return;
      if (Hls.isSupported()) {
        hls = new Hls({ backBufferLength: 30 });
        hls.on(Hls.Events.MANIFEST_PARSED, start);
        hls.on(Hls.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) { recovered = true; hls.recoverMediaError(); start(); } else fail();
        });
        hls.loadSource(src);
        hls.attachMedia(v);
      } else if (v.canPlayType('application/vnd.apple.mpegurl')) { // iPhone Safari
        v.src = src; v.onerror = fail; start();
      } else fail();
    }).catch(fail);

    return () => {
      gone = true; clearTimeout(giveUp); v.removeEventListener('playing', onPlaying); v.onerror = null;
      hls?.destroy(); v.removeAttribute('src'); v.load();
    };
  }, [live.site, channel.id, attempt]);

  const fullscreen = () => {
    const v = video.current;
    if (v.requestFullscreen) v.requestFullscreen().catch(() => {}); else v.webkitEnterFullscreen?.();
  };
  const btn = 'flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/[.08] px-4 text-sm font-medium transition hover:bg-white/[.14] disabled:opacity-35';

  return (
    <div>
      <div className="relative aspect-video max-h-[72svh] w-full overflow-hidden bg-black sm:rounded-2xl">
        <video ref={video} controls playsInline className={clsx('size-full object-contain', state === 'failed' && 'invisible')} />
        {state === 'loading' && <div className="pointer-events-none absolute inset-0 grid place-items-center"><Loader2 className="size-9 animate-spin text-white/70" /></div>}
        {state === 'failed' && (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <div>
              <AlertTriangle className="mx-auto size-8 text-gold-400" />
              <div className="mt-2 font-display text-lg font-semibold">{channel.name} isn't playing right now</div>
              <p className="mt-1 text-sm text-zinc-400">The channel may be off air. Try again, or pick another one.</p>
              <button onClick={() => setAttempt((n) => n + 1)} className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-black"><RefreshCw className="size-4" />Try again</button>
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-0">
        <ChannelLogo channel={channel} className="size-12" />
        <div className="min-w-0 flex-1 basis-40">
          <h1 className="truncate font-display text-xl font-bold sm:text-2xl">{channel.name}</h1>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            {state === 'playing' && <span className="size-1.5 rounded-full bg-ember-500" />}
            {state === 'playing' ? 'Live' : state === 'loading' ? 'Connecting…' : 'Off air'} · {live.categories.find((c) => c.id === channel.cat)?.name}
          </div>
        </div>
        <button onClick={fullscreen} disabled={state !== 'playing'} className={btn}><Maximize className="size-4" />Full screen</button>
        <button onClick={() => setAttempt((n) => n + 1)} className={btn}><RefreshCw className="size-4" />Reload</button>
      </div>
    </div>
  );
}

export default function LivePage() {
  const { id } = useParams();
  const { data: live, isLoading, error, refetch } = useLive();
  const [cat, setCat] = useState(0);
  const [q, setQ] = useState('');
  const channel = live?.channels.find((c) => String(c.id) === id);

  useEffect(() => { document.title = `${channel ? `${channel.name} · ` : ''}Live TV · Lumen`; }, [channel]);
  useEffect(() => { if (channel) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [channel]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (live?.channels || []).filter((c) => (!cat || c.cat === cat) && words.every((w) => c.name.toLowerCase().includes(w)));
  }, [live, cat, q]);
  const groups = (live?.categories || []).map((c) => ({ ...c, items: shown.filter((x) => x.cat === c.id) })).filter((g) => g.items.length);
  const chip = (on) => clsx('h-9 shrink-0 rounded-full border px-4 text-[13px] font-medium transition',
    on ? 'border-transparent bg-white text-black' : 'border-white/10 bg-white/[.03] text-zinc-300 hover:border-white/25 hover:text-white');

  return (
    <div className={clsx('mx-auto max-w-[1600px]', channel ? 'pt-16 sm:px-8 sm:pt-20' : 'px-4 pt-24 sm:px-8 sm:pt-28')}>
      {channel && EMBED && <LivePlayer live={live} channel={channel} />}

      <div className={clsx(channel && EMBED && 'px-4 sm:px-0')}>
        {!(channel && EMBED) && (
          <>
            <h1 className="flex items-center gap-3 font-display text-4xl font-bold tracking-tight sm:text-6xl">Live TV <span className="mt-1 size-2.5 rounded-full bg-ember-500" /></h1>
            <p className="mt-2 text-zinc-400">{live ? `${live.channels.length} channels from FTPBD LIVE` : 'Channels from FTPBD LIVE'}: news, sports, films and kids' TV.</p>
          </>
        )}
        {!EMBED && (
          <p className="mt-4 flex max-w-2xl items-start gap-2.5 rounded-2xl border border-white/[.07] bg-white/[.03] p-3.5 text-sm text-zinc-400">
            <ExternalLink className="mt-0.5 size-4 shrink-0 text-zinc-300" />
            <span>Channels open in a new tab on <b className="font-medium text-white">ftpbdlive.com</b>, already tuned in. They only work on networks in Bangladesh that can reach the B.net servers.</span>
          </p>
        )}
        {channel && !EMBED && (
          <a href={channelUrl(live, channel)} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-3 rounded-full bg-white py-2 pl-3 pr-6 font-semibold text-black">
            <ChannelLogo channel={channel} className="size-9" />Watch {channel.name}
          </a>
        )}

        <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a channel…" aria-label="Find a channel"
              className="h-10 w-full rounded-full border border-white/10 bg-white/[.04] pl-9 pr-9 text-[15px] placeholder:text-zinc-500 focus:border-white/25 focus:outline-none sm:text-sm" />
            {q && <button onClick={() => setQ('')} aria-label="Clear" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"><X className="size-4" /></button>}
          </div>
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <button onClick={() => setCat(0)} className={chip(!cat)}>All</button>
            {live?.categories.map((c) => <button key={c.id} onClick={() => setCat(cat === c.id ? 0 : c.id)} className={chip(cat === c.id)}>{c.name}</button>)}
          </div>
        </div>

        {isLoading && <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">{Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton h-[70px] rounded-2xl" />)}</div>}
        {error && !live && (
          <div className="mt-10 text-center text-zinc-400">Couldn't load the channel list.
            <button onClick={() => refetch()} className="ml-2 font-semibold text-ember-300">Try again</button>
          </div>
        )}
        {live && !groups.length && <p className="mt-10 text-center text-zinc-500">No channel matches that.</p>}
        <div className="mt-7 space-y-8">
          {groups.map((g) => (
            <section key={g.id}>
              <h2 className="mb-3 font-display text-lg font-semibold">{g.name} <span className="text-sm font-normal text-zinc-500">· {g.items.length}</span></h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                {g.items.map((c) => <ChannelCard key={`${g.id}-${c.id}`} live={live} channel={c} active={EMBED && c.id === channel?.id} replace={Boolean(channel)} />)}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

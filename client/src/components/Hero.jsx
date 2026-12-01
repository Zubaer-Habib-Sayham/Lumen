import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Play, Info, Star } from 'lucide-react';
import clsx from 'clsx';
import { yearText, ago, isFresh } from '../lib/format.js';

const lastChange = (t) => (t.latest_file_at && new Date(t.latest_file_at) > new Date(t.added_at) ? t.latest_file_at : t.added_at);
import { topQuality } from './PosterCard.jsx';

const ROTATE_MS = 8000;

function Backdrop({ item, priority }) {
  const src = item.backdrop || item.poster;
  const isPoster = !item.backdrop;
  return (
    <motion.div key={item.id} className="absolute inset-0"
      initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
      transition={{ opacity: { duration: 0.9 }, scale: { duration: ROTATE_MS / 1000 + 1, ease: 'linear' } }}>
      {isPoster ? (
        <>
          <img src={src} alt="" className="absolute inset-0 size-full scale-125 object-cover opacity-70 blur-3xl" aria-hidden />
          <img src={src} alt="" fetchPriority={priority ? 'high' : 'auto'} referrerPolicy="no-referrer"
            className="absolute right-[6%] top-1/2 hidden h-[78%] -translate-y-1/2 rounded-2xl object-cover shadow-2xl shadow-black/70 ring-1 ring-white/10 md:block lg:right-[10%]" />
        </>
      ) : (
        <img src={src} alt="" fetchPriority={priority ? 'high' : 'auto'} referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover object-[center_25%]" />
      )}
    </motion.div>
  );
}

export default function Hero({ items }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const item = items[i % items.length];

  useEffect(() => {
    if (paused || items.length < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % items.length), ROTATE_MS);
    return () => clearTimeout(t);
  }, [i, paused, items.length]);

  if (!item) return null;
  const q = topQuality(item.qualities);

  return (
    <motion.section className="relative h-[78svh] min-h-[520px] w-full touch-pan-y overflow-hidden"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onPanEnd={(_e, info) => {
        // swipe between slides on touch screens
        if (Math.abs(info.offset.x) < 50 || Math.abs(info.offset.x) < Math.abs(info.offset.y)) return;
        setI((x) => (x + (info.offset.x < 0 ? 1 : items.length - 1)) % items.length);
      }}>
      <AnimatePresence initial={false}>
        <Backdrop item={item} priority={i === 0} />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/70 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/30" />
      <div className="grain absolute inset-0" />

      <div className="relative mx-auto flex h-full max-w-[1800px] items-end px-4 pb-20 sm:px-8 sm:pb-24">
        <AnimatePresence mode="wait">
          <motion.div key={item.id} className="max-w-2xl"
            initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="bg-ember rounded-full px-2.5 py-1 text-black">{isFresh(lastChange(item), 24 * 7) ? 'Fresh on the server' : 'Featured'}</span>
              <Link to={`/s/${item.section}`} className="rounded-full bg-white/10 px-2.5 py-1 text-white/90 backdrop-blur hover:bg-white/20">{item.section_name}</Link>
              <span className="text-white/60">{item.kind !== 'movie' && item.latest_file_at && new Date(item.latest_file_at) > new Date(item.added_at) ? `updated ${ago(item.latest_file_at)}` : `added ${ago(item.added_at)}`}</span>
            </div>
            <h1 className="font-display text-4xl font-bold leading-[1.02] tracking-tight text-balance drop-shadow-2xl sm:text-6xl lg:text-7xl">{item.title}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-300">
              {item.rating ? <span className="flex items-center gap-1 font-semibold text-white"><Star className="size-4 fill-gold-400 text-gold-400" />{Number(item.rating).toFixed(1)}</span> : null}
              {yearText(item) && <span>{yearText(item)}</span>}
              {item.genres?.slice(0, 3).map((g) => <span key={g} className="text-zinc-400">{g}</span>)}
              {q && <span className="rounded border border-white/25 px-1.5 text-xs font-semibold text-white/90">{q}</span>}
            </div>
            {item.overview && <p className="mt-4 line-clamp-3 max-w-xl text-[15px] leading-relaxed text-zinc-300 sm:text-base">{item.overview}</p>}
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to={`/t/${item.id}?play=1`} className="flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-black shadow-xl transition hover:scale-[1.03] hover:bg-zinc-100 active:scale-95">
                <Play className="size-5 fill-current" /> Play
              </Link>
              <Link to={`/t/${item.id}`} className="flex h-12 items-center gap-2 rounded-full bg-white/15 px-6 font-semibold text-white backdrop-blur-md transition hover:bg-white/25">
                <Info className="size-5" /> More info
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {items.length > 1 && (
        <div className="absolute bottom-14 left-1/2 flex -translate-x-1/2 gap-1.5 sm:bottom-8 sm:left-auto sm:right-8 sm:translate-x-0">
          {items.map((it, k) => (
            <button key={it.id} onClick={() => setI(k)} aria-label={`Show ${it.title}`}
              className={clsx('relative h-1.5 overflow-hidden rounded-full bg-white/20 transition-all duration-500', k === i ? 'w-10' : 'w-4 hover:bg-white/40')}>
              {k === i && (
                <motion.span key={`${i}-${paused}`} className="bg-ember absolute inset-y-0 left-0"
                  initial={{ width: '0%' }} animate={{ width: paused ? undefined : '100%' }} transition={{ duration: ROTATE_MS / 1000, ease: 'linear' }} />
              )}
            </button>
          ))}
        </div>
      )}
    </motion.section>
  );
}

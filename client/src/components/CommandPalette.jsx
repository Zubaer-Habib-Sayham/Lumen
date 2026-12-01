import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Search, CornerDownLeft, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { useSearch } from '../lib/api.js';
import Img from './Img.jsx';
import Cover from './Cover.jsx';
import { yearText } from '../lib/format.js';

const EVT = 'rh:palette';
export const openPalette = () => window.dispatchEvent(new Event(EVT));

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const dq = useDeferredValue(q);
  const { data, isFetching } = useSearch(open ? dq : '', 12);
  const items = q.trim() ? data?.items || [] : [];
  const navigate = useNavigate();
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); setOpen((o) => !o); }
    };
    window.addEventListener(EVT, onOpen);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener(EVT, onOpen); window.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => { if (open) { setTimeout(() => input.current?.focus(), 10); } else { setQ(''); setSel(0); } }, [open]);
  useEffect(() => setSel(0), [dq]);
  useEffect(() => { list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const go = (it) => { setOpen(false); navigate(it ? `/t/${it.id}` : `/search?q=${encodeURIComponent(q)}`); };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter' && q.trim()) go(items[sel]);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <motion.div initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-white/10 bg-ink-850/95 shadow-2xl shadow-black/70 backdrop-blur-xl">
            <div className="flex items-center gap-3 border-b border-white/[.07] px-5">
              {isFetching ? <Loader2 className="size-5 animate-spin text-ember-400" /> : <Search className="size-5 text-zinc-500" />}
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeyDown}
                placeholder="Search movies, shows, anime, games, courses…" spellCheck={false}
                className="h-16 flex-1 bg-transparent text-lg text-white placeholder:text-zinc-500 focus:outline-none" />
              <kbd className="rounded-md border border-white/10 px-1.5 py-0.5 text-[11px] text-zinc-500">Esc</kbd>
            </div>
            <div ref={list} className="max-h-[60vh] overflow-y-auto p-2">
              {!q.trim() && (
                <div className="px-4 py-10 text-center text-sm text-zinc-500">
                  Instant, typo-tolerant search across every server.<br />
                  <span className="text-zinc-600">Try “spiderman”, “naruto”, “dune 2021” or “gta”.</span>
                </div>
              )}
              {q.trim() && !items.length && !isFetching && <div className="px-4 py-10 text-center text-sm text-zinc-500">No matches for “{q}”.</div>}
              {items.map((it, k) => (
                <button key={it.id} data-i={k} onMouseMove={() => setSel(k)} onClick={() => go(it)}
                  className={clsx('flex w-full items-center gap-3 rounded-2xl p-2 text-left transition', sel === k ? 'bg-white/[.08]' : 'hover:bg-white/[.04]')}>
                  <Img src={it.poster} className="h-16 w-11 shrink-0 rounded-lg" fallback={<div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg"><Cover title={it.title} kind={it.kind} compact /></div>} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-white">{it.title}</div>
                    <div className="truncate text-xs text-zinc-500">{[yearText(it), it.versions > 1 ? `${it.section_name} +${it.versions - 1} more` : it.section_name, it.genres?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</div>
                  </div>
                  {sel === k && <CornerDownLeft className="mr-2 size-4 text-zinc-500" />}
                </button>
              ))}
              {items.length > 0 && (
                <button data-i={items.length} onMouseMove={() => setSel(items.length)} onClick={() => go(null)}
                  className={clsx('mt-1 flex w-full items-center justify-center gap-2 rounded-2xl p-3 text-sm font-medium text-ember-300 transition', sel === items.length ? 'bg-white/[.08]' : 'hover:bg-white/[.04]')}>
                  See all results for “{q}”
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

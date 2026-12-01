import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, SkipForward, SkipBack, Download, Copy, Check, AlertTriangle } from 'lucide-react';
import { progress, saveProgress } from '../lib/store.js';
import { isPlayable } from '../lib/format.js';
import { useReach } from '../lib/reach.js';

// Global player state: openPlayer(title, files, index) from anywhere.
let state = null;
const subs = new Set();
const emit = () => subs.forEach((s) => s());
export const openPlayer = (title, files, index = 0) => { state = { title, files: files.filter(isPlayable), index: 0 }; state.index = Math.max(0, state.files.findIndex((f) => f.id === files[index]?.id)); emit(); };
const closePlayer = () => { state = null; emit(); };
const usePlayer = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);

export function CopyButton({ text, className = '', label = 'Copy link' }) {
  const [done, setDone] = useState(false);
  return (
    <button className={className} onClick={async (e) => {
      e.preventDefault(); e.stopPropagation();
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* ignore */ }
    }}>
      {done ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}<span>{done ? 'Copied' : label}</span>
    </button>
  );
}

const epLabel = (f) => (f.episode != null ? `${f.season != null ? `S${String(f.season).padStart(2, '0')}` : ''}E${String(f.episode).padStart(2, '0')}` : null);

export default function PlayerHost() {
  const p = usePlayer();
  const video = useRef(null);
  const lastSaved = useRef(-1);
  const reach = useReach();
  const [error, setError] = useState(false);
  const file = p?.files[p.index];

  useEffect(() => { setError(false); }, [file?.id]);
  useEffect(() => {
    if (!p) return;
    const onKey = (e) => { if (e.key === 'Escape') closePlayer(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [p]);

  const go = (d) => { state = { ...state, index: state.index + d }; emit(); };
  const persist = () => {
    const v = video.current;
    if (v && file && v.duration && isFinite(v.duration)) saveProgress(p.title, file, Math.floor(v.currentTime), Math.floor(v.duration));
  };

  return (
    <AnimatePresence>
      {p && file && (
        <motion.div className="fixed inset-0 z-[70] flex flex-col bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="flex items-center gap-3 bg-gradient-to-b from-black to-transparent px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-lg font-semibold">{p.title.title}</div>
              <div className="truncate text-xs text-zinc-400">{[epLabel(file), file.name].filter(Boolean).join(' · ')}</div>
            </div>
            {p.files.length > 1 && (
              <>
                <button disabled={p.index === 0} onClick={() => go(-1)} className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30" title="Previous"><SkipBack className="size-5" /></button>
                <span className="text-xs tabular-nums text-zinc-500">{p.index + 1}/{p.files.length}</span>
                <button disabled={p.index >= p.files.length - 1} onClick={() => go(1)} className="grid size-10 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30" title="Next"><SkipForward className="size-5" /></button>
              </>
            )}
            <CopyButton text={file.url} className="hidden h-10 items-center gap-2 rounded-full px-3 text-sm hover:bg-white/10 sm:flex" />
            <a href={file.url} className="hidden h-10 items-center gap-2 rounded-full px-3 text-sm hover:bg-white/10 sm:flex"><Download className="size-4" />Download</a>
            <button onClick={() => { persist(); closePlayer(); }} className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close player"><X className="size-5" /></button>
          </div>
          <div className="relative flex flex-1 items-center justify-center">
            {error || reach === 'blocked' ? (
              <div className="max-w-md px-6 text-center">
                <AlertTriangle className="mx-auto size-10 text-gold-400" />
                {reach === 'blocked' ? (
                  <>
                    <h3 className="mt-4 font-display text-xl font-semibold">The B.net server isn't reachable from here</h3>
                    <p className="mt-2 text-sm text-zinc-400">Its files only stream on Bangladeshi ISPs connected to BDIX. On one of those networks this plays instantly, at full speed.</p>
                  </>
                ) : (
                  <>
                    <h3 className="mt-4 font-display text-xl font-semibold">Your browser can't play this file</h3>
                    <p className="mt-2 text-sm text-zinc-400">Some files use codecs browsers don't support. Download it, or copy the link into VLC (Media → Open Network Stream).</p>
                  </>
                )}
                <div className="mt-6 flex justify-center gap-3">
                  <a href={file.url} className="flex h-11 items-center gap-2 rounded-full bg-white px-5 font-semibold text-black"><Download className="size-4" />Download</a>
                  <CopyButton text={file.url} className="flex h-11 items-center gap-2 rounded-full bg-white/10 px-5 font-semibold hover:bg-white/20" />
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
                className="max-h-full w-full"
                onLoadedMetadata={(e) => {
                  const saved = progress.get()[file.id];
                  if (saved && saved.t > 10 && saved.t < e.currentTarget.duration - 20) e.currentTarget.currentTime = saved.t;
                }}
                onTimeUpdate={(e) => {
                  const s = Math.floor(e.currentTarget.currentTime);
                  if (s > 0 && s % 5 === 0 && s !== lastSaved.current) { lastSaved.current = s; persist(); }
                }}
                onPause={persist}
                onEnded={() => { persist(); if (p.index < p.files.length - 1) go(1); }}
                onError={() => setError(true)}
              />
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

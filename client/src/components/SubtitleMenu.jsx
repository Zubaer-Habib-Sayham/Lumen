import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Captions, Check, Upload, Minus, Plus, Loader2, X, Download } from 'lucide-react';
import clsx from 'clsx';
import { subsFor, loadSub, fileToSub } from '../lib/subs.js';

const SIZES = { s: 0.036, m: 0.046, l: 0.06 };

/** Subtitle state for one video: list, selection (remembered by language), size and timing offset. */
export function useSubtitles(files, video, videoEl) {
  const subs = useMemo(() => subsFor(files || [], video), [files, video]);
  const [active, setActive] = useState(null); // { key, label, src }
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null); // { message, sub? }
  const [size, setSizeState] = useState(() => localStorage.getItem('lumen.subSize') || 'm');
  const [offset, setOffset] = useState(0);

  const choose = async (sub) => {
    setErr(null);
    if (!sub) { setActive(null); localStorage.setItem('lumen.subLang', 'off'); return; }
    setBusy(sub.id);
    try {
      const src = await loadSub(sub);
      setActive({ key: `s${sub.id}`, label: sub.label, lang: sub.lang, src });
      if (sub.lang) localStorage.setItem('lumen.subLang', sub.lang);
    } catch (e) {
      setErr(e.code === 'cors'
        ? { message: 'The subtitle relay is offline right now, and browsers can’t read B.net subtitle files directly. Download it, then use “Load from device”.', sub }
        : { message: e.message, sub });
    } finally { setBusy(null); }
  };
  const fromDevice = async (f) => {
    setErr(null);
    try { const s = await fileToSub(f); setActive({ key: `l${Date.now()}`, label: s.label, src: s.src }); }
    catch { setErr({ message: 'That file isn’t a subtitle Lumen can read (SRT, VTT or ASS).' }); }
  };
  const setSize = (s) => { setSizeState(s); localStorage.setItem('lumen.subSize', s); };

  // New video: clear, then auto-pick the language you used last time (if this video has it).
  useEffect(() => {
    setActive(null); setErr(null); setOffset(0);
    const pref = localStorage.getItem('lumen.subLang');
    const match = pref && pref !== 'off' && subs.find((s) => s.lang === pref);
    if (match) choose(match);
  }, [video?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Subtitle size follows the player's height (like Netflix), at the chosen scale.
  useEffect(() => {
    const el = videoEl.current;
    if (!el) return;
    const apply = () => el.style.setProperty('--cue-px', `${Math.max(14, Math.round(el.clientHeight * SIZES[size]))}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    document.addEventListener('fullscreenchange', apply);
    return () => { ro.disconnect(); document.removeEventListener('fullscreenchange', apply); };
  }, [size, videoEl, video?.id]);

  // Timing offset: shift every cue (keeps the originals so changes don't accumulate).
  const shiftCues = (track) => {
    if (!track?.cues) return;
    for (const c of track.cues) {
      c._s ??= c.startTime; c._e ??= c.endTime;
      c.startTime = Math.max(0, c._s + offset); c.endTime = Math.max(0, c._e + offset);
    }
  };
  useEffect(() => {
    const el = videoEl.current;
    const track = el && [...el.textTracks].find((tr) => tr.mode === 'showing');
    shiftCues(track);
  }, [offset]); // eslint-disable-line react-hooks/exhaustive-deps

  const trackEl = active && (
    <track key={active.key} kind="subtitles" src={active.src} label={active.label} srcLang="und" default
      onLoad={(e) => { e.currentTarget.track.mode = 'showing'; shiftCues(e.currentTarget.track); }} />
  );
  return { subs, active, busy, err, size, offset, choose, fromDevice, setSize, setOffset, trackEl };
}

export default function SubtitleMenu({ s, disabled }) {
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-white/[.06]';
  return (
    <div ref={box} className="relative shrink-0">
      <button disabled={disabled} onClick={() => setOpen((o) => !o)}
        className={clsx('flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition disabled:opacity-35',
          s.active ? 'bg-white text-black hover:bg-zinc-200' : 'bg-white/[.08] hover:bg-white/[.14]')}>
        <Captions className="size-4" />
        <span className="max-w-[9rem] truncate">{s.active ? s.active.label : 'Subtitles'}</span>
        {s.subs.length > 0 && !s.active && <span className="rounded-full bg-white/15 px-1.5 text-[10px] font-bold tabular-nums">{s.subs.length}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/50 sm:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.16 }}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[75dvh] overflow-y-auto rounded-t-3xl border border-white/10 bg-ink-850 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] shadow-2xl shadow-black/70 sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-12 sm:w-80 sm:rounded-2xl">
              <div className="flex items-center justify-between px-3 pb-1 pt-2">
                <div className="font-display text-base font-semibold">Subtitles</div>
                <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-white/10 sm:hidden" aria-label="Close"><X className="size-4" /></button>
              </div>

              <button className={row} onClick={() => { s.choose(null); setOpen(false); }}>
                <span className="grid size-5 place-items-center">{!s.active && <Check className="size-4 text-ember-300" />}</span>Off
              </button>
              {s.subs.map((sub) => (
                <button key={sub.id} className={row} onClick={async () => { await s.choose(sub); }}>
                  <span className="grid size-5 place-items-center">
                    {s.busy === sub.id ? <Loader2 className="size-4 animate-spin text-zinc-400" /> : s.active?.key === `s${sub.id}` && <Check className="size-4 text-ember-300" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-zinc-100">{sub.label}</span>
                    <span className="block truncate text-[11px] text-zinc-500">{sub.rel_dir ? `${sub.rel_dir}/` : ''}{sub.name}</span>
                  </span>
                </button>
              ))}
              {s.subs.length === 0 && <div className="px-3 py-2 text-xs text-zinc-500">No subtitle files in this folder on the server.</div>}

              <button className={row} onClick={() => input.current?.click()}>
                <span className="grid size-5 place-items-center"><Upload className="size-4 text-zinc-400" /></span>
                <span>Load from device <span className="text-xs text-zinc-500">· SRT, VTT, ASS</span></span>
              </button>
              <input ref={input} type="file" accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) { s.fromDevice(f); setOpen(false); } e.target.value = ''; }} />

              {s.err && (
                <div className="mx-2 my-1 rounded-xl bg-gold-400/10 p-3 text-xs leading-relaxed text-gold-400">
                  {s.err.message}
                  {s.err.sub && <a href={s.err.sub.url} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1.5 font-semibold text-white"><Download className="size-3.5" />Download {s.err.sub.label}</a>}
                </div>
              )}

              <div className="mt-1 space-y-3 border-t border-white/[.07] px-3 pb-2 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Size</span>
                  <div className="flex rounded-full bg-white/[.06] p-0.5">
                    {['s', 'm', 'l'].map((k) => (
                      <button key={k} onClick={() => s.setSize(k)}
                        className={clsx('rounded-full px-3 py-1 text-xs font-semibold uppercase transition', s.size === k ? 'bg-white text-black' : 'text-zinc-400 hover:text-white')}>{k}</button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Timing</span>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => s.setOffset((o) => Math.round((o - 0.5) * 10) / 10)} disabled={!s.active} className="grid size-7 place-items-center rounded-full bg-white/[.06] hover:bg-white/[.12] disabled:opacity-35" aria-label="Show subtitles earlier"><Minus className="size-3.5" /></button>
                    <span className="w-14 text-center text-xs tabular-nums text-zinc-300">{s.offset > 0 ? '+' : ''}{s.offset.toFixed(1)}s</span>
                    <button onClick={() => s.setOffset((o) => Math.round((o + 0.5) * 10) / 10)} disabled={!s.active} className="grid size-7 place-items-center rounded-full bg-white/[.06] hover:bg-white/[.12] disabled:opacity-35" aria-label="Show subtitles later"><Plus className="size-3.5" /></button>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

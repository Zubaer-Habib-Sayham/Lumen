import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Captions, Check, Upload, Minus, Plus, Loader2, X, Download } from 'lucide-react';
import clsx from 'clsx';
import { subsFor, loadSub, fileToSub } from '../lib/subs.js';

const SIZES = { s: 0.036, m: 0.046, l: 0.06 };
const PRELOAD_MAX = 12; // tracks fetched in the background so Chrome's own CC menu can list them
const CODES = { English: 'en', Bangla: 'bn', Hindi: 'hi', Arabic: 'ar', Spanish: 'es', French: 'fr', German: 'de', Italian: 'it', Portuguese: 'pt', Russian: 'ru', Turkish: 'tr', Chinese: 'zh', Japanese: 'ja', Korean: 'ko', Indonesian: 'id', Malay: 'ms', Thai: 'th', Vietnamese: 'vi', Dutch: 'nl', Swedish: 'sv', Norwegian: 'no', Danish: 'da', Finnish: 'fi', Polish: 'pl', Greek: 'el', Hebrew: 'he', Hungarian: 'hu', Czech: 'cs', Romanian: 'ro', Ukrainian: 'uk', Urdu: 'ur', Persian: 'fa', Tamil: 'ta', Telugu: 'te', Malayalam: 'ml' };

/**
 * Subtitle state for one video. Every subtitle becomes a real <track> (loaded quietly in the
 * background), so the browser's own captions menu lists them too; both menus stay in sync.
 */
export function useSubtitles(files, video, videoEl) {
  const subs = useMemo(() => subsFor(files || [], video), [files, video]);
  const [tracks, setTracks] = useState([]); // [{ key, label, lang, src }]
  const [activeKey, setActiveKey] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [size, setSizeState] = useState(() => localStorage.getItem('lumen.subSize') || 'm');
  const [offset, setOffset] = useState(0);
  const offsetRef = useRef(0);
  offsetRef.current = offset;
  const loading = useRef(new Map()); // key -> promise
  const relayDown = useRef(false);

  const ensure = useCallback((sub) => {
    const key = `s${sub.id}`;
    if (!loading.current.has(key)) {
      const p = loadSub(sub).then((src) => {
        setTracks((t) => (t.some((x) => x.key === key) ? t : [...t, { key, label: sub.label, lang: sub.lang, src }]));
        return key;
      });
      p.catch(() => loading.current.delete(key));
      loading.current.set(key, p);
    }
    return loading.current.get(key);
  }, []);

  const choose = async (sub) => {
    setErr(null);
    if (!sub) { setActiveKey(null); localStorage.setItem('lumen.subLang', 'off'); return; }
    setBusy(sub.id);
    try {
      setActiveKey(await ensure(sub));
      if (sub.lang) localStorage.setItem('lumen.subLang', sub.lang);
      return true;
    } catch (e) {
      relayDown.current = true;
      setErr(e.code === 'cors'
        ? { message: 'The subtitle relay is offline right now, and browsers can’t read B.net subtitle files directly. Download it, then use “Load from device”.', sub }
        : { message: e.message, sub });
      return false;
    } finally { setBusy(null); }
  };
  const fromDevice = async (f) => {
    setErr(null);
    try {
      const s = await fileToSub(f);
      const key = `l${Date.now()}`;
      setTracks((t) => [...t, { key, label: `${s.label} (your file)`, lang: s.lang, src: s.src }]);
      setActiveKey(key);
    } catch { setErr({ message: 'That file isn’t a subtitle Lumen can read (SRT, VTT or ASS).' }); }
  };
  const setSize = (s) => { setSizeState(s); localStorage.setItem('lumen.subSize', s); };
  const pick = (key) => { setErr(null); setActiveKey(key); };

  // New video: reset; turn on your usual language; then preload the rest in the background.
  useEffect(() => {
    setTracks([]); setActiveKey(null); setErr(null); setOffset(0);
    loading.current = new Map(); relayDown.current = false;
    if (!subs.length) return;
    let cancelled = false;
    const pref = localStorage.getItem('lumen.subLang');
    const match = pref && pref !== 'off' && subs.find((s) => s.lang === pref);
    (async () => {
      if (match) { try { const k = await ensure(match); if (!cancelled) setActiveKey(k); } catch { relayDown.current = true; } }
      await new Promise((r) => setTimeout(r, 2500)); // let the video start first
      for (const s of subs.slice(0, PRELOAD_MAX)) {
        if (cancelled || relayDown.current) break;
        try { await ensure(s); } catch { relayDown.current = true; }
      }
    })();
    return () => { cancelled = true; };
  }, [video?.id, subs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Our choice -> the video's text tracks. Re-applied whenever a track is added, because browsers
  // sometimes switch a freshly added track on by themselves.
  const activeRef = useRef(null);
  activeRef.current = activeKey;
  const enforce = useCallback(() => {
    const el = videoEl.current;
    if (!el) return;
    for (const tr of el.textTracks) {
      const want = tr.id === activeRef.current ? 'showing' : 'disabled';
      if (tr.mode !== want) tr.mode = want;
    }
  }, [videoEl]);
  useEffect(() => { enforce(); }, [activeKey, tracks, enforce]);

  // The browser's own captions menu -> our choice.
  useEffect(() => {
    const el = videoEl.current;
    if (!el) return;
    let lastAdd = { id: null, at: 0 };
    const onAdd = (e) => { lastAdd = { id: e.track?.id, at: Date.now() }; setTimeout(enforce, 0); };
    const onChange = () => {
      const showing = [...el.textTracks].filter((tr) => tr.mode === 'showing');
      if (!showing.length) {
        // switched off from the native menu (only if our track was actually attached)
        if (activeRef.current && [...el.textTracks].some((tr) => tr.id === activeRef.current)) setActiveKey(null);
        return;
      }
      // a native pick is the one that isn't our current choice
      const picked = showing.find((tr) => tr.id !== activeRef.current) || showing[0];
      // switched on by the browser right after being added -> not a user choice; undo it
      if (picked.id === lastAdd.id && Date.now() - lastAdd.at < 1500) { setTimeout(enforce, 0); return; }
      if (picked.id !== activeRef.current) setActiveKey(picked.id);
      if (showing.length > 1) setTimeout(enforce, 0);
    };
    el.textTracks.addEventListener('addtrack', onAdd);
    el.textTracks.addEventListener('change', onChange);
    return () => { el.textTracks.removeEventListener('addtrack', onAdd); el.textTracks.removeEventListener('change', onChange); };
  }, [videoEl, video?.id, enforce]);

  // Size follows the player's height (like Netflix), at the chosen scale.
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

  // Timing offset: shift cues of every track (originals kept so changes don't accumulate).
  const shiftCues = (track) => {
    if (!track?.cues) return;
    for (const c of track.cues) {
      c._s ??= c.startTime; c._e ??= c.endTime;
      c.startTime = Math.max(0, c._s + offsetRef.current); c.endTime = Math.max(0, c._e + offsetRef.current);
    }
  };
  useEffect(() => { const el = videoEl.current; if (el) for (const tr of el.textTracks) shiftCues(tr); }, [offset]); // eslint-disable-line react-hooks/exhaustive-deps

  const trackEls = tracks.map((t) => (
    <track key={t.key} id={t.key} kind="subtitles" src={t.src} label={t.label} srcLang={CODES[t.lang] || 'und'}
      onLoad={(e) => shiftCues(e.currentTarget.track)} />
  ));
  const active = tracks.find((t) => t.key === activeKey) || null;
  return { subs, active, activeKey, busy, err, size, offset, choose, pick, fromDevice, setSize, setOffset, trackEls, tracks };
}

/** The picker. Rendered in a portal so no scroll container or panel can clip it. */
export default function SubtitleMenu({ s, disabled }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const menu = useRef(null);
  const input = useRef(null);
  const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 640px)').matches);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const w = 320;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    const below = window.innerHeight - r.bottom - 16;
    const top = below > 360 ? r.bottom + 8 : Math.max(72, r.top - 8 - Math.min(480, r.top - 80));
    setPos({ left, top, maxH: below > 360 ? below : Math.min(480, r.top - 80) });
  }, []);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    const mq = matchMedia('(min-width: 640px)');
    const on = () => setDesktop(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!menu.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place); window.removeEventListener('scroll', place);
    };
  }, [open, place]);

  const row = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-white/[.06]';
  const localTracks = s.tracks.filter((t) => t.key.startsWith('l'));
  const panel = (
    <motion.div key="panel" ref={menu}
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.15 }}
      style={desktop && pos ? { left: pos.left, top: pos.top, maxHeight: pos.maxH } : undefined}
      className={clsx('fixed z-[80] overflow-y-auto border border-white/10 bg-ink-850 p-2 shadow-2xl shadow-black/70',
        desktop ? 'w-80 rounded-2xl' : 'inset-x-0 bottom-0 max-h-[75dvh] rounded-t-3xl pb-[max(.5rem,env(safe-area-inset-bottom))]')}>
      <div className="flex items-center justify-between px-3 pb-1 pt-2">
        <div className="font-display text-base font-semibold">Subtitles</div>
        <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-white/10" aria-label="Close"><X className="size-4" /></button>
      </div>

      <button className={row} onClick={() => { s.choose(null); setOpen(false); }}>
        <span className="grid size-5 place-items-center">{!s.activeKey && <Check className="size-4 text-ember-300" />}</span>Off
      </button>
      {s.subs.map((sub) => (
        <button key={sub.id} className={row} onClick={async () => { if (await s.choose(sub)) setOpen(false); }}>
          <span className="grid size-5 place-items-center">
            {s.busy === sub.id ? <Loader2 className="size-4 animate-spin text-zinc-400" /> : s.activeKey === `s${sub.id}` && <Check className="size-4 text-ember-300" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-zinc-100">{sub.label}</span>
            <span className="block truncate text-[11px] text-zinc-500">{sub.rel_dir ? `${sub.rel_dir}/` : ''}{sub.name}</span>
          </span>
        </button>
      ))}
      {localTracks.map((t) => (
        <button key={t.key} className={row} onClick={() => { s.pick(t.key); setOpen(false); }}>
          <span className="grid size-5 place-items-center">{s.activeKey === t.key && <Check className="size-4 text-ember-300" />}</span>
          <span className="truncate text-zinc-100">{t.label}</span>
        </button>
      ))}
      {s.subs.length === 0 && <div className="px-3 py-2 text-xs text-zinc-500">No subtitle files in this folder on the server.</div>}

      <button className={row} onClick={() => input.current?.click()}>
        <span className="grid size-5 place-items-center"><Upload className="size-4 text-zinc-400" /></span>
        <span>Load from device <span className="text-xs text-zinc-500">· .srt .vtt .ass .txt</span></span>
      </button>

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
            <button onClick={() => s.setOffset((o) => Math.round((o - 0.5) * 10) / 10)} disabled={!s.activeKey} className="grid size-7 place-items-center rounded-full bg-white/[.06] hover:bg-white/[.12] disabled:opacity-35" aria-label="Show subtitles earlier"><Minus className="size-3.5" /></button>
            <span className="w-14 text-center text-xs tabular-nums text-zinc-300">{s.offset > 0 ? '+' : ''}{s.offset.toFixed(1)}s</span>
            <button onClick={() => s.setOffset((o) => Math.round((o + 0.5) * 10) / 10)} disabled={!s.activeKey} className="grid size-7 place-items-center rounded-full bg-white/[.06] hover:bg-white/[.12] disabled:opacity-35" aria-label="Show subtitles later"><Plus className="size-3.5" /></button>
          </div>
        </div>
      </div>
    </motion.div>
  );

  return (
    <>
      <button ref={btn} disabled={disabled} onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={clsx('flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition disabled:opacity-35',
          s.active ? 'bg-white text-black hover:bg-zinc-200' : 'bg-white/[.08] hover:bg-white/[.14]')}>
        <Captions className="size-4" />
        <span className="max-w-[9rem] truncate">{s.active ? s.active.label : 'Subtitles'}</span>
        {s.subs.length > 0 && !s.active && <span className="rounded-full bg-white/15 px-1.5 text-[10px] font-bold tabular-nums">{s.subs.length}</span>}
      </button>
      {/* File picker: extensions only (MIME types make Windows' dialog hide the files and show just folders) */}
      <input ref={input} type="file" accept=".srt,.vtt,.ass,.ssa,.sub,.txt" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) { s.fromDevice(f); setOpen(false); } e.target.value = ''; }} />
      {createPortal(
        <AnimatePresence>
          {open && !desktop && <motion.div key="scrim" className="fixed inset-0 z-[79] bg-black/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
          {open && panel}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

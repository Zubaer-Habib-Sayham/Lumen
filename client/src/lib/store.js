// Tiny localStorage-backed stores (watchlist, playback progress). These move to user accounts
// in the public phase; the shape is kept server-friendly.
import { useSyncExternalStore } from 'react';

function createStore(key, initial) {
  let state;
  try { state = JSON.parse(localStorage.getItem(key)) ?? initial; } catch { state = initial; }
  const subs = new Set();
  const set = (fn) => {
    state = typeof fn === 'function' ? fn(state) : fn;
    try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* quota */ }
    subs.forEach((s) => s());
  };
  const subscribe = (cb) => { subs.add(cb); return () => subs.delete(cb); };
  window.addEventListener('storage', (e) => {
    if (e.key === key) { try { state = JSON.parse(e.newValue) ?? initial; } catch { state = initial; } subs.forEach((s) => s()); }
  });
  return { get: () => state, set, subscribe };
}

const pickCard = (t) => ({
  id: t.id, title: t.title, year: t.year, year_end: t.year_end, poster: t.poster, backdrop: t.backdrop, kind: t.kind,
  section: t.section, section_name: t.section_name, rating: t.rating, qualities: t.qualities, added_at: t.added_at,
  latest_file_at: t.latest_file_at, file_count: t.file_count, season_count: t.season_count,
});

export const watchlist = createStore('rh.watchlist', []);
export const useWatchlist = () => useSyncExternalStore(watchlist.subscribe, watchlist.get);
export const toggleWatchlist = (t) =>
  watchlist.set((l) => (l.some((x) => x.id === t.id) ? l.filter((x) => x.id !== t.id) : [{ ...pickCard(t), saved_at: Date.now() }, ...l]));

// progress: { [fileId]: { t: seconds, d: duration, at: ts, title: card, file: {id,name,season,episode,url} } }
export const progress = createStore('rh.progress', {});
export const useProgress = () => useSyncExternalStore(progress.subscribe, progress.get);
export function saveProgress(title, file, t, d) {
  progress.set((p) => {
    const next = { ...p, [file.id]: { t, d, at: Date.now(), title: pickCard(title), file: { id: file.id, name: file.name, season: file.season, episode: file.episode, url: file.url } } };
    const keys = Object.keys(next);
    if (keys.length > 300) keys.sort((a, b) => next[a].at - next[b].at).slice(0, keys.length - 300).forEach((k) => delete next[k]);
    return next;
  });
}
export function continueWatching(p) {
  const byTitle = new Map();
  for (const v of Object.values(p)) {
    if (!v.d || v.t < 30 || v.t / v.d > 0.94) continue;
    const prev = byTitle.get(v.title.id);
    if (!prev || prev.at < v.at) byTitle.set(v.title.id, v);
  }
  return [...byTitle.values()].sort((a, b) => b.at - a.at);
}

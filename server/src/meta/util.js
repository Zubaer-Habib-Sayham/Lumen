import { Agent, fetch } from 'undici';
import { normalize } from '../crawler/parse.js';
import { decodeHtml } from '../crawler/listing.js';

const dispatcher = new Agent({ keepAliveTimeout: 30_000, connections: 8 });
const UA = 'Lumen/0.1 (personal media index; Node.js)';

/** Concurrency + minimum spacing between request starts, per provider. */
export function limiter(concurrency, minGapMs = 0) {
  let active = 0, last = 0, timer = null;
  const q = [];
  const pump = () => {
    if (active >= concurrency || !q.length) return;
    const wait = Math.max(0, last + minGapMs - Date.now());
    if (wait) {
      timer ??= setTimeout(() => { timer = null; pump(); }, wait); // one wake-up at a time
      return;
    }
    const { fn, res, rej } = q.shift();
    active++; last = Date.now();
    fn().then(res, rej).finally(() => { active--; pump(); });
    pump();
  };
  return (fn) => new Promise((res, rej) => { q.push({ fn, res, rej }); pump(); });
}

export async function getJson(url, { headers = {}, timeout = 20_000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { dispatcher, headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout) });
    if (res.status === 429 && attempt < 3) {
      const after = Math.min(60, Number(res.headers.get('retry-after')) || 5 * (attempt + 1));
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, after * 1000));
      continue;
    }
    if (res.status === 404) { await res.body?.cancel(); return null; }
    if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status} ${url.split('?')[0]}`); }
    return res.json();
  }
}

const bigrams = (s) => {
  const t = ` ${s} `;
  const m = new Map();
  for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); }
  return m;
};
/** Dice coefficient on character bigrams of normalized strings, 0..1 */
export function similarity(a, b) {
  const x = normalize(a || ''), y = normalize(b || '');
  if (!x || !y) return 0;
  if (x === y) return 1;
  const A = bigrams(x), B = bigrams(y);
  let inter = 0, total = 0;
  for (const [g, n] of A) { inter += Math.min(n, B.get(g) || 0); total += n; }
  for (const n of B.values()) total += n;
  return (2 * inter) / total;
}

/** Share of the wanted title's words found in the candidate ("Little Hope" in "The Dark Pictures Anthology: Little Hope"). */
export function containment(want, got) {
  const w = normalize(want || '').split(' ').filter(Boolean);
  const g = new Set(normalize(got || '').split(' '));
  if (w.length < 2) return 0;
  return w.filter((t) => g.has(t)).length / w.length;
}

/** Score a candidate: title similarity, adjusted by year agreement. */
export function score(want, gotTitle, gotYear) {
  let s = Math.max(similarity(want.title, gotTitle), containment(want.title, gotTitle) * 0.85);
  if (want.year && gotYear) {
    const d = Math.abs(want.year - gotYear);
    s += d === 0 ? 0.15 : d === 1 ? 0.05 : -0.25;
  } else if (want.year && !gotYear) s -= 0.05;
  return Math.max(0, Math.min(1, s));
}

export const stripHtml = (s) => decodeHtml((s || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

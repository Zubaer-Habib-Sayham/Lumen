// Reads an h5ai directory listing.
// We use the plain HTML "fallback" table rather than h5ai's JSON API: on server4 the API takes
// 13–20 s per folder while the HTML listing returns in ~50 ms.
import { Agent, fetch } from 'undici';
import { config } from '../config.js';

const dispatcher = new Agent({ keepAliveTimeout: 30_000, connections: 16, connect: { timeout: 15_000 } });
const UA = 'Reelhouse-indexer/0.1 (+personal media index)';

class Semaphore {
  constructor(n) { this.n = n; this.q = []; }
  async acquire() {
    if (this.n > 0) { this.n--; return; }
    await new Promise((r) => this.q.push(r));
  }
  release() {
    const next = this.q.shift();
    if (next) next(); else this.n++;
  }
}
const hostLimits = new Map();
const limitFor = (host) => {
  if (!hostLimits.has(host)) hostLimits.set(host, new Semaphore(config.crawl.perHostConcurrency));
  return hostLimits.get(host);
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decodeHtml = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });

const ROW = /<tr><td class="fb-i"><img src="[^"]*" alt="(folder|file)"\/><\/td><td class="fb-n"><a href="([^"]*)">([^<]*)<\/a><\/td><td class="fb-d">([^<]*)<\/td><td class="fb-s">([^<]*)<\/td><\/tr>/g;

export function parseListing(html) {
  const out = [];
  for (const m of html.matchAll(ROW)) {
    const [, kind, href, name, date, size] = m;
    const isDir = kind === 'folder';
    // h5ai prints UTC "YYYY-MM-DD HH:MM"
    const mtime = date ? new Date(date.trim().replace(' ', 'T') + ':00Z') : null;
    let bytes = null;
    const sm = /^([\d.]+)\s*(B|KB|MB|GB|TB)$/i.exec(size.trim());
    if (sm) bytes = Math.round(parseFloat(sm[1]) * 1024 ** ['B', 'KB', 'MB', 'GB', 'TB'].indexOf(sm[2].toUpperCase()));
    out.push({ href: decodeHtml(href), name: decodeHtml(name).trim(), isDir, mtime: mtime && !isNaN(mtime) ? mtime : null, size: isDir ? null : bytes });
  }
  return out;
}

export class ListingError extends Error {}

/** List a folder. Returns [] for empty, null for 404 (folder gone). */
export async function listDir(host, href, { retries = 2 } = {}) {
  const sem = limitFor(host);
  await sem.acquire();
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(`https://${host}${href}`, {
          dispatcher,
          headers: { 'user-agent': UA, accept: 'text/html' },
          signal: AbortSignal.timeout(90_000),
        });
        if (res.status === 404) { await res.body?.cancel(); return null; }
        if (!res.ok) throw new ListingError(`HTTP ${res.status} for ${href}`);
        return parseListing(await res.text());
      } catch (e) {
        if (attempt >= retries) throw e instanceof ListingError ? e : new ListingError(`${e.message} for ${href}`);
        await new Promise((r) => setTimeout(r, 1000 * 3 ** attempt));
      }
    }
  } finally {
    sem.release();
  }
}

export const fileUrl = (host, href) => `https://${host}${href}`;

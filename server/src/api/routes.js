import { Router } from 'express';
import { query } from '../db.js';
import { config } from '../config.js';
import { GROUPS, SECTIONS, sectionBySlug } from '../sections.js';
import { normalize } from '../crawler/parse.js';
import { crawlState, runCrawl } from '../crawler/crawl.js';
import { enrichState, pendingCount } from '../meta/enrich.js';
import { liveChannels } from '../livetv.js';

export const api = Router();

// ---------- helpers ----------
const CARD = `
  t.id, COALESCE(CASE WHEN m.confidence >= 0.85 THEN m.match_title END, t.title) AS title, t.year, t.year_end,
  s.slug AS section, s.name AS section_name, s.kind, s.host,
  m.poster, m.backdrop, m.rating, m.genres, t.qualities, t.tags, t.bucket,
  t.added_at, t.latest_file_at, t.file_count, t.total_size, t.season_count, t.is_dir`;
const FROM = `FROM titles t JOIN sections s ON s.id = t.section_id LEFT JOIN metadata m ON m.title_id = t.id`;
const TODAY = `(date_trunc('day', now() AT TIME ZONE '${config.timezone}') AT TIME ZONE '${config.timezone}')`;

const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  const val = await fn();
  cache.set(key, { val, exp: Date.now() + ttlMs });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return val;
}
export const clearApiCache = () => cache.clear();

const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const swr = (res, maxAge = 15, stale = 120) => res.set('Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=${stale}`);
const clampInt = (v, d, min, max) => Math.min(max, Math.max(min, Number.parseInt(v, 10) || d));

// ---------- /meta ----------
api.get('/meta', ah(async (_req, res) => {
  const data = await cached('meta', 30_000, async () => {
    const { rows } = await query(
      `SELECT slug, name, grp, kind, tagline, title_count, total_size, last_sync_at FROM sections WHERE enabled ORDER BY sort`);
    return {
      app: config.appName, authMode: config.authMode,
      groups: GROUPS.map((g) => ({ ...g, sections: rows.filter((r) => r.grp === g.id) })),
    };
  });
  swr(res, 30); res.json(data);
}));

// ---------- /home ----------
const SPOTLIGHT = ['english-movies', 'tv-series', 'anime', 'hindi-movies', 'south-indian-movies', 'bangla-web-series', 'hindi-tv', 'animation-movies', 'documentary', 'pc-games'];
api.get('/home', ah(async (_req, res) => {
  const data = await cached('home', 60_000, async () => {
    const hero = (await query(
      `SELECT ${CARD}, m.overview ${FROM}
       WHERE s.kind IN ('movie','series') AND m.poster IS NOT NULL AND m.overview IS NOT NULL
       ORDER BY (greatest(t.added_at, coalesce(t.latest_file_at, t.added_at)) > now() - interval '14 days') DESC,
         (m.backdrop IS NOT NULL) DESC, greatest(t.added_at, coalesce(t.latest_file_at, t.added_at)) DESC LIMIT 8`)).rows;
    const today = (await query(
      `SELECT ${CARD} ${FROM} WHERE t.added_at >= ${TODAY} ORDER BY t.added_at DESC, t.id DESC LIMIT 40`)).rows;
    const latest = today.length >= 6 ? [] : (await query(
      `SELECT ${CARD} ${FROM} WHERE t.added_at < ${TODAY} ORDER BY t.added_at DESC, t.id DESC LIMIT 40`)).rows;
    const week = (await query(
      `SELECT ${CARD} ${FROM} WHERE t.added_at >= now() - interval '7 days' AND t.added_at < ${TODAY}
       ORDER BY t.added_at DESC LIMIT 120`)).rows;
    const episodes = (await query(
      `SELECT ${CARD} ${FROM} WHERE s.kind = 'series' AND t.latest_file_at >= now() - interval '7 days'
         AND t.added_at < now() - interval '2 days' ORDER BY t.latest_file_at DESC LIMIT 30`)).rows;
    const perSection = (await query(
      `SELECT * FROM (
         SELECT ${CARD}, row_number() OVER (PARTITION BY s.slug ORDER BY (m.poster IS NOT NULL) DESC, t.added_at DESC, t.id DESC) rn ${FROM}
         WHERE s.slug = ANY($1)) x WHERE rn <= 24`, [SPOTLIGHT])).rows;
    // The same film often sits in two sections (English + Dual Audio): show it once per row,
    // and don't repeat a title across the "fresh" rows.
    const seen = new Set();
    const uniq = (items, max = 30) => {
      const out = [];
      for (const it of items) {
        const k = `${(it.title || '').toLowerCase()}|${it.year || ''}`;
        if (seen.has(k) || seen.has(it.id)) continue;
        seen.add(k); seen.add(it.id); out.push(it);
        if (out.length >= max) break;
      }
      return out;
    };
    const rails = [];
    const push = (r) => r.items.length && rails.push(r);
    push({ id: 'today', title: "Today's Upload", href: '/new', items: uniq(today, 40), accent: true });
    push({ id: 'latest', title: today.length ? 'More fresh uploads' : 'Latest uploads', href: '/new?range=week', items: uniq(latest), accent: !today.length });
    push({ id: 'week', title: 'Earlier this week', href: '/new?range=week', items: uniq(week) });
    push({ id: 'episodes', title: 'Fresh episodes', href: '/new?range=week', items: uniq(episodes) });
    for (const slug of SPOTLIGHT) {
      const items = perSection.filter((r) => r.section === slug);
      if (items.length) rails.push({ id: slug, title: items[0].section_name, href: `/s/${slug}`, items });
    }
    return { hero, rails, todayCount: today.length };
  });
  swr(res, 20); res.json(data);
}));

// ---------- /new ----------
api.get('/new', ah(async (req, res) => {
  const range = { today: TODAY, week: `now() - interval '7 days'`, month: `now() - interval '30 days'` }[req.query.range] || TODAY;
  const params = [];
  let filter = '';
  if (req.query.section) { params.push(req.query.section); filter = `AND s.slug = $${params.length}`; }
  const { rows } = await query(
    `SELECT ${CARD},
       CASE WHEN t.added_at >= ${range} THEN 'new' ELSE 'episodes' END AS change,
       greatest(t.added_at, coalesce(t.latest_file_at, t.added_at)) AS changed_at
     ${FROM}
     WHERE (t.added_at >= ${range} OR (s.kind IN ('series','sport','show') AND t.latest_file_at >= ${range})) ${filter}
     ORDER BY changed_at DESC, t.id DESC LIMIT 400`, params);
  swr(res, 20); res.json({ range: req.query.range || 'today', items: rows });
}));

// ---------- sections ----------
api.get('/sections/:slug', ah(async (req, res) => {
  const data = await cached(`section:${req.params.slug}`, 60_000, async () => {
    const s = (await query(`SELECT id, slug, name, grp, kind, tagline, title_count, total_size, last_sync_at, host, root_path FROM sections WHERE slug=$1 AND enabled`, [req.params.slug])).rows[0];
    if (!s) return null;
    const [years, genres, qualities, buckets, backdrops] = await Promise.all([
      query(`SELECT year, count(*)::int n FROM titles WHERE section_id=$1 AND year IS NOT NULL GROUP BY year ORDER BY year DESC`, [s.id]),
      query(`SELECT g AS name, count(*)::int n FROM titles t JOIN metadata m ON m.title_id=t.id, unnest(m.genres) g WHERE t.section_id=$1 GROUP BY g ORDER BY n DESC LIMIT 24`, [s.id]),
      query(`SELECT q AS name, count(*)::int n FROM titles t, unnest(t.qualities) q WHERE t.section_id=$1 GROUP BY q ORDER BY n DESC`, [s.id]),
      query(`SELECT bucket AS name, count(*)::int n FROM titles WHERE section_id=$1 AND bucket IS NOT NULL GROUP BY bucket ORDER BY bucket DESC`, [s.id]),
      query(`SELECT m.backdrop FROM titles t JOIN metadata m ON m.title_id=t.id WHERE t.section_id=$1 AND m.backdrop IS NOT NULL ORDER BY t.added_at DESC LIMIT 6`, [s.id]),
    ]);
    const yearBuckets = buckets.rows.every((b) => /^\(?\s*(19|20)\d{2}/.test(b.name) || /before/i.test(b.name));
    return {
      section: { ...s, id: undefined, source_url: `https://${s.host}${s.root_path}`, default_sort: sectionBySlug.get(s.slug)?.defaultSort || 'new' },
      facets: { years: years.rows, genres: genres.rows, qualities: qualities.rows, buckets: yearBuckets ? [] : buckets.rows },
      backdrops: backdrops.rows.map((r) => r.backdrop),
    };
  });
  if (!data) return res.status(404).json({ error: 'Section not found' });
  swr(res, 30); res.json(data);
}));

const SORTS = {
  new: { expr: 't.added_at', dir: 'DESC', cast: 'timestamptz' },
  updated: { expr: 'greatest(t.added_at, coalesce(t.latest_file_at, t.added_at))', dir: 'DESC', cast: 'timestamptz' },
  az: { expr: 't.sort_title', dir: 'ASC', cast: 'text' },
  year: { expr: 'coalesce(t.year, 0)', dir: 'DESC', cast: 'int' },
  rating: { expr: 'coalesce(m.rating, 0)', dir: 'DESC', cast: 'numeric' },
  size: { expr: 't.total_size', dir: 'DESC', cast: 'bigint' },
};
api.get('/sections/:slug/titles', ah(async (req, res) => {
  const sort = SORTS[req.query.sort] || SORTS[sectionBySlug.get(req.params.slug)?.defaultSort] || SORTS.new;
  const limit = clampInt(req.query.limit, 48, 1, 120);
  const params = [req.params.slug];
  const where = ['s.slug = $1'];
  const add = (v) => { params.push(v); return `$${params.length}`; };
  if (req.query.year) where.push(`t.year = ${add(clampInt(req.query.year, 0, 0, 3000))}`);
  if (req.query.genre) where.push(`${add(String(req.query.genre))} = ANY(m.genres)`);
  if (req.query.quality) where.push(`${add(String(req.query.quality))} = ANY(t.qualities)`);
  if (req.query.bucket) where.push(`t.bucket = ${add(String(req.query.bucket))}`);
  if (req.query.q) { const q = normalize(String(req.query.q)); if (q) where.push(`t.title_norm LIKE ${add(`%${q}%`)}`); }
  if (req.query.cursor) {
    try {
      const [v, id] = JSON.parse(Buffer.from(String(req.query.cursor), 'base64url').toString());
      where.push(`(${sort.expr}, t.id) ${sort.dir === 'DESC' ? '<' : '>'} (${add(v)}::${sort.cast}, ${add(id)}::bigint)`);
    } catch { return res.status(400).json({ error: 'Bad cursor' }); }
  }
  const { rows } = await query(
    `SELECT ${CARD}, ${sort.expr} AS _k ${FROM} WHERE ${where.join(' AND ')}
     ORDER BY ${sort.expr} ${sort.dir}, t.id ${sort.dir} LIMIT ${limit + 1}`, params);
  const more = rows.length > limit;
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  const nextCursor = more ? Buffer.from(JSON.stringify([last._k instanceof Date ? last._k.toISOString() : last._k, last.id])).toString('base64url') : null;
  for (const r of items) delete r._k;
  swr(res, 15); res.json({ items, nextCursor });
}));

// ---------- title detail ----------
api.get('/titles/:id', ah(async (req, res) => {
  const id = clampInt(req.params.id, 0, 0, Number.MAX_SAFE_INTEGER);
  const t = (await query(
    `SELECT ${CARD}, t.raw_name, t.path, t.title AS folder_title, m.overview, m.cast_names, m.runtime, m.votes, m.imdb_id,
       m.provider, m.external_id, m.match_title, m.confidence, s.root_path, s.tagline, s.grp
     ${FROM} WHERE t.id = $1`, [id])).rows[0];
  if (!t) return res.status(404).json({ error: 'Not found' });
  const [files, related, versions] = await Promise.all([
    query(`SELECT id, name, rel_dir, size, mtime, season, episode, quality, ext, path FROM files WHERE title_id=$1
           ORDER BY season NULLS FIRST, rel_dir, episode NULLS LAST, name`, [id]),
    query(`SELECT ${CARD} ${FROM} WHERE t.section_id = (SELECT section_id FROM titles WHERE id=$1) AND t.id <> $1
           ${t.genres?.length ? 'AND m.genres && $2' : ''}
           ORDER BY (m.poster IS NOT NULL) DESC, ${t.genres?.length ? 'coalesce(m.rating,0) DESC,' : ''} t.added_at DESC LIMIT 18`,
      t.genres?.length ? [id, t.genres] : [id]),
    // The same film/show in other sections (English / Dual Audio / 4K / Top 250).
    query(`SELECT t.id, s.slug AS section, s.name AS section_name, t.qualities, t.tags, t.total_size
           FROM titles t JOIN sections s ON s.id = t.section_id
           WHERE lower(t.title) = lower($1) AND coalesce(t.year, 0) = coalesce($2, 0) AND s.kind = $3 AND s.slug <> 'movie-collections'
           ORDER BY s.sort`, [t.folder_title, t.year, t.kind]),
  ]);
  const base = `https://${t.host}`;
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=300');
  res.json({
    ...t, url: base + t.path, path: undefined, root_path: undefined,
    files: files.rows.map((f) => ({ ...f, url: base + f.path, path: undefined })),
    related: related.rows,
    versions: versions.rows.length > 1 ? versions.rows : [],
  });
}));

// ---------- search ----------
api.get('/search', ah(async (req, res) => {
  const q = normalize(String(req.query.q || '')).slice(0, 80);
  const limit = clampInt(req.query.limit, 24, 1, 60);
  if (!q) return res.json({ q, items: [] });
  const { rows } = await query(
    `SELECT ${CARD}, t.title AS _ft, (t.title_norm LIKE $1 || '%') AS prefix, word_similarity($1, t.title_norm) AS ws ${FROM}
     WHERE t.title_norm LIKE '%' || $1 || '%' OR $1 <% t.title_norm
     ORDER BY prefix DESC, ws DESC, (m.poster IS NOT NULL) DESC, s.sort, t.added_at DESC LIMIT $2`, [q, limit * 3]);
  // One result per film: English / Dual Audio / 4K / Top 250 copies collapse into "versions".
  const groups = new Map();
  for (const r of rows) {
    const k = `${r._ft.toLowerCase()}|${r.year || ''}|${r.kind}`;
    const g = groups.get(k);
    if (g) { g.versions++; continue; }
    delete r.prefix; delete r.ws; delete r._ft;
    groups.set(k, Object.assign(r, { versions: 1 }));
  }
  swr(res, 30); res.json({ q, items: [...groups.values()].slice(0, limit) });
}));

// ---------- status ----------
api.get('/status', ah(async (_req, res) => {
  const [sections, totals, runs, meta] = await Promise.all([
    query(`SELECT slug, name, grp, title_count, total_size, last_sync_at, last_full_at FROM sections WHERE enabled ORDER BY sort`),
    query(`SELECT (SELECT count(*)::int FROM titles) titles, (SELECT count(*)::int FROM files) files,
             (SELECT coalesce(sum(size),0) FROM files) bytes, (SELECT count(*)::int FROM metadata) matched`),
    query(`SELECT mode, section_slug, started_at, finished_at, dirs_listed, titles_new, titles_removed, errors, error_sample
           FROM crawl_runs ORDER BY id DESC LIMIT 10`),
    query(`SELECT meta_status, count(*)::int n FROM titles GROUP BY meta_status`),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({
    totals: totals.rows[0], sections: sections.rows, runs: runs.rows,
    crawl: { running: crawlState.running, mode: crawlState.mode, startedAt: crawlState.startedAt, current: [...crawlState.current], lastRun: crawlState.lastRun },
    enrich: { ...enrichState, queue: await pendingCount(), byStatus: Object.fromEntries(meta.rows.map((r) => [r.meta_status, r.n])), tmdb: Boolean(config.tmdbKey) },
  });
}));

// ---------- live TV ----------
api.get('/live', ah(async (_req, res) => { const d = await liveChannels(); swr(res, 60); res.json(d); }));

// ---------- subtitles ----------
// Browsers can't read subtitle files straight from B.net (no CORS headers), so we fetch the one file
// a viewer asked for and pass the bytes through. Only B.net hosts, only subtitle files, small sizes.
const SUB_HOSTS = new Set(SECTIONS.map((s) => s.host));
export const subsHandler = ah(async (req, res) => {
  let u;
  try { u = new URL(String(req.query.u || '')); } catch { return res.status(400).json({ error: 'Bad url' }); }
  if (u.protocol !== 'https:' || !SUB_HOSTS.has(u.hostname) || !/\.(srt|vtt|ass|ssa)$/i.test(decodeURIComponent(u.pathname))) {
    return res.status(400).json({ error: 'Not a subtitle on the B.net servers' });
  }
  const r = await fetch(u, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Lumen-subtitles/1.0' } });
  if (!r.ok) return res.status(r.status === 404 ? 404 : 502).json({ error: `Source returned ${r.status}` });
  const len = Number(r.headers.get('content-length') || 0);
  if (len > 5 * 1024 * 1024) return res.status(413).json({ error: 'Subtitle file too large' });
  const buf = Buffer.from(await r.arrayBuffer());
  res.set({
    'Content-Type': 'application/octet-stream',
    'Cache-Control': 'public, max-age=86400',
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  res.send(buf.subarray(0, 5 * 1024 * 1024));
});
api.get('/subs', subsHandler);

// Manual sync trigger. Open only in local mode; the public phase will put this behind admin auth.
api.post('/admin/crawl', ah(async (req, res) => {
  // Allowed from this machine, or anywhere with the ADMIN_TOKEN (for a deployed instance).
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
  const token = process.env.ADMIN_TOKEN;
  const authed = token && req.get('x-admin-token') === token;
  if (!(authed || (local && config.authMode === 'off'))) return res.status(403).json({ error: 'Forbidden' });
  const mode = ['quick', 'deep', 'full'].includes(req.query.mode) ? req.query.mode : 'quick';
  if (crawlState.running) return res.status(409).json({ error: 'A sync is already running' });
  runCrawl(mode).then(clearApiCache).catch((e) => console.error('[crawl]', e));
  res.status(202).json({ started: mode });
}));

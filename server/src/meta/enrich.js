// Background queue that attaches posters / backdrops / plots to titles. Newest titles first,
// so Home looks great within minutes of the first crawl.
import { query } from '../db.js';
import { config } from '../config.js';
import { normalize } from '../crawler/parse.js';
import { tmdb, imdb, tvmaze, wikipedia, steam } from './providers.js';

export const enrichState = { running: false, done: 0, missed: 0, errors: 0, lastError: null };

const merge = (...parts) => {
  const out = {};
  for (const p of parts.filter(Boolean)) {
    for (const [k, v] of Object.entries(p)) {
      const empty = v == null || (Array.isArray(v) && !v.length) || v === '';
      if (!empty && (out[k] == null || (Array.isArray(out[k]) && !out[k].length))) out[k] = v;
    }
  }
  return Object.keys(out).length ? out : null;
};

// A provider returning null means "no match". A provider throwing means "couldn't ask" (network,
// 429): if nothing matched AND something failed, resolve() throws so the title stays pending.
async function resolve(t) {
  const errors = [];
  const ask = async (fn) => { try { return await fn(); } catch (e) { errors.push(e); return null; } };
  const out = await resolveWith(t, ask);
  if (!out && errors.length) throw errors[0];
  return out;
}

async function resolveWith(t, ask) {
  // "300 Collection" -> look up "300" for artwork, but keep the folder's own title on screen.
  if (t.slug === 'movie-collections') {
    const m = await resolveWith({ ...t, slug: null, title: t.title.replace(/\s*collection$/i, '') }, ask);
    return m && { ...m, confidence: Math.min(m.confidence ?? 0.8, 0.8), overview: m.overview ? `Collection starting with ${m.match_title}${m.match_year ? ` (${m.match_year})` : ''}. ${m.overview}` : null };
  }
  const want = { title: t.title, year: t.year, recent: t.recent, kind: t.kind === 'movie' ? 'movie' : t.kind === 'game' ? 'game' : 'series' };
  if (want.kind === 'game') {
    const st = t.slug === 'pc-games' ? await ask(() => steam(want)) : null;
    if (st) return st;
    const wiki = await ask(() => wikipedia(want));
    return wiki?.poster ? { provider: 'wikipedia', poster: wiki.poster, overview: wiki.overview, confidence: 0.8 } : null;
  }
  if (config.tmdbKey) {
    const hit = await ask(() => tmdb(want));
    if (hit?.overview && hit.poster) return hit;
    // fill any gaps from the keyless sources
    if (hit) return merge(hit, await ask(() => (want.kind === 'series' ? tvmaze(want) : imdb(want))));
  }
  if (want.kind === 'series') {
    const maze = await ask(() => tvmaze(want));
    const im = !maze?.poster ? await ask(() => imdb(want)) : null;
    return merge(maze, im);
  }
  // Movies: poster now (IMDb is fast); the plot lane fills the overview from Wikipedia later.
  const im = await ask(() => imdb(want));
  if (im) return im;
  const wiki = await ask(() => wikipedia(want));
  return wiki ? { provider: 'wikipedia', overview: wiki.overview, poster: wiki.poster, confidence: 0.75 } : null;
}

/** Slow, polite lane: movie plots from Wikipedia for titles that already have a poster. Newest first. */
async function runPlotLane(log) {
  for (;;) {
    try {
      const { rows } = await query(
        `SELECT t.id, t.title, t.year, m.match_title, m.match_year FROM metadata m
         JOIN titles t ON t.id = m.title_id JOIN sections s ON s.id = t.section_id
         WHERE m.overview IS NULL AND NOT m.plot_tried AND s.kind = 'movie' AND s.slug <> 'movie-collections'
         ORDER BY t.added_at DESC LIMIT 50`);
      if (!rows.length) { await sleep(10 * 60_000); continue; }
      for (const t of rows) {
        let wiki;
        try { wiki = await wikipedia({ title: t.match_title || t.title, year: t.match_year || t.year, kind: 'movie' }); }
        catch (e) { log(`[enrich] plot lane paused: ${e.message}`); await sleep(60_000); break; } // retry later, don't mark tried
        await query(`UPDATE metadata SET overview = coalesce(overview, $2), poster = coalesce(poster, $3), plot_tried = true WHERE title_id = $1`,
          [t.id, wiki?.overview || null, wiki?.poster || null]);
        // Same film in other sections gets the plot too.
        if (wiki?.overview) {
          await query(`UPDATE metadata m SET overview = $3, plot_tried = true FROM titles x
                       WHERE m.title_id = x.id AND lower(x.title) = lower($1) AND coalesce(x.year,0) = coalesce($2,0) AND m.overview IS NULL`,
            [t.title, t.year, wiki.overview]);
        }
      }
    } catch (e) {
      log(`[enrich] plot lane error: ${e.message}`);
      await sleep(60_000);
    }
  }
}

async function save(t, m) {
  if (!m) {
    await query(`UPDATE titles SET meta_status='miss', meta_tries=meta_tries+1, meta_attempt_at=now() WHERE id=$1`, [t.id]);
    enrichState.missed++;
    return;
  }
  await query(
    `INSERT INTO metadata (title_id, provider, external_id, imdb_id, match_title, match_year, poster, backdrop, overview, genres,
        rating, votes, cast_names, runtime, confidence, fetched_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, now())
     ON CONFLICT (title_id) DO UPDATE SET provider=EXCLUDED.provider, external_id=EXCLUDED.external_id, imdb_id=EXCLUDED.imdb_id,
       match_title=EXCLUDED.match_title, match_year=EXCLUDED.match_year, poster=EXCLUDED.poster, backdrop=EXCLUDED.backdrop,
       overview=EXCLUDED.overview, genres=EXCLUDED.genres, rating=EXCLUDED.rating, votes=EXCLUDED.votes,
       cast_names=EXCLUDED.cast_names, runtime=EXCLUDED.runtime, confidence=EXCLUDED.confidence, fetched_at=now()`,
    [t.id, m.provider || 'mixed', m.external_id || null, m.imdb_id || null, m.match_title || null, m.match_year || null,
      m.poster || null, m.backdrop || null, m.overview || null, m.genres || [], m.rating ?? null, m.votes ?? null,
      m.cast_names || null, m.runtime || null, m.confidence ?? null]);
  // Make the official title searchable too ("Spider-Man" vs folder "Spider Man").
  const alias = m.match_title ? normalize(m.match_title) : '';
  await query(
    `UPDATE titles SET meta_status='done', meta_tries=meta_tries+1, meta_attempt_at=now(),
       title_norm = CASE WHEN $2 <> '' AND position($2 in title_norm) = 0 THEN title_norm || ' ' || $2 ELSE title_norm END
     WHERE id=$1`, [t.id, alias]);
  enrichState.done++;
}

/** The same film often exists in several sections (English / Dual Audio / 4K): copy instead of re-fetching. */
async function reuse(t) {
  if (t.slug === 'movie-collections') return null;
  const { rows } = await query(
    `SELECT m.* FROM titles x JOIN sections s ON s.id = x.section_id JOIN metadata m ON m.title_id = x.id
     WHERE lower(x.title) = lower($1) AND coalesce(x.year, 0) = coalesce($2, 0) AND s.kind = $3 AND x.id <> $4
       AND s.slug <> 'movie-collections' LIMIT 1`, [t.title, t.year, t.kind, t.id]);
  return rows[0] ? { ...rows[0], title_id: undefined, fetched_at: undefined } : null;
}

async function processOne(t) {
  try {
    const recent = Date.now() - new Date(t.added_at).getTime() < 120 * 86400_000;
    await save(t, (await reuse(t)) || (await resolve({ ...t, recent })));
  } catch (e) {
    enrichState.errors++; enrichState.lastError = e.message;
    await query(`UPDATE titles SET meta_status = CASE WHEN meta_tries >= 3 THEN 'miss' ELSE 'pending' END,
                 meta_tries=meta_tries+1, meta_attempt_at=now() WHERE id=$1`, [t.id]).catch(() => {});
  }
}

const PENDING_SQL = (where) => `
  SELECT t.id, t.title, t.year, t.added_at, s.kind, s.slug FROM titles t JOIN sections s ON s.id = t.section_id
  WHERE t.meta_status = 'pending' ${where} AND NOT (t.id = ANY($1::bigint[])) ORDER BY t.added_at DESC LIMIT $2`;

/** One-shot (CLI): enrich up to `limit` pending titles. */
export async function enrichBatch(limit = 48) {
  const { rows } = await query(PENDING_SQL(''), [[], limit]);
  const queue = [...rows];
  await Promise.all(Array.from({ length: 12 }, async () => { while (queue.length) await processOne(queue.shift()); }));
  return rows.length;
}

export async function pendingCount() {
  return (await query(`SELECT count(*)::int n FROM titles WHERE meta_status='pending'`)).rows[0].n;
}

// Independent lanes so a slow, strictly rate-limited provider (TVmaze, ~2 req/s) never stalls
// the fast ones (IMDb / Wikipedia / Steam). Each lane is a small continuous worker pool.
const LANES = [
  { id: 'movie', where: `AND s.kind = 'movie'`, workers: 32 },
  { id: 'series', where: `AND s.kind <> 'movie' AND s.kind <> 'game'`, workers: 6 },
  { id: 'game', where: `AND s.kind = 'game'`, workers: 4 },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function runLane(lane, log) {
  const inflight = new Set();
  let queue = [];
  let refilling = null;
  const refill = () => (refilling ??= query(PENDING_SQL(lane.where), [[...inflight], 200])
    .then((r) => { queue = r.rows.filter((x) => !inflight.has(x.id)); })
    .finally(() => { refilling = null; }));
  const worker = async () => {
    for (;;) {
      try {
        if (!queue.length) await refill();
        const t = queue.shift();
        if (!t) { await sleep(30_000); continue; }
        inflight.add(t.id);
        try { await processOne(t); } finally { inflight.delete(t.id); }
        const n = enrichState.done + enrichState.missed;
        if (n % 250 === 0) log(`[enrich] ${enrichState.done} matched, ${enrichState.missed} unmatched, ${await pendingCount()} queued`);
      } catch (e) {
        log(`[enrich] ${lane.id} lane error: ${e.message}`);
        await sleep(60_000);
      }
    }
  };
  for (let i = 0; i < lane.workers; i++) worker();
}

/** Long-running background enrichment. Weekly retries misses (new uploads get indexed upstream). */
export function startEnricher(log = console.log) {
  if (enrichState.running) return;
  enrichState.running = true;
  const requeue = () => query(`UPDATE titles SET meta_status='pending'
    WHERE meta_status='miss' AND meta_tries < 4 AND meta_attempt_at < now() - interval '7 days'`).catch(() => {});
  requeue();
  setInterval(requeue, 6 * 3600_000).unref();
  for (const lane of LANES) runLane(lane, log);
  if (!config.tmdbKey) runPlotLane(log);
}

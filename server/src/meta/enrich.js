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

async function resolve(t) {
  // "300 Collection" -> look up "300" for artwork, but keep the folder's own title on screen.
  if (t.slug === 'movie-collections') {
    const m = await resolve({ ...t, slug: null, title: t.title.replace(/\s*collection$/i, '') });
    return m && { ...m, confidence: Math.min(m.confidence ?? 0.8, 0.8), overview: m.overview ? `Collection starting with ${m.match_title}${m.match_year ? ` (${m.match_year})` : ''}. ${m.overview}` : null };
  }
  const want = { title: t.title, year: t.year, kind: t.kind === 'movie' ? 'movie' : t.kind === 'game' ? 'game' : 'series' };
  if (want.kind === 'game') return steam(want);
  if (config.tmdbKey) {
    const hit = await tmdb(want).catch(() => null);
    if (hit?.overview && hit.poster) return hit;
    // fill any gaps from the keyless sources
    if (hit) return merge(hit, want.kind === 'series' ? await tvmaze(want).catch(() => null) : await imdb(want).catch(() => null));
  }
  if (want.kind === 'series') {
    const maze = await tvmaze(want).catch(() => null);
    const im = !maze?.poster || !maze ? await imdb(want).catch(() => null) : null;
    return merge(maze, im);
  }
  const im = await imdb(want).catch(() => null);
  const wiki = await wikipedia({ ...want, year: want.year || im?.match_year }).catch(() => null);
  if (!im && !wiki) return null;
  return merge(im, wiki && { overview: wiki.overview, poster: wiki.poster }, !im && { provider: 'wikipedia', confidence: 0.75 });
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

export async function enrichBatch(limit = 48) {
  const { rows } = await query(
    `SELECT t.id, t.title, t.year, s.kind, s.slug FROM titles t JOIN sections s ON s.id = t.section_id
     WHERE t.meta_status = 'pending' ORDER BY t.added_at DESC LIMIT $1`, [limit]);
  await Promise.all(rows.map(async (t) => {
    try { await save(t, await resolve(t)); }
    catch (e) {
      enrichState.errors++; enrichState.lastError = e.message;
      await query(`UPDATE titles SET meta_status = CASE WHEN meta_tries >= 3 THEN 'miss' ELSE 'pending' END,
                   meta_tries=meta_tries+1, meta_attempt_at=now() WHERE id=$1`, [t.id]).catch(() => {});
    }
  }));
  return rows.length;
}

export async function pendingCount() {
  return (await query(`SELECT count(*)::int n FROM titles WHERE meta_status='pending'`)).rows[0].n;
}

/** Long-running loop. Sleeps when the queue is empty; weekly retries misses (new uploads get indexed upstream). */
export function startEnricher(log = console.log) {
  if (enrichState.running) return;
  enrichState.running = true;
  let lastRequeue = 0;
  const tick = async () => {
    try {
      if (Date.now() - lastRequeue > 6 * 3600_000) {
        lastRequeue = Date.now();
        await query(`UPDATE titles SET meta_status='pending' WHERE meta_status='miss' AND meta_tries < 4 AND meta_attempt_at < now() - interval '7 days'`);
      }
      const n = await enrichBatch();
      if (n) {
        if ((enrichState.done + enrichState.missed) % 480 < 48) log(`[enrich] ${enrichState.done} matched, ${enrichState.missed} unmatched, ${await pendingCount()} queued`);
        setTimeout(tick, 50);
      } else setTimeout(tick, 30_000);
    } catch (e) {
      log(`[enrich] error: ${e.message}`);
      setTimeout(tick, 60_000);
    }
  };
  tick();
}

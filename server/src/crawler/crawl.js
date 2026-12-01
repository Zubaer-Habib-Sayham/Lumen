// Mirrors the source folder tree into Postgres, incrementally.
//
// modes:
//   quick – list section roots + buckets; (re)list titles that are new or whose folder mtime changed
//   deep  – quick + re-list series-like titles touched in the last N days (new episodes land in
//           season folders, which doesn't change the show folder's mtime)
//   full  – re-list everything (catches any drift); run weekly
import { listDir } from './listing.js';
import { parseTitle, normalize, sortTitle, qualityOf, tagsOf, episodeOf, extOf, isVideo, looksLikeYearBucket } from './parse.js';
import { pool, query, tx } from '../db.js';
import { config } from '../config.js';
import { SECTIONS, sectionBySlug } from '../sections.js';

const MAX_DEPTH = 4;          // folders inside a title (season / disc / part)
const MAX_FILES = 4000;       // per title, guards against giant game folders
const SERIES_KINDS = new Set(['series', 'sport', 'show', 'tutorial']);
const CRAWL_LOCK = 7_340_001; // arbitrary app-wide advisory lock id

// At most a few crawler transactions at once, so page requests sharing the pool never queue behind a sync.
const DB_WRITE_SLOTS = 4;
let writesActive = 0;
const writeQueue = [];
async function dbWrites(fn) {
  if (writesActive >= DB_WRITE_SLOTS) await new Promise((r) => writeQueue.push(r));
  else writesActive++;
  try { return await fn(); } finally {
    const next = writeQueue.shift();
    if (next) next(); else writesActive--;
  }
}
const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;
const MONTHS = { jan: 'January', feb: 'February', mar: 'March', apr: 'April', may: 'May', jun: 'June', jul: 'July', aug: 'August', sep: 'September', oct: 'October', nov: 'November', dec: 'December' };
const ENRICH = (s) => s.kind === 'movie' || s.kind === 'series' || s.slug === 'pc-games' || s.slug === 'console-games';

export const crawlState = { running: false, mode: null, startedAt: null, current: new Set(), lastRun: null };

/** Upsert section rows from sections.js and return slug -> id. */
export async function syncSectionRows() {
  const ids = new Map();
  for (const [i, s] of SECTIONS.entries()) {
    const r = await query(
      `INSERT INTO sections (slug, name, grp, kind, host, root_path, sort, tagline)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, grp=EXCLUDED.grp, kind=EXCLUDED.kind,
         host=EXCLUDED.host, root_path=EXCLUDED.root_path, sort=EXCLUDED.sort, tagline=EXCLUDED.tagline
       RETURNING id`,
      [s.slug, s.name, s.grp, s.kind, s.host, s.root, i, s.tagline || null]);
    ids.set(s.slug, r.rows[0].id);
  }
  await query(`UPDATE sections SET enabled = (slug = ANY($1))`, [SECTIONS.map((s) => s.slug)]);
  return ids;
}

function isBucket(section, entry) {
  if (!entry.isDir) return false;
  const b = section.buckets;
  if (b === 'all') return true;
  if (b === 'none' || !b) return false;
  if (Array.isArray(b)) return b.includes(entry.name);
  return looksLikeYearBucket(entry.name); // 'auto'
}

/** Collect every title entry in a section: [{href,name,isDir,mtime,size,bucket}] */
async function collectTitles(section, stats) {
  const root = await listDir(section.host, section.root);
  stats.dirs++;
  if (root === null) throw new Error(`section root missing: ${section.root}`);
  const exclude = new Set(section.exclude || []);
  const entries = root.filter((e) => !exclude.has(e.name));
  const titles = [];
  let complete = true;
  const buckets = entries.filter((e) => isBucket(section, e));
  for (const e of entries) if (!buckets.includes(e)) titles.push({ ...e, bucket: null });
  await Promise.all(buckets.map(async (b) => {
    try {
      const kids = await listDir(section.host, b.href);
      stats.dirs++;
      // The root just listed this bucket, so a 404 now is a glitch, not a deletion: don't let it wipe titles.
      if (kids === null) { complete = false; return; }
      for (const k of kids) titles.push({ ...k, bucket: b.name });
    } catch (err) {
      complete = false;
      stats.errors++; stats.errorSample ??= err.message;
    }
  }));
  return { titles, complete };
}

/** Recursively list a title folder -> files with relative dir. */
async function walkTitle(host, href, stats, relDir = '', depth = 0, acc = []) {
  const list = await listDir(host, href);
  stats.dirs++;
  if (!list) return acc;
  const subdirs = [];
  for (const e of list) {
    if (e.isDir) subdirs.push(e);
    else if (acc.length < MAX_FILES) acc.push({ ...e, relDir });
  }
  if (depth < MAX_DEPTH) {
    await Promise.all(subdirs.map((d) =>
      walkTitle(host, d.href, stats, relDir ? `${relDir}/${d.name}` : d.name, depth + 1, acc)));
  }
  return acc;
}

function buildTitleRow(section, entry, files) {
  // "001-The-Shawshank-Redemption-(1994)-720p" -> rank 1; sort_title becomes the zero-padded rank.
  const rank = section.rankPrefix ? /^(\d{1,4})[-\s.]+/.exec(entry.name) : null;
  const p = parseTitle(rank ? entry.name.slice(rank[0].length) : entry.name, { isDir: entry.isDir });
  if (section.collection) p.title = p.title.replace(/\s*movies?\s*(series\s*)?collection\s*$/i, '').trim() + ' Collection';
  // Sports folders are often "2020/01 January" or "2025/RAW": borrow the year from the bucket.
  const bucketYear = /^\(?((?:19|20)\d{2})\)?$/.exec(entry.bucket || '')?.[1];
  if (section.kind === 'sport' && bucketYear) {
    const mon = MONTH.exec(entry.name);
    if (mon && p.title.replace(MONTH, '').replace(/[\d\s-]/g, '') === '') p.title = `${MONTHS[mon[1].slice(0, 3).toLowerCase()]} ${bucketYear}`;
    else if (!p.year && !p.title.includes(bucketYear)) p.title = `${p.title} ${bucketYear}`;
    p.year ??= +bucketYear;
  }
  const allNames = [entry.name, ...files.slice(0, 50).map((f) => f.name)].join(' ');
  const qualities = [...new Set(files.map((f) => qualityOf(f.name)).filter(Boolean))];
  const tags = new Set(tagsOf(allNames));
  if (section.bucketIsLanguage && entry.bucket) tags.add(entry.bucket.replace(/[-_](language|movies?)$/i, '').replace(/[-_]/g, ' ').trim());
  const latest = files.reduce((m, f) => (f.mtime && (!m || f.mtime > m) ? f.mtime : m), null);
  const seasons = new Set(files.map((f) => episodeOf(f.name, f.relDir).season).filter((s) => s != null));
  return {
    raw_name: entry.name,
    title: p.title,
    title_norm: normalize(p.title),
    sort_title: rank ? rank[1].padStart(4, '0') : sortTitle(p.title),
    year: p.year,
    year_end: p.yearEnd,
    bucket: entry.bucket,
    tags: [...tags],
    qualities,
    source_mtime: entry.mtime,
    latest_file_at: latest,
    file_count: files.length,
    total_size: files.reduce((s, f) => s + (f.size || 0), 0),
    season_count: seasons.size,
  };
}

async function saveTitle(sectionId, section, entry, files, existing) {
  const row = buildTitleRow(section, entry, files);
  const now = new Date();
  const addedAt = existing?.added_at || (entry.mtime && entry.mtime < now ? entry.mtime : now);
  return tx(async (c) => {
    const r = await c.query(
      `INSERT INTO titles (section_id, path, is_dir, raw_name, title, title_norm, sort_title, year, year_end, bucket,
          tags, qualities, added_at, source_mtime, latest_file_at, file_count, total_size, season_count, listed_at, seen_at, meta_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18, now(), now(), $19)
       ON CONFLICT (path) DO UPDATE SET section_id=EXCLUDED.section_id, raw_name=EXCLUDED.raw_name, title=EXCLUDED.title,
          title_norm=EXCLUDED.title_norm, sort_title=EXCLUDED.sort_title, year=EXCLUDED.year, year_end=EXCLUDED.year_end,
          bucket=EXCLUDED.bucket, tags=EXCLUDED.tags, qualities=EXCLUDED.qualities, source_mtime=EXCLUDED.source_mtime,
          latest_file_at=EXCLUDED.latest_file_at, file_count=EXCLUDED.file_count, total_size=EXCLUDED.total_size,
          season_count=EXCLUDED.season_count, listed_at=now(), seen_at=now()
       RETURNING id, (xmax = 0) AS inserted`,
      [sectionId, entry.href, entry.isDir, row.raw_name, row.title, row.title_norm, row.sort_title, row.year, row.year_end,
        row.bucket, row.tags, row.qualities, addedAt, row.source_mtime, row.latest_file_at, row.file_count, row.total_size,
        row.season_count, ENRICH(section) ? 'pending' : 'skip']);
    const titleId = r.rows[0].id;
    if (files.length) {
      const cols = { path: [], name: [], rel: [], size: [], mtime: [], season: [], episode: [], quality: [], ext: [] };
      for (const f of files) {
        const { season, episode } = episodeOf(f.name, f.relDir);
        cols.path.push(f.href); cols.name.push(f.name); cols.rel.push(f.relDir); cols.size.push(f.size);
        cols.mtime.push(f.mtime); cols.season.push(season); cols.episode.push(isVideo(f.name) ? episode : null);
        cols.quality.push(qualityOf(f.name)); cols.ext.push(extOf(f.name));
      }
      await c.query(
        `INSERT INTO files (title_id, path, name, rel_dir, size, mtime, season, episode, quality, ext)
         SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::bigint[], $6::timestamptz[], $7::int[], $8::int[], $9::text[], $10::text[])
         ON CONFLICT (path) DO UPDATE SET title_id=EXCLUDED.title_id, name=EXCLUDED.name, rel_dir=EXCLUDED.rel_dir, size=EXCLUDED.size,
           mtime=EXCLUDED.mtime, season=EXCLUDED.season, episode=EXCLUDED.episode, quality=EXCLUDED.quality, ext=EXCLUDED.ext`,
        [titleId, cols.path, cols.name, cols.rel, cols.size, cols.mtime, cols.season, cols.episode, cols.quality, cols.ext]);
    }
    await c.query(`DELETE FROM files WHERE title_id = $1 AND NOT (path = ANY($2::text[]))`, [titleId, files.map((f) => f.href)]);
    return { id: titleId, inserted: r.rows[0].inserted };
  });
}

export async function syncSection(slug, mode, sectionIds, log = console.log) {
  const section = sectionBySlug.get(slug);
  const sectionId = sectionIds.get(slug);
  const stats = { dirs: 0, titlesNew: 0, removed: 0, files: 0, errors: 0, errorSample: null, relisted: 0 };
  const t0 = Date.now();
  crawlState.current.add(slug);
  try {
    const { titles, complete } = await collectTitles(section, stats);
    const existingRows = (await query(
      `SELECT id, path, source_mtime, listed_at, added_at, latest_file_at FROM titles WHERE section_id = $1`, [sectionId])).rows;
    const existing = new Map(existingRows.map((r) => [r.path, r]));
    const recentCutoff = Date.now() - config.crawl.recentDays * 86400_000;

    const todo = titles.filter((e) => {
      const ex = existing.get(e.href);
      if (!ex || !ex.listed_at || mode === 'full') return true;
      if ((ex.source_mtime?.getTime() || 0) !== (e.mtime?.getTime() || 0)) return true;
      if (mode === 'deep' && e.isDir && SERIES_KINDS.has(section.kind)) {
        const last = Math.max(ex.latest_file_at?.getTime() || 0, e.mtime?.getTime() || 0);
        return last >= recentCutoff;
      }
      return false;
    });

    await Promise.all(todo.map(async (e) => {
      try {
        const files = e.isDir ? await walkTitle(section.host, e.href, stats) : [{ ...e, relDir: '' }];
        stats.files += files.length;
        const res = await dbWrites(() => saveTitle(sectionId, section, e, files, existing.get(e.href)));
        stats.relisted++;
        if (res.inserted) stats.titlesNew++;
      } catch (err) {
        stats.errors++; stats.errorSample ??= err.message;
      }
    }));

    // Deletions: only when every bucket listed cleanly, so a flaky server can't wipe a section.
    if (complete) {
      const seen = titles.map((t) => t.href);
      const del = await query(`DELETE FROM titles WHERE section_id = $1 AND NOT (path = ANY($2::text[]))`, [sectionId, seen]);
      stats.removed = del.rowCount;
    }
    await query(
      `UPDATE sections s SET title_count = c.n, total_size = c.sz, last_sync_at = now(),
         last_full_at = CASE WHEN $2 THEN now() ELSE s.last_full_at END
       FROM (SELECT count(*)::int n, coalesce(sum(total_size),0) sz FROM titles WHERE section_id = $1) c
       WHERE s.id = $1`, [sectionId, mode === 'full' && complete]);
    log(`[crawl] ${mode.padEnd(5)} ${slug.padEnd(20)} ${titles.length} titles, ${stats.relisted} listed, +${stats.titlesNew} new, -${stats.removed}, ${stats.dirs} dirs, ${stats.errors} err, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (err) {
    stats.errors++; stats.errorSample ??= err.message;
    log(`[crawl] ${slug} FAILED: ${err.message}`);
  } finally {
    crawlState.current.delete(slug);
  }
  return stats;
}

export async function runCrawl(mode = 'quick', { only, log = console.log } = {}) {
  if (crawlState.running) { log('[crawl] already running, skipped'); return null; }
  // Cross-process guard (API + CLI, or several API replicas later): a session-level advisory lock
  // held on a dedicated connection for the whole run.
  const lockClient = await pool.connect();
  const locked = (await lockClient.query('SELECT pg_try_advisory_lock($1) AS ok', [CRAWL_LOCK])).rows[0].ok;
  if (!locked) { lockClient.release(); log('[crawl] another process is syncing, skipped'); return null; }
  crawlState.running = true; crawlState.mode = mode; crawlState.startedAt = new Date();
  const total = { dirs: 0, titlesNew: 0, removed: 0, files: 0, errors: 0, errorSample: null };
  let run = null;
  try {
    run = (await query(`INSERT INTO crawl_runs (mode, section_slug) VALUES ($1, $2) RETURNING id`, [mode, only?.join(',') || null])).rows[0];
    const ids = await syncSectionRows();
    const slugs = only?.length ? only : SECTIONS.map((s) => s.slug);
    // Sections run concurrently; the per-host semaphore in listing.js keeps each server polite.
    const results = await Promise.all(slugs.map((s) => syncSection(s, mode, ids, log)));
    for (const r of results) {
      total.dirs += r.dirs; total.titlesNew += r.titlesNew; total.removed += r.removed; total.files += r.files; total.errors += r.errors;
      total.errorSample ??= r.errorSample;
    }
    return total;
  } finally {
    if (run) await query(
      `UPDATE crawl_runs SET finished_at = now(), dirs_listed=$2, titles_new=$3, titles_removed=$4, files_seen=$5, errors=$6, error_sample=$7 WHERE id=$1`,
      [run.id, total.dirs, total.titlesNew, total.removed, total.files, total.errors, total.errorSample]).catch(() => {});
    await lockClient.query('SELECT pg_advisory_unlock($1)', [CRAWL_LOCK]).catch(() => {});
    lockClient.release();
    crawlState.running = false; crawlState.mode = null; crawlState.lastRun = { mode, finishedAt: new Date(), ...total };
  }
}

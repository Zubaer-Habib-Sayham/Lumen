// Exports the whole library from Postgres into small static JSON files, so the public site can be
// served free, 24/7, from a CDN (GitHub Pages) — even while this PC is off.
//
//   data/meta.json            groups, sections, totals, generatedAt
//   data/home.json            hero, recent uploads (30 days), per-section spotlight
//   data/s/<slug>.json        every title card of a section (compact rows)
//   data/search.json          compact global search index
//   data/live.json            live TV channel list
//   data/t/<shard>.json       title details incl. files, related, versions (128 ids per shard)
import { mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { query } from './db.js';
import { GROUPS, SECTIONS, sectionBySlug } from './sections.js';
import { liveChannels } from './livetv.js';
import { packImg } from '../../client/src/lib/imgkey.js';

export const SHARD = 128;
export const CARD_COLS = ['id', 'title', 'year', 'year_end', 'img', 'rating', 'qualities', 'tags', 'genres', 'bucket', 'added', 'latest', 'seasons', 'files', 'size', 'rank'];
const minutes = (d) => (d ? Math.round(new Date(d).getTime() / 60000) : 0);

async function writeJson(dir, rel, data) {
  const file = path.join(dir, rel);
  await mkdir(path.dirname(file), { recursive: true });
  const body = JSON.stringify(data);
  await writeFile(file, body);
  return body;
}

export async function exportStatic(outDir, log = console.log) {
  const t0 = Date.now();
  const dataDir = path.join(outDir, 'data');
  await rm(dataDir, { recursive: true, force: true });
  // Content hash (meta.json excluded: it carries timestamps) so the publisher only pushes real changes.
  const hash = createHash('sha256');
  const put = async (rel, data) => { const body = await writeJson(dataDir, rel, data); if (rel !== 'meta.json') hash.update(rel).update(body); };

  const sections = (await query(
    `SELECT id, slug, name, grp, kind, tagline, title_count, total_size, last_sync_at, host, root_path FROM sections WHERE enabled ORDER BY sort`)).rows;
  const secById = new Map(sections.map((s) => [s.id, s]));
  const secIdx = new Map(sections.map((s, i) => [s.slug, i]));

  const titles = (await query(
    `SELECT t.id, t.section_id, t.title AS folder_title,
       COALESCE(CASE WHEN m.confidence >= 0.85 THEN m.match_title END, t.title) AS title,
       t.year, t.year_end, t.bucket, t.tags, t.qualities, t.added_at, t.latest_file_at, t.file_count, t.total_size,
       t.season_count, t.is_dir, t.path, t.raw_name, t.sort_title,
       m.poster, m.backdrop, m.rating, m.genres, m.overview, m.cast_names, m.runtime, m.votes, m.imdb_id
     FROM titles t LEFT JOIN metadata m ON m.title_id = t.id
     ORDER BY t.added_at DESC, t.id DESC`)).rows;
  for (const t of titles) { t.s = secById.get(t.section_id); t.genres ||= []; }

  const card = (t) => ({
    id: t.id, title: t.title, year: t.year, year_end: t.year_end, section: t.s.slug, section_name: t.s.name, kind: t.s.kind,
    poster: t.poster, backdrop: t.backdrop, rating: t.rating, genres: t.genres, qualities: t.qualities, tags: t.tags,
    bucket: t.bucket, added_at: t.added_at, latest_file_at: t.latest_file_at, file_count: t.file_count,
    total_size: t.total_size, season_count: t.season_count,
  });

  // ---- meta ----
  const totals = (await query(`SELECT (SELECT count(*)::int FROM titles) titles, (SELECT count(*)::int FROM files) files,
      (SELECT coalesce(sum(size),0) FROM files) bytes`)).rows[0];
  const metaStatus = Object.fromEntries((await query(`SELECT meta_status, count(*)::int n FROM titles GROUP BY 1`)).rows.map((r) => [r.meta_status, r.n]));
  const secOut = (s) => ({
    slug: s.slug, name: s.name, grp: s.grp, kind: s.kind, tagline: s.tagline, title_count: s.title_count,
    total_size: s.total_size, last_sync_at: s.last_sync_at, host: s.host, source_url: `https://${s.host}${s.root_path}`,
    default_sort: sectionBySlug.get(s.slug)?.defaultSort || 'new',
  });
  // Public subtitle relay (this PC, via Cloudflare tunnel), if it's running.
  let subsProxy = null;
  try {
    const { RELAY_FILE, relayState } = await import('./subrelay.js');
    subsProxy = relayState.url || (existsSync(RELAY_FILE) ? JSON.parse(await readFile(RELAY_FILE, 'utf8')).url : null);
  } catch { /* relay not available */ }
  hash.update(`relay:${subsProxy || ''}`); // a new relay address must trigger a publish
  await put('meta.json', {
    app: 'Lumen', generatedAt: new Date().toISOString(), totals, enrich: metaStatus, subsProxy,
    sections: sections.map(secOut),
    groups: GROUPS.map((g) => ({ ...g, sections: sections.filter((s) => s.grp === g.id).map(secOut) })),
  });

  // ---- home ----
  const monthAgo = Date.now() - 30 * 86400_000;
  const recent = titles.filter((t) => new Date(t.added_at).getTime() >= monthAgo
    || (['series', 'sport', 'show'].includes(t.s.kind) && t.latest_file_at && new Date(t.latest_file_at).getTime() >= monthAgo));
  // Hero: recent uploads first (within 14 days), preferring ones with wide artwork.
  const changed = (t) => Math.max(+new Date(t.added_at), +new Date(t.latest_file_at || 0));
  const fresh = (t) => changed(t) >= Date.now() - 14 * 86400_000;
  const hero = titles
    .filter((t) => (t.s.kind === 'movie' || t.s.kind === 'series') && t.poster && t.overview)
    .sort((a, b) => fresh(b) - fresh(a) || (b.backdrop ? 1 : 0) - (a.backdrop ? 1 : 0) || changed(b) - changed(a))
    .slice(0, 8).map((t) => ({ ...card(t), overview: t.overview }));
  const spotlight = {};
  for (const s of sections) {
    const list = titles.filter((t) => t.section_id === s.id);
    spotlight[s.slug] = [...list.filter((t) => t.poster), ...list.filter((t) => !t.poster)].slice(0, 24).map(card);
  }
  await put('home.json', { hero, recent: recent.slice(0, 3000).map(card), spotlight });

  // ---- per-section card files (compact rows) ----
  for (const s of sections) {
    const list = titles.filter((t) => t.section_id === s.id);
    const genres = [...new Set(list.flatMap((t) => t.genres))];
    const gi = new Map(genres.map((g, i) => [g, i]));
    const buckets = [...new Set(list.map((t) => t.bucket).filter(Boolean))];
    const bi = new Map(buckets.map((b, i) => [b, i]));
    const rows = list.map((t) => [
      t.id, t.title, t.year || 0, t.year_end || 0, packImg(t.poster), t.rating ? Number(t.rating) : 0,
      t.qualities.join('|'), t.tags.join('|'), t.genres.map((g) => gi.get(g)), t.bucket ? bi.get(t.bucket) : -1,
      minutes(t.added_at), minutes(t.latest_file_at), t.season_count, t.file_count, Number(t.total_size),
      /^\d+$/.test(t.sort_title) ? Number(t.sort_title) : 0, // IMDb Top 250 rank
    ]);
    const backdrops = list.filter((t) => t.backdrop).slice(0, 6).map((t) => t.backdrop);
    await put(`s/${s.slug}.json`, { cols: CARD_COLS, genres, buckets, backdrops, rows });
  }

  // ---- search index: [id, title, year, sectionIndex, img, folderTitleIfDifferent] ----
  // ---- live TV channels (a missing list must never stop a publish) ----
  const live = await liveChannels().catch((e) => { log(`[export] ${e.message}`); return null; });
  if (live) await put('live.json', live);

  await put('search.json', {
    sections: sections.map((s) => s.slug),
    rows: titles.map((t) => {
      const r = [t.id, t.title, t.year || 0, secIdx.get(t.s.slug), packImg(t.poster)];
      if (t.folder_title !== t.title) r.push(t.folder_title);
      return r;
    }),
  });

  // ---- title detail shards ----
  const files = new Map();
  const fileRows = (await query(
    `SELECT id, title_id, name, rel_dir, size, mtime, season, episode, quality, ext, path FROM files
     ORDER BY title_id, season NULLS FIRST, rel_dir, episode NULLS LAST, name`)).rows;
  for (const f of fileRows) {
    if (!files.has(f.title_id)) files.set(f.title_id, []);
    files.get(f.title_id).push(f);
  }
  // versions: same film/show in other sections
  const verKey = (t) => `${t.folder_title.toLowerCase()}|${t.year || 0}|${t.s.kind}`;
  const versions = new Map();
  for (const t of titles) {
    if (t.s.slug === 'movie-collections') continue;
    const k = verKey(t);
    if (!versions.has(k)) versions.set(k, []);
    versions.get(k).push(t);
  }
  // related: same section, overlapping genres, best rated first
  const byGenre = new Map(); // `${sectionId}|${genre}` -> top titles by rating
  const newestBySection = new Map();
  for (const t of titles) {
    if (!newestBySection.has(t.section_id)) newestBySection.set(t.section_id, []);
    const n = newestBySection.get(t.section_id);
    if (n.length < 30 && t.poster) n.push(t);
    for (const g of t.genres) {
      const k = `${t.section_id}|${g}`;
      if (!byGenre.has(k)) byGenre.set(k, []);
      byGenre.get(k).push(t);
    }
  }
  for (const list of byGenre.values()) list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b.poster ? 1 : 0) - (a.poster ? 1 : 0));

  const shards = new Map();
  for (const t of titles) {
    const base = `https://${t.s.host}`;
    let related = [];
    if (t.genres.length) {
      const seen = new Set([t.id]);
      for (const g of t.genres) {
        for (const r of (byGenre.get(`${t.section_id}|${g}`) || []).slice(0, 40)) {
          if (!seen.has(r.id)) { seen.add(r.id); related.push(r); }
        }
      }
      related.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    }
    if (related.length < 6) related = [...related, ...(newestBySection.get(t.section_id) || []).filter((r) => r.id !== t.id)];
    const vs = t.s.slug === 'movie-collections' ? [] : versions.get(verKey(t)) || [];
    const detail = {
      ...card(t), raw_name: t.raw_name, folder_title: t.folder_title, overview: t.overview, cast_names: t.cast_names,
      runtime: t.runtime, votes: t.votes, imdb_id: t.imdb_id, is_dir: t.is_dir, url: base + t.path, path_is_dir: t.is_dir,
      // Compact file rows: [id, name, relDir, size, mtimeMinutes, season, episode, quality, pathAfterTitleFolder]
      files: (files.get(t.id) || []).map((f) => [
        f.id, f.name, f.rel_dir, f.size || 0, minutes(f.mtime), f.season ?? -1, f.episode ?? -1, f.quality || '',
        f.path.startsWith(t.path) ? f.path.slice(t.path.length) : f.path,
      ]),
      // ids only; the client resolves them from the (cached) search index
      related: related.slice(0, 14).map((r) => r.id),
      versions: vs.length > 1 ? vs.map((v) => ({ id: v.id, section: v.s.slug, section_name: v.s.name, qualities: v.qualities, tags: v.tags, total_size: v.total_size })) : [],
    };
    const k = Math.floor(t.id / SHARD);
    if (!shards.has(k)) shards.set(k, {});
    shards.get(k)[t.id] = detail;
  }
  for (const [k, v] of shards) await put(`t/${k}.json`, v);

  const digest = hash.digest('hex').slice(0, 16);
  log(`[export] ${titles.length} titles, ${shards.size} shards, ${sections.length} sections in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { digest, titles: titles.length };
}

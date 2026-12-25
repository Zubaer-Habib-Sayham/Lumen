// Static data source for the public site (GitHub Pages). Mirrors the API's response shapes so
// every page works unchanged; filtering, sorting, facets and search run in the browser.
import { unpackImg } from './imgkey.js';

const BASE = `${import.meta.env.BASE_URL}data/`;
const cache = new Map();
const load = (rel) => {
  if (!cache.has(rel)) {
    cache.set(rel, fetch(BASE + rel).then((r) => {
      if (!r.ok) { cache.delete(rel); const e = new Error(r.status === 404 ? 'Not found' : `Couldn't load (${r.status})`); e.status = r.status; throw e; }
      return r.json();
    }));
  }
  return cache.get(rel);
};
const SHARD = 128;
const fromMin = (m) => (m ? new Date(m * 60000).toISOString() : null);

export function normalize(s) {
  return (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9ঀ-৿]+/g, ' ').trim().replace(/\s+/g, ' ');
}

const meta = () => load('meta.json');
const sectionInfo = async (slug) => (await meta()).sections.find((s) => s.slug === slug);

// ---------- section cards ----------
const sectionRows = new Map();
async function sectionCards(slug) {
  if (!sectionRows.has(slug)) {
    sectionRows.set(slug, Promise.all([load(`s/${slug}.json`), sectionInfo(slug)]).then(([d, s]) => {
      if (!s) { const e = new Error('Section not found'); e.status = 404; throw e; }
      const ix = Object.fromEntries(d.cols.map((c, i) => [c, i]));
      const cards = d.rows.map((r) => ({
        id: r[ix.id], title: r[ix.title], year: r[ix.year] || null, year_end: r[ix.year_end] || null,
        section: slug, section_name: s.name, kind: s.kind, poster: unpackImg(r[ix.img]), rating: r[ix.rating] || null,
        qualities: r[ix.qualities] ? r[ix.qualities].split('|') : [], tags: r[ix.tags] ? r[ix.tags].split('|') : [],
        genres: r[ix.genres].map((g) => d.genres[g]), bucket: r[ix.bucket] >= 0 ? d.buckets[r[ix.bucket]] : null,
        added_at: fromMin(r[ix.added]), latest_file_at: fromMin(r[ix.latest]), season_count: r[ix.seasons],
        file_count: r[ix.files], total_size: r[ix.size], _rank: r[ix.rank] || 0,
        _norm: normalize(r[ix.title]),
      }));
      return { section: s, cards, backdrops: d.backdrops };
    }));
  }
  return sectionRows.get(slug);
}

const count = (arr) => { const m = new Map(); for (const k of arr) m.set(k, (m.get(k) || 0) + 1); return m; };
const isYearBucket = (b) => /^\(?\s*(19|20)\d{2}/.test(b) || /before/i.test(b);
const t = (d) => (d ? new Date(d).getTime() : 0);

const SORTERS = {
  new: (a, b) => t(b.added_at) - t(a.added_at) || b.id - a.id,
  updated: (a, b) => Math.max(t(b.added_at), t(b.latest_file_at)) - Math.max(t(a.added_at), t(a.latest_file_at)) || b.id - a.id,
  az: (a, b) => (a._rank && b._rank ? a._rank - b._rank : a._norm.replace(/^(the|a|an) /, '').localeCompare(b._norm.replace(/^(the|a|an) /, ''))),
  year: (a, b) => (b.year || 0) - (a.year || 0) || b.id - a.id,
  rating: (a, b) => (b.rating || 0) - (a.rating || 0) || b.id - a.id,
  size: (a, b) => b.total_size - a.total_size || b.id - a.id,
};

// ---------- search index ----------
let searchIdx = null;
export function searchIndex() {
  searchIdx ??= Promise.all([load('search.json'), meta()]).then(([d, m]) => {
    const secs = d.sections.map((slug) => m.sections.find((s) => s.slug === slug));
    return d.rows.map(([id, title, year, si, img, folder]) => {
      const s = secs[si];
      return {
        id, title, year: year || null, section: s.slug, section_name: s.name, kind: s.kind,
        poster: unpackImg(img), thumb: unpackImg(img, 'thumb'), qualities: [], genres: [],
        _norm: normalize(folder ? `${title} ${folder}` : title), _key: `${normalize(folder || title)}|${year}|${s.kind}`, _sort: si,
      };
    });
  });
  return searchIdx;
}
const bigrams = (s) => { const t2 = ` ${s} `; const out = new Set(); for (let i = 0; i < t2.length - 1; i++) out.add(t2.slice(i, i + 2)); return out; };
function dice(a, bSet) {
  const A = bigrams(a);
  let inter = 0;
  for (const g of A) if (bSet.has(g)) inter++;
  return (2 * inter) / (A.size + bSet.size);
}

// ---------- the data source (same names as the API helpers) ----------
export const staticSource = {
  async meta() { return meta(); },

  async home() {
    const h = await load('home.json');
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    const today0 = midnight.getTime();
    const weekAgo = Date.now() - 7 * 86400_000;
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
    const recent = h.recent;
    const today = recent.filter((x) => t(x.added_at) >= today0);
    const latest = today.length >= 6 ? [] : recent.filter((x) => t(x.added_at) < today0);
    const week = recent.filter((x) => t(x.added_at) >= weekAgo && t(x.added_at) < today0);
    const episodes = recent.filter((x) => x.kind === 'series' && t(x.latest_file_at) >= weekAgo && t(x.added_at) < Date.now() - 2 * 86400_000)
      .sort((a, b) => t(b.latest_file_at) - t(a.latest_file_at));
    const rails = [];
    const push = (r) => r.items.length && rails.push(r);
    push({ id: 'today', title: "Today's Upload", href: '/new', items: uniq(today, 40), accent: true });
    push({ id: 'latest', title: today.length ? 'More fresh uploads' : 'Latest uploads', href: '/new?range=week', items: uniq(latest), accent: !today.length });
    push({ id: 'week', title: 'Earlier this week', href: '/new?range=week', items: uniq(week) });
    push({ id: 'episodes', title: 'Fresh episodes', href: '/new?range=week', items: uniq(episodes) });
    const m = await meta();
    for (const slug of ['english-movies', 'tv-series', 'anime', 'hindi-movies', 'south-indian-movies', 'bangla-web-series', 'hindi-tv', 'animation-movies', 'documentary', 'pc-games']) {
      const items = h.spotlight[slug] || [];
      if (items.length) rails.push({ id: slug, title: m.sections.find((s) => s.slug === slug)?.name, href: `/s/${slug}`, items });
    }
    return { hero: h.hero, rails, todayCount: today.length, spotlight: h.spotlight };
  },

  async newItems(range = 'today', section) {
    const h = await load('home.json');
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    const since = { today: midnight.getTime(), week: Date.now() - 7 * 86400_000, month: Date.now() - 30 * 86400_000 }[range] ?? midnight.getTime();
    const items = h.recent
      .filter((x) => (!section || x.section === section)
        && (t(x.added_at) >= since || (['series', 'sport', 'show'].includes(x.kind) && t(x.latest_file_at) >= since)))
      .map((x) => ({ ...x, change: t(x.added_at) >= since ? 'new' : 'episodes', changed_at: new Date(Math.max(t(x.added_at), t(x.latest_file_at))).toISOString() }))
      .sort((a, b) => t(b.changed_at) - t(a.changed_at));
    return { range, items };
  },

  async section(slug) {
    const { section, cards, backdrops } = await sectionCards(slug);
    const years = [...count(cards.map((c) => c.year).filter(Boolean))].map(([year, n]) => ({ year, n })).sort((a, b) => b.year - a.year);
    const genres = [...count(cards.flatMap((c) => c.genres))].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 24);
    const qualities = [...count(cards.flatMap((c) => c.qualities))].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
    const bucketsAll = [...count(cards.map((c) => c.bucket).filter(Boolean))].map(([name, n]) => ({ name, n })).sort((a, b) => b.name.localeCompare(a.name));
    return {
      section,
      facets: { years, genres, qualities, buckets: bucketsAll.every((b) => isYearBucket(b.name)) ? [] : bucketsAll },
      backdrops,
    };
  },

  async sectionTitles(slug, f = {}, offset = 0) {
    const { section, cards } = await sectionCards(slug);
    const q = normalize(f.q || '');
    let list = cards.filter((c) => (!f.year || c.year === Number(f.year)) && (!f.genre || c.genres.includes(f.genre))
      && (!f.quality || c.qualities.includes(f.quality)) && (!f.bucket || c.bucket === f.bucket) && (!q || c._norm.includes(q)));
    list = [...list].sort(SORTERS[f.sort] || SORTERS[section.default_sort] || SORTERS.new);
    const limit = Number(f.limit) || 60;
    const items = list.slice(offset, offset + limit);
    return { items, nextCursor: offset + limit < list.length ? offset + limit : null };
  },

  async title(id) {
    const shard = await load(`t/${Math.floor(Number(id) / SHARD)}.json`);
    const d = shard[id];
    if (!d) { const e = new Error('Not found'); e.status = 404; throw e; }
    const origin = new URL(d.url).origin;
    return {
      ...d,
      files: d.files.map(([fid, name, rel_dir, size, mtime, season, episode, quality, rel]) => ({
        id: fid, name, rel_dir, size, mtime: fromMin(mtime), season: season < 0 ? null : season, episode: episode < 0 ? null : episode,
        quality: quality || null, ext: (/\.([a-z0-9]{2,4})$/i.exec(name)?.[1] || '').toLowerCase(),
        url: rel.startsWith('/') ? origin + rel : d.url + rel,
      })),
    };
  },

  async related(ids) {
    const idx = await searchIndex();
    const byId = new Map(idx.map((x) => [x.id, x]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  },

  async search(query, limit = 24) {
    const q = normalize(query);
    if (!q) return { q, items: [] };
    const idx = await searchIndex();
    const qb = bigrams(q);
    const scored = [];
    for (const x of idx) {
      let s = 0;
      if (x._norm.startsWith(q)) s = 3;
      else if (x._norm.includes(` ${q}`)) s = 2.6;
      else if (x._norm.includes(q)) s = 2.2;
      else if (Math.abs(x._norm.length - q.length) < q.length + 12) {
        // typo tolerance: compare against the whole title and against same-length word windows
        let best = dice(x._norm, qb);
        if (best < 0.55) {
          const words = x._norm.split(' ');
          const n = q.split(' ').length;
          for (let i = 0; i + n <= words.length; i++) best = Math.max(best, dice(words.slice(i, i + n).join(' '), qb));
        }
        if (best >= 0.55) s = best;
      }
      if (s) scored.push([s, x]);
    }
    scored.sort((a, b) => b[0] - a[0] || (b[1].poster ? 1 : 0) - (a[1].poster ? 1 : 0) || a[1]._sort - b[1]._sort);
    const groups = new Map();
    for (const [, x] of scored) {
      const g = groups.get(x._key);
      if (g) g.versions++;
      else groups.set(x._key, { ...x, versions: 1 });
      if (groups.size >= limit + 5) break;
    }
    return { q, items: [...groups.values()].slice(0, limit) };
  },

  async live() { return load('live.json'); },

  async status() {
    const m = await meta();
    return {
      static: true, generatedAt: m.generatedAt,
      totals: m.totals, sections: m.sections,
      runs: [], crawl: { running: false, current: [] },
      enrich: { byStatus: m.enrich, tmdb: false },
    };
  },
};

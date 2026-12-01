// Metadata providers. TMDB is best (needs a free key); the rest work without any key.
import { config } from '../config.js';
import { getJson, limiter, score, stripHtml } from './util.js';

const MIN_CONFIDENCE = 0.72;
const pick = (cands) => {
  const best = cands.sort((a, b) => b.confidence - a.confidence)[0];
  return best && best.confidence >= MIN_CONFIDENCE ? best : null;
};

// ---------------- TMDB ----------------
const tmdbLimit = limiter(6, 30);
const TMDB_IMG = 'https://image.tmdb.org/t/p/';
let tmdbGenres = null;
const tmdbGet = (path, params = {}) => {
  const key = config.tmdbKey;
  const isToken = key.length > 40;
  const qs = new URLSearchParams({ ...params, ...(isToken ? {} : { api_key: key }), language: 'en-US', include_adult: 'false' });
  return tmdbLimit(() => getJson(`https://api.themoviedb.org/3${path}?${qs}`, { headers: isToken ? { authorization: `Bearer ${key}` } : {} }));
};
async function tmdbGenreMap() {
  if (tmdbGenres) return tmdbGenres;
  const [m, t] = await Promise.all([tmdbGet('/genre/movie/list'), tmdbGet('/genre/tv/list')]);
  tmdbGenres = new Map([...(m?.genres || []), ...(t?.genres || [])].map((g) => [g.id, g.name]));
  return tmdbGenres;
}
export async function tmdb(want) {
  const genres = await tmdbGenreMap();
  const tv = want.kind === 'series';
  const path = tv ? '/search/tv' : '/search/movie';
  let res = await tmdbGet(path, { query: want.title, ...(want.year ? (tv ? { first_air_date_year: want.year } : { year: want.year }) : {}) });
  if (!res?.results?.length && want.year) res = await tmdbGet(path, { query: want.title });
  const cands = (res?.results || []).slice(0, 8).map((r) => {
    const t = tv ? r.name : r.title;
    const y = +(tv ? r.first_air_date : r.release_date)?.slice(0, 4) || null;
    const orig = tv ? r.original_name : r.original_title;
    return {
      provider: 'tmdb', external_id: `${tv ? 'tv' : 'movie'}/${r.id}`, match_title: t, match_year: y,
      poster: r.poster_path ? `${TMDB_IMG}w500${r.poster_path}` : null,
      backdrop: r.backdrop_path ? `${TMDB_IMG}w1280${r.backdrop_path}` : null,
      overview: r.overview || null,
      genres: (r.genre_ids || []).map((id) => genres.get(id)).filter(Boolean),
      rating: r.vote_count > 5 ? Math.round(r.vote_average * 10) / 10 : null, votes: r.vote_count,
      confidence: Math.max(score(want, t, y), score(want, orig, y)) + Math.min(0.05, (r.popularity || 0) / 2000),
    };
  });
  return pick(cands);
}

// ---------------- IMDb suggestion (no key) ----------------
const imdbLimit = limiter(4, 120);
const imdbSized = (url, w) => url?.replace(/\._V1_.*?\.(jpg|png)$/i, `._V1_QL75_UX${w}_.$1`) || null;
export async function imdb(want) {
  const q = want.title.toLowerCase().slice(0, 60).trim();
  if (!q) return null;
  const res = await imdbLimit(() => getJson(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(q)}.json`));
  const okType = want.kind === 'series' ? /^tv(Series|MiniSeries)$/ : /^(movie|tvMovie|video|tvSpecial)$/;
  const cands = (res?.d || []).filter((d) => d.id?.startsWith('tt') && okType.test(d.qid || '')).map((d) => ({
    provider: 'imdb', external_id: d.id, imdb_id: d.id, match_title: d.l, match_year: d.y || null,
    poster: imdbSized(d.i?.imageUrl, 500), backdrop: null, overview: null, genres: [], rating: null,
    cast_names: d.s || null,
    confidence: score(want, d.l, d.y) + (d.rank && d.rank < 5000 ? 0.03 : 0),
  }));
  return pick(cands);
}

// ---------------- TVmaze (series, no key) ----------------
const mazeLimit = limiter(2, 520); // 20 req / 10 s
export async function tvmaze(want) {
  const res = await mazeLimit(() => getJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(want.title)}`));
  const cands = (res || []).slice(0, 6).map(({ show: s }) => {
    const y = +s.premiered?.slice(0, 4) || null;
    return {
      provider: 'tvmaze', external_id: String(s.id), imdb_id: s.externals?.imdb || null, match_title: s.name, match_year: y,
      poster: s.image?.original || s.image?.medium || null, backdrop: null,
      overview: stripHtml(s.summary) || null, genres: s.genres || [],
      rating: s.rating?.average ?? null, runtime: s.averageRuntime || s.runtime || null,
      confidence: score(want, s.name, y),
    };
  });
  const best = pick(cands);
  if (best) {
    const imgs = await mazeLimit(() => getJson(`https://api.tvmaze.com/shows/${best.external_id}/images`)).catch(() => null);
    const bg = (imgs || []).filter((i) => i.type === 'background').sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0))[0];
    best.backdrop = bg?.resolutions?.original?.url || null;
  }
  return best;
}

// ---------------- Wikipedia (movie plot, no key) ----------------
const wikiLimit = limiter(3, 150);
export async function wikipedia(want) {
  const term = `${want.title} ${want.year || ''} ${want.kind === 'series' ? 'series' : 'film'}`.trim();
  const s = await wikiLimit(() => getJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=4&srprop=&srsearch=${encodeURIComponent(term)}`));
  for (const hit of s?.query?.search || []) {
    const base = hit.title.replace(/\s*\([^)]*\)\s*$/, '');
    if (score({ title: want.title }, base) < 0.8) continue;
    const sum = await wikiLimit(() => getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`));
    if (!sum || sum.type !== 'standard') continue;
    const desc = `${sum.description || ''}`;
    const kindOk = want.kind === 'series' ? /series|show|anime|drama/i.test(desc) : /film|movie|documentary/i.test(desc);
    const yearOk = !want.year || desc.includes(String(want.year)) || desc.includes(String(want.year - 1)) || desc.includes(String(want.year + 1));
    if (!kindOk || !yearOk) continue;
    return { overview: sum.extract || null, poster: sum.originalimage?.source || null };
  }
  return null;
}

// ---------------- Steam (PC games, no key) ----------------
const steamLimit = limiter(2, 400);
const STEAM_IMG = 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/';
export async function steam(want) {
  const name = want.title
    .replace(/\b(v\d[\w.]*|build\s*\d+|repack|fitgirl|dodi|tinyiso|codex|plaza|skidrow|gog|elamigos|duplex|tenoke|rune|flt|razor1911|empress|kaos|p2p|goldberg|chronos|darksiders|hoodlum|reloaded|prophet|cpy|steampunks|ali213|3dm|portable|ps[1-5]|psp|pc|multi\d*|all dlcs?|deluxe edition)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!name) return null;
  const res = await steamLimit(() => getJson(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&l=english&cc=US`));
  const cands = (res?.items || []).filter((i) => i.type === 'app').map((i) => ({
    provider: 'steam', external_id: String(i.id), match_title: i.name, match_year: null,
    poster: `${STEAM_IMG}${i.id}/library_600x900.jpg`, backdrop: `${STEAM_IMG}${i.id}/library_hero.jpg`,
    overview: null, genres: [], rating: i.metascore ? Math.round(+i.metascore) / 10 : null,
    confidence: score({ title: name }, i.name),
  }));
  return pick(cands);
}

// Turns raw folder / file names into clean titles, years, qualities and episode numbers.

const VIDEO_EXT = /\.(mp4|mkv|avi|m4v|mov|wmv|flv|webm|ts|mpg|mpeg|3gp)$/i;
const ANY_EXT = /\.([a-z0-9]{2,4})$/i;
// Tokens that mark the start of release junk; everything after is dropped from the title.
// Only unambiguous release tokens — words that can appear in real titles ("Complete", "Web", "Hindi")
// are not here; anything after the year is dropped anyway.
const JUNK = /^(2160p|1080p|720p|480p|360p|uhd|hdr10|bluray|brrip|bdrip|webrip|webdl|hdtv|hdrip|dvdrip|dvdscr|x264|x265|h264|h265|hevc|10bit|8bit|reencoded|esubs?|yts|yify|rarbg|pahe|galaxyrg|ddp5|amzn|dsnp)$/i;
const JUNK_PAIR = /^(web dl|web rip|blu ray|dual audio)$/i;
const YEAR_MIN = 1920;
const YEAR_MAX = new Date().getUTCFullYear() + 2;

export const isVideo = (name) => VIDEO_EXT.test(name);
export const extOf = (name) => (ANY_EXT.exec(name)?.[1] || '').toLowerCase();

const isYear = (t) => /^\d{4}$/.test(t) && +t >= YEAR_MIN && +t <= YEAR_MAX;

export function qualityOf(s) {
  const m = /(2160p|4k|uhd|1080p|720p|480p|360p)/i.exec(s);
  if (!m) return null;
  const q = m[1].toLowerCase();
  return q === '2160p' || q === 'uhd' || q === '4k' ? '4K' : q;
}

export function tagsOf(s) {
  const tags = new Set();
  const q = qualityOf(s);
  if (q) tags.add(q);
  if (/dual[\s._-]*audio/i.test(s)) tags.add('Dual Audio');
  if (/\bhdr(10)?\b/i.test(s)) tags.add('HDR');
  if (/\b3d\b/i.test(s)) tags.add('3D');
  if (/blu-?ray/i.test(s)) tags.add('BluRay');
  if (/web-?dl|webrip/i.test(s)) tags.add('WEB');
  return [...tags];
}

export function normalize(s) {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9ঀ-৿]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export const sortTitle = (t) => normalize(t).replace(/^(the|a|an) /, '') || normalize(t);

/** "A-Complete-Unknown-2024" -> { title: "A Complete Unknown", year: 2024 } */
export function parseTitle(raw, { isDir = true } = {}) {
  let s = raw;
  if (!isDir) s = s.replace(ANY_EXT, '');
  s = s
    .replace(/\[[^\]]*\]/g, ' ')                       // [FreeCourseWeb.com], [Pick and Choose]
    .replace(/\((?:tv|mini)[^)]*?((?:19|20)\d{2})[^)]*\)/gi, ' $1 ') // (TV Documentary 2016) -> 2016
    .replace(/[–—]/g, '-')
    .replace(/--+/g, ' - ')
    .replace(/[._]+/g, ' ')
    .replace(/(\w)-(?=\w)/g, '$1 ')                   // word-word -> word word
    .replace(/[()]/g, ' ')
    .replace(/�/g, ' ')
    .replace(/(^|\s)-+|-+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let tokens = s.split(' ').filter(Boolean);
  const junkAt = tokens.findIndex((t, i) => i > 0 &&
    (JUNK.test(t.replace(/[^\w-]/g, '')) || (i + 1 < tokens.length && JUNK_PAIR.test(`${t} ${tokens[i + 1]}`))));
  if (junkAt > 0) tokens = tokens.slice(0, junkAt);

  let year = null, yearEnd = null, cut = tokens.length;
  for (let i = tokens.length - 1; i > 0; i--) {
    const t = tokens[i].replace(/[^\d]/g, '');
    if (tokens[i].replace(/[-–]$/, '').length === 4 && isYear(t)) {
      // year range "2018 2019"
      if (i > 1 && isYear(tokens[i - 1].replace(/[^\d]/g, '')) && tokens[i - 1].length === 4 && +tokens[i - 1] < +t) {
        year = +tokens[i - 1]; yearEnd = +t; cut = i - 1;
      } else { year = +t; cut = i; }
      break;
    }
  }
  let title = tokens.slice(0, cut).join(' ').replace(/[\s\-:,&]+$/, '').replace(/^[\s\-:,]+/, '').trim();
  if (!title) title = tokens.join(' ') || raw;
  return { title, year, yearEnd };
}

/** Season/episode from a file name and the folder it sits in. */
export function episodeOf(name, relDir = '') {
  let season = null, episode = null;
  const se = /S(\d{1,2})\s*[-_. ]?\s*E(\d{1,4})/i.exec(name);
  if (se) { season = +se[1]; episode = +se[2]; }
  else {
    const ep = /(?:^|[\s._\-[(])(?:E|EP|Episode)[\s._-]?(\d{1,4})(?=[\s._\-)\]]|$)/i.exec(name);
    if (ep) episode = +ep[1];
  }
  if (season == null) {
    const sd = /season[\s._-]*(\d{1,2})|(?:^|[\s/_-])S(\d{1,2})(?:$|[\s/_-])/i.exec(relDir);
    if (sd) season = +(sd[1] || sd[2]);
  }
  return { season, episode };
}

/** Is this bucket-ish name a year / year-range grouping folder? */
export const looksLikeYearBucket = (name) => /^\(?\s*(19|20)\d{2}\b/.test(name) || /before/i.test(name);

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

// A year inside parentheses ends the title: "F1 23 (2023) ALL DLC", "13th (TV Documentary 2016) 720p", "ChalkZone ( 2002-2008)"
const PAREN_YEAR = /\(([^()]*?)\b((?:19|20)\d{2})\b(?:\s*[-–]\s*((?:19|20)\d{2}))?[^()]*\)/;
// Paren groups that are just release notes: (PS4), (Pre-Installed Game), (ALL DLC)
const PAREN_NOISE = /\((?:[^()]*\b(?:pre-?installed|repack|dlc|ps[1-5]|psp|pc|multi\d*|portable)\b[^()]*)\)/gi;

/** "A-Complete-Unknown-2024" -> { title: "A Complete Unknown", year: 2024 } */
export function parseTitle(raw, { isDir = true } = {}) {
  let s = raw;
  if (!isDir) s = s.replace(ANY_EXT, '');
  s = s.replace(/\[[^\]]*\]/g, ' ').replace(PAREN_NOISE, ' '); // [FreeCourseWeb.com], (PS4)

  const pm = PAREN_YEAR.exec(s);
  if (pm && +pm[2] >= YEAR_MIN && +pm[2] <= YEAR_MAX) {
    const before = cleanTitle(s.slice(0, pm.index));
    if (before) return { title: before, year: +pm[2], yearEnd: pm[3] && +pm[3] > +pm[2] ? +pm[3] : null };
  }
  return parseLoose(s);
}

function cleanTitle(s) {
  return s
    .replace(/[–—]/g, '-')
    .replace(/--+/g, ' - ')
    .replace(/[._]+/g, ' ')
    .replace(/(\w)-(?=\w)/g, '$1 ')
    .replace(/[()]/g, ' ')
    .replace(/�/g, ' ')
    .replace(/(^|\s)-+|-+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\s\-:,&]+$/, '')
    .trim();
}

function parseLoose(raw) {
  let s = raw;
  s = s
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

  // Only a trailing year (or year range) counts — "Car Mechanic Simulator 2018 Plymouth" keeps its 2018.
  let year = null, yearEnd = null, cut = tokens.length;
  const last = tokens.length - 1;
  if (last > 0 && isYear(tokens[last])) {
    if (last > 1 && isYear(tokens[last - 1]) && +tokens[last - 1] < +tokens[last]) {
      year = +tokens[last - 1]; yearEnd = +tokens[last]; cut = last - 1;
    } else { year = +tokens[last]; cut = last; }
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

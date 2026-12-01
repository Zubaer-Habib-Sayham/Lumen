// Subtitles: find the ones that belong to a video, label them by language, load them and turn
// SRT / ASS / VTT into WebVTT the browser can show. All conversion happens in the browser.
import { STATIC } from './api.js';
import { staticSource } from './static.js';

export const SUB_EXT = /^(srt|vtt|ass|ssa)$/i;
export const isSub = (f) => SUB_EXT.test(f.ext || '');

const LANGS = {
  en: 'English', eng: 'English', english: 'English', esub: 'English', esubs: 'English',
  bn: 'Bangla', ben: 'Bangla', bengali: 'Bangla', bangla: 'Bangla',
  hi: 'Hindi', hin: 'Hindi', hindi: 'Hindi',
  ar: 'Arabic', ara: 'Arabic', arabic: 'Arabic',
  es: 'Spanish', spa: 'Spanish', spanish: 'Spanish', esp: 'Spanish',
  fr: 'French', fre: 'French', fra: 'French', french: 'French',
  de: 'German', ger: 'German', deu: 'German', german: 'German',
  it: 'Italian', ita: 'Italian', italian: 'Italian',
  pt: 'Portuguese', por: 'Portuguese', portuguese: 'Portuguese', pob: 'Portuguese (BR)', ptbr: 'Portuguese (BR)',
  ru: 'Russian', rus: 'Russian', russian: 'Russian',
  tr: 'Turkish', tur: 'Turkish', turkish: 'Turkish',
  zh: 'Chinese', chi: 'Chinese', zho: 'Chinese', chs: 'Chinese', cht: 'Chinese', chinese: 'Chinese',
  ja: 'Japanese', jpn: 'Japanese', japanese: 'Japanese',
  ko: 'Korean', kor: 'Korean', korean: 'Korean',
  id: 'Indonesian', ind: 'Indonesian', indonesian: 'Indonesian',
  ms: 'Malay', may: 'Malay', msa: 'Malay', malay: 'Malay',
  th: 'Thai', tha: 'Thai', thai: 'Thai',
  vi: 'Vietnamese', vie: 'Vietnamese', vietnamese: 'Vietnamese',
  nl: 'Dutch', dut: 'Dutch', nld: 'Dutch', dutch: 'Dutch',
  sv: 'Swedish', swe: 'Swedish', swedish: 'Swedish',
  no: 'Norwegian', nor: 'Norwegian', nob: 'Norwegian', norwegian: 'Norwegian',
  da: 'Danish', dan: 'Danish', danish: 'Danish',
  fi: 'Finnish', fin: 'Finnish', finnish: 'Finnish',
  pl: 'Polish', pol: 'Polish', polish: 'Polish',
  el: 'Greek', gre: 'Greek', ell: 'Greek', greek: 'Greek',
  he: 'Hebrew', heb: 'Hebrew', hebrew: 'Hebrew',
  hu: 'Hungarian', hun: 'Hungarian', hungarian: 'Hungarian',
  cs: 'Czech', cze: 'Czech', ces: 'Czech', czech: 'Czech',
  ro: 'Romanian', rum: 'Romanian', ron: 'Romanian', romanian: 'Romanian',
  uk: 'Ukrainian', ukr: 'Ukrainian', ukrainian: 'Ukrainian',
  ur: 'Urdu', urd: 'Urdu', urdu: 'Urdu',
  fa: 'Persian', per: 'Persian', fas: 'Persian', persian: 'Persian',
  ta: 'Tamil', tam: 'Tamil', te: 'Telugu', tel: 'Telugu', ml: 'Malayalam', mal: 'Malayalam',
  hr: 'Croatian', hrv: 'Croatian', sr: 'Serbian', srp: 'Serbian', bg: 'Bulgarian', bul: 'Bulgarian',
  sk: 'Slovak', slo: 'Slovak', sl: 'Slovenian', slv: 'Slovenian', et: 'Estonian', est: 'Estonian',
  lv: 'Latvian', lav: 'Latvian', lt: 'Lithuanian', lit: 'Lithuanian', is: 'Icelandic', ice: 'Icelandic',
  fil: 'Filipino', tgl: 'Filipino',
};

/** "European.spa.srt" -> "Spanish (European)", "2_English.srt" -> "English", "SUB.srt" -> "Subtitle" */
export function subLabel(name) {
  const stem = name.replace(/\.[^.]+$/, '');
  const tokens = stem.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  let lang = null;
  for (let i = tokens.length - 1; i >= 0; i--) { if (LANGS[tokens[i]]) { lang = LANGS[tokens[i]]; break; } }
  const extras = [];
  if (/\bsdh\b|hearing|\bcc\b/i.test(stem)) extras.push('SDH');
  if (/forced/i.test(stem)) extras.push('Forced');
  if (/european|\beu\b/i.test(stem) && lang) extras.push('European');
  if (/latin|\blat\b/i.test(stem) && lang) extras.push('Latin America');
  return { lang, label: lang ? `${lang}${extras.length ? ` (${extras.join(', ')})` : ''}` : (extras[0] || (stem.length < 24 ? stem : 'Subtitle')) };
}

const se = (name) => {
  const m = /S(\d{1,2})\s*[-_. ]?\s*E(\d{1,4})/i.exec(name);
  return m ? { s: +m[1], e: +m[2] } : null;
};

/** Subtitles in the title folder that fit this video (same episode for shows), labelled and sorted. */
export function subsFor(files, video) {
  const subs = files.filter(isSub);
  if (!video) return [];
  const vse = video.episode != null ? { s: video.season ?? 1, e: video.episode } : null;
  const stem = video.name.replace(/\.[^.]+$/, '').toLowerCase();
  const out = [];
  for (const f of subs) {
    const sse = se(f.name);
    if (vse) {
      // series: same episode, or same file stem
      const sameStem = f.name.toLowerCase().startsWith(stem.slice(0, Math.max(6, stem.length - 4)));
      if (!(sse && sse.e === vse.e && (sse.s === vse.s || !vse.s)) && !sameStem) continue;
    } else if (sse) continue; // a movie folder with episode subs: skip
    out.push({ ...f, ...subLabel(f.name) });
  }
  const pref = localStorage.getItem('lumen.subLang');
  return out.sort((a, b) =>
    (b.lang === pref) - (a.lang === pref) || (b.lang === 'English') - (a.lang === 'English') ||
    (!!b.lang - !!a.lang) || a.label.localeCompare(b.label));
}

// ---------- decoding + conversion ----------
function decode(buf) {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
const vttTime = (h, m, s, ms) => `${pad(+h)}:${pad(+m)}:${pad(+s)}.${String(ms).padEnd(3, '0').slice(0, 3)}`;

export function toVtt(text, ext = 'srt') {
  let t = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (/^WEBVTT/.test(t)) return t;
  if (/^(ass|ssa)$/i.test(ext) || /^\[Script Info\]/m.test(t)) return assToVtt(t);
  // SRT -> VTT: comma decimals, tolerate 1-digit hours / short millis
  t = t.replace(/(\d{1,2}):(\d{1,2}):(\d{1,2})[,.](\d{1,3})/g, (_, h, m, s, ms) => vttTime(h, m, s, ms));
  // strip SRT positional tags {\an8} and keep <i>/<b>/<u>
  t = t.replace(/\{\\[^}]*\}/g, '');
  return `WEBVTT\n\n${t.trim()}\n`;
}

function assToVtt(t) {
  const lines = t.split('\n');
  let fmt = null;
  const cues = [];
  const time = (x) => { const [h, m, s] = x.trim().split(':'); const [sec, cs = '0'] = s.split('.'); return vttTime(h, m, sec, pad(+cs * 10, 3)); };
  for (const line of lines) {
    if (/^Format:/i.test(line) && !fmt) {
      const f = line.slice(7).split(',').map((x) => x.trim().toLowerCase());
      if (f.includes('text')) fmt = f;
    } else if (/^Dialogue:/i.test(line) && fmt) {
      const parts = line.slice(9).split(',');
      const row = {};
      fmt.forEach((k, i) => { row[k] = i === fmt.length - 1 ? parts.slice(i).join(',') : parts[i]; });
      const text = (row.text || '').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ').trim();
      if (text) cues.push(`${time(row.start)} --> ${time(row.end)}\n${text}`);
    }
  }
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

// ---------- loading ----------
/** Returns a blob: URL with WebVTT, or throws { code: 'cors' } when the browser isn't allowed to read it. */
export async function loadSub(sub) {
  const q = `/api/v1/subs?u=${encodeURIComponent(sub.url)}`;
  let res = null;
  if (!STATIC) res = await fetch(q);
  else {
    // Public site: the subtitle relay running on the Lumen PC (via Cloudflare), when it's online.
    const relay = (await staticSource.meta()).subsProxy;
    if (relay) {
      try { res = await fetch(relay + q, { signal: AbortSignal.timeout(12_000) }); if (!res.ok) res = null; }
      catch { res = null; }
    }
    if (!res) {
      try { res = await fetch(sub.url, { mode: 'cors' }); } // works only if B.net ever enables CORS
      catch { const e = new Error('cors'); e.code = 'cors'; throw e; }
    }
  }
  if (!res.ok) throw new Error(`Couldn't load subtitles (${res.status})`);
  return vttBlob(await res.arrayBuffer(), sub.ext);
}

export async function fileToSub(file) {
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name)?.[1] || 'srt').toLowerCase();
  const text = decode(await file.arrayBuffer());
  // Format comes from the content, so a subtitle saved as .txt still works.
  if (!/-->|^\[Script Info\]|^Dialogue:/m.test(text)) throw new Error('not a subtitle');
  const vtt = toVtt(text, /^\[Script Info\]/m.test(text) ? 'ass' : ext === 'txt' ? 'srt' : ext);
  return { src: URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })), ...subLabel(file.name), name: file.name, local: true };
}

function vttBlob(buf, ext) {
  return URL.createObjectURL(new Blob([toVtt(decode(buf), ext)], { type: 'text/vtt' }));
}

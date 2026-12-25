// Live TV: the channel list of FTPBD LIVE (the ISP's own live TV site). Lumen only keeps the list;
// the video always goes straight from their server to the viewer and is never relayed.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIVE_SITE = 'http://ftpbdlive.com';
// A stream link redirects twice (site -> 180.94.28.27:8080 -> live.ftpbdlive.com:8080), and the
// page's security policy has to allow every hop.
export const LIVE_ORIGINS = [LIVE_SITE, 'http://180.94.28.27:8080', 'http://*.ftpbdlive.com:8080'];

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.publish', 'live.json');
const TTL = 30 * 60_000;
let cache = null; // { at, data }
let pending = null;

async function ask(q) {
  const r = await fetch(`${LIVE_SITE}/dvlwebtv.php?action=${q}`, { signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'Lumen/1.0' } });
  if (!r.ok) throw new Error(`live TV list: HTTP ${r.status}`);
  const d = await r.json();
  if (!Array.isArray(d)) throw new Error('live TV list: unexpected answer');
  return d;
}

const numeric = (v) => /^\d+$/.test(String(v ?? ''));
const text = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);

async function refresh() {
  const cats = (await ask('get_live_categories')).filter((c) => numeric(c.category_id));
  const lists = await Promise.all(cats.map((c) => ask(`get_live_streams&category_id=${c.category_id}`)));
  const data = {
    site: LIVE_SITE,
    categories: cats.map((c) => ({ id: Number(c.category_id), name: text(c.category_name) })),
    channels: cats.flatMap((c, i) => lists[i].filter((x) => numeric(x.stream_id)).map((x) => ({
      id: Number(x.stream_id), name: text(x.name), cat: Number(c.category_id),
      logo: /^https:\/\//.test(x.stream_icon || '') ? x.stream_icon : null,
    }))),
  };
  if (!data.channels.length) throw new Error('live TV list: empty');
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(data));
  return data;
}

/** Channel list, refreshed every 30 min. If their site is down, the last known list is used. */
export async function liveChannels() {
  if (cache && Date.now() - cache.at < TTL) return cache.data;
  pending ??= refresh()
    .then((data) => { cache = { at: Date.now(), data }; return data; })
    .catch(async (e) => {
      const data = cache?.data || (existsSync(FILE) ? JSON.parse(await readFile(FILE, 'utf8')) : null);
      if (!data) throw e;
      cache = { at: Date.now() - TTL + 60_000, data }; // try again in a minute
      return data;
    })
    .finally(() => { pending = null; });
  return pending;
}

// Publishes the public site to GitHub Pages (branch gh-pages), from this PC.
//
//   1. build the static client (client/dist-static)
//   2. export the library to JSON
//   3. if anything changed: copy into .publish/site (a clone on gh-pages), commit, push
//   4. keep the branch small: once it has many commits, squash to a single commit (force push)
//
// GitHub Pages then serves it free, 24/7, from a global CDN — even when this PC is off.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportStatic } from './export.js';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = path.join(ROOT, '.publish');
const SITE = path.join(PUB, 'site');
const NEXT = path.join(PUB, 'next');
const STATE = path.join(PUB, 'state.json');
const BRANCH = 'gh-pages';
const SQUASH_AFTER = 40; // commits on gh-pages before we squash history

const git = (args, cwd = SITE) => run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
const isWin = process.platform === 'win32';

async function remoteUrl() {
  if (process.env.PUBLISH_REMOTE) return process.env.PUBLISH_REMOTE;
  return (await git(['remote', 'get-url', 'origin'], ROOT)).stdout.trim();
}

async function ensureSiteRepo() {
  if (existsSync(path.join(SITE, '.git'))) return;
  await mkdir(SITE, { recursive: true });
  const url = await remoteUrl();
  await git(['init', '-q', '-b', BRANCH]);
  await git(['remote', 'add', 'origin', url]);
  // pick up an existing gh-pages branch if there is one
  try {
    await git(['fetch', '-q', '--depth', '1', 'origin', BRANCH]);
    await git(['reset', '-q', '--hard', `origin/${BRANCH}`]);
  } catch { /* first publish */ }
}

async function buildClient(log) {
  const t0 = Date.now();
  await run(isWin ? 'npm.cmd' : 'npm', ['run', 'build:static', '-w', 'client'], { cwd: ROOT, shell: isWin, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  log(`[publish] client built in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

async function hashDir(dir) {
  const { createHash } = await import('node:crypto');
  const h = createHash('sha256');
  const walk = async (d) => {
    for (const e of (await readdir(d, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else h.update(e.name).update(await readFile(p));
    }
  };
  await walk(dir);
  return h.digest('hex').slice(0, 16);
}

export async function publish(opts = {}) {
  // One publisher at a time across processes (dev server, background task, CLI).
  const { pool } = await import('./db.js');
  const lock = await pool.connect();
  try {
    const ok = (await lock.query('SELECT pg_try_advisory_lock(7340002) AS ok')).rows[0].ok;
    if (!ok) { (opts.log || console.log)('[publish] another publisher is running, skipped'); return { pushed: false }; }
    try { return await publishLocked(opts); } finally { await lock.query('SELECT pg_advisory_unlock(7340002)').catch(() => {}); }
  } finally { lock.release(); }
}

async function publishLocked({ log = console.log, force = false, dry = false } = {}) {
  const t0 = Date.now();
  await mkdir(PUB, { recursive: true });
  const state = existsSync(STATE) ? JSON.parse(await readFile(STATE, 'utf8')) : {};

  await buildClient(log);
  const appHash = await hashDir(path.join(ROOT, 'client', 'dist-static'));
  await rm(NEXT, { recursive: true, force: true });
  const { digest } = await exportStatic(NEXT, log);

  if (!force && !dry && state.digest === digest && state.appHash === appHash) {
    log('[publish] nothing changed, skipped');
    return { pushed: false };
  }

  if (dry) await mkdir(SITE, { recursive: true });
  else await ensureSiteRepo();
  // Replace the working tree (keep .git), then lay down app + data.
  for (const e of await readdir(SITE)) if (e !== '.git') await rm(path.join(SITE, e), { recursive: true, force: true });
  await cp(path.join(ROOT, 'client', 'dist-static'), SITE, { recursive: true });
  await cp(path.join(NEXT, 'data'), path.join(SITE, 'data'), { recursive: true });
  await writeFile(path.join(SITE, '.nojekyll'), '');
  if (dry) { log(`[publish] dry run: site assembled in ${SITE}`); return { pushed: false, dry: true }; }

  await git(['add', '-A']);
  const dirty = (await git(['status', '--porcelain'])).stdout.trim();
  if (!dirty && !force) { log('[publish] no file changes'); return { pushed: false }; }

  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const count = Number((await git(['rev-list', '--count', 'HEAD']).catch(() => ({ stdout: '0' }))).stdout.trim()) || 0;
  if (count >= SQUASH_AFTER) {
    // Squash: one fresh commit, force-pushed. Keeps the repo from growing with every update.
    await git(['checkout', '-q', '--orphan', `${BRANCH}-new`]);
    await git(['add', '-A']);
    await git(['commit', '-q', '-m', `Lumen library snapshot ${stamp} UTC`]);
    await git(['branch', '-D', BRANCH]).catch(() => {});
    await git(['branch', '-m', BRANCH]);
    await git(['push', '-q', '--force', 'origin', BRANCH]);
    // Drop the old snapshots from this PC's disk too, so the local copy never grows.
    await git(['reflog', 'expire', '--expire=now', '--all']).catch(() => {});
    await git(['gc', '-q', '--prune=now']).catch(() => {});
    log('[publish] squashed gh-pages history');
  } else {
    await git(['commit', '-q', '--allow-empty', '-m', `Library update ${stamp} UTC`]);
    await git(['push', '-q', 'origin', `HEAD:${BRANCH}`]);
  }
  await writeFile(STATE, JSON.stringify({ digest, appHash, pushedAt: new Date().toISOString() }, null, 2));
  log(`[publish] pushed to ${BRANCH} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return { pushed: true };
}

/** Background loop inside the API process: publish after syncs, at most every `minGapMin` minutes. */
export function startPublisher({ log = console.log, minGapMin = 20 } = {}) {
  let running = false;
  let last = 0;
  const tick = async ({ urgent = false } = {}) => {
    if (running) { if (urgent) setTimeout(() => tick({ urgent: true }), 30_000); return; }
    if (!urgent && Date.now() - last < minGapMin * 60_000) return;
    running = true;
    try { await publish({ log }); last = Date.now(); }
    catch (e) { log(`[publish] failed: ${(e.stderr || e.message || '').toString().trim().split('\n').slice(-3).join(' | ')}`); last = Date.now() - (minGapMin - 5) * 60_000; }
    finally { running = false; }
  };
  setTimeout(tick, 60_000);              // shortly after startup
  setInterval(tick, 5 * 60_000).unref(); // then check every 5 min (gap-limited)
  return { kick: tick };
}

export const sitePath = SITE;
export const statFile = (p) => stat(p);

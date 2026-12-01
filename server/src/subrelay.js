// Subtitle relay for the public site.
//
// GitHub Pages can't fetch subtitle files from B.net (no CORS, BDIX-only), so this PC runs a tiny,
// separate server that serves ONLY GET /api/v1/subs (B.net subtitle files, size-capped) and exposes
// it through a free Cloudflare quick tunnel. The tunnel's address is written to .publish/relay.json;
// the exporter puts it in meta.json so the public site knows where to ask.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { subsHandler } from './api/routes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLOUDFLARED = path.join(ROOT, 'tools', 'cloudflared.exe');
export const RELAY_FILE = path.join(ROOT, '.publish', 'relay.json');
const PORT = Number(process.env.SUBS_RELAY_PORT || 4001);

export const relayState = { url: null, since: null, restarts: 0 };

function startRelayServer(log) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(rateLimit({
    windowMs: 60_000, limit: 90, standardHeaders: 'draft-7', legacyHeaders: false,
    keyGenerator: (req) => req.get('cf-connecting-ip') || req.ip,
  }));
  app.options('/api/v1/subs', (_req, res) => res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET' }).sendStatus(204));
  app.get('/api/v1/subs', subsHandler);
  app.get('/health', (_req, res) => res.set('Access-Control-Allow-Origin', '*').json({ ok: true }));
  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, _req, res, _next) => { log(`[relay] ${err.message}`); res.status(502).json({ error: 'Relay error' }); });
  app.listen(PORT, '127.0.0.1', () => log(`[relay] subtitle relay on http://127.0.0.1:${PORT}`));
}

function startTunnel(log, onUrl) {
  if (!existsSync(CLOUDFLARED)) { log('[relay] tools/cloudflared.exe not found; public subtitles disabled'); return; }
  let backoff = 5_000;
  const run = () => {
    const child = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], { windowsHide: true });
    const scan = (buf) => {
      const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buf.toString());
      if (m && m[0] !== relayState.url) {
        relayState.url = m[0]; relayState.since = new Date().toISOString();
        backoff = 5_000;
        log(`[relay] public subtitle relay: ${m[0]}`);
        onUrl(m[0]);
      }
    };
    child.stdout.on('data', scan);
    child.stderr.on('data', scan);
    child.on('exit', (code) => {
      log(`[relay] tunnel exited (${code}); restarting in ${backoff / 1000}s`);
      relayState.url = null; relayState.restarts++;
      setTimeout(run, backoff);
      backoff = Math.min(backoff * 2, 10 * 60_000);
    });
  };
  run();
}

/** Start relay + tunnel; `onUrlChange` lets the publisher push the new address right away. */
export function startSubRelay({ log = console.log, onUrlChange = () => {} } = {}) {
  startRelayServer(log);
  startTunnel(log, async (url) => {
    await mkdir(path.dirname(RELAY_FILE), { recursive: true });
    await writeFile(RELAY_FILE, JSON.stringify({ url, since: relayState.since }, null, 2));
    onUrlChange(url);
  });
}

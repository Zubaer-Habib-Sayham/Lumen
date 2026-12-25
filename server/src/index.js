import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { migrate } from './migrate.js';
import { api, clearApiCache } from './api/routes.js';
import { query } from './db.js';
import { runCrawl, syncSectionRows } from './crawler/crawl.js';
import { startEnricher } from './meta/enrich.js';
import { LIVE_ORIGINS } from './livetv.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      mediaSrc: ["'self'", 'https:', 'blob:'], // blob: = subtitles converted to WebVTT in the browser
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", ...LIVE_ORIGINS], // live TV streams (HTTP only)
      workerSrc: ["'self'", 'blob:'], // hls.js decodes in a worker
      upgradeInsecureRequests: null, // would turn the HTTP-only live TV links into broken HTTPS ones
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());
if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/v1', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown endpoint' }));

// Production: serve the built SPA from the same origin.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
if (existsSync(dist)) {
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error('[api]', err);
  res.status(500).json({ error: 'Something went wrong' });
});

function startScheduler() {
  const safe = (mode) => runCrawl(mode).then((r) => r && clearApiCache()).catch((e) => console.error('[crawl]', e.message));
  (async () => {
    // A sync started elsewhere (e.g. `npm run crawl`) in the last 30 min and still running? Let it finish.
    const busy = await query(`SELECT 1 FROM crawl_runs WHERE finished_at IS NULL AND started_at > now() - interval '30 minutes' LIMIT 1`);
    if (busy.rowCount) { console.log('[crawl] a sync is already in progress elsewhere; scheduler will pick up from the next quick sweep'); return; }
    const { rows } = await query(`SELECT bool_and(last_full_at IS NOT NULL) AS all_full, max(last_full_at) AS last_full FROM sections WHERE enabled`);
    const neverFull = !rows[0].all_full;
    const stale = !rows[0].last_full || Date.now() - new Date(rows[0].last_full).getTime() > 7 * 86400_000;
    await safe(neverFull || stale ? 'full' : 'deep');
  })();
  setInterval(() => safe('quick'), config.crawl.quickEveryMin * 60_000).unref();
  setInterval(() => safe('deep'), config.crawl.deepEveryMin * 60_000).unref();
  setInterval(() => safe('full'), 7 * 86400_000).unref();
}

await migrate();
await syncSectionRows();
app.listen(config.port, () => {
  console.log(`[api] ${config.appName} API on http://localhost:${config.port}`);
  if (config.crawlEnabled) startScheduler();
  if (config.enrichEnabled) startEnricher();
  if (/^(1|true|yes|on)$/i.test(process.env.PUBLISH_ENABLED || '')) {
    // Keep the public GitHub Pages site in step with this machine's copy of the library.
    import('./publish.js').then(async ({ startPublisher }) => {
      const pub = startPublisher({ minGapMin: Number(process.env.PUBLISH_EVERY_MIN || 20) });
      if (!/^(0|false|no|off)$/i.test(process.env.SUBS_RELAY || '')) {
        // Public subtitles: tiny subtitle-only relay + Cloudflare quick tunnel; republish when its link changes.
        const { startSubRelay } = await import('./subrelay.js');
        startSubRelay({ onUrlChange: () => pub.kick({ urgent: true }) });
      }
    });
  }
});

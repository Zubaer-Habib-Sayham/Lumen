// Central config. Everything that changes between "my PC" and "public server" lives in env vars.
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

export const config = {
  appName: 'Reelhouse',
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL,
  tmdbKey: (process.env.TMDB_API_KEY || '').trim(),
  crawlEnabled: bool(process.env.CRAWL_ENABLED, true),
  enrichEnabled: bool(process.env.ENRICH_ENABLED, true),
  authMode: process.env.AUTH_MODE || 'off',
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  isProd: process.env.NODE_ENV === 'production',
  // Timezone used for "Today's upload" boundaries.
  timezone: process.env.APP_TIMEZONE || 'Asia/Dhaka',
  crawl: {
    perHostConcurrency: Number(process.env.CRAWL_CONCURRENCY || 6),
    quickEveryMin: Number(process.env.CRAWL_QUICK_MIN || 10),
    deepEveryMin: Number(process.env.CRAWL_DEEP_MIN || 360),
    // series touched within this many days get their season folders re-listed on deep sweeps
    recentDays: 60,
  },
};

if (!config.databaseUrl) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

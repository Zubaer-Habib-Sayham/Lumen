// npm run migrate | npm run crawl -- [quick|deep|full] [--only slug,slug] | npm run enrich -- [--limit N]
import { migrate } from './migrate.js';
import { pool } from './db.js';

const [cmd, ...args] = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

try {
  await migrate();
  if (cmd === 'crawl') {
    const { runCrawl } = await import('./crawler/crawl.js');
    const mode = ['quick', 'deep', 'full'].includes(args[0]) ? args[0] : 'quick';
    const only = flag('only')?.split(',').filter(Boolean);
    const t0 = Date.now();
    const r = await runCrawl(mode, { only });
    console.log(`[crawl] done in ${((Date.now() - t0) / 1000).toFixed(1)}s`, r);
  } else if (cmd === 'enrich') {
    const { enrichBatch, pendingCount, enrichState } = await import('./meta/enrich.js');
    const limit = Number(flag('limit') || 200);
    let left = limit;
    while (left > 0) {
      const n = await enrichBatch(Math.min(48, left));
      if (!n) break;
      left -= n;
      console.log(`[enrich] ${enrichState.done} matched, ${enrichState.missed} unmatched, ${await pendingCount()} queued`);
    }
  } else if (cmd !== 'migrate') {
    console.log('usage: cli.js migrate | crawl [quick|deep|full] [--only a,b] | enrich [--limit N]');
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.end();
}

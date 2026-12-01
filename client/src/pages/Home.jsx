import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Loader2, Search } from 'lucide-react';
import { useHome, useMeta, useStatus } from '../lib/api.js';
import { useProgress, continueWatching } from '../lib/store.js';
import Hero from '../components/Hero.jsx';
import Rail from '../components/Rail.jsx';
import { GROUP_ICONS } from '../components/Navbar.jsx';
import { openPalette } from '../components/CommandPalette.jsx';
import { hashHue, bytes } from '../lib/format.js';

const fmt = new Intl.NumberFormat('en');

function WelcomeHero() {
  const { data: s } = useStatus(true);
  const titles = s?.totals?.titles || 0;
  const running = s?.crawl?.running;
  return (
    <section className="relative flex h-[72svh] min-h-[480px] items-end overflow-hidden">
      <div className="absolute inset-0 overflow-hidden">
        <div className="animate-aurora absolute -left-1/4 -top-1/4 size-[80vmax] rounded-full bg-[radial-gradient(closest-side,rgba(255,95,109,.35),transparent)] blur-2xl" />
        <div className="animate-aurora absolute -bottom-1/3 right-[-20%] size-[70vmax] rounded-full bg-[radial-gradient(closest-side,rgba(255,195,113,.22),transparent)] blur-2xl [animation-delay:-6s]" />
        <div className="animate-aurora absolute left-1/3 top-1/4 size-[50vmax] rounded-full bg-[radial-gradient(closest-side,rgba(120,90,255,.18),transparent)] blur-2xl [animation-delay:-12s]" />
      </div>
      <div className="grain absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-transparent" />
      <div className="relative mx-auto w-full max-w-[1800px] px-4 pb-20 sm:px-8">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-300 backdrop-blur">
            {running ? <Loader2 className="size-3.5 animate-spin text-ember-400" /> : <span className="bg-ember size-2 rounded-full" />}
            {running ? `Indexing the B.net servers · ${fmt.format(titles)} titles so far` : `${fmt.format(titles)} titles indexed`}
          </div>
          <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight sm:text-7xl">
            Every movie, show &amp; game.<br /><span className="text-gradient">One beautiful place.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-zinc-400">
            Reelhouse mirrors the B.net FTP servers into a fast library with posters, plots and instant search. Artwork is still arriving; this page fills in by itself.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button onClick={openPalette} className="flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-black transition hover:scale-[1.03]"><Search className="size-5" />Search everything</button>
            <Link to="/status" className="flex h-12 items-center gap-2 rounded-full bg-white/10 px-6 font-semibold backdrop-blur transition hover:bg-white/20">Watch the sync <ArrowRight className="size-4" /></Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function BrowseAll() {
  const { data: meta } = useMeta();
  if (!meta) return null;
  return (
    <section className="mx-auto max-w-[1800px] px-4 sm:px-8">
      <h2 className="font-display text-2xl font-semibold tracking-tight">Browse everything</h2>
      <p className="mt-1 text-sm text-zinc-500">Every section from the original servers, each on its own page.</p>
      <div className="mt-6 space-y-8">
        {meta.groups.map((g) => {
          const Icon = GROUP_ICONS[g.id];
          return (
            <div key={g.id}>
              <Link to={`/g/${g.id}`} className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-zinc-500 hover:text-zinc-300">
                <Icon className="size-3.5" /> {g.name}
              </Link>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                {g.sections.map((s) => {
                  const h = hashHue(s.slug);
                  return (
                    <Link key={s.slug} to={`/s/${s.slug}`}
                      className="group relative overflow-hidden rounded-2xl border border-white/[.07] p-4 transition duration-300 hover:-translate-y-0.5 hover:border-white/20"
                      style={{ background: `radial-gradient(120% 90% at 0% 0%, hsl(${h} 70% 45% / .28), transparent 60%), linear-gradient(180deg, #12121b, #0d0d14)` }}>
                      <Icon className="absolute -bottom-3 -right-3 size-20 text-white/[.05] transition duration-500 group-hover:scale-110 group-hover:text-white/[.09]" strokeWidth={1.2} />
                      <div className="font-display text-[17px] font-semibold leading-tight">{s.name}</div>
                      <div className="mt-1 text-xs tabular-nums text-zinc-400">{s.title_count ? `${fmt.format(s.title_count)} titles · ${bytes(s.total_size)}` : 'Indexing…'}</div>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function Home() {
  const { data, isLoading } = useHome();
  const prog = useProgress();
  const cont = continueWatching(prog).map((v) => v.title);

  return (
    <div>
      {isLoading ? <div className="skeleton h-[78svh] min-h-[520px]" /> : data?.hero?.length ? <Hero items={data.hero} /> : <WelcomeHero />}
      <div className="relative z-10 -mt-10 space-y-10 sm:space-y-12">
        {cont.length > 0 && <Rail title="Continue watching" items={cont} href="/my" showSection />}
        {isLoading
          ? Array.from({ length: 3 }, (_, i) => <Rail key={i} title="Loading…" items={[]} loading />)
          : data?.rails.map((r) => (
            <Rail key={r.id} title={r.title} href={r.href} items={r.items} accent={r.accent}
              showSection={['today', 'latest', 'week', 'episodes'].includes(r.id)}
              subtitle={r.id === 'today' ? `${r.items.length} new title${r.items.length === 1 ? '' : 's'} landed on the servers today` : undefined} />
          ))}
        <BrowseAll />
      </div>
    </div>
  );
}

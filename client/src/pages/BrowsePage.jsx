import { Link } from 'react-router';
import { useMeta } from '../lib/api.js';
import { GROUP_ICONS } from '../components/Navbar.jsx';
import { hashHue } from '../lib/format.js';

const fmt = new Intl.NumberFormat('en');

/** Every section at a glance: the phone-friendly replacement for the desktop mega-menus. */
export default function BrowsePage() {
  const { data: meta } = useMeta();
  return (
    <div className="mx-auto max-w-[1800px] px-4 pt-24 sm:px-8">
      <h1 className="font-display text-4xl font-bold tracking-tight">Browse</h1>
      <p className="mt-1 text-zinc-400">Every section from the B.net servers.</p>
      <div className="mt-8 space-y-9">
        {meta?.groups.map((g) => {
          const Icon = GROUP_ICONS[g.id];
          return (
            <section key={g.id}>
              <Link to={`/g/${g.id}`} className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-zinc-500">
                <Icon className="size-3.5" />{g.name}
              </Link>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {g.sections.map((s) => {
                  const h = hashHue(s.slug);
                  return (
                    <Link key={s.slug} to={`/s/${s.slug}`}
                      className="relative overflow-hidden rounded-2xl border border-white/[.07] p-3.5 active:scale-[.98] transition"
                      style={{ background: `radial-gradient(120% 90% at 0% 0%, hsl(${h} 60% 42% / .25), transparent 60%), #101018` }}>
                      <div className="font-display text-[15px] font-semibold leading-tight">{s.name}</div>
                      <div className="mt-1 text-xs tabular-nums text-zinc-500">{fmt.format(s.title_count)} titles</div>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

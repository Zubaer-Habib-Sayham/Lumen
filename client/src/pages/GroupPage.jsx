import { useEffect } from 'react';
import { useParams, Link } from 'react-router';
import { useMeta, useSectionTitles } from '../lib/api.js';
import Rail from '../components/Rail.jsx';
import { GROUP_ICONS } from '../components/Navbar.jsx';
import { bytes } from '../lib/format.js';

const fmt = new Intl.NumberFormat('en');
const BLURB = {
  movies: 'Hollywood, Bollywood, world cinema, 4K and more, sorted by section.',
  series: 'Shows, anime and web series, season by season.',
  sports: 'Wrestling and fight nights.',
  games: 'PC, console and mobile games.',
  apps: 'Software, books and courses.',
};

function SectionRail({ section }) {
  const q = useSectionTitles(section.slug, { sort: 'new', limit: 24 });
  const items = q.data?.pages[0]?.items || [];
  if (!q.isLoading && !items.length) return null;
  return <Rail title={section.name} subtitle={`${fmt.format(section.title_count)} titles · ${section.tagline || ''}`} href={`/s/${section.slug}`} items={items} loading={q.isLoading} />;
}

export default function GroupPage() {
  const { group } = useParams();
  const { data: meta } = useMeta();
  const g = meta?.groups.find((x) => x.id === group);
  useEffect(() => { if (g) document.title = `${g.name} · Reelhouse`; }, [g]);
  if (meta && !g) return <div className="px-8 pt-40 text-center text-zinc-400">Unknown category. <Link className="text-ember-300" to="/">Go home</Link></div>;
  const Icon = GROUP_ICONS[group] || GROUP_ICONS.movies;
  const total = g?.sections.reduce((a, s) => a + s.title_count, 0) || 0;
  const size = g?.sections.reduce((a, s) => a + Number(s.total_size || 0), 0) || 0;

  return (
    <div className="pt-28">
      <div className="relative mx-auto max-w-[1800px] px-4 sm:px-8">
        <div className="absolute -left-10 -top-20 size-96 rounded-full bg-ember-500/15 blur-3xl" />
        <Icon className="relative size-8 text-ember-400" />
        <h1 className="relative mt-3 font-display text-4xl font-bold tracking-tight sm:text-6xl">{g?.name || '…'}</h1>
        <p className="relative mt-2 text-lg text-zinc-400">{BLURB[group]}</p>
        {g && <p className="relative mt-3 text-sm text-zinc-500">{fmt.format(total)} titles · {bytes(size)} · {g.sections.length} sections</p>}
        <div className="relative mt-6 flex flex-wrap gap-2">
          {g?.sections.map((s) => (
            <Link key={s.slug} to={`/s/${s.slug}`} className="rounded-full border border-white/10 bg-white/[.04] px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[.08]">{s.name}</Link>
          ))}
        </div>
      </div>
      <div className="mt-12 space-y-12">
        {g?.sections.map((s) => <SectionRail key={s.slug} section={s} />)}
      </div>
    </div>
  );
}

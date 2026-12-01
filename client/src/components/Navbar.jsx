import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Search, Bookmark, Activity, Menu, X, Sparkles, Film, Tv, Trophy, Gamepad2, GraduationCap, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import Logo from './Logo.jsx';
import { useMeta, useHome } from '../lib/api.js';
import { openPalette } from './CommandPalette.jsx';

export const GROUP_ICONS = { movies: Film, series: Tv, sports: Trophy, games: Gamepad2, apps: GraduationCap };
const fmt = new Intl.NumberFormat('en');

function GroupMenu({ group, open, onOpen, onClose }) {
  const Icon = GROUP_ICONS[group.id];
  const sections = group.sections;
  return (
    <div className="relative" onMouseEnter={onOpen} onMouseLeave={onClose}>
      <NavLink
        to={`/g/${group.id}`}
        className={({ isActive }) => clsx('flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium transition',
          isActive ? 'text-white' : 'text-zinc-400 hover:text-white')}
      >
        {group.name}
        <ChevronDown className={clsx('size-3.5 transition', open && 'rotate-180')} />
      </NavLink>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute left-1/2 top-full z-50 w-[min(560px,90vw)] -translate-x-1/2 pt-2"
          >
            <div className="glass rounded-2xl border border-white/10 p-2 shadow-2xl shadow-black/60">
              <div className="flex items-center gap-2 px-3 pb-2 pt-2 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                <Icon className="size-3.5" /> {group.name}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {sections.map((s) => (
                  <Link key={s.slug} to={`/s/${s.slug}`} onClick={onClose}
                    className="group rounded-xl px-3 py-2.5 transition hover:bg-white/[.06]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-zinc-100 group-hover:text-white">{s.name}</span>
                      <span className="text-[11px] tabular-nums text-zinc-500">{s.title_count ? fmt.format(s.title_count) : '…'}</span>
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-xs text-zinc-500">{s.tagline}</div>
                  </Link>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Navbar() {
  const { data: meta } = useMeta();
  const { data: home } = useHome();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(null);
  const [mobile, setMobile] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { setMobile(false); setMenu(null); }, [pathname]);

  const todayCount = home?.todayCount || 0;

  return (
    <header className={clsx('fixed inset-x-0 top-0 z-40 transition-all duration-300',
      scrolled ? 'glass border-b border-white/[.06]' : 'bg-gradient-to-b from-black/70 to-transparent')}>
      <div className="mx-auto flex h-16 max-w-[1800px] items-center gap-4 px-4 sm:px-8">
        <Link to="/" aria-label="Lumen home" className="shrink-0"><Logo /></Link>

        <nav className="ml-4 hidden items-center gap-0.5 whitespace-nowrap xl:flex">
          <NavLink to="/" end className={({ isActive }) => clsx('rounded-full px-3 py-2 text-sm font-medium transition', isActive ? 'text-white' : 'text-zinc-400 hover:text-white')}>Home</NavLink>
          <NavLink to="/new" className={({ isActive }) => clsx('flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition', isActive ? 'text-white' : 'text-zinc-400 hover:text-white')}>
            <Sparkles className="size-3.5 text-ember-400" /> New &amp; Today
            {todayCount > 0 && <span className="bg-ember rounded-full px-1.5 py-px text-[10px] font-bold text-black tabular-nums">{todayCount}</span>}
          </NavLink>
          {meta?.groups.map((g) => (
            <GroupMenu key={g.id} group={g} open={menu === g.id} onOpen={() => setMenu(g.id)} onClose={() => setMenu((m) => (m === g.id ? null : m))} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={openPalette}
            className="group flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[.04] pl-3 pr-2 text-sm text-zinc-400 transition hover:border-white/20 hover:bg-white/[.07] hover:text-zinc-200">
            <Search className="size-4" />
            <span className="hidden whitespace-nowrap sm:inline">Search everything</span>
            <kbd className="hidden rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 font-sans text-[10px] text-zinc-500 sm:inline">Ctrl K</kbd>
          </button>
          <NavLink to="/my" title="My List" className={({ isActive }) => clsx('grid size-10 place-items-center rounded-full transition hover:bg-white/[.07]', isActive ? 'text-white' : 'text-zinc-400')}>
            <Bookmark className="size-[18px]" />
          </NavLink>
          <NavLink to="/status" title="Sync status" className={({ isActive }) => clsx('hidden size-10 place-items-center rounded-full transition hover:bg-white/[.07] sm:grid', isActive ? 'text-white' : 'text-zinc-400')}>
            <Activity className="size-[18px]" />
          </NavLink>
          <button className="grid size-10 place-items-center rounded-full text-zinc-300 hover:bg-white/[.07] xl:hidden" onClick={() => setMobile((v) => !v)} aria-label="Menu">
            {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobile && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="glass overflow-hidden border-t border-white/[.06] xl:hidden">
            <div className="max-h-[75dvh] overflow-y-auto px-4 pb-6 pt-2">
              <Link to="/new" className="flex items-center gap-2 rounded-xl px-3 py-3 font-medium"><Sparkles className="size-4 text-ember-400" /> New &amp; Today</Link>
              {meta?.groups.map((g) => {
                const Icon = GROUP_ICONS[g.id];
                return (
                  <div key={g.id} className="mt-3">
                    <Link to={`/g/${g.id}`} className="flex items-center gap-2 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-zinc-500"><Icon className="size-3.5" />{g.name}</Link>
                    <div className="mt-1 grid grid-cols-2 gap-1">
                      {g.sections.map((s) => <Link key={s.slug} to={`/s/${s.slug}`} className="rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-white/5">{s.name}</Link>)}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

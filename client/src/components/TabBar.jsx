import { NavLink } from 'react-router';
import { Home, Sparkles, Radio, Search, LayoutGrid, Bookmark } from 'lucide-react';
import clsx from 'clsx';
import { openPalette } from './CommandPalette.jsx';

const item = 'flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[10.5px] font-medium tracking-wide transition active:scale-95';

/** App-style bottom navigation on phones and small tablets. */
export default function TabBar() {
  const cls = ({ isActive }) => clsx(item, isActive ? 'text-white' : 'text-zinc-500');
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-40 border-t border-white/[.07] xl:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label="Primary">
      <div className="mx-auto flex max-w-lg">
        <NavLink to="/" end className={cls}><Home className="size-[21px]" strokeWidth={1.8} />Home</NavLink>
        <NavLink to="/new" className={cls}><Sparkles className="size-[21px]" strokeWidth={1.8} />New</NavLink>
        <NavLink to="/live" className={cls}><Radio className="size-[21px]" strokeWidth={1.8} />Live TV</NavLink>
        <button onClick={openPalette} className={clsx(item, 'text-zinc-500')}><Search className="size-[21px]" strokeWidth={1.8} />Search</button>
        <NavLink to="/browse" className={cls}><LayoutGrid className="size-[21px]" strokeWidth={1.8} />Browse</NavLink>
        <NavLink to="/my" className={cls}><Bookmark className="size-[21px]" strokeWidth={1.8} />My List</NavLink>
      </div>
    </nav>
  );
}

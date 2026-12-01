import { Link } from 'react-router';
import Logo from './Logo.jsx';

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-white/[.06]">
      <div className="mx-auto flex max-w-[1800px] flex-col gap-4 px-4 py-10 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-4">
          <Logo className="opacity-80 [&_span]:text-base" />
          <span className="hidden sm:inline">A faster, friendlier window into the B.net FTP servers.</span>
        </div>
        <div className="flex gap-5">
          <Link to="/new" className="hover:text-zinc-300">New &amp; Today</Link>
          <Link to="/my" className="hover:text-zinc-300">My List</Link>
          <Link to="/status" className="hover:text-zinc-300">Sync status</Link>
        </div>
      </div>
    </footer>
  );
}

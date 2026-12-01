import { Link } from 'react-router';
import { Bookmark } from 'lucide-react';
import { useWatchlist, useProgress, continueWatching } from '../lib/store.js';
import Grid from '../components/Grid.jsx';
import Rail from '../components/Rail.jsx';

export default function MyList() {
  const list = useWatchlist();
  const cont = continueWatching(useProgress()).map((v) => v.title);
  return (
    <div className="pt-28">
      <div className="mx-auto max-w-[1800px] px-4 sm:px-8">
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-6xl">My List</h1>
        <p className="mt-2 text-zinc-400">Saved on this device. Accounts that sync across devices come with the public version.</p>
      </div>
      {cont.length > 0 && <div className="mt-10"><Rail title="Continue watching" items={cont} showSection /></div>}
      <div className="mx-auto mt-10 max-w-[1800px] px-4 sm:px-8">
        <h2 className="mb-5 font-display text-2xl font-semibold">Saved <span className="text-base font-normal text-zinc-500">· {list.length}</span></h2>
        {list.length ? <Grid items={list} showSection /> : (
          <div className="rounded-3xl border border-dashed border-white/10 px-6 py-20 text-center">
            <Bookmark className="mx-auto size-8 text-zinc-600" />
            <p className="mt-4 text-zinc-400">Nothing saved yet. Hit <b className="text-white">My List</b> on any title to keep it here.</p>
            <Link to="/new" className="mt-6 inline-block rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">See what's new</Link>
          </div>
        )}
      </div>
    </div>
  );
}

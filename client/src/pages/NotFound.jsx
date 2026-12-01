import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 pt-24 text-center">
      <div>
        <div className="font-display text-8xl font-bold text-gradient">404</div>
        <p className="mt-3 text-zinc-400">This reel is missing.</p>
        <Link to="/" className="mt-8 inline-block rounded-full bg-white px-6 py-3 font-semibold text-black">Back to Home</Link>
      </div>
    </div>
  );
}

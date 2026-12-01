import { Film, Tv, Trophy, Gamepad2, AppWindow, GraduationCap, Award } from 'lucide-react';
import clsx from 'clsx';
import { hashHue } from '../lib/format.js';

export const KIND_ICONS = { movie: Film, series: Tv, sport: Trophy, game: Gamepad2, software: AppWindow, tutorial: GraduationCap, show: Award };

/** Generated artwork for titles without a poster: deterministic gradient + typography. */
export default function Cover({ title = '', kind = 'movie', year, className, compact = false }) {
  const h = hashHue(title);
  const h2 = (h + 40 + (h % 60)) % 360;
  const Icon = KIND_ICONS[kind] || Film;
  return (
    <div
      className={clsx('grain relative flex size-full flex-col justify-between overflow-hidden', compact ? 'p-2.5' : 'p-2.5 sm:p-4', className)}
      style={{
        background: `radial-gradient(120% 80% at 15% 10%, hsl(${h} 70% 42% / .95), transparent 60%),
                     radial-gradient(90% 70% at 90% 95%, hsl(${h2} 75% 38% / .9), transparent 65%),
                     linear-gradient(160deg, hsl(${h} 35% 14%), hsl(${h2} 40% 9%))`,
      }}
    >
      <Icon className={clsx('text-white/70', compact ? 'size-4' : 'size-5')} strokeWidth={1.75} />
      <Icon className="pointer-events-none absolute -right-6 top-1/4 size-32 text-white/[.07]" strokeWidth={1} />
      <div className="relative">
        <div className={clsx('font-display font-semibold leading-[1.05] text-white drop-shadow', compact ? 'line-clamp-3 text-sm' : 'line-clamp-4 text-[13px] sm:text-lg')}>
          {title}
        </div>
        {year && <div className="mt-1 text-xs font-medium text-white/60">{year}</div>}
      </div>
    </div>
  );
}

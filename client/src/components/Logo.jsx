export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 64 64" className="size-8 shrink-0 drop-shadow-[0_0_14px_rgba(255,95,109,.45)]" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff5f6d" />
            <stop offset="1" stopColor="#ffc371" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="22" fill="none" stroke="url(#lg)" strokeWidth="6" />
        <circle cx="32" cy="19" r="4.5" fill="url(#lg)" />
        <circle cx="32" cy="45" r="4.5" fill="url(#lg)" />
        <circle cx="19" cy="32" r="4.5" fill="url(#lg)" />
        <circle cx="45" cy="32" r="4.5" fill="url(#lg)" />
        <path d="M28.5 26.5v11l9-5.5z" fill="#fff" />
      </svg>
      <span className="font-display text-xl font-semibold tracking-tight">
        Reel<span className="text-gradient">house</span>
      </span>
    </span>
  );
}

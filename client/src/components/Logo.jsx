// Lumen — a thin ring (the lens) with a single point of light. Monochrome, quiet.
export function LumenMark({ className = 'size-7' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <circle cx="16" cy="16" r="12.25" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="20.5" cy="11.5" r="2.6" fill="currentColor" />
    </svg>
  );
}

export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-zinc-50 ${className}`}>
      <LumenMark className="size-[26px] shrink-0" />
      <span className="font-serif text-[26px] leading-none tracking-[-0.01em]">Lumen</span>
    </span>
  );
}

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export default function CopyButton({ text, className = '', label = 'Copy link' }) {
  const [done, setDone] = useState(false);
  return (
    <button className={className} title={label || 'Copy link'} onClick={async (e) => {
      e.preventDefault(); e.stopPropagation();
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* ignore */ }
    }}>
      {done ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}{label !== '' && <span>{done ? 'Copied' : label}</span>}
    </button>
  );
}

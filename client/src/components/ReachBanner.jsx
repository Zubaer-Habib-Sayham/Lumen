import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Globe, X } from 'lucide-react';
import { useReach } from '../lib/reach.js';

/** Shown once per session to visitors who can't reach the B.net servers (outside BDIX). */
export default function ReachBanner() {
  const reach = useReach();
  const [hidden, setHidden] = useState(() => localStorage.getItem('lumen.bdix.dismissed') === '1');
  const show = reach === 'blocked' && !hidden;
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl sm:bottom-5"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="glass flex items-start gap-3 rounded-2xl border border-white/10 p-4 shadow-2xl shadow-black/60">
            <Globe className="mt-0.5 size-5 shrink-0 text-zinc-300" />
            <div className="text-sm leading-relaxed text-zinc-300">
              <b className="font-semibold text-white">Browsing works everywhere.</b> Playing and downloading need an internet
              connection in Bangladesh on a BDIX-connected ISP, because that's the only network the B.net servers answer.
            </div>
            <button onClick={() => { localStorage.setItem('lumen.bdix.dismissed', '1'); setHidden(true); }}
              className="-m-1 grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

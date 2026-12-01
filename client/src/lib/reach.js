// Can this visitor reach the B.net servers? They're BDIX-only (unreachable from outside
// Bangladeshi ISPs), so we probe once per session by loading a tiny icon from a file server.
import { useSyncExternalStore } from 'react';

const KEY = 'lumen.bdix';
const PROBE = 'https://server2.ftpbd.net/_h5ai/public/images/fallback/folder.png';
let state = sessionStorage.getItem(KEY) || 'checking'; // checking | ok | blocked
const subs = new Set();
const set = (v) => { state = v; sessionStorage.setItem(KEY, v); subs.forEach((s) => s()); };

if (state === 'checking') {
  const img = new Image();
  const timer = setTimeout(() => { img.src = ''; set('blocked'); }, 6000);
  img.onload = () => { clearTimeout(timer); set('ok'); };
  img.onerror = () => { clearTimeout(timer); set('blocked'); };
  img.referrerPolicy = 'no-referrer';
  img.src = `${PROBE}?t=${Date.now()}`;
}

export const useReach = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);

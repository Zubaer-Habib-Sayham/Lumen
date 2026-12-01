export function bytes(n) {
  if (!n) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function ago(d) {
  if (!d) return '';
  const s = (new Date(d).getTime() - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 60) return 'just now';
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (a < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
  if (a < 86400 * 365) return rtf.format(Math.round(s / (86400 * 30)), 'month');
  return rtf.format(Math.round(s / (86400 * 365)), 'year');
}

export const dateLabel = (d) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function dayKey(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
}
export function dayHeading(d) {
  const x = new Date(d);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (dayKey(x) === dayKey(today)) return 'Today';
  if (dayKey(x) === dayKey(y)) return 'Yesterday';
  return x.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

export const isFresh = (d, hours = 48) => d && Date.now() - new Date(d).getTime() < hours * 3600_000;

export const yearText = (t) => (t.year ? (t.year_end && t.year_end !== t.year ? `${t.year}–${t.year_end}` : String(t.year)) : '');

export const isPlayable = (f) => /^(mp4|m4v|webm|mov|mkv)$/i.test(f.ext || '');

export function hashHue(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}

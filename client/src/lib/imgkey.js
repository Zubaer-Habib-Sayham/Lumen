// Shared by the server exporter and the client: shrink artwork URLs to short keys for the static
// data files, and expand them back at the size each place needs.
const IMDB = /^https:\/\/m\.media-amazon\.com\/images\/M\/(.+?)\._V1_.*\.jpg$/;
const MAZE = /^https:\/\/static\.tvmaze\.com\/uploads\/images\/(?:original_untouched|medium_portrait|large_landscape)\/(\d+\/\d+\.jpg)$/;
const TMDB = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/(.+)$/;
const STEAM = /^https:\/\/shared\.cloudflare\.steamstatic\.com\/store_item_assets\/steam\/apps\/(\d+)\/library_600x900\.jpg$/;

export function packImg(url) {
  if (!url) return '';
  let m;
  if ((m = IMDB.exec(url))) return `i${m[1]}`;
  if ((m = MAZE.exec(url))) return `t${m[1]}`;
  if ((m = TMDB.exec(url))) return `m${m[1]}`;
  if ((m = STEAM.exec(url))) return `s${m[1]}`;
  return `u${url}`;
}

/** size: 'thumb' (search rows), 'card' (grids), 'large' (title page) */
export function unpackImg(key, size = 'card') {
  if (!key) return null;
  const v = key.slice(1);
  switch (key[0]) {
    case 'i': return `https://m.media-amazon.com/images/M/${v}._V1_QL75_UX${{ thumb: 96, card: 342, large: 600 }[size]}_.jpg`;
    case 't': return `https://static.tvmaze.com/uploads/images/${size === 'thumb' ? 'medium_portrait' : 'original_untouched'}/${v}`;
    case 'm': return `https://image.tmdb.org/t/p/${{ thumb: 'w92', card: 'w342', large: 'w500' }[size]}/${v}`;
    case 's': return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${v}/library_600x900.jpg`;
    default: return v;
  }
}

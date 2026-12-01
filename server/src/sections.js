// Every browsable section of the source servers.
//
// buckets:
//   'none'  – children of root are titles
//   'auto'  – children that look like years ("2024", "(2019)", "1995--Before") are buckets, others are titles
//   'all'   – every child folder of root is a bucket (categories / languages / years)
//   [names] – only these child folders are buckets
// exclude: child names (decoded) to skip at root — they're separate sections.

const S1 = 'server1.ftpbd.net', S2 = 'server2.ftpbd.net', S3 = 'server3.ftpbd.net';
const S4 = 'server4.ftpbd.net', S5 = 'server5.ftpbd.net', S7 = 'server7.ftpbd.net';

export const GROUPS = [
  { id: 'movies', name: 'Movies' },
  { id: 'series', name: 'Series' },
  { id: 'sports', name: 'Sports' },
  { id: 'games', name: 'Games' },
  { id: 'apps', name: 'Apps & Learning' },
];

export const SECTIONS = [
  // ---------- Movies ----------
  { slug: 'english-movies', name: 'English Movies', grp: 'movies', kind: 'movie', host: S2, root: '/FTP-2/English%20Movies/', buckets: 'auto',
    exclude: ['English-Movies-4K', 'Dual-Audio', 'IMDB-TOP-250', 'Movie-Series-Collection'], tagline: 'Hollywood, from the classics to this week.' },
  { slug: 'imdb-top-250', name: 'IMDb Top 250', grp: 'movies', kind: 'movie', host: S2, root: '/FTP-2/English%20Movies/IMDB-TOP-250/', buckets: 'none',
    rankPrefix: true, defaultSort: 'az', tagline: 'The greatest films ever made, in rank order.' },
  { slug: 'movies-4k', name: '4K Movies', grp: 'movies', kind: 'movie', host: S2, root: '/FTP-2/English%20Movies/English-Movies-4K/', buckets: 'auto', tagline: 'Ultra HD, for the big screen.' },
  { slug: 'dual-audio', name: 'Dual Audio', grp: 'movies', kind: 'movie', host: S2, root: '/FTP-2/English%20Movies/Dual-Audio/', buckets: 'auto', tagline: 'English movies with a second audio track.' },
  { slug: 'movie-collections', name: 'Movie Collections', grp: 'movies', kind: 'movie', host: S2, root: '/FTP-2/English%20Movies/Movie-Series-Collection/', buckets: 'none',
    collection: true, tagline: 'Whole franchises in one folder.' },
  { slug: 'foreign-movies', name: 'Foreign Movies', grp: 'movies', kind: 'movie', host: S3, root: '/FTP-3/Foreign%20Language%20Movies/', buckets: 'all', bucketIsLanguage: true, tagline: 'World cinema, by language.' },
  { slug: 'hindi-movies', name: 'Hindi Movies', grp: 'movies', kind: 'movie', host: S3, root: '/FTP-3/Hindi%20Movies/', buckets: 'auto', tagline: 'Bollywood, every era.' },
  { slug: 'south-indian-movies', name: 'South Indian Movies', grp: 'movies', kind: 'movie', host: S3, root: '/FTP-3/South%20Indian%20Movies/', buckets: 'auto', tagline: 'Tamil, Telugu, Malayalam, Kannada.' },
  { slug: 'bangla-movies', name: 'Bangla Movies', grp: 'movies', kind: 'movie', host: S3, root: '/FTP-3/Bangla%20Collection/BANGLA/Kolkata-Bangla-Movies/', buckets: 'auto', tagline: 'Kolkata Bangla cinema.' },
  { slug: 'animation-movies', name: 'Animation Movies', grp: 'movies', kind: 'movie', host: S5, root: '/FTP-5/Animation%20Movies/', buckets: 'auto', tagline: 'Pixar, Ghibli, DreamWorks and friends.' },
  { slug: '3d-movies', name: '3D Movies', grp: 'movies', kind: 'movie', host: S2, root: '/FTP-2/3D%20Movies/', buckets: 'auto', tagline: 'Grab your glasses.' },
  { slug: 'documentary', name: 'Documentary', grp: 'movies', kind: 'movie', host: S5, root: '/FTP-5/Documentary/', buckets: 'none', tagline: 'True stories, beautifully told.' },

  // ---------- Series ----------
  { slug: 'tv-series', name: 'English & Foreign TV', grp: 'series', kind: 'series', host: S4, root: '/FTP-4/English-Foreign-TV-Series/', buckets: 'none', tagline: 'Binge-worthy shows from around the world.' },
  { slug: 'anime', name: 'Anime & Cartoons', grp: 'series', kind: 'series', host: S5, root: '/FTP-5/Anime--Cartoon-TV-Series/', buckets: 'none', tagline: 'Shōnen, slice-of-life and Saturday mornings.' },
  { slug: 'hindi-tv', name: 'Hindi TV Series', grp: 'series', kind: 'series', host: S3, root: '/FTP-3/Hindi%20TV%20Series/', buckets: 'none', tagline: 'Indian web series and shows.' },
  { slug: 'south-indian-tv', name: 'South Indian TV', grp: 'series', kind: 'series', host: S3, root: '/FTP-3/South%20Indian%20TV%20Serias/', buckets: 'none', tagline: 'Series from the South.' },
  { slug: 'bangla-web-series', name: 'Bangla Web Series', grp: 'series', kind: 'series', host: S3, root: '/FTP-3/Bangla%20Collection/BANGLA/Web-Series/', buckets: 'none', tagline: 'Hoichoi, Chorki and more.' },
  { slug: 'awards-shows', name: 'Awards & TV Shows', grp: 'series', kind: 'show', host: S7, root: '/FTP-7/Awards--TV-Shows/', buckets: 'none', tagline: 'Red carpets and award nights.' },

  // ---------- Sports ----------
  { slug: 'wwe', name: 'WWE', grp: 'sports', kind: 'sport', host: S7, root: '/FTP-7/WWE%20Wrestling/', buckets: 'all', tagline: 'RAW, SmackDown, NXT and every PPV.' },
  { slug: 'aew', name: 'AEW', grp: 'sports', kind: 'sport', host: S7, root: '/FTP-7/All%20Elite%20Wrestling%20%28AEW%29/', buckets: 'all', tagline: 'All Elite Wrestling.' },
  { slug: 'ufc', name: 'UFC', grp: 'sports', kind: 'sport', host: S7, root: '/FTP-7/Ultimate%20Fighting%20Championship%20%28UFC%29/', buckets: 'none', tagline: 'Fight nights and title bouts.' },

  // ---------- Games ----------
  { slug: 'pc-games', name: 'PC Games', grp: 'games', kind: 'game', host: S1, root: '/FTP-1/PC%20Games/', buckets: 'none', tagline: 'AAA hits and indie gems.' },
  { slug: 'console-games', name: 'Console Games', grp: 'games', kind: 'game', host: S1, root: '/FTP-1/Console%20Games/', buckets: 'none', tagline: 'PlayStation, PSP and more.' },
  { slug: 'android', name: 'Android', grp: 'games', kind: 'game', host: S1, root: '/FTP-1/Android/', buckets: ['@Games', '@Apps & Game Pack'], tagline: 'Games and apps for your phone.' },
  { slug: 'iphone-games', name: 'iPhone Games', grp: 'games', kind: 'game', host: S1, root: '/FTP-1/iPhone%20Games/', buckets: 'none', tagline: 'For iOS.' },

  // ---------- Apps & Learning ----------
  { slug: 'software', name: 'Software', grp: 'apps', kind: 'software', host: S7, root: '/FTP-7/SOFTWARE-COLLECTION/', buckets: 'all', tagline: 'Windows, Mac, Android apps and books.' },
  { slug: 'tutorials', name: 'Tutorials', grp: 'apps', kind: 'tutorial', host: S4, root: '/FTP-4/Tutorial/', buckets: 'none', tagline: 'Courses to learn something new.' },
];

export const sectionBySlug = new Map(SECTIONS.map((s) => [s.slug, s]));

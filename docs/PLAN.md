# Reelhouse — a fast, beautiful front-end for the B.net (FTPBD) media servers

> Working name: **Reelhouse** (one config value, easy to rename).
> Stack: **P**ostgreSQL · **E**xpress · **R**eact · **N**ode — nothing else required to run it.

---

## 1. What I found on the source site

| Fact | Consequence for the design |
|---|---|
| The landing page (`server4.ftpbd.net`) is just links into **6 file servers** (`server1…server7.ftpbd.net`), each running **h5ai v0.30** (an Apache directory indexer). | We don't scrape the landing page — we crawl the six servers directly. |
| h5ai's JSON API works, but on server4 (TV series) it takes **13–20 s per folder**. The plain HTML listing of the same folder takes **0.05 s**. | The crawler reads the HTML listing (name, date, size) — 200–300× faster. |
| Folders carry **no posters, no descriptions** — just `Title-Year/` folders holding `.mp4` files (`…-1080p_reencoded.mp4`, `…-S01-E03-720p…`). | All artwork/plot/rating comes from free metadata APIs, matched by parsed title + year. |
| Video files are `video/mp4` with `Accept-Ranges: bytes`. | They play **directly in the browser** (seek works). No transcoding needed. |
| The "Today's Upload" link on the landing page is **dead (404)**. | We compute "Today" and "New this week" ourselves from folder timestamps — more accurate than a manual folder. |
| Scale: English/Foreign TV ≈ 3,400 shows, Anime ≈ 1,900, PC Games ≈ 800, Tutorials ≈ 600, Movies ≈ 10–15k, files ≈ 150–250k. | Easily handled by Postgres with the right indexes. |
| These are **BDIX** servers (reachable at full speed from Bangladeshi ISPs). | Video bytes always flow **source → viewer directly**; our server never relays video. That keeps it fast and keeps our server light (important for going public). |

### Section map (each is its own page)

| Group | Section | Server / path | "Title" level |
|---|---|---|---|
| Movies | English Movies | s2 `/FTP-2/English Movies/<year>/<title>` | 2 |
| | 4K Movies | s2 `/FTP-2/English Movies/English-Movies-4K/` | probe |
| | Dual Audio | s2 `/FTP-2/English Movies/Dual-Audio/` | probe |
| | IMDb Top 250 | s2 `/FTP-2/English Movies/IMDB TOP 250/` | probe |
| | 3D Movies | s2 `/FTP-2/3D Movies/` | probe |
| | Foreign Movies | s3 `/FTP-3/Foreign Language Movies/` | probe |
| | Hindi Movies | s3 `/FTP-3/Hindi Movies/<year>/<title>` | 2 |
| | South Indian Movies | s3 `/FTP-3/South Indian Movies/` | probe |
| | Bangla (Kolkata) Movies | s3 `/FTP-3/Bangla Collection/BANGLA/Kolkata-Bangla-Movies/(<year>)/<title>` | 2 |
| | Animation Movies | s5 `/FTP-5/Animation Movies/` | probe |
| | Documentary | s5 `/FTP-5/Documentary/` | probe |
| Series | English & Foreign TV | s4 `/FTP-4/English-Foreign-TV-Series/<show>/<season>/` | 1 |
| | Hindi TV Series | s3 `/FTP-3/Hindi TV Series/` | 1 |
| | South Indian TV | s3 `/FTP-3/South Indian TV Serias/` | 1 |
| | Bangla Web Series | s3 `/FTP-3/Bangla Collection/BANGLA/Web-Series/` | 1 |
| | Anime & Cartoon | s5 `/FTP-5/Anime--Cartoon-TV-Series/` | 1 |
| | Awards & TV Shows | s7 `/FTP-7/Awards--TV-Shows/` | probe |
| Sports | WWE · AEW · UFC | s7 `/FTP-7/...` | 2 |
| Games | PC · Console · Android · iPhone | s1 `/FTP-1/...` | 1 |
| Apps & Learning | Software (Windows/Mac/Android/Books) | s7 `/FTP-7/SOFTWARE-COLLECTION/<cat>/<item>` | 2 |
| | Tutorials | s4 `/FTP-4/Tutorial/<course>` | 1 |

"probe" = the crawler auto-detects whether the section is flat or year-bucketed (year-looking folder names → go one level deeper).

---

## 2. Architecture

```
            ┌──────────────── your PC (now) / a VPS (later) ────────────────┐
 Browser ──▶│  React SPA (Vite)  ──/api──▶  Express API  ──▶  PostgreSQL    │
    │       │                                  ▲                 ▲        │
    │       │                    Crawler worker┘   Metadata worker┘        │
    │       └──────────────────────────│─────────────────│──────────────────┘
    │                                  ▼                 ▼
    │                     server1…7.ftpbd.net    TMDB / IMDb suggest / TVmaze
    └──── play / download (direct, full BDIX speed) ──▶ server1…7.ftpbd.net
```

Key idea: **the user never waits on the slow source.** The crawler keeps a mirror of the folder tree in Postgres; every page in the UI is a sub-10 ms indexed query.

```
/server     Express API, crawler, metadata enricher (Node 24, ESM)
/client     React 19 + Vite + Tailwind v4 + TanStack Query + Framer Motion
/docs       this plan
package.json  npm workspaces → `npm run dev` starts everything
```

---

## 3. Fetching — the crawler

1. **Section config** (`server/src/sections.js`) lists every section above: server, root path, kind (`movie | series | sport | game | software | tutorial`), title depth.
2. **Listing** = HTTP GET of the folder, parse h5ai's fallback `<table>` rows → `{name, isDir, mtime, size}`. Keep-alive agent, per-host concurrency limit (6), timeout + retry with backoff, polite UA.
3. **Incremental sync** (this is what makes it cheap):
   - Every listing returns each child's mtime. A child whose mtime hasn't changed since last crawl is **skipped**.
   - Series: new episodes change the *season* folder's mtime, not the show's — so shows touched in the last 60 days are always re-listed one level deeper.
   - **Quick sweep every 10 min**: section roots + year buckets only → new titles appear within minutes.
   - **Deep sweep every 6 h**: everything that changed. **Full sweep** weekly to catch deletions.
4. **Parsing names**: `A-Complete-Unknown-2024` → title "A Complete Unknown", year 2024. Files → quality (`480p…2160p/4K`), source (`BluRay`, `WEB-DL`), season/episode (`S01-E03`), language tags (`Dual Audio`, `Hindi`).
5. **"Today's Upload" / "New"**: a title's *added date* = folder mtime when first seen (so the very first crawl doesn't flag everything as new). Today = since midnight Asia/Dhaka; New = last 7 days. Series also get "New episode" when any file inside is newer than the last check.

## 4. Metadata (posters, backdrops, plot, rating)

Matched in a background queue, cached forever in Postgres, re-tried for misses weekly.

| Provider | Key needed? | Used for |
|---|---|---|
| **TMDB** | free API key (optional, recommended) | best quality: posters, wide backdrops, overview, genres, rating, cast — movies + TV |
| **IMDb suggestion endpoint** | no | fallback poster, year, top cast, IMDb id |
| **TVmaze** | no | fallback for series: summary, genres, rating, poster |

Matching = normalized title + year, with confidence score; low-confidence matches are marked and shown with a softer UI fallback. Games/software/tutorials get **generated cover art** (gradient + icon + title typography) so the grid never looks broken.

## 5. Database (PostgreSQL)

```
sections   (id, slug, name, group, kind, host, root_path, title_depth, last_sync_at, stats)
titles     (id, section_id, path UNIQUE, raw_name, title, year, kind,
            added_at, source_mtime, file_count, total_size, qualities[], is_new …)
files      (id, title_id, path UNIQUE, name, size, mtime, season, episode, quality, ext)
metadata   (title_id PK, provider, external_id, poster, backdrop, overview, genres[],
            rating, cast, runtime, confidence, fetched_at)
crawl_runs (id, kind, started_at, finished_at, dirs, new_titles, errors)
-- ready for the public phase (tables exist, unused until then):
users, invites, watchlist, watch_progress
```

Indexes: `pg_trgm` GIN on `title` (typo-tolerant instant search), `(section_id, added_at DESC)`, `(section_id, year)`, `(section_id, title)`, GIN on `genres`.

## 6. API (`/api/v1`)

```
GET /home                    hero + rails (Today, New this week, per-section highlights)
GET /sections                all sections + counts
GET /sections/:slug/titles   ?sort=new|az|year|rating &year= &genre= &quality= &cursor=
GET /titles/:id              detail + metadata + files grouped by season
GET /new                     ?range=today|week
GET /search?q=               instant fuzzy search across everything
GET /status                  crawler/enricher health, last sync per section
```

Fast by design: gzip/brotli, `ETag` + `Cache-Control: stale-while-revalidate`, in-memory LRU for `/home` and `/sections`, keyset (cursor) pagination — no `OFFSET`.

## 7. The UI

Dark, cinematic, poster-first. Smooth, but never at the cost of speed.

- **Top bar** (glass blur): logo · Home · New & Today · Movies ▾ · Series ▾ · Sports ▾ · Games ▾ · Apps & Learning ▾ · search (`Ctrl K`).
- **Home**: full-bleed hero billboard (backdrop of a fresh upload, auto-rotating, Play / Details) → rails: **Today's Upload** · New this week · Latest English Movies · New Episodes · Anime · Hindi · … Each rail scrolls horizontally with hover-zoom cards.
- **New & Today page** — its own page, grouped *Today / Yesterday / This week*, filter by section.
- **Section page** (one per section): header with section art + counts, sticky filter bar (year chips, genre, quality 4K/1080p/720p, sort), virtualized infinite poster grid.
- **Title page**: backdrop hero, poster, rating, genres, plot, cast; badges (4K, 1080p, Dual Audio, size). Movies → *Play* / *Download* / *Copy link*. Series → season tabs + episode list with play/download per episode and "Download season playlist (.m3u)" for VLC.
- **Player**: in-page HTML5 player (keyboard shortcuts, resume position remembered).
- **Games / Software / Tutorials**: card grid with generated covers; detail shows a clean file browser.
- **Command-palette search**: results with posters as you type (< 50 ms).
- **My stuff** (local for now): Watchlist, Continue Watching — stored in the browser, moved to accounts in the public phase.
- Skeleton loaders, blur-up images, prefetch on hover, route-level code splitting, fully responsive (phone → TV).

## 8. Going public later (designed in now)

- All config via `.env` (`PORT`, `DATABASE_URL`, `TMDB_API_KEY`, `PUBLIC_URL`, `AUTH_MODE=off|invite`).
- **Invite-only accounts** for friends & family (`AUTH_MODE=invite`): invite codes, hashed passwords, httpOnly sessions; per-user watchlist and progress. Schema is there from day one.
- Security middleware from day one: helmet, CORS allow-list, rate-limit on `/api`.
- Deploy target: one small VPS / home server with Docker Compose (Postgres + API serving the built SPA) behind Caddy (auto-HTTPS).
- Remember: the source servers are BDIX. Viewers outside BDIX-connected ISPs won't be able to play files even if the site is public. Reelhouse is an index + player that links to the files; it does not host or relay them.

## 9. Build order (each step = a commit, pushed to GitHub)

1. Scaffold monorepo, DB schema + migrations, `.env.example`
2. Crawler + first full sync
3. API endpoints
4. Metadata enricher
5. Frontend shell + Home + New & Today (live preview in the side panel from here on)
6. Section pages, title page, player, search
7. Games/Software/Tutorials views, polish, motion
8. `/code-review`, fixes, README with run instructions

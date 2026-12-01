# Reelhouse

A fast, good-looking front-end for the **B.net (FTPBD) media servers**. It replaces plain folder listings with posters, plots, ratings, instant search, an in-browser player and a live **Today's Upload** feed.

Built on the **PERN** stack: PostgreSQL, Express, React and Node.

![stack](https://img.shields.io/badge/stack-PERN-ff5f6d) ![node](https://img.shields.io/badge/node-%E2%89%A520-ffc371)

## Why it's fast

| Problem with the source site | What Reelhouse does |
|---|---|
| Every click waits on a slow server (13–20 s per folder on server4) | A background crawler mirrors the folder tree into Postgres. Pages are answered from indexed queries in milliseconds. |
| h5ai's JSON API is slow | The crawler reads the HTML listing instead, which is 200–300× faster |
| No posters or descriptions | Metadata from TMDB (optional key), IMDb, TVmaze, Wikipedia and Steam, cached forever |
| "Today's Upload" link is dead | New uploads and new episodes are worked out from file timestamps |
| Video goes through a middleman? | No. Play and download go **directly** to the B.net servers at full BDIX speed |

## Quick start (Windows)

Prerequisites: Node 20+ and PostgreSQL 13+ running locally.

```powershell
npm install
copy server\.env.example server\.env   # then edit DATABASE_URL (or keep the generated one)
npm run setup:db                        # creates the app's own DB user + database (asks for your postgres password)
npm run dev                             # API on :4000, web on http://localhost:5173
```

On first start the API runs a **full sync** of all 26 sections (a few minutes), then fetches artwork in the background, newest titles first. Progress is shown at `/status`.

### Optional: TMDB key (recommended)

Get a free key at <https://www.themoviedb.org/settings/api> and put it in `server/.env` as `TMDB_API_KEY=...`. This gives wide backdrops, plots and genres for every movie and show. Without a key, Reelhouse falls back to IMDb, TVmaze and Wikipedia.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API (auto-restart) + Vite dev server with hot reload |
| `npm run crawl -- full` | One-off sync (`quick` / `deep` / `full`, add `--only tv-series,anime`) |
| `npm run enrich -- --limit 500` | Fetch artwork for up to N titles now |
| `npm run build && npm start` | Production: Express serves the built SPA and the API on one port |

## Layout

```
server/   Express API, crawler (src/crawler), metadata (src/meta), SQL migrations
client/   React 19 + Vite + Tailwind v4 + TanStack Query + Motion
docs/     PLAN.md: architecture and design decisions
```

Sections are defined in [`server/src/sections.js`](server/src/sections.js). Add a folder there and it shows up everywhere.

## Going public (friends & family)

Designed in from the start. See [docs/PLAN.md §8](docs/PLAN.md):
`AUTH_MODE=invite` (invite-only accounts, tables already exist), `CORS_ORIGINS`, rate limiting, Helmet CSP, and a single-port production build ready for Docker and Caddy.
Viewers must be on a BDIX-connected ISP to stream from the source servers.

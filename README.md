# Lumen

**Live: https://zubaer-habib-sayham.github.io/Lumen/**

A fast, good-looking front-end for the **B.net (FTPBD) media servers**: 37,000+ movies, shows, anime, games and courses with posters, plots, ratings, instant typo-tolerant search, an in-browser player and a live **New & Today** feed. It's built for phones first: bottom tab bar, swipeable hero, and it installs like an app.

Built on the **PERN** stack: PostgreSQL, Express, React and Node.

![stack](https://img.shields.io/badge/stack-PERN-ff5f6d) ![hosting](https://img.shields.io/badge/hosting-GitHub%20Pages-white) ![cost](https://img.shields.io/badge/cost-free-ffc371)

## Who can use it

| You are… | Browse & search | Play / download |
|---|---|---|
| On a Bangladeshi ISP connected to BDIX | ✅ | ✅ straight from B.net, at full BDIX speed |
| Anywhere else | ✅ | ❌ the B.net servers only answer inside BDIX; the site says so politely |

Lumen never hosts or relays the video files. Every Play or Download goes directly from the B.net servers to the viewer.

**Subtitles**: the Watch page lists the subtitle files found next to each video (SRT, VTT, ASS) by language, remembers your choice, and lets you load your own file, resize and re-time them. B.net doesn't allow browsers to read those files directly, so the Lumen PC runs a tiny *subtitle-only* relay (B.net subtitle files only, size-capped, nothing else exposed) through a free Cloudflare tunnel. When that PC is off, viewers can still download a subtitle and use **Load from device**.

**Live TV**: `/live` lists the channels of [FTPBD LIVE](http://ftpbdlive.com/watch), the ISP's own TV site. On a local copy they play inside Lumen. The public site is HTTPS and that server is HTTP only, which browsers won't mix, so there a channel opens on ftpbdlive.com already tuned in. Streams are never relayed.

## How it stays free, fast and 24/7

```
 B.net servers (BDIX-only) ──crawl──▶ this PC: Node + Postgres ──publish JSON──▶ GitHub Pages (CDN, 24/7)
                                       │  quick sync every 10 min                      ▲
                                       │  artwork from IMDb/TVmaze/Wikipedia/Steam      │
                                       └──────────── pushes only when something changed ┘
 Viewer ──▶ GitHub Pages (UI + library data)        Viewer ──▶ B.net (video, direct)
```

* **The site** is static React + compact JSON on GitHub Pages: free, global CDN, up even when the PC is off.
* **Updates** come from a PC inside a Bangladeshi ISP network (the B.net servers can't be reached from any cloud). It mirrors the folder tree into Postgres incrementally (a full deep check takes ~3 s), fetches artwork, exports the library and pushes to the `gh-pages` branch only when something changed. History is squashed automatically so the repo never bloats.
* **Speed**: title pages load one ~20 KB data file. Sections, facets and search run in the browser. Images come straight from their CDNs.

## Run it yourself (Windows)

Prerequisites: Node 20+, PostgreSQL 13+.

```powershell
npm install
copy server\.env.example server\.env   # set DATABASE_URL; PUBLISH_ENABLED=true to publish
npm run setup:db                        # creates the app's DB user + database (asks for your postgres password)
npm run dev                             # local: API :4000 + web :5173 (live API mode)
```

| Command | What it does |
|---|---|
| `npm run dev` | Local app with hot reload (live API mode) |
| `npm run crawl -- full` | One-off sync (`quick` / `deep` / `full`, `--only tv-series,anime`) |
| `npm run publish:site` | Build + export + push the public site (`--dry` to just assemble it, `--force`) |
| `scripts/start-lumen.ps1` | Background mode used at log-on: server + sync + artwork + auto-publish, self-restarting |

Optional: a free **TMDB key** (`TMDB_API_KEY` in `server/.env`) gives better backdrops, plots and genres.

## Layout

```
server/   Express API, crawler (src/crawler), metadata (src/meta), exporter + publisher, SQL migrations
client/   React 19 + Vite + Tailwind v4 + TanStack Query + Motion; works against the API or static JSON
docs/     PLAN.md: architecture and design decisions
```

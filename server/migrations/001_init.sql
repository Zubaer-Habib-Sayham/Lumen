-- Reelhouse schema v1
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- One row per browsable section (English Movies, Anime, PC Games, ...). Synced from src/sections.js.
CREATE TABLE sections (
  id            serial PRIMARY KEY,
  slug          text UNIQUE NOT NULL,
  name          text NOT NULL,
  grp           text NOT NULL,              -- movies | series | sports | games | apps
  kind          text NOT NULL,              -- movie | series | sport | game | software | tutorial | show
  host          text NOT NULL,
  root_path     text NOT NULL,              -- URL-encoded href, trailing slash
  sort          int  NOT NULL DEFAULT 0,
  tagline       text,
  title_count   int  NOT NULL DEFAULT 0,
  total_size    bigint NOT NULL DEFAULT 0,
  last_sync_at  timestamptz,
  last_full_at  timestamptz,
  enabled       boolean NOT NULL DEFAULT true
);

-- A "title" = one movie / show / game / course folder (or a lone file at title level).
CREATE TABLE titles (
  id              bigserial PRIMARY KEY,
  section_id      int NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  path            text UNIQUE NOT NULL,     -- URL-encoded href on the source host
  is_dir          boolean NOT NULL DEFAULT true,
  raw_name        text NOT NULL,
  title           text NOT NULL,
  title_norm      text NOT NULL,            -- lowercase, alnum + spaces, for search
  sort_title      text NOT NULL,            -- without leading "the/a/an"
  year            int,
  year_end        int,
  bucket          text,                     -- parent grouping folder: "2024", "French-Language", "RAW"
  tags            text[] NOT NULL DEFAULT '{}',
  qualities       text[] NOT NULL DEFAULT '{}',
  added_at        timestamptz NOT NULL,     -- first time this title appeared on the source
  source_mtime    timestamptz,              -- folder mtime as of last listing
  latest_file_at  timestamptz,              -- newest file inside (new episodes)
  file_count      int NOT NULL DEFAULT 0,
  total_size      bigint NOT NULL DEFAULT 0,
  season_count    int NOT NULL DEFAULT 0,
  listed_at       timestamptz,              -- when we last listed its contents
  seen_at         timestamptz NOT NULL DEFAULT now(),
  meta_status     text NOT NULL DEFAULT 'pending',  -- pending | done | miss | skip
  meta_tries      int NOT NULL DEFAULT 0,
  meta_attempt_at timestamptz
);
CREATE INDEX titles_section_added ON titles (section_id, added_at DESC, id DESC);
CREATE INDEX titles_section_sort  ON titles (section_id, sort_title, id);
CREATE INDEX titles_section_year  ON titles (section_id, year DESC NULLS LAST, id DESC);
CREATE INDEX titles_added         ON titles (added_at DESC, id DESC);
CREATE INDEX titles_latest_file   ON titles (latest_file_at DESC NULLS LAST);
CREATE INDEX titles_meta_queue    ON titles (meta_status, added_at DESC) WHERE meta_status = 'pending';
CREATE INDEX titles_norm_trgm     ON titles USING gin (title_norm gin_trgm_ops);

CREATE TABLE files (
  id         bigserial PRIMARY KEY,
  title_id   bigint NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  path       text UNIQUE NOT NULL,
  name       text NOT NULL,
  rel_dir    text NOT NULL DEFAULT '',      -- folder inside the title, e.g. "Season-1"
  size       bigint,
  mtime      timestamptz,
  season     int,
  episode    int,
  quality    text,
  ext        text
);
CREATE INDEX files_title ON files (title_id, season NULLS FIRST, episode NULLS FIRST, name);

CREATE TABLE metadata (
  title_id     bigint PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
  provider     text NOT NULL,               -- tmdb | imdb | tvmaze | steam
  external_id  text,
  imdb_id      text,
  match_title  text,
  match_year   int,
  poster       text,
  backdrop     text,
  overview     text,
  genres       text[] NOT NULL DEFAULT '{}',
  rating       numeric(3,1),
  votes        int,
  cast_names   text,
  runtime      int,
  confidence   real,
  fetched_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX metadata_genres ON metadata USING gin (genres);

CREATE TABLE crawl_runs (
  id             bigserial PRIMARY KEY,
  mode           text NOT NULL,
  section_slug   text,
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  dirs_listed    int NOT NULL DEFAULT 0,
  titles_new     int NOT NULL DEFAULT 0,
  titles_removed int NOT NULL DEFAULT 0,
  files_seen     int NOT NULL DEFAULT 0,
  errors         int NOT NULL DEFAULT 0,
  error_sample   text
);

-- ---- Public phase (invite-only accounts). Unused while AUTH_MODE=off. ----
CREATE TABLE users (
  id            bigserial PRIMARY KEY,
  username      text UNIQUE NOT NULL,
  display_name  text,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'member',   -- member | admin
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE invites (
  code        text PRIMARY KEY,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  used_by     bigint REFERENCES users(id) ON DELETE SET NULL,
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE watchlist (
  user_id   bigint REFERENCES users(id) ON DELETE CASCADE,
  title_id  bigint REFERENCES titles(id) ON DELETE CASCADE,
  added_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, title_id)
);
CREATE TABLE watch_progress (
  user_id     bigint REFERENCES users(id) ON DELETE CASCADE,
  file_id     bigint REFERENCES files(id) ON DELETE CASCADE,
  position_s  int NOT NULL,
  duration_s  int,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, file_id)
);

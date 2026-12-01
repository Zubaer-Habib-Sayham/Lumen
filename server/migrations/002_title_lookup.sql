-- Fast "same film in another section?" lookups for metadata reuse.
CREATE INDEX IF NOT EXISTS titles_lower_title_year ON titles (lower(title), coalesce(year, 0));

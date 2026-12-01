-- Plots are fetched in a separate, slower lane (Wikipedia asks for polite, serial use).
ALTER TABLE metadata ADD COLUMN IF NOT EXISTS plot_tried boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS metadata_needs_plot ON metadata (title_id) WHERE overview IS NULL AND NOT plot_tried;

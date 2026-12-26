-- WASP v19.0.2 | OPT-IN D1 index migration. DO NOT auto-run on boot.
-- Verify a fresh database snapshot and D1 rows-written budget in staging first.
-- INDEX CREATION MAY BE EXPENSIVE for large libraries; schedule off-peak.
-- No tables, rows, audio, scanner caches or existing indexes are removed.
CREATE INDEX IF NOT EXISTS idx_v19_tracks_recent_id ON tracks(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_v19_tracks_artist_album_group ON tracks(LOWER(TRIM(artist)), LOWER(TRIM(album)));

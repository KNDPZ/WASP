-- WASP v19.1.0 OPTIONAL staged operator migration. NEVER execute on app startup.
-- BACK UP D1 FIRST. Test with a staging database before production.
-- D1 FTS5 external-content index; tracks rowid is SQLite's rowid, independent
-- of the text primary key tracks.id. All writes keep FTS synchronized.
CREATE VIRTUAL TABLE IF NOT EXISTS v19_track_search USING fts5(
  title,artist,album,content='tracks',content_rowid='rowid',tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER IF NOT EXISTS v19_track_search_ai AFTER INSERT ON tracks BEGIN
  INSERT INTO v19_track_search(rowid,title,artist,album)
  VALUES(new.rowid,new.title,new.artist,new.album);
END;
CREATE TRIGGER IF NOT EXISTS v19_track_search_ad AFTER DELETE ON tracks BEGIN
  INSERT INTO v19_track_search(v19_track_search,rowid,title,artist,album)
  VALUES('delete',old.rowid,old.title,old.artist,old.album);
END;
CREATE TRIGGER IF NOT EXISTS v19_track_search_au AFTER UPDATE OF title,artist,album ON tracks BEGIN
  INSERT INTO v19_track_search(v19_track_search,rowid,title,artist,album)
  VALUES('delete',old.rowid,old.title,old.artist,old.album);
  INSERT INTO v19_track_search(rowid,title,artist,album)
  VALUES(new.rowid,new.title,new.artist,new.album);
END;
-- Expensive once-only backfill: run with the new API DISABLED.
INSERT INTO v19_track_search(v19_track_search) VALUES('rebuild');
-- Readiness marker is last. If backfill fails, API will remain unavailable.
INSERT INTO settings(key,value) VALUES('v19_1_0_search_ready','1')
ON CONFLICT(key) DO UPDATE SET value=excluded.value;

-- Optional additive operator migration. Apply with HIVE_SEARCH disabled.
CREATE TABLE IF NOT EXISTS v19_hive_shards(peer_id TEXT NOT NULL, shard INTEGER NOT NULL, token TEXT NOT NULL, ready INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(peer_id,shard));
CREATE TABLE IF NOT EXISTS v19_hive_tracks(peer_id TEXT NOT NULL, shard INTEGER NOT NULL, remote_id TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, artists TEXT NOT NULL, album TEXT NOT NULL, duration REAL NOT NULL, track_no INTEGER NOT NULL, UNIQUE(peer_id,shard,remote_id));
CREATE INDEX IF NOT EXISTS v19_hive_identity ON v19_hive_tracks(peer_id,remote_id,shard);
CREATE VIRTUAL TABLE IF NOT EXISTS v19_hive_fts USING fts5(title,artist,artists,album,content='v19_hive_tracks',content_rowid='rowid',tokenize='unicode61 remove_diacritics 2');
CREATE TRIGGER IF NOT EXISTS v19_hive_track_ai AFTER INSERT ON v19_hive_tracks BEGIN
 INSERT INTO v19_hive_fts(rowid,title,artist,artists,album) VALUES(new.rowid,new.title,new.artist,new.artists,new.album);
END;
CREATE TRIGGER IF NOT EXISTS v19_hive_track_ad AFTER DELETE ON v19_hive_tracks BEGIN
 INSERT INTO v19_hive_fts(v19_hive_fts,rowid,title,artist,artists,album) VALUES('delete',old.rowid,old.title,old.artist,old.artists,old.album);
END;
-- Invalidation is transactional with the legacy snapshot. Old records cannot
-- be returned while a changed shard awaits indexing, even after flag rollback.
CREATE TRIGGER IF NOT EXISTS v19_hive_chunk_ai AFTER INSERT ON peer_catalogue_chunks WHEN new.kind='tracks' BEGIN
 INSERT INTO v19_hive_shards(peer_id,shard,token,ready) VALUES(new.peer_id,new.shard,lower(hex(randomblob(16))),0)
 ON CONFLICT(peer_id,shard) DO UPDATE SET token=excluded.token,ready=0;
 UPDATE settings SET value=lower(hex(randomblob(16))) WHERE key='v19_hive_revision';
END;
CREATE TRIGGER IF NOT EXISTS v19_hive_chunk_au AFTER UPDATE OF body ON peer_catalogue_chunks WHEN new.kind='tracks' AND old.body<>new.body BEGIN
 UPDATE v19_hive_shards SET token=lower(hex(randomblob(16))),ready=0 WHERE peer_id=new.peer_id AND shard=new.shard;
 UPDATE settings SET value=lower(hex(randomblob(16))) WHERE key='v19_hive_revision';
END;
CREATE TRIGGER IF NOT EXISTS v19_hive_chunk_ad AFTER DELETE ON peer_catalogue_chunks WHEN old.kind='tracks' BEGIN
 DELETE FROM v19_hive_tracks WHERE peer_id=old.peer_id AND shard=old.shard;
 DELETE FROM v19_hive_shards WHERE peer_id=old.peer_id AND shard=old.shard;
 UPDATE settings SET value=lower(hex(randomblob(16))) WHERE key='v19_hive_revision';
END;
INSERT OR IGNORE INTO v19_hive_shards(peer_id,shard,token) SELECT peer_id,shard,lower(hex(randomblob(16))) FROM peer_catalogue_chunks WHERE kind='tracks';
INSERT OR IGNORE INTO settings(key,value) VALUES('v19_hive_revision',lower(hex(randomblob(16))));
INSERT OR REPLACE INTO settings(key,value) VALUES('v19_hive_schema','1');

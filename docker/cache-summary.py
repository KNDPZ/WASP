"""Read only aggregate expiration counts. Never include URLs or keys in output."""
import json
from pathlib import Path
import sqlite3
import time
from contextlib import closing

now = int(time.time())
root = Path('/app/.wrangler/state/v3/cache/miniflare-CacheObject')
total = expired = 0
seen = False
for p in root.glob('*.sqlite'):
    if p.is_symlink():
        continue
    with closing(sqlite3.connect(p.as_uri()+'?mode=ro',uri=True,timeout=1)) as c:
        c.execute('PRAGMA trusted_schema=OFF')
        if c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_mf_entries'").fetchone():
            seen = True
            a,b = c.execute("""SELECT count(*),count(CASE WHEN
                (expiration BETWEEN 1000000000 AND ?) OR
                (expiration BETWEEN 1000000000000 AND ?) THEN 1 END)
                FROM _mf_entries""",(now,now*1000)).fetchone()
            total += a
            expired += b
print(json.dumps(dict(entries=total,expired=expired) if seen else {}))

"""WASP Docker cache maintenance. Run on the Docker host with sudo python3 -I."""
import argparse
import signal
import collections
import json
import math
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import time
from contextlib import closing
from urllib.parse import urlsplit
from urllib.request import urlopen

APP = 'wasp-v16-staging'
VOL = 'wasp_wasp-v16-local-state'
MOUNT = '/app/.wrangler/state'
ROUTES = {'/api/tracks','/api/playlists','/api/user-playlists','/api/site',
          '/api/entity-reactions','/api/track-reaction-counts','/api/recent-listens','/api/announcements'}
GIB = 1024**3

def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)

def direct(p):
    require(p.resolve(strict=True) == p, 'Unexpected link in state tree')
    return p

def connect(p, write=False):
    direct(p)
    require(p.is_file() and p.stat().st_nlink==1,'Unexpected database file')
    for suffix in ('-shm','-wal','-journal'):
        f = Path(str(p)+suffix)
        require(not f.is_symlink(), 'Unexpected SQLite sidecar link')
    conn = sqlite3.connect(p.as_uri()+('?mode=rw' if write else '?mode=ro'),uri=True,timeout=8)
    conn.execute('PRAGMA trusted_schema=OFF')
    return conn

def index(root):
    files = []
    for db in direct(root/'miniflare-CacheObject').glob('*.sqlite'):
        with closing(connect(db)) as c:
            if c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_mf_entries'").fetchone():
                files.append(db)
    require(len(files)==1,'Expected one Miniflare cache index')
    return files[0]

def expired(value,now):
    if type(value) not in (int,float) or not math.isfinite(value):
        return False
    if 10**12 <= value < 10**13:
        value /= 1000
    return 10**9 <= value < now-300

def inspect_cache(root,apply=False):
    db = index(root)
    paths = {}
    for p in direct(root/'default/blobs').rglob('*'):
        require(not p.is_symlink(),'Refusing linked cache paths')
        if p.is_file():
            require(p.name not in paths,'Duplicate blob basename')
            paths[p.name] = p
    with closing(connect(db,apply)) as c:
        if apply:
            c.execute('BEGIN IMMEDIATE')
        require(c.execute('PRAGMA quick_check').fetchall()==[('ok',)],'Cache index integrity failed')
        require(not c.execute("SELECT 1 FROM sqlite_master WHERE type='trigger'").fetchone(),'Unexpected cache triggers')
        rows = c.execute('SELECT key,blob_id,expiration FROM _mf_entries').fetchall()
        refs = collections.Counter(row[1] for row in rows)
        targets = []
        now = time.time()
        for key,blob,until in rows:
            if not isinstance(key,str) or not expired(until,now) or refs[blob]!=1 or blob not in paths:
                continue
            try:
                url = urlsplit(key)
            except ValueError:
                continue
            if url.scheme not in ('http','https') or url.path not in ROUTES:
                continue
            p = direct(paths[blob])
            st = p.stat()
            require(st.st_nlink==1 and p.is_file(),'Unexpected cache file type')
            targets.append((key,blob,until,p,st))
        size = sum(t[-1].st_size for t in targets)
        summary = collections.Counter()
        for key,_,_,_,st in targets:
            summary[urlsplit(key).path] += st.st_size
        for route,n in summary.most_common():
            print(route,round(n/GIB,3),'GiB')
        print('Indexed:',len(rows),'Eligible:',len(targets),'Eligible GiB:',round(size/GIB,3),flush=True)
        if not apply or not targets:
            return len(targets),size
        # Commit first. An interruption can leave an orphan but never a live
        # cache reference to a file deleted by this maintenance procedure.
        for key,blob,until,_,_ in targets:
            n = c.execute('DELETE FROM _mf_entries WHERE key=? AND blob_id=? AND expiration=?',
                          (key,blob,until)).rowcount
            require(n==1,'Index changed during transaction')
        remain = c.execute('SELECT count(*) FROM _mf_entries').fetchone()[0]
        require(remain==len(rows)-len(targets),'Unexpected index count')
        require(c.execute('PRAGMA quick_check').fetchall()==[('ok',)],'Post-delete integrity failed')
        c.commit()
        for _,_,_,p,st in targets:
            current = direct(p).stat()
            require(os.path.samestat(current,st) and current.st_size==st.st_size,'Blob changed')
            p.unlink()
        print('Removed expired cache files:',len(targets),'Remaining indexed:',remain)
        return len(targets),size

def catalogue(state):
    folder = direct(state/'v3/d1/miniflare-D1DatabaseObject')
    db, = [p for p in folder.glob('*.sqlite') if p.name!='metadata.sqlite']
    with closing(connect(db)) as c:
        require(c.execute('PRAGMA quick_check').fetchall()==[('ok',)],'D1 quick_check failed')
        counts = {name:c.execute('SELECT count(*) FROM '+name).fetchone()[0] for name in
                  ('tracks','playlists','user_accounts','user_playlists','peers','v19_hive_tracks')}
        require(counts['tracks']>0,'Unexpected empty catalogue')
        return counts

def docker(*args):
    return subprocess.check_output(['docker',*args],text=True).strip()

def check_version():
    with urlopen('http://127.0.0.1:8080/api/v19/status',timeout=8) as r:
        return json.load(r)['release']

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true',help='Briefly stop WASP and delete verified expired response entries')
    args = parser.parse_args()
    require(os.geteuid()==0,'Run with sudo python3 -I')
    host = os.getenv('DOCKER_HOST') or docker('context','inspect','--format','{{.Endpoints.docker.Host}}')
    require(host in ('unix:///var/run/docker.sock','unix:///run/docker.sock'),'Local Docker only')
    info = json.loads(docker('inspect',APP))[0]
    cid = info['Id']
    require(info['State']['Running'],'WASP must be running')
    volume = json.loads(docker('volume','inspect',VOL))[0]
    require(volume['Driver']=='local' and not volume.get('Options'),'Expected ordinary local Docker volume')
    src = Path(volume['Mountpoint'])
    require(src.name=='_data' and src.parent.name==VOL,'Unexpected volume path')
    require(any(m.get('Name')==VOL and m['Destination']==MOUNT and m['Source']==str(src)
                for m in info['Mounts']),'State volume mismatch')
    state = src.resolve(strict=True)
    cache = direct(state/'v3/cache')
    version = check_version()
    require(version in ('19.3.1b','19.3.1c'),'Unexpected WASP release')
    print('Release:',version,'Volume:',VOL,flush=True)
    if not args.apply:
        inspect_cache(cache)
        print('Preview only. No files deleted.')
        return
    def users():
        return docker('ps','--no-trunc','-q','--filter','volume='+VOL).splitlines()
    require(users()==[cid],'Volume in use by another container')
    before = shutil.disk_usage(state).free
    print('Stopping WASP. Keep this terminal open.',flush=True)
    try:
        docker('stop','--time','60',cid)
        require(not users() and docker('inspect','--format','{{.State.Status}}',cid)=='exited','Volume not idle')
        counts = catalogue(state)
        print('Before:',counts,flush=True)
        inspect_cache(cache,True)
        require(catalogue(state)==counts,'D1 record count mismatch')
        print('D1 integrity and original counts verified')
        print('Free-space change GiB:',round((shutil.disk_usage(state).free-before)/GIB,3))
    finally:
        print('Restarting WASP',flush=True)
        docker('start',cid)
    for _ in range(45):
        try:
            if check_version()==version:
                print('WASP status endpoint restored:',version)
                return
        except (OSError,ValueError,KeyError):
            pass
        time.sleep(2)
    raise RuntimeError('Check container startup manually. HTTP readiness not confirmed.')

if __name__=='__main__':
    def interrupted(signum, frame):
        raise KeyboardInterrupt('Maintenance interrupted')
    signal.signal(signal.SIGHUP,interrupted)
    signal.signal(signal.SIGTERM,interrupted)
    main()

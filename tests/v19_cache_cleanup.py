import argparse
import contextlib
import importlib.util
from pathlib import Path
import sqlite3
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('care',Path(__file__).resolve().parents[1]/'scripts/wasp-cache-care.py')
care=importlib.util.module_from_spec(spec)
spec.loader.exec_module(care)

class CacheTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name).resolve()/'v3/cache'
        self.blobs=self.root/'default/blobs'
        self.blobs.mkdir(parents=True)
        self.db=self.root/'miniflare-CacheObject/index.sqlite'
        self.db.parent.mkdir()
        self.other=self.root.parent/'r2'
        self.other.mkdir()
        (self.other/'music').write_bytes(b'keep')
        old=int(time.time())-1000
        self.rows=[('tracks','a',old*1000),('playlists','b',old),
                   ('user-playlists','c',old+99999),('tracks','d',None),
                   ('tracks','e',old),('site','e',old+99999),('admin','f',old),
                   ('site','g',old+999),('tracks','missing',old),('tracks','s',0)]
        with contextlib.closing(sqlite3.connect(self.db)) as c:
            c.execute('create table _mf_entries(key text,blob_id text,expiration integer,metadata text)')
            for i,(route,blob,expiry) in enumerate(self.rows):
                c.execute('insert into _mf_entries values(?,?,?,null)',('https://fixture.test/api/'+route+'?v='+str(i),blob,expiry))
                if blob!='missing':(self.blobs/blob).write_bytes(b'123')
            c.commit()
        (self.blobs/'orphan').write_bytes(b'keep')

    def test_preview_and_apply(self):
        self.assertEqual(care.inspect_cache(self.root),(2,6))
        self.assertTrue((self.blobs/'a').exists())
        self.assertEqual(care.inspect_cache(self.root,True),(2,6))
        self.assertEqual(care.inspect_cache(self.root,True),(0,0))
        self.assertEqual({p.name for p in self.blobs.iterdir()},set('cdefgs')|{'orphan'})
        self.assertEqual((self.other/'music').read_bytes(),b'keep')
        with contextlib.closing(sqlite3.connect(self.db)) as c:
            self.assertEqual(c.execute('select count(*) from _mf_entries').fetchone()[0],8)

    def test_symlink(self):
        (self.blobs/'a').unlink()
        (self.blobs/'a').symlink_to(self.other/'music')
        with self.assertRaises(RuntimeError):care.inspect_cache(self.root,True)
        self.assertTrue((self.blobs/'b').exists())

    def test_trigger(self):
        with contextlib.closing(sqlite3.connect(self.db)) as c:
            c.execute("create trigger stop before delete on _mf_entries begin select 1; end")
        with self.assertRaises(RuntimeError):care.inspect_cache(self.root,True)
        self.assertTrue((self.blobs/'a').exists())

    def test_restart_on_failure(self):
        state=self.root.parents[1]
        vol=state/'wasp_wasp-v16-local-state'/'_data'
        vol.mkdir(parents=True)
        (vol/'v3/cache').mkdir(parents=True)
        calls=[]
        def mock(*args):
            import json
            calls.append(args)
            return {'inspect':json.dumps([dict(Id='id',State=dict(Running=True),Mounts=[dict(Name=care.VOL,Source=str(vol),Destination=care.MOUNT)])]),
                    'volume':json.dumps([dict(Driver='local',Mountpoint=str(vol))]),
                    'context':'unix:///var/run/docker.sock','ps':'id' if ('stop','--time','60','id') not in calls else '',
                    'stop':'','start':''}.get(args[0],'') if '--format' not in args or args[0]=='context' else 'exited'
        with patch.object(care,'docker',mock),patch.object(care,'check_version',return_value='19.3.1c'),patch.object(care.os,'geteuid',return_value=0),patch.object(care,'catalogue',side_effect=RuntimeError('failed integrity')),patch.object(sys,'argv',['care','--apply']),patch.dict(care.os.environ,{'DOCKER_HOST':'unix:///var/run/docker.sock'}):
            with self.assertRaisesRegex(RuntimeError,'failed integrity'):care.main()
        self.assertEqual(calls[-1],('start','id'))

if __name__=='__main__':unittest.main()

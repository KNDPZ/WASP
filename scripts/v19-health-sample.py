"""Read-only Docker cgroup and state samples. Run inside the WASP container."""
import argparse
import json
import os
import time
from pathlib import Path
from datetime import datetime, timezone

parser=argparse.ArgumentParser()
parser.add_argument('--samples',type=int,default=3,choices=range(1,11))
parser.add_argument('--interval',type=int,default=10)
args=parser.parse_args()
if not 1<=args.interval<=300:
    parser.error('interval must be between 1 and 300 seconds')
root=Path('/app/.wrangler/state')
cg=Path('/sys/fs/cgroup')
def cpu():
    try:
        return int(dict(line.split() for line in (cg/'cpu.stat').read_text().splitlines())['usage_usec'])/1e6
    except (KeyError,ValueError,OSError):
        return None
def memory():
    try:
        return round(int((cg/'memory.current').read_text())/2**20,1)
    except (ValueError,OSError):
        return None
def size(folder):
    if not folder.is_dir():
        return None
    total=0
    def fail(e):
        raise e
    try:
        for path,_,files in os.walk(folder,onerror=fail):
            for file in files:
                try:
                    total+=(Path(path)/file).lstat().st_blocks*512
                except FileNotFoundError:
                    continue
    except OSError:
        return None
    return round(total/2**20,2)
def stamp():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')
if __name__=='__main__':
    for _ in range(args.samples):
        before=cpu()
        start=time.monotonic()
        time.sleep(args.interval)
        after=cpu()
        usage=None if None in (before,after) else round(100*(after-before)/(time.monotonic()-start),2)
        print(json.dumps(dict(utc=stamp(),cpu_percent=usage,memory_current_MiB=memory())),flush=True)
    storage={key+'_MiB':size(root/'v3'/key) for key in ['cache','observability','d1','r2']}
    if root.is_dir():
        stats=os.statvfs(root)
        storage['available_GiB']=round(stats.f_bavail*stats.f_frsize/2**30,2)
    print(json.dumps(dict(utc=stamp(),**storage)),flush=True)

"""Read-only comparative timings. Uses public endpoints without cookies."""
import argparse
import http.client
import math
import statistics
import time
from urllib.parse import urlsplit

def target(text):
    u=urlsplit(text)
    if u.scheme not in ('http','https') or not u.hostname or u.username or u.password or u.path not in ('','/') or u.query or u.fragment:
        raise argparse.ArgumentTypeError('Specify an HTTP(S) origin only')
    return u

def compare(args):
    data={}
    failures=0
    for i in range(args.samples):
        for name,origin in [('direct',args.direct),('bridge',args.bridge)][::(-1 if i%2 else 1)]:
            cls=http.client.HTTPSConnection if origin.scheme=='https' else http.client.HTTPConnection
            conn=cls(origin.hostname,origin.port,timeout=12)
            try:
                for path in ['/api/v19/status','/api/v19/bootstrap?limit=12','/api/site']:
                    for coding in ['identity','gzip']:
                        t=time.perf_counter()
                        conn.request('GET',path,headers={'Accept-Encoding':coding,'Cache-Control':'no-cache'})
                        response=conn.getresponse()
                        headers=time.perf_counter()
                        size=len(response.read(1048577))
                        elapsed=time.perf_counter()-t
                        if response.status!=200 or size>1048576 or 'application/json' not in response.getheader('Content-Type',''):
                            raise ValueError('unexpected status/type/size, HTTP '+str(response.status))
                        actual=response.getheader('Content-Encoding','identity')
                        key=(name,path,coding,actual)
                        data.setdefault(key,[]).append((1000*(headers-t),1000*elapsed,size))
            except (OSError,http.client.HTTPException,ValueError) as exc:
                failures+=1
                print(name,'sample',i+1,path,type(exc).__name__)
            finally:
                conn.close()
        if i+1<args.samples:time.sleep(1)
    print('route path requested actual n median_headers_ms median_total_ms p95_total_ms median_body_bytes')
    for k,rows in sorted(data.items()):
        head,total,size=zip(*rows)
        print(*k,len(rows),round(statistics.median(head),1),round(statistics.median(total),1),
              round(sorted(total)[math.ceil(len(rows)*.95)-1],1),statistics.median(size))
    if failures:raise SystemExit('Incomplete sessions: '+str(failures))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('direct',type=target)
    p.add_argument('bridge',type=target)
    p.add_argument('--samples',default=5,type=int,choices=range(1,31))
    compare(p.parse_args())

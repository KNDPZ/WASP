import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';

function fixture(){
  const sqlite=new DatabaseSync(':memory:');let liveReads=0,recentReads=0;
  class Q{
    constructor(sql,values=[]){this.sql=sql;this.values=values;}
    bind(...values){return new Q(this.sql,values);}
    async run(){const r=sqlite.prepare(this.sql).run(...this.values);return {meta:{changes:r.changes}};}
    async first(){if(this.sql.includes('FROM active_streams WHERE expires_at>'))liveReads++;return sqlite.prepare(this.sql).get(...this.values)||null;}
    async all(){if(this.sql.includes('FROM active_streams WHERE expires_at>'))liveReads++;if(this.sql.includes('FROM recent_listens r'))recentReads++;return {results:sqlite.prepare(this.sql).all(...this.values)};}
  }
  const DB={prepare:sql=>new Q(sql),batch:qs=>Promise.all(qs.map(q=>q.run()))};
  const env={DB,MUSIC:{get:async()=>null,put:async()=>{}},ASSETS:{fetch:async()=>new Response('missing',{status:404})}};
  const req=async(path,method='GET',data)=>{
    const response=await worker.fetch(new Request('https://wasp.example'+path,{method,
      ...(data?{headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{})}),env,{});
    return {status:response.status,data:await response.json()};
  };
  return {sqlite,env,req,stats:()=>({liveReads,recentReads})};
}
test('18.6 Worker coalesces live reads and invalidates immediately on playback start and stop',async()=>{
 const {sqlite,req,stats}=fixture();
 await req('/api/tracks');
 let first=await req('/api/active-streams?summary=1');
 assert.equal(first.data.listener_count,0);
 const before=stats().liveReads;
 for(let i=0;i<6;i++)await req('/api/active-streams?summary=1');
 assert.equal(stats().liveReads,before,'repeated viewer requests share same short-lived count');
 sqlite.prepare('INSERT INTO tracks(id,title,artist,album,created_at) VALUES(?,?,?,?,?)').run('x','Song','Band','Album',Date.now());
 const session='55555555-5555-4555-8555-555555555555';
 assert.equal((await req('/api/active-streams','POST',{session_id:session,action:'playing',track_id:'x'})).status,200);
 first=await req('/api/active-streams?summary=1');
 assert.equal(first.data.listener_count,1,'POST invalidates short cache');
 assert.equal(first.data.tracks[0].listeners,1);
 await req('/api/active-streams','POST',{session_id:session,action:'stop'});
 first=await req('/api/active-streams?summary=1');
 assert.equal(first.data.listener_count,0,'stop invalidates cached count');
 sqlite.close();
});
test('18.6 confirmed recent listens use shared in-isolate short cache',async()=>{
 const {sqlite,req,stats}=fixture();await req('/api/tracks');
 assert.equal((await req('/api/recent-listens')).status,200);
 const prior=stats().recentReads;
 for(let i=0;i<5;i++)await req('/api/recent-listens');
 assert.equal(stats().recentReads,prior);
 sqlite.close();
});

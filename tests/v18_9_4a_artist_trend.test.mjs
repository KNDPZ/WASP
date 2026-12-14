import test from 'node:test';
import assert from 'node:assert/strict';
import {artistTrendPeriod,assembleArtistTrend,artistListeningTrend} from '../src/artist-listening-trend.js';
import {trendGeometry} from '../public/artist-trend-geometry.mjs';
const t=Date.UTC(2026,11,14,1,0);
test('exactly 12 month labels, including current month',()=>{
  const p=artistTrendPeriod(t);
  assert.equal(p.months.length,12);
  assert.deepEqual(p.months.map(x=>x.key),[
    '2026-01','2026-02','2026-03','2026-04','2026-05','2026-06',
    '2026-07','2026-08','2026-09','2026-10','2026-11','2026-12']);
});
test('fills unrecorded days with zero but never invents future listens',()=>{
  const a=assembleArtistTrend('ATEEZ',[{day:'2026-11-02',plays:9},{day:'2026-12-14',plays:3}],t);
  assert.equal(a.days.find(x=>x.date==='2026-11-02').plays,9);
  assert.equal(a.days.find(x=>x.date==='2026-11-03').plays,0);
  assert.equal(a.days.at(-1).date,'2026-12-14');
  assert.equal(a.totalPlays,12);
});
test('geometry returns a line and a translucent fill path',()=>{
  const a=assembleArtistTrend('ATEEZ',[{day:'2026-11-02',plays:9}],t);
  const g=trendGeometry(a);
  assert.match(g.line,/^M/);assert.match(g.area,/ Z$/);
});
test('API queries day counts bounded to twelve months and uses bind parameters',async()=>{
  const calls=[];
  const DB={prepare(sql){return {bind(...args){calls.push({sql,args});return {
    async first(){return null;},async all(){return {results:[{day:'2026-11-02',plays:2}]};},async run(){return {success:true};}
  };}};}};
  const response=await artistListeningTrend({DB},new URL('https://wasp.test/api/telemetry?artist=ATEEZ'),{now:t});
  assert.equal(response.status,200);const data=await response.json();
  assert.equal(data.months.length,12);assert.equal(data.totalPlays,2);
  assert(calls.some(x=>x.sql.includes('FROM telemetry_events')&&x.args.includes('ATEEZ')));
});
test('invalid artist inputs fail without querying the database',async()=>{
  let used=false;const DB={prepare(){used=true;throw Error('unexpected');}};
  const r=await artistListeningTrend({DB},new URL('https://wasp.test/api/telemetry?artist='),{now:t});
  assert.equal(r.status,400);assert.equal(used,false);
});

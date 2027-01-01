// WASP v19.1.1b: ADMIN-ONLY, READ-ONLY production activation diagnostics.
// No DDL, DML, scans, index backfill, network calls, secrets, or cache writes.
import {hiveSchemaReady,hiveState} from './v19-hive.js';
import {inspectV19Indexes} from './v19-indexes.js';
import {inspectV19Search} from './v19-search.js';
import {v19Configuration} from './v19-performance.js';

const safeBoolean = value => value === true;
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{
  'content-type':'application/json; charset=utf-8',
  'cache-control':'private, no-store',
  'pragma':'no-cache',
  'x-content-type-options':'nosniff'
}});

// This report only checks structural prerequisites, never claims end-to-end
// data correctness, backup integrity, recovery readiness or live approval.
export async function inspectV19Activation(DB,env={}){
  const flags=v19Configuration(env);
  const [catalogue,search]=await Promise.allSettled([
    inspectV19Indexes(DB),inspectV19Search(DB)
  ]);
  const catalogueCheck=catalogue.status==='fulfilled'
    ? {checked:true,installed:safeBoolean(catalogue.value.ready),
       missing:[...catalogue.value.missing]} : {checked:false,installed:false,missing:[]};
  const searchCheck=search.status==='fulfilled'
    ? {checked:true,installed:safeBoolean(search.value.ready),
       missing:[...search.value.missing]} : {checked:false,installed:false,missing:[]};
  const schemaReady=catalogueCheck.installed&&searchCheck.installed;
  const flagSetup={forceLegacy:flags.forceLegacy,
    fastHomeResilience:flags.features.fastHomeResilience.enabled,
    instantLibrary:flags.features.instantLibrary.enabled,
    radio:flags.features.radio.enabled,
    hardening:flags.features.hardening.enabled,
    peerRecovery:flags.features.peerRecovery.enabled,
    richDetails:flags.features.richDetails.enabled,
    collections:flags.features.collections.enabled,
    frontendAssets:flags.features.frontendAssets.enabled,
    networkPolish:flags.features.networkPolish.enabled,
    queryApis:flags.features.queryApis.enabled,
    searchApis:flags.features.searchApis.enabled,
    fastHome:flags.features.fastHome.enabled};
  let hive={enabled:flags.features.hiveSearch.enabled,installed:false,indexedPeers:0};
  if(flags.features.hiveSearch.enabled){
    try{
      hive.installed=await hiveSchemaReady(DB);
      if(hive.installed){
        const state=await hiveState(DB);
        const counts=await DB.prepare('SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN ready=0 THEN 1 ELSE 0 END),0) AS pending FROM v19_hive_shards').first();
        hive={...hive,indexedPeers:state.peers.length,totalShards:Number(counts.total),pendingShards:Number(counts.pending)};
      }
    }catch{hive.checked=false;}
  }
  return {
    schema:1,release:'19.3.1i',checkType:'read-only',
    database:{catalogueIndexes:catalogueCheck,searchIndex:searchCheck,hiveIndex:hive},
    flags:flagSetup,
    structureReadyForControlledTests:schemaReady,
    activeFastHome:schemaReady&&flags.features.fastHome.enabled,
    fullValidationComplete:false,
    productionApproved:false,
    remainingChecks:[
      'Verified recoverable backup of the actual database and Docker deployment',
      'Real query semantics and delist policy tests on the actual database',
      'D1 or SQLite read limits, latency and index-backfill costs',
      'Authenticated browser playback, queue restoration and HIVE fallback',
      'Feature-disable and previous-image rollback rehearsal'
    ]
  };
}

// Reuses the already-established WASP session role (checked by caller).
// A forbidden caller MUST NOT trigger even a schema query.
export async function v19ActivationReadinessResponse(DB,env,{admin=false}={}){
  if(!admin)return json({error:'Administrator required'},403);
  if(!DB)return json({error:'Database unavailable'},503);
  try{return json(await inspectV19Activation(DB,env));}
  catch{return json({error:'Read-only readiness check unavailable'},503);}
}

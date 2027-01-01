import {telemetrySections,parseSections,userListeningSnapshot} from './social-listening.js';
// WASP v18.10.0c — public user profiles, optional biography only.
// User secrets and private playlists are never returned in public responses.
const seenSchemas = new WeakSet();
export const MAX_SOCIAL_BIO = 500;
export const MAX_SOCIAL_AVATAR = 2 * 1024 * 1024;
const reply = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
const forbidden = () => reply({error:'Sign in to manage your profile.'},401);
const own = auth => auth?.role === 'user' && auth?.user_id && auth.user_id !== '__wasp_admin__';
const flag = (v, fallback=0) => typeof v === 'boolean' ? Number(v) : (v === 1 || v === 0 ? v : fallback);
export function socialBio(value) {
  const bio = String(value ?? '').replace(/\r\n?/g,'\n').trim();
  if(bio.length>MAX_SOCIAL_BIO)throw Error('Bio must be 500 characters or fewer.');
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(bio))throw Error('Bio contains unsupported control characters.');
  return bio;
}
export function validAvatar(type, bytes) {
  const b=new Uint8Array(bytes), t=String(type||'').split(';')[0].toLowerCase();
  if(!b.length || b.length>MAX_SOCIAL_AVATAR)return false;
  if(t==='image/png')return b.length>8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n);
  if(t==='image/jpeg')return b.length>4&&b[0]===255&&b[1]===216&&b[2]===255;
  if(t==='image/webp')return b.length>12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';
  return false;
}
export async function ensureSocialSchema(DB){
  if(seenSchemas.has(DB))return;
  await DB.prepare(`CREATE TABLE IF NOT EXISTS user_social_profiles (
    user_id TEXT PRIMARY KEY, bio TEXT NOT NULL DEFAULT '', avatar_v INTEGER NOT NULL DEFAULT 0,
    discoverable INTEGER NOT NULL DEFAULT 1, show_bio INTEGER NOT NULL DEFAULT 1,
    show_avatar INTEGER NOT NULL DEFAULT 1, show_playlists INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL DEFAULT 0)`).run();
  // Both columns are added in place. Legacy avatar and playlist visibility is unchanged.
  for(const statement of [
    "ALTER TABLE user_social_profiles ADD COLUMN show_telemetry INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user_social_profiles ADD COLUMN telemetry_sections TEXT NOT NULL DEFAULT '{}'"
  ])try{await DB.prepare(statement).run();}catch(e){if(!/duplicate column|already exists/i.test(String(e.message)))throw e;}
  seenSchemas.add(DB);
}
async function profileRow(DB,id){
  return await DB.prepare(`SELECT u.id,u.username,p.bio,p.avatar_v,p.discoverable,p.show_bio,p.show_avatar,p.show_playlists,p.show_telemetry,p.telemetry_sections
    FROM user_accounts u LEFT JOIN user_social_profiles p ON p.user_id=u.id WHERE u.id=?`).bind(id).first();
}
const avatarUrl = row => Number(row?.avatar_v)>0 ? `/social/avatar/${encodeURIComponent(row.id)}?v=${Number(row.avatar_v)}` : null;
async function counts(DB,id){
  const v=await DB.prepare(`SELECT COUNT(*) AS total,
    SUM(CASE WHEN is_public=1 THEN 1 ELSE 0 END) AS public_count,
    SUM(CASE WHEN is_public=0 THEN 1 ELSE 0 END) AS private_count
    FROM user_playlists WHERE user_id=?`).bind(id).first();
  return {public_playlists:Number(v?.public_count)||0,private_playlists:Number(v?.private_count)||0};
}
export async function socialApi(req,env,url,auth){
  const {pathname:path,searchParams}=url,m=req.method,DB=env.DB;
  if(!path.startsWith('/api/social/'))return null;
  if(m!=='GET'&&m!=='POST'&&m!=='PUT'&&m!=='DELETE')return reply({error:'Method not allowed.'},405);
  await ensureSocialSchema(DB);
  if(path==='/api/social/me'){
    if(!own(auth))return forbidden();
    if(m==='GET'){
      const row=await profileRow(DB,auth.user_id);if(!row)return reply({error:'Account not found.'},404);
      return reply({id:row.id,username:row.username,bio:row.bio||'',avatar_url:avatarUrl(row),
        discoverable:true,show_bio:row.show_bio!==0,show_avatar:true,show_playlists:true,show_telemetry:row.show_telemetry===1,telemetry_sections:parseSections(row.telemetry_sections),...await counts(DB,row.id)});
    }
    if(m!=='PUT')return reply({error:'Method not allowed.'},405);
    const b=await req.json().catch(()=>null);if(!b || typeof b!=='object'||Array.isArray(b))return reply({error:'Invalid profile details.'},400);
    let bio;try{bio=socialBio(b.bio);}catch(e){return reply({error:e.message},400);}
    // The only user-controlled public-profile visibility preference is the bio.
    // Old discoverable/show_avatar/show_playlists columns are retained for safe upgrades,
    // but are no longer consulted or writable through this endpoint.
    const showBio=flag(b.show_bio,1);
    const showTelemetry=flag(b.show_telemetry,0);
    const sections=telemetrySections(b.telemetry_sections);
    await DB.prepare(`INSERT INTO user_social_profiles(user_id,bio,show_bio,show_telemetry,telemetry_sections,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio,
      show_bio=excluded.show_bio,show_telemetry=excluded.show_telemetry,
      telemetry_sections=excluded.telemetry_sections,updated_at=excluded.updated_at`)
      .bind(auth.user_id,bio,showBio,showTelemetry,JSON.stringify(sections),Date.now()).run();
    return reply({ok:true});
  }
  if(path==='/api/social/me/telemetry' && m==='GET'){
    if(!own(auth))return forbidden();
    // Owners may preview every section without publishing any of it.
    return reply({telemetry:await userListeningSnapshot(DB,auth.user_id,
      Object.fromEntries(Object.keys(telemetrySections({})).map(k=>[k,true]))) });
  }
  if(path==='/api/social/me/avatar'){
    if(!own(auth))return forbidden();
    if(m==='DELETE'){
      await env.MUSIC.delete(`social/avatar/${auth.user_id}`);
      await DB.prepare(`INSERT INTO user_social_profiles(user_id,avatar_v,updated_at) VALUES(?,0,?)
        ON CONFLICT(user_id) DO UPDATE SET avatar_v=0,updated_at=excluded.updated_at`).bind(auth.user_id,Date.now()).run();
      return reply({ok:true});
    }
    if(m!=='PUT')return reply({error:'Method not allowed.'},405);
    const type=String(req.headers.get('content-type')||'').split(';')[0].toLowerCase();
    if(!['image/jpeg','image/png','image/webp'].includes(type))return reply({error:'Choose a JPEG, PNG or WebP picture.'},415);
    if(Number(req.headers.get('content-length'))>MAX_SOCIAL_AVATAR)return reply({error:'Picture must be 2 MB or smaller.'},413);
    const body=await req.arrayBuffer();if(body.byteLength>MAX_SOCIAL_AVATAR)return reply({error:'Picture must be 2 MB or smaller.'},413);
    if(!validAvatar(type,body))return reply({error:'Invalid image data.'},415);
    await env.MUSIC.put(`social/avatar/${auth.user_id}`,body,{httpMetadata:{contentType:type}});
    const v=Date.now();
    await DB.prepare(`INSERT INTO user_social_profiles(user_id,avatar_v,updated_at) VALUES(?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET avatar_v=excluded.avatar_v,updated_at=excluded.updated_at`).bind(auth.user_id,v,v).run();
    return reply({ok:true,avatar_url:`/social/avatar/${encodeURIComponent(auth.user_id)}?v=${v}`});
  }
  if(path==='/api/social/contributors' && m==='GET'){
    const result=await DB.prepare(`SELECT u.id,u.username,CASE WHEN p.show_avatar=0 THEN 0 ELSE p.avatar_v END AS avatar_v,count(*) AS public_playlists
      FROM user_playlists l JOIN user_accounts u ON u.id=l.user_id
      LEFT JOIN user_social_profiles p ON p.user_id=u.id WHERE l.is_public=1
      GROUP BY u.id ORDER BY public_playlists DESC,u.username COLLATE NOCASE,u.id LIMIT 30`).all();
    return reply({users:result.results.map(r=>({id:r.id,username:r.username,
      avatar_url:avatarUrl(r),public_playlists:r.public_playlists}))});
  }
  if(path==='/api/social/users' && m==='GET'){
    const q=(searchParams.get('query')||'').trim().slice(0,48);
    if(q.length<2)return reply({users:[]});
    const pattern='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
    // Search all accounts, including legacy profiles disabled before this update
    // and accounts that have never opened the Bio editor.
    const result=await DB.prepare(`SELECT u.id,u.username,p.bio,p.avatar_v,p.show_bio
      FROM user_accounts u LEFT JOIN user_social_profiles p ON p.user_id=u.id
      WHERE u.username LIKE ? ESCAPE '\\' COLLATE NOCASE
      ORDER BY (u.username = ? COLLATE NOCASE) DESC,u.username COLLATE NOCASE LIMIT 25`).bind(pattern,q).all();
    return reply({users:(result.results||[]).map(r=>({id:r.id,username:r.username,
      bio:r.show_bio===0?'':r.bio||'',avatar_url:avatarUrl(r)}))});
  }
  const match=path.match(/^\/api\/social\/profiles\/([0-9a-f-]{36})$/i);
  if(match&&m==='GET'){
    const row=await profileRow(DB,match[1]);
    if(!row)return reply({error:'Profile not available.'},404);
    // Only the public subset is ever queried. Never return private playlist IDs
    // or counts to another user, even if legacy visibility flags were disabled.
    const result=await DB.prepare(`SELECT id,name,cover_v,cover_mode FROM user_playlists
      WHERE user_id=? AND is_public=1 ORDER BY created_at DESC LIMIT 100`).bind(row.id).all();
    const playlists=(result.results||[]).map(p=>({id:p.id,name:p.name,
      cover_url:p.cover_v&&p.cover_mode!=='mosaic'?`/art/user-playlist/${p.id}?v=${p.cover_v}`:null}));
    const publicCount=(await counts(DB,row.id)).public_playlists;
    const sections=parseSections(row.telemetry_sections);
    const visible=row.show_telemetry===1;
    return reply({id:row.id,username:row.username,bio:row.show_bio===0?'':row.bio||'',
      avatar_url:avatarUrl(row),public_playlists:publicCount,playlists,
      ...(visible?{telemetry:await userListeningSnapshot(DB,row.id,sections)}:{})});
  }
  return reply({error:'Not found.'},404);
}
export async function socialAvatar(req,env,url,auth){
  const match=url.pathname.match(/^\/social\/avatar\/([0-9a-f-]{36})$/i);
  if(!match)return null;
  if(req.method!=='GET'&&req.method!=='HEAD')return new Response(null,{status:405});
  await ensureSocialSchema(env.DB);
  const row=await profileRow(env.DB,match[1]);
  // Avatar privacy toggles no longer apply. Profile photos are public to all
  // visitors, while the write/delete API remains restricted to the owner.
  if(!row || !(Number(row.avatar_v)>0))
    return new Response('Not found',{status:404,headers:{'cache-control':'no-store'}});
  const object=await env.MUSIC.get('social/avatar/'+row.id);
  if(!object)return new Response('Not found',{status:404,headers:{'cache-control':'no-store'}});
  const headers=new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff'});
  object.writeHttpMetadata(headers);
  return new Response(req.method==='HEAD'?null:object.body,{headers});
}

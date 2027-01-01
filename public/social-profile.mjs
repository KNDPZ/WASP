// WASP 18.10.3 — public profiles, owner-first listening view and opt-in telemetry.
// No playback state is touched; public responses remain server-side filtered.
const escapeText = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const placeholder=(username='')=>`<span class="social-avatar-placeholder" aria-hidden="true">${escapeText([...String(username||'U')][0]?.toUpperCase()||'U')}</span>`;
const avatar=(url,username,cls='')=>`<div class="social-avatar ${cls}">${url?`<img src="${escapeText(url)}" alt="${escapeText(username)} profile picture" loading="lazy">`:placeholder(username)}</div>`;
async function json(res){const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'Request failed.');return data;}
const notice=(parent,message,error=false)=>{const n=parent.querySelector('[data-social-status]');if(n){n.textContent=message;n.classList.toggle('err',error);}};
const metricNames={top_artists:'Top 13 artists',top_albums:'Top 13 albums',top_tracks:'Top 20 songs',recent_tracks:'20 recent listens',top_genres:'Top 5 genres',listening_clock:'Listening clock',hearted:'Hearted songs',starred:'Starred items'};
const percent=(v,max)=>Math.max(2,Math.round(100*Number(v||0)/Math.max(1,max)));
const musicLink=(type,name,artist='')=>{
  if(type==='artist')return '#artist/'+encodeURIComponent(name||'');
  if(type==='album')return '#album/'+encodeURIComponent(artist||'')+'/'+encodeURIComponent(name||'');
  return '';
};
function art(item){const url=item.cover_url;return url?`<img src="${escapeText(url)}" alt="" loading="lazy">`:'<span aria-hidden="true" class="social-art-fallback">♫</span>';}
function musicMosaic(rows,kind){
  if(!rows?.length)return '<p class="muted social-none">No confirmed listening data in this section yet.</p>';
  return `<div class="social-mosaic">${rows.map((x,i)=>{
    const title=x.name||x.title||'Unknown',link=musicLink(kind,title,x.artist);
    return `<div class="social-mosaic-tile ${i===0?'social-tile-primary':''}">
      ${link?`<a href="${escapeText(link)}" aria-label="Open ${escapeText(title)}">`:'<div>'}
      ${art(x)}<span class="social-mosaic-caption"><strong>${escapeText(title)}</strong><small>${escapeText(x.artist||'')}${x.artist?' · ':''}${Number(x.plays)||0} plays</small></span>
      ${link?'</a>':'</div>'}</div>`;
  }).join('')}</div>`;
}
function musicList(rows,kind,{scroll=false}={}){
  if(!rows?.length)return '<p class="muted social-none">No items available yet.</p>';
  const max=rows[0]?.plays||1;
  return `<div class="social-music-list${scroll?' social-music-scroll':''}"${scroll?' tabindex="0" aria-label="Scroll to see up to 20 songs"':''}>${rows.map((x,i)=>{
    const title=x.title||x.name||x.key||'Unknown';
    return `<div class="social-music-line"><span class="social-list-rank">${i+1}</span>
      <span class="social-list-art">${art(x)}</span><span class="social-list-label"><strong>${escapeText(title)}</strong><small>${escapeText(x.artist||x.type||'')}${x.played_at?' · '+new Date(Number(x.played_at)).toLocaleDateString():''}</small></span>
      ${kind==='rank'?`<span class="social-line-count" style="--ratio:${percent(x.plays,max)}%">${Number(x.plays)||0} plays</span>`:kind==='stars'?`<span class="social-stars" aria-label="${Number(x.stars)||0} stars">★ ${Number(x.stars)||0}</span>`:''}</div>`;
  }).join('')}</div>`;
}
// Same 24-segment annular geometry and busiest-hour calculation as /#top/telemetry.
function anglePoint(cx,cy,r,angle){const rad=angle*Math.PI/180;return [cx+r*Math.cos(rad),cy+r*Math.sin(rad)];}
function annularPath(cx,cy,inside,outside,start,end){
  const a=anglePoint(cx,cy,outside,start),b=anglePoint(cx,cy,outside,end),c=anglePoint(cx,cy,inside,end),d=anglePoint(cx,cy,inside,start);
  return `M${a.join(',')} A${outside},${outside} 0 0 1 ${b.join(',')} L${c.join(',')} A${inside},${inside} 0 0 0 ${d.join(',')} Z`;
}
function clockView(hours){
  if(!Array.isArray(hours)||hours.length!==24)return '<p class="muted">No listening-clock data yet.</p>';
  const counts=hours.map(x=>Math.max(0,Number(x)||0)),max=Math.max(1,...counts),total=counts.reduce((a,b)=>a+b,0),busiest=counts.indexOf(Math.max(...counts));
  const sectors=counts.map((v,i)=>{
    const start=-90+i*15,depth=v>0?32*(.3+.7*v/max):0;
    const path=annularPath(160,150,78,78+depth,start+1,start+14);
    return `<path class="social-clock-sector ${v?'has-plays':'no-plays'}" tabindex="0" aria-label="${String(i).padStart(2,'0')}:00 — ${v} plays" d="${path}" style="--intensity:${v/max}"><title>${String(i).padStart(2,'0')}:00 — ${v} confirmed plays</title></path>`;
  }).join('');
  const ticks=[0,6,12,18].map(i=>{const [x,y]=anglePoint(160,150,132,-90+i*15);return `<text x="${x}" y="${y+4}" text-anchor="middle" class="social-clock-tick">${String(i).padStart(2,'0')}</text>`;}).join('');
  return `<div class="social-listening-clock"><svg viewBox="0 0 320 305" role="group" aria-label="24-hour listening clock, in the listener's local time when played">
    <circle cx="160" cy="150" r="94" fill="none" stroke="#383734" stroke-width="33"/>
    ${sectors}${ticks}<text x="160" y="141" text-anchor="middle" class="social-clock-center-small">BUSIEST HOUR</text>
    <text x="160" y="166" text-anchor="middle" class="social-clock-center-big">${total?String(busiest).padStart(2,'0')+':00':'—'}</text>
    <text x="160" y="186" text-anchor="middle" class="social-clock-center-small">${counts[busiest]} plays</text>
    </svg></div><p class="muted social-clock-note">Hourly listening pattern · local time at the moment each song was played</p>`;
}
export function renderListeningTelemetry(data){
  if(!data||typeof data!=='object')return '';
  const parts=[];
  if(data.top_artists)parts.push(`<section class="social-stats-section social-stats-wide"><h4>Top artists <small>Top 13</small></h4>${musicMosaic(data.top_artists,'artist')}</section>`);
  if(data.top_albums)parts.push(`<section class="social-stats-section social-stats-wide"><h4>Top albums <small>Top 13</small></h4>${musicMosaic(data.top_albums,'album')}</section>`);
  if(data.top_tracks)parts.push(`<section class="social-stats-section"><h4>Top songs <small>Top 20 · scroll</small></h4>${musicList(data.top_tracks,'rank',{scroll:true})}</section>`);
  if(data.recent_tracks)parts.push(`<section class="social-stats-section"><h4>Recently listened <small>Latest 20 · scroll</small></h4>${musicList(data.recent_tracks,'recent',{scroll:true})}</section>`);
  if(data.top_genres)parts.push(`<section class="social-stats-section"><h4>Top genres <small>Top 5</small></h4>${musicList(data.top_genres,'rank')}</section>`);
  if(data.listening_clock)parts.push(`<section class="social-stats-section"><h4>Listening clock <small>24 hours</small></h4>${clockView(data.listening_clock)}</section>`);
  if(data.hearted)parts.push(`<section class="social-stats-section"><h4>Hearted songs</h4>${musicList(data.hearted,'hearts')}</section>`);
  if(data.starred)parts.push(`<section class="social-stats-section"><h4>Starred items</h4>${musicList(data.starred,'stars')}</section>`);
  if(!parts.length)return '';
  return `<div class="social-listening-wrap"><div class="social-stats-heading"><h3>Listening profile</h3><p class="muted">Last ${Number(data.period_days)||30} days · ${Number(data.listens)||0} confirmed plays on this WASP server · hearts and stars reflect current saved selections</p></div>
     <div class="social-stats-grid">${parts.join('')}</div></div>`;
}
// Bio displays the signed-in owner's complete listening view immediately.
// The separate public visibility controls live in Account settings.
export async function renderBioProfile(parent,{isCurrent=()=>true}={}){
  const user=await json(await fetch('/api/social/me',{cache:'no-store'}));if(!isCurrent())return;
  parent.innerHTML=`<section class="social-own-profile" aria-label="Your social profile">
    <div class="social-hero"><div class="social-photo-editor">${avatar(user.avatar_url,user.username,'social-avatar-large')}
    </div><div class="social-hero-info"><p class="social-eyebrow">YOUR WASP PROFILE</p><h3>${escapeText(user.username)}</h3>
      <p class="muted">Your music identity and public presence on this WASP server.</p>
      <div class="social-stat-grid"><div><strong>${Number(user.public_playlists)||0}</strong><span>Public playlists</span></div><div><strong>${Number(user.private_playlists)||0}</strong><span>Private playlists · Only you</span></div></div>
    </div></div>
    <div id="socialOwnerTelemetry" class="social-owner-telemetry" aria-live="polite"><p class="muted">Loading your listening profile…</p></div>
    <p class="msg" role="status" aria-live="polite" data-social-status></p>
  </section>`;
  const container=parent.querySelector('#socialOwnerTelemetry');
  try{const d=await json(await fetch('/api/social/me/telemetry',{cache:'no-store'}));if(isCurrent())container.innerHTML=renderListeningTelemetry(d.telemetry)||'<p class="muted">No listening profile information yet.</p>';}
  catch(err){if(isCurrent())container.textContent=err.message||'Unable to load your listening profile.';}
}
export async function renderSocialProfileSettings(parent,{isCurrent=()=>true}={}){
  const user=await json(await fetch('/api/social/me',{cache:'no-store'}));if(!isCurrent())return;
  parent.innerHTML=`<section class="social-account-photo-card" aria-label="Profile picture settings">
    <div class="social-photo-editor">${avatar(user.avatar_url,user.username,'social-avatar-large')}</div>
    <div class="social-account-photo-actions"><h3>Profile picture</h3>
      <p class="muted">Upload a JPEG, PNG or WebP image up to 2 MB. Your picture is visible on your public profile.</p>
      <label class="social-photo-upload btn ghost">Change picture<input id="socialPhotoFile" type="file" accept="image/png,image/jpeg,image/webp" hidden></label>
      ${user.avatar_url?'<button type="button" class="social-small-action" id="socialRemovePhoto">Remove picture</button>':''}
    </div>
  </section><div class="social-editor-grid social-account-editor-grid"><form id="socialProfileForm" class="social-editor-card">
    <h3>About me</h3><label for="socialBioInput">Your bio</label>
    <textarea id="socialBioInput" maxlength="500" rows="5" placeholder="Share your favorite music, artists or something about yourself…">${escapeText(user.bio)}</textarea>
    <div class="social-bio-bottom"><span id="socialBioCount">${[...user.bio].length} / 500</span><button type="submit" class="btn">Save profile</button></div>
    </form><div class="social-editor-card social-privacy"><h3>Public profile</h3>
      <p class="muted">Everyone can find your profile and see your profile picture and public playlists. Your private playlists and their count remain visible only to you.</p>
      <label><input type="checkbox" id="socialShowBio" ${user.show_bio?'checked':''}> Show my bio to others</label>
      <p class="muted social-privacy-note">Your profile, profile picture and public playlists are always visible. You control what parts of your listening activity appear.</p>
      <div class="social-share-controls"><label class="social-telemetry-toggle"><input type="checkbox" id="socialShowTelemetry" ${user.show_telemetry?'checked':''}> Show listening telemetry to others</label>
        <details id="socialTelemetrySections" ${user.show_telemetry?'open':''}><summary>Choose what listening information to show</summary>
          <div class="social-checkbox-grid">${Object.entries(metricNames).map(([k,label])=>`<label><input type="checkbox" data-social-section="${k}" ${user.telemetry_sections?.[k]?'checked':''} ${user.show_telemetry?'':'disabled'}> ${escapeText(label)}</label>`).join('')}</div>
        </details></div><button type="button" class="btn ghost" id="socialSavePrivacy">Save visibility settings</button>
    </div></div><p class="msg" role="status" aria-live="polite" data-social-status></p>`;
  parent.querySelector('#socialPhotoFile').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2*1024*1024){notice(parent,'Choose a JPEG, PNG or WebP no larger than 2 MB.',true);return;}
    notice(parent,'Saving profile picture…');
    try{await json(await fetch('/api/social/me/avatar',{method:'PUT',headers:{'content-type':file.type},body:file}));window.dispatchEvent(new Event('wasp:profile-photo-changed'));if(isCurrent())await renderSocialProfileSettings(parent,{isCurrent});}
    catch(error){if(isCurrent())notice(parent,error.message,true);}
  });
  parent.querySelector('#socialRemovePhoto')?.addEventListener('click',async()=>{
    if(!confirm('Remove your profile picture?'))return;
    try{await json(await fetch('/api/social/me/avatar',{method:'DELETE'}));window.dispatchEvent(new Event('wasp:profile-photo-changed'));if(isCurrent())await renderSocialProfileSettings(parent,{isCurrent});}
    catch(error){if(isCurrent())notice(parent,error.message,true);}
  });
  const textarea=parent.querySelector('#socialBioInput');
  textarea.addEventListener('input',()=>{parent.querySelector('#socialBioCount').textContent=[...textarea.value].length+' / 500';});
  const save=async button=>{
    button.disabled=true;notice(parent,'Saving changes…');
    try{await json(await fetch('/api/social/me',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({
      bio:textarea.value,show_bio:parent.querySelector('#socialShowBio').checked,
      show_telemetry:parent.querySelector('#socialShowTelemetry').checked,
      telemetry_sections:Object.fromEntries([...parent.querySelectorAll('[data-social-section]')].map(x=>[x.dataset.socialSection,x.checked]))})}));
      if(isCurrent())notice(parent,'Your profile settings were saved.');}
    catch(e){if(isCurrent())notice(parent,e.message,true);}finally{button.disabled=false;}
  };
  parent.querySelector('#socialProfileForm').addEventListener('submit',e=>{e.preventDefault();void save(e.submitter||parent.querySelector('#socialProfileForm button[type=submit]'));});
  parent.querySelector('#socialSavePrivacy').addEventListener('click',e=>void save(e.currentTarget));
  parent.querySelector('#socialShowTelemetry').addEventListener('change',e=>{
    const enabled=e.currentTarget.checked,details=parent.querySelector('#socialTelemetrySections');details.open=enabled;
    for(const box of details.querySelectorAll('[data-social-section]'))box.disabled=!enabled;
  });
}
function publicProfileMarkup(u){
  return `<div class="social-public-heading">${avatar(u.avatar_url,u.username,'social-avatar-large')}<div><p class="social-eyebrow">MEMBER PROFILE</p><h3>${escapeText(u.username)}</h3><p>${escapeText(u.bio||'No public bio shared.')}</p></div></div>
    <div class="social-public-playlists"><h4>Public playlists · ${Number(u.public_playlists)||0}</h4>
      ${u.playlists?.length?u.playlists.map(p=>`<a href="#playlist/${encodeURIComponent(p.id)}" class="social-playlist-card">${p.cover_url?`<img src="${escapeText(p.cover_url)}" alt="" loading="lazy">`:'<span class="social-playlist-fallback" aria-hidden="true">♫</span>'}<span>${escapeText(p.name)}</span></a>`).join(''):'<p class="muted">No public playlists yet.</p>'}
    </div>${renderListeningTelemetry(u.telemetry)}`;
}
// Can render a public profile in the member directory OR at a shareable #profile/<id> URL.
// Both paths use /api/social/profiles/<id>, which filters hidden sections server-side.
export async function renderPublicUserProfile(parent,userId,{isCurrent=()=>true,closeOnNavigate=false}={}){
  if(!/^[0-9a-f-]{36}$/i.test(String(userId))){parent.textContent='Invalid profile link.';return;}
  parent.innerHTML='<p class="muted">Loading profile…</p>';
  try{const u=await json(await fetch('/api/social/profiles/'+encodeURIComponent(userId),{cache:'no-store'}));if(!isCurrent())return;
    parent.innerHTML=publicProfileMarkup(u);
    if(closeOnNavigate)parent.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>parent.closest('dialog')?.close()));
  }catch(err){if(isCurrent())parent.textContent=err.message||'Profile unavailable.';}
}
export async function renderUserDirectory(parent,{isCurrent=()=>true,selectedUserId=''}={}){
  parent.innerHTML=`<div class="social-directory"><div class="social-directory-head"><div><p class="social-eyebrow">THE WASP COMMUNITY</p><h3>Find people</h3><p class="muted">Find any WASP member and view their public profile.</p></div><label class="social-search-label" for="socialUserSearch">Search users<input id="socialUserSearch" type="search" autocomplete="off" placeholder="Enter at least 2 characters"></label></div>
    <div class="social-search-results" id="socialUserResults"><p class="muted">All WASP members can be found here. Search by username.</p></div>
    ${!selectedUserId&&location.hash==='#profile/discover'?'<section><h3>Top public playlist contributors</h3><div id="socialContributors" class="social-search-results" aria-live="polite"></div></section>':''}
    <div id="socialPublicProfile" class="social-public-profile" hidden></div><p role="status" aria-live="polite" data-social-status></p></div>`;
  const input=parent.querySelector('#socialUserSearch'),results=parent.querySelector('#socialUserResults'),detail=parent.querySelector('#socialPublicProfile');
  const top=parent.querySelector('#socialContributors');
  if(top)void fetch('/api/social/contributors',{cache:'no-store'}).then(json).then(({users})=>{
    if(!isCurrent()||!top.isConnected)return;
    top.innerHTML=users.map(u=>`<a class="social-user-result" href="#profile/${encodeURIComponent(u.id)}">${avatar(u.avatar_url,u.username)}<span><strong>${escapeText(u.username)}</strong><small>${Number(u.public_playlists)} public playlist${u.public_playlists===1?'':'s'}</small></span></a>`).join('')||'No public playlists yet.';
  }).catch(()=>{if(isCurrent())top.textContent='Contributors are temporarily unavailable.';});
  let pending=0,seq=0;
  input.addEventListener('input',()=>{
    clearTimeout(pending);const q=input.value.trim(),id=++seq;
    if(q.length<2){results.innerHTML='<p class="muted">Type two or more characters to search.</p>';return;}
    pending=setTimeout(async()=>{
      try{const d=await json(await fetch('/api/social/users?query='+encodeURIComponent(q),{cache:'no-store'}));if(!isCurrent()||id!==seq)return;
        results.innerHTML=d.users.length?d.users.map(u=>`<button type="button" class="social-user-result" data-social-id="${escapeText(u.id)}">${avatar(u.avatar_url,u.username)}<span><strong>${escapeText(u.username)}</strong><small>${escapeText(u.bio||'View public profile')}</small></span><span aria-hidden="true">›</span></button>`).join(''):'<p class="muted">No members match that name.</p>';
      }catch(err){if(isCurrent()&&id===seq)notice(parent,err.message,true);}
    },250);
  });
  results.addEventListener('click',e=>{
    const button=e.target.closest('[data-social-id]');if(!button)return;
    location.hash='#profile/'+encodeURIComponent(button.dataset.socialId);
  });
  if(selectedUserId){detail.hidden=false;void renderPublicUserProfile(detail,selectedUserId,{isCurrent});}
}

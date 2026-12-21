// WASP 18.10.1 — public profiles, opt-in listening telemetry. No playback state is touched.
const escapeText = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const placeholder=(username='')=>`<span class="social-avatar-placeholder" aria-hidden="true">${escapeText([...String(username||'U')][0]?.toUpperCase()||'U')}</span>`;
const avatar=(url,username,cls='')=>`<div class="social-avatar ${cls}">${url?`<img src="${escapeText(url)}" alt="${escapeText(username)} profile picture" loading="lazy">`:placeholder(username)}</div>`;
async function json(res){const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'Request failed.');return data;}
const notice=(parent,message,error=false)=>{const n=parent.querySelector('[data-social-status]');if(n){n.textContent=message;n.classList.toggle('err',error);}};
const metricNames={top_artists:'Top 10 artists',top_albums:'Top 5 albums',top_tracks:'Top 5 songs',recent_tracks:'5 recent listens',top_genres:'Top 5 genres',listening_clock:'Listening clock',hearted:'Hearted songs',starred:'Starred items'};
const percent=(v,max)=>Math.max(2,Math.round(100*Number(v||0)/Math.max(1,max)));
const musicLink=(type,name,artist='')=>{
  if(type==='artist')return '#artist/'+encodeURIComponent(name||'');
  if(type==='album')return '#album/'+encodeURIComponent(artist||'')+'/'+encodeURIComponent(name||'');
  return '';
};
function art(item,kind){
  const url=item.cover_url;
  return url?`<img src="${escapeText(url)}" alt="" loading="lazy">`:`<span aria-hidden="true" class="social-art-fallback">♫</span>`;
}
function musicMosaic(rows,kind){
  if(!rows?.length)return '<p class="muted social-none">No confirmed listening data in this section yet.</p>';
  return `<div class="social-mosaic">${rows.map((x,i)=>{
    const title=x.name||x.title||'Unknown';const link=musicLink(kind,title,x.artist);
    return `<div class="social-mosaic-tile ${i===0?'social-tile-primary':''}">
      ${link?`<a href="${escapeText(link)}" aria-label="Open ${escapeText(title)}">`:'<div>'}
        ${art(x,kind)}<span class="social-mosaic-caption"><strong>${escapeText(title)}</strong><small>${escapeText(x.artist||'')}${x.artist?' · ':''}${Number(x.plays)||0} plays</small></span>
      ${link?'</a>':'</div>'}</div>`;
  }).join('')}</div>`;
}
function musicList(rows,kind){
  if(!rows?.length)return '<p class="muted social-none">No items available yet.</p>';
  const max=rows[0]?.plays||1;
  return `<div class="social-music-list">${rows.map((x,i)=>{
    const title=x.title||x.name||x.key||'Unknown';
    return `<div class="social-music-line"><span class="social-list-rank">${i+1}</span>
      <span class="social-list-art">${art(x,'track')}</span><span class="social-list-label"><strong>${escapeText(title)}</strong><small>${escapeText(x.artist||x.type||'')}${x.played_at?' · '+new Date(Number(x.played_at)).toLocaleDateString():''}</small></span>
      ${kind==='rank'?`<span class="social-line-count" style="--ratio:${percent(x.plays,max)}%">${Number(x.plays)||0} plays</span>`:kind==='stars'?`<span class="social-stars" aria-label="${Number(x.stars)||0} stars">★ ${Number(x.stars)||0}</span>`:''}</div>`;
  }).join('')}</div>`;
}
function clockView(hours){
  if(!Array.isArray(hours)||hours.length!==24)return '<p class="muted">No listening-clock data yet.</p>';
  const max=Math.max(1,...hours);
  return `<div class="social-listening-clock" role="img" aria-label="Plays by hour of day in the listener’s local time">${hours.map((n,i)=>`<div class="social-clock-hour" title="${String(i).padStart(2,'0')}:00 — ${Number(n)||0} plays"><span class="social-clock-bar" style="height:${percent(n,max)}%"></span><small>${i%3===0?String(i).padStart(2,'0'):''}</small></div>`).join('')}</div><p class="muted social-clock-note">Hourly listening pattern · local time at the moment each song was played</p>`;
}
export function renderListeningTelemetry(data){
  if(!data||typeof data!=='object')return '';
  const parts=[];
  if(data.top_artists)parts.push(`<section class="social-stats-section social-stats-wide"><h4>Top artists <small>Top 10</small></h4>${musicMosaic(data.top_artists,'artist')}</section>`);
  if(data.top_albums)parts.push(`<section class="social-stats-section social-stats-wide"><h4>Top albums <small>Top 5</small></h4>${musicMosaic(data.top_albums,'album')}</section>`);
  if(data.top_tracks)parts.push(`<section class="social-stats-section"><h4>Top songs <small>Top 5</small></h4>${musicList(data.top_tracks,'rank')}</section>`);
  if(data.recent_tracks)parts.push(`<section class="social-stats-section"><h4>Recently listened <small>Latest 5</small></h4>${musicList(data.recent_tracks,'recent')}</section>`);
  if(data.top_genres)parts.push(`<section class="social-stats-section"><h4>Top genres <small>Top 5</small></h4>${musicList(data.top_genres,'rank')}</section>`);
  if(data.listening_clock)parts.push(`<section class="social-stats-section"><h4>Listening clock <small>24 hours</small></h4>${clockView(data.listening_clock)}</section>`);
  if(data.hearted)parts.push(`<section class="social-stats-section"><h4>Hearted songs</h4>${musicList(data.hearted,'hearts')}</section>`);
  if(data.starred)parts.push(`<section class="social-stats-section"><h4>Starred items</h4>${musicList(data.starred,'stars')}</section>`);
  if(!parts.length)return '';
  return `<div class="social-listening-wrap"><div class="social-stats-heading"><h3>Listening profile</h3><p class="muted">Last ${Number(data.period_days)||30} days · ${Number(data.listens)||0} confirmed plays on this WASP server · hearts and stars reflect current saved selections</p></div>
     <div class="social-stats-grid">${parts.join('')}</div></div>`;
}
export async function renderBioProfile(parent,{isCurrent=()=>true}={}){
  const user=await json(await fetch('/api/social/me',{cache:'no-store'}));
  if(!isCurrent())return;
  parent.innerHTML=`<section class="social-own-profile" aria-label="Your social profile">
    <div class="social-hero">
      <div class="social-photo-editor">${avatar(user.avatar_url,user.username,'social-avatar-large')}
        <label class="social-photo-upload btn ghost">Change picture<input id="socialPhotoFile" type="file" accept="image/png,image/jpeg,image/webp" hidden></label>
        ${user.avatar_url?'<button type="button" class="social-small-action" id="socialRemovePhoto">Remove picture</button>':''}
      </div>
      <div class="social-hero-info"><p class="social-eyebrow">YOUR WASP PROFILE</p><h3>${escapeText(user.username)}</h3>
        <p class="muted">Your music identity and public presence on this WASP server.</p>
        <div class="social-stat-grid"><div><strong>${user.public_playlists}</strong><span>Public playlists</span></div><div><strong>${user.private_playlists}</strong><span>Private playlists · Only you</span></div></div>
      </div>
    </div>
    <div class="social-editor-grid"><form id="socialProfileForm" class="social-editor-card">
      <h3>About me</h3><label for="socialBioInput">Your bio</label>
      <textarea id="socialBioInput" maxlength="500" rows="5" placeholder="Share your favorite music, artists or something about yourself…">${escapeText(user.bio)}</textarea>
      <div class="social-bio-bottom"><span id="socialBioCount">${[...user.bio].length} / 500</span><button type="submit" class="btn">Save profile</button></div>
    </form>
    <div class="social-editor-card social-privacy"><h3>Public profile</h3>
      <p class="muted">Everyone can find your profile and see your profile picture and public playlists. Your private playlists and their count remain visible only to you.</p>
      <label><input type="checkbox" id="socialShowBio" ${user.show_bio?'checked':''}> Show my bio to others</label>
      <p class="muted social-privacy-note">Your profile, profile picture and public playlists are always visible. You control what parts of your listening activity appear.</p>
      <div class="social-share-controls">
        <label class="social-telemetry-toggle"><input type="checkbox" id="socialShowTelemetry" ${user.show_telemetry?'checked':''}> Show listening telemetry to others</label>
        <details id="socialTelemetrySections" ${user.show_telemetry?'open':''}>
          <summary>Choose what listening information to show</summary>
          <div class="social-checkbox-grid">${Object.entries(metricNames).map(([k,label])=>`<label><input type="checkbox" data-social-section="${k}" ${user.telemetry_sections?.[k]?'checked':''} ${user.show_telemetry?'':'disabled'}> ${escapeText(label)}</label>`).join('')}</div>
        </details>
      </div>
      <button type="button" class="btn ghost" id="socialSavePrivacy">Save visibility settings</button>
    </div></div>
    <div class="social-preview-header"><h3>Your listening telemetry</h3><button type="button" class="btn ghost" id="socialPreviewTelemetry">Preview my listening profile</button></div>
    <div id="socialOwnerTelemetry" class="social-owner-telemetry" aria-live="polite"><p class="muted">Your listening history is private until you choose which parts to share.</p></div>
    <p class="msg" role="status" aria-live="polite" data-social-status></p>
  </section>`;
  const textarea=parent.querySelector('#socialBioInput');
  textarea.addEventListener('input',()=>{parent.querySelector('#socialBioCount').textContent=textarea.value.length+' / 500';});
  const save=async button=>{
    button.disabled=true;notice(parent,'Saving changes…');
    try{await json(await fetch('/api/social/me',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({
      bio:textarea.value,show_bio:parent.querySelector('#socialShowBio').checked,
      show_telemetry:parent.querySelector('#socialShowTelemetry').checked,
      telemetry_sections:Object.fromEntries([...parent.querySelectorAll('[data-social-section]')].map(x=>[x.dataset.socialSection,x.checked]))})}));notice(parent,'Your profile settings were saved.');}
    catch(e){notice(parent,e.message,true);}finally{button.disabled=false;}
  };
  parent.querySelector('#socialProfileForm').addEventListener('submit',e=>{e.preventDefault();void save(e.submitter||parent.querySelector('#socialProfileForm button[type=submit]'));});
  parent.querySelector('#socialSavePrivacy').addEventListener('click',e=>void save(e.currentTarget));
  parent.querySelector('#socialShowTelemetry').addEventListener('change',e=>{
    const enabled=e.currentTarget.checked;
    const details=parent.querySelector('#socialTelemetrySections');details.open=enabled;
    for(const box of details.querySelectorAll('[data-social-section]'))box.disabled=!enabled;
  });
  parent.querySelector('#socialPreviewTelemetry').addEventListener('click',async e=>{
    const button=e.currentTarget,container=parent.querySelector('#socialOwnerTelemetry');
    button.disabled=true;container.textContent='Loading your listening statistics…';
    try{const d=await json(await fetch('/api/social/me/telemetry',{cache:'no-store'}));
      if(isCurrent())container.innerHTML=renderListeningTelemetry(d.telemetry);
    }catch(err){container.textContent=err.message;}finally{button.disabled=false;}
  });
  parent.querySelector('#socialPhotoFile').addEventListener('change',async e=>{
    const f=e.target.files?.[0];if(!f)return;
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>2*1024*1024){notice(parent,'Choose a JPEG, PNG or WebP no larger than 2 MB.',true);return;}
    notice(parent,'Saving profile picture…');
    try{await json(await fetch('/api/social/me/avatar',{method:'PUT',headers:{'content-type':f.type},body:f}));notice(parent,'Profile picture updated.');await renderBioProfile(parent,{isCurrent});}
    catch(err){notice(parent,err.message,true);}
  });
  parent.querySelector('#socialRemovePhoto')?.addEventListener('click',async()=>{
    if(!confirm('Remove your profile picture?'))return;
    try{await json(await fetch('/api/social/me/avatar',{method:'DELETE'}));await renderBioProfile(parent,{isCurrent});}
    catch(err){notice(parent,err.message,true);}
  });
}
export async function renderUserDirectory(parent,{isCurrent=()=>true}={}){
  parent.innerHTML=`<div class="social-directory"><div class="social-directory-head"><div><p class="social-eyebrow">THE WASP COMMUNITY</p><h3>Find people</h3><p class="muted">Find any WASP member and view their public profile.</p></div><label class="social-search-label" for="socialUserSearch">Search users<input id="socialUserSearch" type="search" autocomplete="off" placeholder="Enter at least 2 characters"></label></div>
    <div class="social-search-results" id="socialUserResults"><p class="muted">All WASP members can be found here. Search by username.</p></div>
    <div id="socialPublicProfile" class="social-public-profile" hidden></div><p role="status" aria-live="polite" data-social-status></p></div>`;
  const input=parent.querySelector('#socialUserSearch'),results=parent.querySelector('#socialUserResults'),detail=parent.querySelector('#socialPublicProfile');
  let pending=0,seq=0;
  input.addEventListener('input',()=>{
    clearTimeout(pending);const q=input.value.trim();const id=++seq;
    if(q.length<2){results.innerHTML='<p class="muted">Type two or more characters to search.</p>';return;}
    pending=setTimeout(async()=>{
      try{const d=await json(await fetch('/api/social/users?query='+encodeURIComponent(q),{cache:'no-store'}));if(!isCurrent()||id!==seq)return;
        results.innerHTML=d.users.length?d.users.map(u=>`<button type="button" class="social-user-result" data-social-id="${escapeText(u.id)}">${avatar(u.avatar_url,u.username)}<span><strong>${escapeText(u.username)}</strong><small>${escapeText(u.bio||'View public profile')}</small></span><span aria-hidden="true">›</span></button>`).join(''):'<p class="muted">No members match that name.</p>';
      }catch(err){if(isCurrent()&&id===seq)notice(parent,err.message,true);}
    },250);
  });
  results.addEventListener('click',async e=>{
    const button=e.target.closest('[data-social-id]');if(!button)return;
    detail.hidden=false;detail.innerHTML='<p class="muted">Loading profile…</p>';
    try{
      const u=await json(await fetch('/api/social/profiles/'+encodeURIComponent(button.dataset.socialId),{cache:'no-store'}));if(!isCurrent())return;
      detail.innerHTML=`<div class="social-public-heading">${avatar(u.avatar_url,u.username,'social-avatar-large')}<div><p class="social-eyebrow">MEMBER PROFILE</p><h3>${escapeText(u.username)}</h3><p>${escapeText(u.bio||'No public bio shared.')}</p></div></div>
        <div class="social-public-playlists"><h4>Public playlists · ${u.public_playlists}</h4>
          ${u.playlists.length?u.playlists.map(p=>`<a href="#userplaylist/${encodeURIComponent(p.id)}" class="social-playlist-card">${p.cover_url?`<img src="${escapeText(p.cover_url)}" alt="" loading="lazy">`:'<span class="social-playlist-fallback" aria-hidden="true">♫</span>'}<span>${escapeText(p.name)}</span></a>`).join(''):'<p class="muted">No public playlists yet.</p>'}
        </div>${renderListeningTelemetry(u.telemetry)}`;
      detail.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>parent.closest('dialog')?.close()));
    }catch(err){detail.innerHTML='<p class="muted">Profile unavailable.</p>';notice(parent,err.message,true);}
  });
}

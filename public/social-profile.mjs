// WASP 18.10.0c — public profiles, optional biography. No playback state is touched.
const escapeText = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const placeholder=(username='')=>`<span class="social-avatar-placeholder" aria-hidden="true">${escapeText([...String(username||'U')][0]?.toUpperCase()||'U')}</span>`;
const avatar=(url,username,cls='')=>`<div class="social-avatar ${cls}">${url?`<img src="${escapeText(url)}" alt="${escapeText(username)} profile picture" loading="lazy">`:placeholder(username)}</div>`;
async function json(res){const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'Request failed.');return data;}
const notice=(parent,message,error=false)=>{const n=parent.querySelector('[data-social-status]');if(n){n.textContent=message;n.classList.toggle('err',error);}};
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
      <button type="button" class="btn ghost" id="socialSavePrivacy">Save bio visibility</button>
      <p class="muted social-privacy-note">Your profile, profile picture and public playlists are always visible. Only your biography can be hidden.</p>
    </div></div>
    <p class="msg" role="status" aria-live="polite" data-social-status></p>
  </section>`;
  const textarea=parent.querySelector('#socialBioInput');
  textarea.addEventListener('input',()=>{parent.querySelector('#socialBioCount').textContent=textarea.value.length+' / 500';});
  const save=async button=>{
    button.disabled=true;notice(parent,'Saving changes…');
    try{await json(await fetch('/api/social/me',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({
      bio:textarea.value,show_bio:parent.querySelector('#socialShowBio').checked})}));notice(parent,'Your profile settings were saved.');}
    catch(e){notice(parent,e.message,true);}finally{button.disabled=false;}
  };
  parent.querySelector('#socialProfileForm').addEventListener('submit',e=>{e.preventDefault();void save(e.submitter||parent.querySelector('#socialProfileForm button[type=submit]'));});
  parent.querySelector('#socialSavePrivacy').addEventListener('click',e=>void save(e.currentTarget));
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
        </div>`;
      detail.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>parent.closest('dialog')?.close()));
    }catch(err){detail.innerHTML='<p class="muted">Profile unavailable.</p>';notice(parent,err.message,true);}
  });
}

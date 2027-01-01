import { readTags } from "/id3.js";
import { renderSidebarBBCode, legacySidebarToBBCode } from "/sidebar-bbcode.js";
import { artistArt, albumArt, albumName, artistsOf, artistLine, adDoc, AD_SANDBOX } from "/art.js";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const post = (url, body, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const mode = () => document.querySelector("input[name=mode]:checked").value;
const HINTS = {
  singles: "Songs are sorted by artist. If a song's tags include an album, it is filed under that album too.",
  playlist: "Songs are sorted by artist and album from their tags, and all of them are also added to this playlist. A song already in the library is not uploaded again, just added to the playlist.",
  album: "Songs are filed under the artist's album. Leave a field blank to use each file's own tags.",
};
const KIND = { song: "Song", artist: "Artist", album: "Album", playlist: "Playlist" };
const small = 'style="min-height:36px;padding:0 14px"';
const mini = (src, label) => `<span class="art" data-i="${esc((label || "?").trim().charAt(0).toUpperCase())}">${src ? `<img alt="" src="${esc(src)}">` : ""}</span>`;
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.remove(); }, true);

// Docker-specific collection subtab: only registered bind-mounted directories.
let dockerFoldersAvailable=false;
async function loadDockerMusicFolders(){
 const status=$('#dockerMusicMessage');
 try{
   const response=await fetch('/api/admin/music-folders',{cache:'no-store'});
   if(response.status===404){dockerFoldersAvailable=false;$('#collectionTabFolders').classList.add('hidden');return false;}
   const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to read Docker folders');
   dockerFoldersAvailable=true;$('#collectionTabFolders').classList.remove('hidden');
   const defaults=new Set(data.defaults||[]),more=new Set(data.additional||[]);
   $('#dockerMusicRoots').innerHTML=(data.roots||[]).map(root=>`<div class="docker-folder-row"><code>${esc(root)}</code><span class="muted">${defaults.has(root)?'Default mount':more.has(root)?'Additional mount':'Configured mount'}</span><div class="folder-scan-progress" role="status">${data.progress?.[root]?.percent==null?'<progress aria-label="Directory discovery in progress"></progress>':`<progress max="100" value="${data.progress[root].percent}" aria-label="Scan ${esc(root)}"></progress>`}<small>${esc(data.progress?.[root]?.state||'pending')} · ${Number(data.progress?.[root]?.processed||0).toLocaleString()} / ${Number(data.progress?.[root]?.total||0).toLocaleString()} · ${data.progress?.[root]?.percent==null?'Counting…':data.progress[root].percent+'%'}${data.progress?.[root]?.error?' · '+esc(data.progress[root].error):''}</small></div><button class="btn ghost" type="button" data-folder-refresh="${esc(root)}" ${data.scanning?'disabled title="Wait for the active scan to finish"':''} aria-label="Refresh music folder ${esc(root)}">↻ Refresh</button>${more.has(root)?`<button class="btn ghost" type="button" data-folder-remove="${esc(root)}">Remove from scanner</button>`:''}</div>`).join('');
   status.textContent=data.scanning?'Directory scanner is currently running.':'Paths are read-only; music scanning runs automatically.';
   return true;
 }catch(e){status.textContent=e.message;return false;}
}
async function showCollectionTab(view='songs'){
 const folderView=view==='music-folders';
 if(folderView){const ok=await loadDockerMusicFolders();if(!ok){$('#collectionSongsPanel').classList.remove('hidden');$('#collectionFoldersPanel').classList.add('hidden');return;}}
 else void loadDockerMusicFolders();
 $('#collectionSongsPanel').classList.toggle('hidden',folderView);
 $('#collectionFoldersPanel').classList.toggle('hidden',!folderView);
 $('#collectionTabSongs').setAttribute('aria-selected',String(!folderView));
 $('#collectionTabFolders').setAttribute('aria-selected',String(folderView));
}
$('#collectionTabSongs').onclick=()=>{location.hash='collection';void showCollectionTab('songs')};
$('#collectionTabFolders').onclick=()=>{location.hash='collection/music-folders';void showCollectionTab('music-folders')};
$('#dockerMusicAdd').onclick=async()=>{
 const el=$('#dockerMusicRoot'),status=$('#dockerMusicMessage'),button=$('#dockerMusicAdd');button.disabled=true;
 status.textContent='Validating container directory…';
 try{const r=await post('/api/admin/music-folders',{path:el.value.trim()}),d=await r.json();if(!r.ok)throw Error(d.error||'Could not add folder');el.value='';await loadDockerMusicFolders();status.textContent='Saved. The new directory will be indexed automatically; reload Songs after scanning completes.';}
 catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
$('#dockerMusicRoots').onclick=async e=>{
 const refresh=e.target.closest('[data-folder-refresh]');
 if(refresh){
   const folder=refresh.dataset.folderRefresh,status=$('#dockerMusicMessage');
   refresh.disabled=true;status.textContent='Starting incremental scan for '+folder+'…';
   try{
     const response=await post('/api/admin/music-folders/refresh',{path:folder});
     const result=await response.json();if(!response.ok)throw Error(result.error||'Could not refresh folder');
     await loadDockerMusicFolders();status.textContent='Refreshing '+folder+' now. Scan progress updates automatically; reload Songs when complete.';
   }catch(error){status.textContent=error.message;refresh.disabled=false;}
   return;
 }
 const button=e.target.closest('[data-folder-remove]');if(!button)return;
 const folder=button.dataset.folderRemove;
 if(!confirm('Stop indexing '+folder+'? This does not remove the Docker bind mount or delete music. Existing indexed tracks may still appear until reconciled.'))return;
 button.disabled=true;
 try{const r=await post('/api/admin/music-folders',{path:folder},'DELETE'),d=await r.json();if(!r.ok)throw Error(d.error||'Could not unregister folder');await loadDockerMusicFolders();$('#dockerMusicMessage').textContent='Removed from future scans. Existing audio was not deleted.';}
 catch(err){$('#dockerMusicMessage').textContent=err.message;button.disabled=false;}
};
// ---------- sections (left menu) ----------
const PANES = { artistbio: "Artist information & PollenForager", merge: "Artist Merge Manager", collection: "Music collection", duplicates: "Duplicate management", add: "Add music", playlists: "Playlists", requests: "Requests", settings: "General settings", account: "Account settings", network: "Network, Metadata, Telemetry", processes: "Running processes", danger: "Danger", users: "Users & Announcements", docs: "Update documentations" };
function showPane() {
  const route = location.hash.slice(1);
  const section = route.split("/")[0];
  const k = has(PANES, section) ? section : "collection";
  $("#anav").innerHTML = Object.entries(PANES).filter(([id])=>id!=="docs").map(([id, label]) =>
    `<a class="nav-item${id === "danger" ? " dng" : ""}" href="#${id}"${id === k ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  adminPublishNotificationBadge(pendingPublishCount);
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("hidden", p.id !== "s-" + k));
  if (k === 'artistbio') void loadBioSettings();
  if (k === 'merge') void loadMergeManager();
  if (k === 'collection') void showCollectionTab(route.split('/')[1]==='music-folders'?'music-folders':'songs');
  if (k === "settings") showSettingsSubtab(['release-updates','rss','ads'].includes(route.split('/')[1]) ? route.split('/')[1] : 'general');
  if (k === 'add') showAddSubtab(route.split('/')[1]==='recreate'?'recreate':'upload');
  if (k === 'playlists') showPlaylistSubtab(route.split('/')[1]==='recreate'?'recreate':'server');
  if (k === 'danger') showDangerTab(route.split('/')[1]==='clean'?'clean':'delists');
  if (k === "duplicates") loadDuplicates();
  if (k === "processes") showOperationsTab(route.split("/")[1] === "logs" ? "logs" : "running");
  if (k === "users") showUsersTab(route.split("/")[1] === "announcements" ? "announcements" : "accounts");
  $("#docsNav").setAttribute("aria-current",k==="docs"?"page":"false");
  if (k === "docs") loadDocs();
  if (k === 'requests') showRequestTab(route.split('/')[1]||'queue');
  if (k === "network") showNetworkTab(route.split("/")[1] || "peers");
  pollAdminPublishRequests();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showPane);
// Community publishing: global default, per-account exceptions, searchable/sortable statistics.
function showUsersTab(which='accounts'){
  const announcements=which==='announcements';
  $('#usersAccountsPanel').classList.toggle('hidden',announcements);
  $('#usersAnnouncementsPanel').classList.toggle('hidden',!announcements);
  $('#usersTabAccounts').setAttribute('aria-selected',String(!announcements));
  $('#usersTabAnnouncements').setAttribute('aria-selected',String(announcements));
  if(announcements)void loadAnnouncementHistory();else void loadUsers();
}
$('#usersTabAccounts').onclick=()=>{location.hash='users';showUsersTab('accounts');};
$('#usersTabAnnouncements').onclick=()=>{location.hash='users/announcements';showUsersTab('announcements');};
// Templates use WASP's existing muted backgrounds and severity-colored accents.
const announcementTemplates=[
  {name:'Planned downtime',title:'Scheduled maintenance',body:'WASP may be temporarily unavailable while we deploy an update. Your playlists and music remain preserved.',severity:'maintenance',opacity:0.92},
  {name:'New music uploads',title:'New songs are available',body:'New music has been added to this server. Browse Recently added to discover the latest tracks.',severity:'upload',opacity:0.86},
  {name:'Requests being fulfilled',title:'Your music requests are being processed',body:'We are uploading requested music. Some songs may appear gradually as the catalogue refreshes.',severity:'info',opacity:0.86},
  {name:'Feature update',title:'WASP has been updated',body:'A new WASP update has been deployed. Refresh the page to see the latest improvements.',severity:'update',opacity:0.87},
  {name:'Service restored',title:'Service is back online',body:'WASP maintenance has finished. Music playback and browsing should be available again.',severity:'info',opacity:0.87},
  {name:'Urgent notice',title:'Important server notice',body:'Please check this announcement for important information about server availability.',severity:'critical',opacity:0.95}
];
const templatesContainer=$('#announcementTemplates');
for(const template of announcementTemplates){const button=document.createElement('button');button.type='button';button.className='btn ghost';button.textContent=template.name;button.onclick=()=>{
  $('#announcementTitle').value=template.title;$('#announcementBody').value=template.body;
  $('#announcementSeverity').value=template.severity;$('#announcementOpacity').value=String(template.opacity);paintAnnouncementPreview();
};templatesContainer.append(button);}
function paintAnnouncementPreview(){
  const preview=$('#announcementLivePreview');preview.dataset.severity=$('#announcementSeverity').value;
  preview.style.setProperty('--announcement-opacity',$('#announcementOpacity').value);
  $('#announcementOpacityValue').textContent=Math.round(Number($('#announcementOpacity').value)*100)+'%';
  $('#announcementPreviewTitle').textContent=$('#announcementTitle').value.trim()||'Your announcement title';
  $('#announcementPreviewBody').textContent=$('#announcementBody').value.trim()||'Your message appears here while you type.';
}
for(const id of ['announcementTitle','announcementBody','announcementSeverity','announcementOpacity'])
  $('#'+id).addEventListener('input',paintAnnouncementPreview);
paintAnnouncementPreview();
async function loadAnnouncementHistory(){
 const node=$('#announcementHistory');
 try{const r=await fetch('/api/admin/announcements',{cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'Unavailable');
   node.replaceChildren();if(!d.items.length){node.textContent='No announcements sent yet.';return;}
   for(const a of d.items){const item=document.createElement('div');item.className='announcement-history-item';
     const heading=document.createElement('strong');heading.textContent=a.title;
     const meta=document.createElement('small');meta.textContent=new Date(a.created_at).toLocaleString()+' · '+a.severity;
     const body=document.createElement('p');body.textContent=a.body;
     item.append(heading,meta,body);node.append(item);
   }
 }catch(e){node.textContent='Could not load announcements: '+e.message;}
}
$('#announcementForm').onsubmit=async e=>{
  e.preventDefault();const btn=$('#announcementSend'),status=$('#announcementMessage');
  const title=$('#announcementTitle').value.trim(),body=$('#announcementBody').value.trim();
  if(!title||!body){status.textContent='Title and message are required.';return;}
  if(!confirm('Send this announcement to everyone visiting this WASP server?'))return;
  btn.disabled=true;status.textContent='Sending…';
  try{const r=await post('/api/admin/announcements',{title,body,severity:$('#announcementSeverity').value,opacity:Number($('#announcementOpacity').value)});
    const d=await r.json();if(!r.ok)throw Error(d.error||'Could not send');
    status.textContent='Announcement sent. It expires for everyone 10 minutes after sending.';
    await loadAnnouncementHistory();
  }catch(err){status.textContent='Unable to send: '+err.message;}finally{btn.disabled=false;}
};
let registeredUsers = [], usersSortKey = '', usersSortDescending = false, pendingPublishCount=0;
const USER_COLUMNS = [
  ['username','Username','text'],['heart_songs','Heart songs','number'],
  ['like_songs','Like songs','number'],['dislike_songs','Dislike songs','number'],
  ['private_playlists','Private playlists','number'],['public_playlists','Published playlists','number'],
  ['provided_links','Provided links','number'],['online_links','Online links','number'],
  ['created_at','Registered date','date'],['can_publish','Can publish','number'],
];
function adminPublishNotificationBadge(count){
  pendingPublishCount=Math.max(0,Number(count)||0);
  const nav=document.querySelector('#anav a[href="#users"]');
  if(!nav)return;
  nav.classList.add('nav-has-notices');
  let badge=nav.querySelector('.publish-request-count');
  if(!badge){badge=document.createElement('span');badge.className='publish-request-count';nav.appendChild(badge);}
  badge.textContent=pendingPublishCount>99?'99+':String(pendingPublishCount);
  badge.hidden=pendingPublishCount===0;
  nav.setAttribute('aria-label',pendingPublishCount?`Users · ${pendingPublishCount} pending publish request${pendingPublishCount===1?'':'s'}`:'Users');
}
async function pollAdminPublishRequests(){
  if($('#panel').classList.contains('hidden'))return;
  try{const r=await fetch('/api/admin/users/publish-notifications',{cache:'no-store'});if(!r.ok)return;
    const data=await r.json();const before=pendingPublishCount;
    adminPublishNotificationBadge(data.pending);
    if(before!==pendingPublishCount && location.hash.split('/')[0]==='#users')await loadUsers();
  }catch{}
}
function renderUsersTable(){
  const el=$('#usersList');
  const search=$('#usersSearch').value.trim().toLocaleLowerCase();
  let rows=registeredUsers.filter(u=>String(u.username||'').toLocaleLowerCase().includes(search));
  if(usersSortKey){
    const column=USER_COLUMNS.find(c=>c[0]===usersSortKey);
    rows=[...rows].sort((a,b)=>{
      const av=a[usersSortKey],bv=b[usersSortKey];let difference;
      if(column?.[2]==='text')difference=String(av||'').localeCompare(String(bv||''),undefined,{sensitivity:'base',numeric:true});
      else difference=(Number(av)||0)-(Number(bv)||0);
      if(!difference)difference=String(a.username||'').localeCompare(String(b.username||''),undefined,{sensitivity:'base'});
      return usersSortDescending?-difference:difference;
    });
  }
  const sortControl=(key,title)=>{const active=usersSortKey===key;
    return `<button type="button" class="users-sort" data-sort="${key}" title="Sort by ${title}" aria-label="Sort by ${title}">${title}<span class="users-sort-indicator">${active?(usersSortDescending?' ▼':' ▲'):' ↕'}</span></button>`;};
  const heading=`<th>${sortControl('username','Username')}</th><th>${sortControl('heart_songs','Hearts')}<div class="users-subhead">${sortControl('like_songs','Likes')} / ${sortControl('dislike_songs','Dislikes')}</div></th><th>${sortControl('private_playlists','Private')}<div class="users-subhead">${sortControl('public_playlists','Published')}</div></th><th>${sortControl('provided_links','Provided')}<div class="users-subhead">${sortControl('online_links','Online')}</div></th><th>${sortControl('created_at','Joined')}</th><th>${sortControl('can_publish','Publish')}</th><th>Actions</th>`;
  const content=rows.map(u=>{
    const date=Number(u.created_at)?new Date(Number(u.created_at)).toLocaleDateString(undefined,{year:'2-digit',month:'short',day:'numeric'}):'—';
    const requested=!!u.publish_requested;
    return `<tr data-user-id="${esc(u.id)}">
      <td data-label="Username"><span class="users-name">${requested?'<span class="publish-request-dot" title="Publishing permission requested"></span>':''}<span class="users-avatar" aria-hidden="true">${u.avatar_url?`<img src="${esc(u.avatar_url)}" alt="" loading="lazy">`:esc([...String(u.username||'U')][0]?.toUpperCase()||'U')}</span><b>${esc(u.username)}</b></span></td>
      <td data-label="Reactions"><b>${Number(u.heart_songs)||0}</b><span class="users-small">L ${Number(u.like_songs)||0} · D ${Number(u.dislike_songs)||0}</span></td>
      <td data-label="Playlists"><b>${Number(u.private_playlists)||0}</b><span class="users-small">Public ${Number(u.public_playlists)||0}</span></td>
      <td data-label="Links"><b>${Number(u.provided_links)||0}</b><span class="users-small">Online ${Number(u.online_links)||0}</span></td>
      <td data-label="Joined"><time datetime="${Number(u.created_at)?new Date(Number(u.created_at)).toISOString():''}">${esc(date)}</time></td>
      <td data-label="Can publish"><label class="check"><input type="checkbox" data-user-publish="${esc(u.id)}" ${u.can_publish?'checked':''} aria-label="Allow ${esc(u.username)} to publish WASP links"><span>Allow</span></label></td>
      <td data-label="Actions"><button class="btn danger" type="button" data-delete-user="${esc(u.id)}" data-delete-name="${esc(u.username)}">Delete</button></td>
    </tr>`;
  }).join('');
  el.innerHTML=registeredUsers.length?`<div class="users-fitted"><table><thead><tr>${heading}</tr></thead><tbody>${content||'<tr><td colspan="7" class="muted">No usernames match the search.</td></tr>'}</tbody></table></div>`:'<p class="muted">No registered users yet.</p>';
}
async function loadUsers(){
  const el=$('#usersList');
  if(!el || $('#panel').classList.contains('hidden'))return;
  el.textContent='Checking registered users and online links…';
  try{
    const [userRes,defaultRes]=await Promise.all([
      fetch('/api/admin/users',{cache:'no-store'}),
      fetch('/api/admin/users/publish-default',{cache:'no-store'}),
    ]);
    if(!userRes.ok||!defaultRes.ok)throw Error('Unable to load publishing permissions');
    registeredUsers=await userRes.json();
    $('#publishAllUsers').checked=!!(await defaultRes.json()).enabled;
    renderUsersTable();
    adminPublishNotificationBadge(registeredUsers.filter(u=>u.publish_requested).length);
  }catch(e){el.textContent='Unable to load users: '+e.message;}
}
$('#usersSearch').addEventListener('input',renderUsersTable);
$('#publishAllUsers').addEventListener('change',async e=>{
  const checkbox=e.currentTarget;checkbox.disabled=true;
  try{
    const r=await post('/api/admin/users/publish-default',{enabled:checkbox.checked},'PUT');
    const data=await r.json();if(!r.ok)throw Error(data.error||'Unable to update global publishing');
    $('#usersMsg').textContent=checkbox.checked?'Publishing enabled by default for all accounts.':'Publishing disabled by default; individual permissions are retained.';
    await loadUsers();
  }catch(err){checkbox.checked=!checkbox.checked;$('#usersMsg').textContent=err.message;}
  finally{checkbox.disabled=false;}
});
$('#usersList').addEventListener('click',e=>{
  const sort=e.target.closest('[data-sort]');if(!sort)return;
  const key=sort.dataset.sort;
  if(!USER_COLUMNS.some(c=>c[0]===key))return;
  usersSortDescending=usersSortKey===key?!usersSortDescending:false;
  usersSortKey=key;renderUsersTable();
});
$("#usersList").addEventListener("change",async e=>{
  const t=e.target.closest("[data-user-publish]");if(!t)return;
  t.disabled=true;
  try {
    const r=await post(`/api/admin/users/${encodeURIComponent(t.dataset.userPublish)}/publish`,{enabled:t.checked},"PUT");
    const j=await r.json();if(!r.ok)throw Error(j.error||"Could not save permission");
    $("#usersMsg").textContent="Publishing permission updated.";
    await loadUsers();
  }catch(err){t.checked=!t.checked;$("#usersMsg").textContent=err.message;}
  t.disabled=false;
});
let pendingDeleteUser=null;
$("#usersList").addEventListener("click",e=>{
  const btn=e.target.closest("[data-delete-user]");if(!btn)return;
  pendingDeleteUser=btn.dataset.deleteUser;
  $("#deleteUserDescription").textContent=`Permanently delete ${btn.dataset.deleteName}, their account, playlists, attributed interactions and submitted links? Music files will remain.`;
  $("#deleteUserForm").reset();$("#deleteUserMsg").textContent="";
  $("#deleteUserDlg").showModal();
});
$("#deleteUserCancel").onclick=()=>$("#deleteUserDlg").close();
$("#deleteUserForm").onsubmit=async e=>{
  e.preventDefault();
  if(!pendingDeleteUser)return;
  if($("#deleteUserWord").value.trim()!=="delete"){$("#deleteUserMsg").textContent='Type exactly "delete".';return;}
  const btn=$("#deleteUserForm button[type=submit]");btn.disabled=true;
  try{
    const r=await post(`/api/admin/users/${encodeURIComponent(pendingDeleteUser)}`,{
      password:$("#deleteUserPassword").value,confirm:$("#deleteUserWord").value},"DELETE");
    const j=await r.json();if(!r.ok)throw Error(j.error||"Unable to delete account");
    $("#deleteUserDlg").close();$("#usersMsg").textContent="User and attributed data deleted.";pendingDeleteUser=null;await loadUsers();
  }catch(err){$("#deleteUserMsg").textContent=err.message;}finally{btn.disabled=false;}
};

// v18.1.2 — processes and administrator audit history.
let operationsTab='running',opsCursor=null,opsLogRows=[],opsPollTimer=null;
function showOperationsTab(which='running'){
  operationsTab=which==='logs'?'logs':'running';
  $('#opsRunningPanel').classList.toggle('hidden',operationsTab!=='running');
  $('#opsLogsPanel').classList.toggle('hidden',operationsTab!=='logs');
  for(const [key,id] of [['running','opsTabRunning'],['logs','opsTabLogs']]){
    const selected=key===operationsTab;const btn=$('#'+id);btn.classList.toggle('active',selected);btn.setAttribute('aria-selected',String(selected));
  }
  if(operationsTab==='logs')void loadOperationsLogs();else void loadOperations();
}
$('#opsTabRunning').onclick=()=>{location.hash='processes';showOperationsTab('running');};
$('#opsTabLogs').onclick=()=>{location.hash='processes/logs';showOperationsTab('logs');};
const opsDate=ms=>Number(ms)?new Date(Number(ms)).toLocaleString():'—';
async function loadOperations(){
  try{const r=await fetch('/api/admin/processes',{cache:'no-store'});if(!r.ok)throw Error('Unable to load processes');const data=await r.json();
    $('#opsObserved').textContent='Last updated '+opsDate(data.observed_at);
    $('#opsProcessList').innerHTML=data.processes?.length?data.processes.map(p=>`<div class="ops-item"><div class="form" style="justify-content:space-between;gap:8px"><strong>${esc(p.name)}</strong><span class="ops-state" data-state="${esc(p.state)}">${esc(p.state)}</span></div><small>${esc(p.category||'Operation')} · ${opsDate(p.started_at||p.updated_at)}</small>${p.message?`<p class="muted">${esc(p.message)}</p>`:''}${p.progress!==null&&p.progress!==undefined?`<progress max="100" value="${Math.max(0,Math.min(100,Number(p.progress)||0))}"></progress>`:''}</div>`).join(''):'<p class="muted">No tracked operations yet. New jobs appear here as they run.</p>';
  }catch(e){$('#opsProcessList').textContent=e.message;}
}
$('#opsRefresh').onclick=loadOperations;
async function loadOperationsLogs(more=false){
  const target=$('#opsLogList');if(!more){opsCursor=null;opsLogRows=[];target.textContent='Loading…';}
  try{const url='/api/admin/processes/logs'+(more&&opsCursor?'?before='+encodeURIComponent(opsCursor):'');const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Unable to load logs');const data=await r.json();
    opsLogRows.push(...(data.entries||[]));opsCursor=data.next||null;
    target.innerHTML=opsLogRows.length?`<div class="ops-log-list">${opsLogRows.map(x=>`<div class="ops-log"><time>${opsDate(x.happened_at)}</time><span>${esc(x.actor)}</span><code>${esc(x.method)} ${esc(x.action)}</code><b class="${x.status>=400?'ops-error':'ops-ok'}">HTTP ${Number(x.status)||0}</b></div>`).join('')}</div>`:'<p class="muted">No logged actions yet.</p>';
    $('#opsLogsMore').classList.toggle('hidden',!opsCursor);
  }catch(e){$('#opsLogsMessage').textContent=e.message;}
}
$('#opsLogsRefresh').onclick=()=>loadOperationsLogs(false);
$('#opsLogsMore').onclick=()=>loadOperationsLogs(true);
$('#opsLogsClear').onclick=async()=>{
  if(!confirm('Clear this server’s administrative action history? This cannot be undone.'))return;
  const phrase=prompt('Type clear logs to confirm deleting the history:');if(phrase!=='clear logs')return;
  try{const r=await post('/api/admin/processes/logs/clear',{confirm:phrase},'DELETE');if(!r.ok)throw Error((await r.json()).error||'Failed');
    $('#opsLogsMessage').textContent='Logs cleared. This action remains as the first new entry.';await loadOperationsLogs(false);
  }catch(e){$('#opsLogsMessage').textContent=e.message;}
};
$('#opsLogsDownload').onclick=async()=>{
  const btn=$('#opsLogsDownload');btn.disabled=true;$('#opsLogsMessage').textContent='Preparing text export…';
  try{let cursor='',entries=[],pages=0;
    do{const r=await fetch('/api/admin/processes/logs'+(cursor?'?before='+encodeURIComponent(cursor):''),{cache:'no-store'});if(!r.ok)throw Error('Unable to export logs');const data=await r.json();entries.push(...(data.entries||[]));cursor=data.next||'';pages++;if(pages>500)throw Error('Export too large; ask admin to clear old logs or export smaller intervals.');}while(cursor);
    const text=['WASP administrative action log','Exported: '+new Date().toISOString(),'Includes admin actions recorded since v18.1.2; no passwords or request bodies.','',...entries.map(x=>`${new Date(x.happened_at).toISOString()} | ${x.actor} | ${x.method} ${x.action} | HTTP ${x.status}`)].join('\n');
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='wasp-admin-logs-'+new Date().toISOString().slice(0,10)+'.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
    $('#opsLogsMessage').textContent=`Downloaded ${entries.length} logged actions.`;
  }catch(e){$('#opsLogsMessage').textContent=e.message;}finally{btn.disabled=false;}
};
setInterval(()=>{if(location.hash.split('/')[0]==='#processes'&&operationsTab==='running'&&!document.hidden&&!$('#panel').classList.contains('hidden'))void loadOperations();},5000);

async function show() {
  const { admin } = await (await fetch("/api/me")).json();
  $("#login").classList.toggle("hidden", admin);
  $("#panel").classList.toggle("hidden", !admin);
  if (admin) {
    const me=await(await fetch("/api/me",{cache:"no-store"})).json();
    window.waspGuestAds?.session(me);
    $("#adminAccountName").textContent=me.username||"admin";
    $("#adminNewName").value=me.username||"admin";
    showPane(); refresh(); loadPlaylists(); loadRequests(); loadSite(); loadNetwork(); syncMode();
    void checkReleases();
    fetch("/api/admin/version",{cache:"no-store"}).then(r=>r.json()).then(v=>{
      $("#adminBuild").textContent=`WASP v${v.version||"?"} · ${v.label||""}${v.sha?' · '+v.sha.slice(0,8):''}`;
    }).catch(()=>{$("#adminBuild").textContent="WASP · Version unavailable";});
  }
}
function showAddSubtab(which='upload'){
  const recreation=which==='recreate';
  $('#addUploadPanel').classList.toggle('hidden',recreation);
  $('#addRecreatePanel').classList.toggle('hidden',!recreation);
  $('#addTabUpload').setAttribute('aria-selected',String(!recreation));
  $('#addTabRecreate').setAttribute('aria-selected',String(recreation));
  if(recreation)void loadCollectionDraftHistory();
}
$('#addTabUpload').onclick=()=>{location.hash='add';showAddSubtab('upload')};
$('#addTabRecreate').onclick=()=>{location.hash='add/recreate';showAddSubtab('recreate')};
const recreateKind=()=>$('#recreateKind').value;
$('#recreateKind').onchange=()=>{$('#spotifyCollectionResults').innerHTML='';$('#spotifyCollectionSearch').value='';};
function syncMode() {
  $("#plField").classList.toggle("hidden", mode() !== "playlist");
  $("#alField").classList.toggle("hidden", mode() !== "album");
  $("#hint").textContent = HINTS[mode()];


}
document.querySelectorAll("input[name=mode]").forEach((r) => r.addEventListener("change", syncMode));

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const r = await post("/api/login", { id: $("#id").value, password: $("#pw").value });
  if (r.ok) { window.waspGuestAds?.changed(true);$("#pw").value = ""; $("#loginMsg").textContent = ""; show(); }
  else $("#loginMsg").textContent = (await r.json()).error;
});
$("#logout").addEventListener("click", async () => { await post("/api/logout", {});adsRead=null;adsToken="";adField.disabled=true;try{localStorage.setItem("wasp:guest-ads:session",String(Date.now()));}catch{} show(); });

// ---------- music collection (30 per page, newest first) ----------
const PAGE = 30;
let page = 1, songQ = "", imgFor = null;
async function refresh() {
  window.__tracks = await (await fetch("/api/tracks")).json().then((x) => (Array.isArray(x) ? x : [])).catch(() => []);
  renderSongs();
}

async function showTrackLocations(id,track){
  document.getElementById('trackLocationDialog')?.remove();
  const dlg=document.createElement('dialog');dlg.id='trackLocationDialog';dlg.className='track-location-dialog';
  dlg.innerHTML=`<div class="track-location-content"><h2>Track locations</h2><p><b>${esc(track.title)}</b> · ${esc(track.artist||'Unknown artist')}</p><p class="muted" id="trackLocationMessage">Checking current folder inventory…</p><div id="trackLocationRows"></div><div class="form" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn" id="trackLocationClose">Close</button></div></div>`;
  document.body.appendChild(dlg);dlg.querySelector('#trackLocationClose').onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();dlg.showModal();
  try{
    const response=await fetch('/api/admin/tracks/'+encodeURIComponent(id)+'/locations',{cache:'no-store'}),data=await response.json();
    if(!response.ok)throw Error(data.error||'Unable to locate this track');
    const rows=dlg.querySelector('#trackLocationRows');if(!rows)return;
    rows.innerHTML=`<p class="muted">${data.playlist_references||0} playlist reference(s) · ${data.track.plays||0} plays · ${data.copies.length} indexed ${data.copies.length===1?'copy':'copies'}</p>`+
      `<div style="overflow-x:auto"><table><thead><tr><th>Track record</th><th>Source / file location</th><th>Playback status</th></tr></thead><tbody>`+
      data.copies.map(item=>`<tr><td><b>${esc(item.title||item.id)}</b><br><small class="muted">${esc(item.id)}${item.is_current?' · Selected record':''}</small></td><td><span class="muted">${esc(item.source)}</span><div class="track-location-path">${esc(item.path||'Path unavailable: run folder Refresh or SHA-256 scan')}</div></td><td>${item.availability==='available'?'<strong class="track-location-good">Available</strong>':item.availability==='missing'?'<strong class="track-location-bad">Missing / not indexed</strong>':'Not verified'}${item.status?`<small class="muted"> · ${esc(item.status)}</small>`:''}</td></tr>`).join('')+'</tbody></table></div>'+
      `<p class="muted">${esc(data.note)}</p>`+
      (data.copies.some(x=>x.is_current&&x.availability==='missing')?'<p class="muted">If the physical file still exists, use Music Folders → Refresh. If it was removed, a verified identical surviving copy can replace broken playlist references without deleting music or play history.</p>':'');
    const absent=data.copies.find(x=>x.is_current&&x.source==='folder'&&x.availability==='missing');
    const survivor=data.sha256&&data.copies.find(x=>!x.is_current&&x.source==='folder'&&x.availability==='available'&&x.sha256===data.sha256);
    if(absent&&survivor&&data.playlist_references>0){
      const button=document.createElement('button');button.type='button';button.className='btn ghost';
      button.textContent='Repair playlist links using surviving copy';
      rows.appendChild(button);
      button.onclick=async()=>{
        if(!confirm('Replace broken playlist references for this missing track with the verified SHA-256 identical survivor? No audio or listening history will be deleted.'))return;
        button.disabled=true;
        try{
          const r=await post('/api/admin/tracks/'+encodeURIComponent(id)+'/repair-refs',{replace_with:survivor.id,confirm:'repair playlist references'});
          const result=await r.json();if(!r.ok)throw Error(result.error||'Repair refused');
          dlg.querySelector('#trackLocationMessage').textContent=`Repaired ${result.repaired} playlist reference(s). Reload the playlist to test playback.`;
          await refresh();button.remove();
        }catch(e){dlg.querySelector('#trackLocationMessage').textContent=e.message;button.disabled=false;}
      };
    }
    dlg.querySelector('#trackLocationMessage').textContent='Container paths are shown for Docker mounts. Host paths may differ.';
  }catch(error){if(dlg.querySelector('#trackLocationMessage'))dlg.querySelector('#trackLocationMessage').textContent=error.message;}
}
function renderSongs() {
  const all = (window.__tracks || []).filter((t) => !songQ || `${t.title} ${t.artist} ${albumName(t)}`.toLowerCase().includes(songQ));
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  page = Math.min(Math.max(1, page), pages);
  const from = (page - 1) * PAGE, list = all.slice(from, from + PAGE);
  $("#count").textContent = all.length ? `(${from + 1}–${from + list.length} of ${all.length})` : "(0)";
  $("#rows").innerHTML = list.length ? list.map((t) => `<tr data-id="${t.id}">
    <td>${esc(t.title)}</td><td>${esc(artistLine(t))}</td><td>${esc(albumName(t) || "Single")}</td><td>${t.plays}</td>
    <td style="white-space:nowrap"><button class="btn ghost" data-act="locate" ${small}>Location</button> <button class="btn ghost" data-act="edit" ${small}>Edit</button>
    <button class="btn danger" data-act="del" ${small}>Delete</button></td></tr>`).join("")
    : `<tr><td colspan="5" class="muted">${songQ ? "No songs match your search." : "No songs yet. Add some under Add music."}</td></tr>`;
  $("#pager").innerHTML = pages > 1 ? pagerHtml(page, pages) : "";
}
function pagerHtml(cur, pages) {
  const set = new Set([1, pages]);
  for (let i = cur - 2; i <= cur + 2; i++) if (i >= 1 && i <= pages) set.add(i);
  let out = `<button class="pg" data-p="${cur - 1}" aria-label="Previous page"${cur === 1 ? " disabled" : ""}>‹</button>`, prev = 0;
  for (const n of [...set].sort((a, b) => a - b)) {
    if (n - prev > 1) out += '<span class="muted" aria-hidden="true">…</span>';
    out += `<button class="pg" data-p="${n}" aria-label="Page ${n}"${n === cur ? ' aria-current="page"' : ""}>${n}</button>`;
    prev = n;
  }
  return out + `<button class="pg" data-p="${cur + 1}" aria-label="Next page"${cur === pages ? " disabled" : ""}>›</button>`;
}
$("#pager").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-p]");
  if (b && !b.disabled) { page = +b.dataset.p; renderSongs(); $("#songQ").scrollIntoView({ block: "center" }); }
});
$("#songQ").addEventListener("input", (e) => { songQ = e.target.value.trim().toLowerCase(); page = 1; renderSongs(); });
$("#rows").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const id = b.closest("tr").dataset.id, t = window.__tracks.find((x) => x.id === id);
  if (b.dataset.act === "locate") {
    await showTrackLocations(id,t);return;
  }
  if (b.dataset.act === "del") {
    if (id.startsWith('folder-')) {alert('This is an indexed folder track. Its file is not a WASP upload and cannot be deleted here. Open Location to check availability, or use Duplicate management for eligible exact duplicates.');return;}
    if (confirm(`Delete "${t.title}"? This removes the managed upload and cannot be undone.`)) {
      const r=await fetch('/api/admin/tracks/'+encodeURIComponent(id),{method:'DELETE'}),j=await r.json().catch(()=>({}));
      if(!r.ok){alert(j.error||'Delete was refused');return;}await refresh();await loadPlaylists();
    }
  } else {
    const title = prompt("Title", t.title); if (title === null) return;
    const artist = prompt('Artist(s). Separate several artists with ";". Add a ";" at the end to keep a comma inside one name.', artistsOf(t).join("; ")); if (artist === null) return;
    const album = prompt("Album (leave empty for a single)", albumName(t)); if (album === null) return;
    await post("/api/admin/tracks/" + id, { title, artist, album }, "PATCH"); refresh();
  }
});

// ---------- administrator Spotify imports / server-playlist promotion ----------
// The existing authenticated import APIs already assign the admin an isolated
// draft owner. Do not expose these routes as public user playlists.
let adminSpotifyExpanded = new Set();
const adminSpotifyMessage = (message) => { $('#plAdminSpotifyMessage').textContent = message; };
async function adminSpotifyApi(url, body) {
  const response = body === undefined ? await fetch(url, {cache:'no-store'}) : await post(url, body);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || ('HTTP '+response.status));
  return data;
}
async function loadAdminSpotifyDrafts() {
  const box = $('#plAdminSpotifyDrafts');
  box.textContent = 'Loading administrator drafts…';
  try {
    const [imports, owned] = await Promise.all([
      adminSpotifyApi('/api/user/spotify-imports'),adminSpotifyApi('/api/user/playlists')
    ]);
    if (!Array.isArray(imports) || !Array.isArray(owned)) throw Error('Invalid playlist data');
    const byId = new Map(owned.map(p => [p.id,p]));
    const active = imports.filter(row => row.state === 'draft');
    if (!active.length) {box.textContent='No unfinished administrator imports. Import a Spotify or Deezer playlist above to create one.';return;}
    box.innerHTML = active.map(item => {
      const name = byId.get(item.playlist_id)?.name || 'Playlist import';
      const busy = adminSpotifyExpanded.has(item.id);
      return `<div class="admin-spotify-draft" data-admin-import="${esc(item.id)}">
        <div class="form" style="align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <strong>${esc(name)}</strong><span class="muted">${Number(item.matched||0)} / ${Number(item.total||0)} matched · ${Number(item.local||0)} local · ${Number(item.peer||0)} peers · ${Number(item.missing||0)} missing</span>
        </div>
        <div class="form" style="flex-wrap:wrap;gap:8px;margin-top:12px">
          <button type="button" class="btn ghost" data-admin-spotify-action="refresh">Refresh matches</button>
          <button type="button" class="btn ghost" data-admin-spotify-action="missing" aria-expanded="${busy}">${busy?'Hide missing songs':'Review missing songs'}</button>
          <button type="button" class="btn" data-admin-spotify-action="done">${item.missing||item.partial?'Mark as done ANYWAYS':'Mark as done'}</button>
        </div>
        <p class="muted">Draft saved on this server. You can return later. Completing moves it to Server playlists.</p>
        <div data-admin-missing="${esc(item.id)}" ${busy?'':'hidden'}><p class="muted">Loading missing songs…</p></div>
      </div>`;
    }).join('');
    for (const id of adminSpotifyExpanded) if (active.some(row => row.id === id)) await loadAdminSpotifyMissing(id);
  } catch (error) { box.textContent = 'Could not load administrator drafts: '+error.message; }
}
async function loadAdminSpotifyMissing(id) {
  const box = [...document.querySelectorAll('[data-admin-missing]')].find(e => e.dataset.adminMissing===id);
  if (!box) return;
  box.hidden = false;
  try {
    const data = await adminSpotifyApi('/api/user/spotify-imports/'+encodeURIComponent(id)+'/missing');
    const songs = Array.isArray(data.songs) ? data.songs : [];
    if (!songs.length) { box.textContent='All currently known songs have matches.';return; }
    box.innerHTML = `<p class="muted">Check local and peer results, request the original song, or choose a different version. Selection is saved to this draft.</p>`+
      songs.map(t => `<div class="admin-spotify-missing-row" data-admin-song-index="${Number(t.request_index)}" style="border-top:1px solid var(--line);padding:12px 0">
        <div class="form" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span><strong>${esc(t.t)}</strong> <span class="muted">· ${esc(t.a)}</span></span>
          <span class="form" style="gap:8px"><button class="btn ghost" type="button" data-admin-spotify-action="potential">Potential matches</button><button class="btn ghost" type="button" data-admin-spotify-action="request">Request song</button></span>
        </div>
        <div class="admin-spotify-candidates" hidden></div>
      </div>`).join('');
  } catch (error) { box.textContent=error.message; }
}
function showPlaylistSubtab(view='server') {
  const recreate = view === 'recreate';
  $('#plTabServer').setAttribute('aria-selected',String(!recreate));
  $('#plTabRecreate').setAttribute('aria-selected',String(recreate));
  $('#plServerPanel').classList.toggle('hidden',recreate);
  $('#plSpotifyPanel').classList.toggle('hidden',!recreate);
  if (recreate) void loadAdminSpotifyDrafts();
}
$('#plTabServer').onclick = () => {location.hash='playlists';};
$('#plTabRecreate').onclick = () => {location.hash='playlists/recreate';};
$('#plAdminSpotifyReload').onclick=()=>loadAdminSpotifyDrafts();
$('#plAdminSpotifyForm').onsubmit=async event=>{
  event.preventDefault();
  const btn=$('#plAdminSpotifySubmit');btn.disabled=true;
  adminSpotifyMessage('Checking Spotify and matching available local and peer songs…');
  try{
    const data=await adminSpotifyApi('/api/user/spotify-import',{url:$('#plAdminSpotifyUrl').value.trim()});
    $('#plAdminSpotifyUrl').value='';
    adminSpotifyMessage(`Draft created: ${Number(data.local||0)} local · ${Number(data.peer||0)} peer · ${Number(data.missing||0)} missing. It remains private until you mark it done.`);
    await loadAdminSpotifyDrafts();
  }catch(error){adminSpotifyMessage(error.message);}finally{btn.disabled=false;}
};
$('#plAdminSpotifyDrafts').addEventListener('click',async event=>{
  const button=event.target.closest('button[data-admin-spotify-action]');if(!button)return;
  const row=button.closest('[data-admin-import]');if(!row)return;
  const id=row.dataset.adminImport,act=button.dataset.adminSpotifyAction;
  const song=button.closest('[data-admin-song-index]');
  if(act==='missing'){
    if(adminSpotifyExpanded.has(id)){adminSpotifyExpanded.delete(id);row.querySelector('[data-admin-missing]').hidden=true;button.textContent='Review missing songs';}
    else{adminSpotifyExpanded.add(id);button.textContent='Hide missing songs';await loadAdminSpotifyMissing(id);}
    return;
  }
  if(act==='done'){
    const missing=Number((row.querySelector('.muted')?.textContent||'').match(/(\d+) missing/)?.[1]||0);
    if(!confirm(missing?`Mark this administrator playlist done with ${missing} missing songs? It will be published to Server playlists; missing songs can be added later.`:'Publish this administrator draft to Server playlists?'))return;
  }
  button.disabled=true;
  try{
    if(act==='refresh'){
      const data=await adminSpotifyApi('/api/user/spotify-imports/'+encodeURIComponent(id)+'/refresh',{});
      adminSpotifyMessage(`Refresh complete. ${data.matched||0} matched, ${data.missing||0} still missing.`);
      await loadAdminSpotifyDrafts();
    }else if(act==='done'){
      const data=await adminSpotifyApi('/api/user/spotify-imports/'+encodeURIComponent(id)+'/complete',{confirm_partial:true});
      adminSpotifyExpanded.delete(id);
      adminSpotifyMessage('Published to Server playlists: '+(data.server_name||'Completed playlist')+'. Manage it under Server playlists.');
      await Promise.all([loadAdminSpotifyDrafts(),loadPlaylists()]);
    }else if(act==='request'&&song){
      const title=song.querySelector('strong')?.textContent||'',artist=song.querySelector('.muted')?.textContent?.replace(/^\s*·\s*/,'')||'';
      const result=await adminSpotifyApi('/api/user/spotify-imports/'+encodeURIComponent(id)+'/request',{title,artist});
      adminSpotifyMessage(result.in_library?'That recording is already available. Review Potential matches.':result.already_requested?'Already requested in HIVE.':'Song request submitted.');
    }else if(act==='potential'&&song){
      const results=song.querySelector('.admin-spotify-candidates'),index=Number(song.dataset.adminSongIndex);
      results.hidden=false;
      results.innerHTML=`<div class="form" style="gap:8px"><input aria-label="Search potential matches" class="admin-spotify-query" placeholder="Search title, artist or album" style="flex:1;min-width:170px"><button type="button" class="btn ghost" data-admin-spotify-action="search-candidates">Search</button></div><div class="admin-spotify-candidate-list" role="status">Searching local songs and peers…</div>`;
      await adminSpotifyCandidates(id,index,'',results);
    }else if(act==='search-candidates'&&song){
      const results=song.querySelector('.admin-spotify-candidates');
      await adminSpotifyCandidates(id,Number(song.dataset.adminSongIndex),results.querySelector('input')?.value||'',results);
    }else if(act==='choose'&&song){
      const selection={index:Number(song.dataset.adminSongIndex),id:button.dataset.trackId,origin:button.dataset.origin||''};
      const result=await adminSpotifyApi('/api/user/spotify-imports/'+encodeURIComponent(id)+'/choose',selection);
      adminSpotifyMessage(`Matched to ${result.chosen?.title||'selected song'}. Draft saved.`);
      await loadAdminSpotifyDrafts();
    }
  }catch(error){adminSpotifyMessage(error.message);}finally{button.disabled=false;}
});
async function adminSpotifyCandidates(id,index,query,box){
  const list=box.querySelector('.admin-spotify-candidate-list');list.textContent='Searching…';
  try{
    const data=await adminSpotifyApi('/api/user/spotify-imports/'+encodeURIComponent(id)+'/candidates',{index,query});
    list.innerHTML=data.candidates?.length?data.candidates.map(t=>`<div class="form" style="justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(t.title)} <span class="muted">· ${esc(t.artist)} · ${esc(t.album||'')} · ${t.peer?'Peer':'Local'}</span></span><button class="btn ghost" type="button" data-admin-spotify-action="choose" data-track-id="${esc(t.id)}" data-origin="${esc(t.origin||'')}">Use this song</button></div>`).join(''):'No candidate found. Try a shorter title or artist search.';
  }catch(error){list.textContent=error.message;}
}
// ---------- playlists: 15 per page, search, view / add / remove songs ----------
const PL_PAGE = 15;
let plPage = 1, plQ = "";
const openPl = new Set(), addOpen = new Set(), addQ = new Map();
async function loadPlaylists() {
  const pls = await (await fetch("/api/playlists")).json().then((x) => (Array.isArray(x) ? x : [])).catch(() => []);
  window.__pls = pls;
  $("#plList").innerHTML = pls.map((p) => `<option value="${esc(p.name)}">`).join("");
  renderPlaylists();
}
const songById = () => new Map((window.__tracks || []).map((t) => [t.id, t]));
function foundHtml(p) {
  const q = (addQ.get(p.id) || "").toLowerCase();
  if (!q) return `<p class="muted" style="margin:6px 0">Type to search your library.</p>`;
  const have = new Set(p.tracks);
  const hits = (window.__tracks || []).filter((t) => !have.has(t.id) && `${t.title} ${artistLine(t)} ${albumName(t)}`.toLowerCase().includes(q)).slice(0, 8);
  return hits.length ? `<ul class="missing">${hits.map((t) => `<li style="display:flex;align-items:center;justify-content:space-between;gap:10px"><span>${esc(t.title)} <span class="muted">· ${esc(artistLine(t))}</span></span><button class="btn ghost" data-a="addthis" data-id="${t.id}" ${small}>Add</button></li>`).join("")}</ul>`
    : `<p class="muted" style="margin:6px 0">No songs in the library match that (or they are already in this playlist).</p>`;
}
function detailHtml(p) {
  const by = songById(), songs = p.tracks.map((id) => by.get(id)).filter(Boolean), adding = addOpen.has(p.id);
  return `<div class="form" style="margin:8px 0"><button class="btn ghost" data-a="addsong" aria-expanded="${adding}" ${small}>Add song</button>${adding ? `<label class="hidden" for="plAdd-${p.id}">Search the library</label><input id="plAdd-${p.id}" data-addq="${p.id}" type="search" placeholder="Search the library" value="${esc(addQ.get(p.id) || "")}" style="flex:1;min-width:200px;max-width:360px;height:40px">` : ""}</div>
    ${adding ? `<div id="found-${p.id}">${foundHtml(p)}</div>` : ""}
    ${songs.length ? `<ul class="missing" style="max-height:340px">${songs.map((t) => `<li style="display:flex;align-items:center;justify-content:space-between;gap:10px"><button type="button" class="linkbtn" data-a="playsong" data-id="${t.id}" title="Play">▶ ${esc(t.title)} <span class="muted">· ${esc(artistLine(t))}</span></button><button class="btn danger" data-a="rmsong" data-id="${t.id}" ${small}>Remove</button></li>`).join("")}</ul>` : `<p class="muted" style="margin:8px 0">No songs in this playlist yet.</p>`}`;
}
function renderPlaylists() {
  const all = (window.__pls || []).filter((p) => !plQ || p.name.toLowerCase().includes(plQ));
  const pages = Math.max(1, Math.ceil(all.length / PL_PAGE));
  plPage = Math.min(Math.max(1, plPage), pages);
  const list = all.slice((plPage - 1) * PL_PAGE, plPage * PL_PAGE);
  $("#plRows").innerHTML = list.length ? `<table><tbody>${list.map((p) => {
    const open = openPl.has(p.id);
    return `<tr data-pl="${p.id}">
    <td style="width:56px">${mini(p.cover_v ? `/art/playlist?id=${p.id}&v=${p.cover_v}` : "", p.name)}</td>
    <td>${esc(p.name)}<br><span class="muted">${p.tracks.length} songs · ${p.cover_v ? "custom image" : "automatic album grid"}</span></td>
    <td style="text-align:right;white-space:nowrap"><button class="btn ghost" data-a="view" aria-expanded="${open}" ${small}>${open ? "Collapse" : "View"}</button>
    <button class="btn ghost" data-a="img" ${small}>Change image</button>
    ${p.cover_v ? `<button class="btn ghost" data-a="reset" ${small}>Use automatic</button>` : ""}
    <button class="btn danger" data-a="del" ${small}>Delete</button></td></tr>${open ? `<tr class="reqdetail" data-pd="${p.id}"><td></td><td colspan="2">${detailHtml(p)}</td></tr>` : ""}`;
  }).join("")}</tbody></table>` : plQ ? "No playlists match your search." : "No playlists yet.";
  $("#plPager").innerHTML = pages > 1 ? pagerHtml(plPage, pages) : "";
}
$("#plQ").addEventListener("input", (e) => { plQ = e.target.value.trim().toLowerCase(); plPage = 1; renderPlaylists(); });
$("#plPager").addEventListener("click", (e) => { const b = e.target.closest("button[data-p]"); if (b && !b.disabled) { plPage = +b.dataset.p; renderPlaylists(); $("#plQ").scrollIntoView({ block: "center" }); } });
$("#plRows").addEventListener("input", (e) => { // search while adding a song: only the result list is redrawn, so typing is not interrupted
  const i = e.target.closest("[data-addq]"); if (!i) return;
  addQ.set(i.dataset.addq, i.value.trim());
  const p = (window.__pls || []).find((x) => x.id === i.dataset.addq), box = $(`#found-${i.dataset.addq}`);
  if (p && box) box.innerHTML = foundHtml(p);
});
$("#plRows").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b || !b.dataset.a) return;
  const tr = b.closest("tr"), id = tr.dataset.pl || tr.dataset.pd, act = b.dataset.a;
  const p = (window.__pls || []).find((x) => x.id === id) || {};
  if (act === "view") { openPl.has(id) ? openPl.delete(id) : openPl.add(id); renderPlaylists(); return; }
  if (act === "addsong") { addOpen.has(id) ? addOpen.delete(id) : addOpen.add(id); renderPlaylists(); const i = $(`[data-addq="${id}"]`); if (i) i.focus(); return; }
  if (act === "playsong") {
    const t = songById().get(b.dataset.id), a = $("#plAudio");
    $("#plPlayer").classList.remove("hidden"); $("#plNow").textContent = t ? `Now playing: ${t.title} · ${artistLine(t)}` : "";
    a.src = "/audio/" + b.dataset.id; a.play().catch(() => {}); return;
  }
  if (act === "rmsong") {
    const t = songById().get(b.dataset.id);
    if (!confirm(`Remove "${t ? t.title : "this song"}" from "${p.name}"? The song stays in the library.`)) return;
    await fetch(`/api/admin/playlists/${id}/tracks/${b.dataset.id}`, { method: "DELETE" }); await loadPlaylists(); return;
  }
  if (act === "addthis") {
    await post(`/api/admin/playlists/${id}/tracks`, { track_id: b.dataset.id });
    await loadPlaylists(); const i = $(`[data-addq="${id}"]`); if (i) i.focus(); return;
  }
  if (act === "img") { imgFor = id; $("#plImg").click(); }
  else if (act === "reset") { await fetch(`/api/admin/playlists/${id}/cover`, { method: "DELETE" }); loadPlaylists(); }
  else if (act === "del" && confirm(`Delete the playlist "${p.name}"? The songs stay in the library.`)) { await fetch("/api/admin/playlists/" + id, { method: "DELETE" }); openPl.delete(id); loadPlaylists(); }
});
$("#plImg").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  const msg = $("#plMsg"); msg.className = "msg err"; msg.textContent = "";
  if (!f || !imgFor) return;
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) { msg.textContent = "Choose a JPEG, PNG or WebP image under 5 MB."; return; }
  const r = await fetch(`/api/admin/playlists/${imgFor}/cover`, { method: "PUT", headers: { "content-type": f.type }, body: f });
  if (r.ok) { msg.className = "msg"; msg.textContent = "Playlist image updated."; loadPlaylists(); }
  else msg.textContent = (await r.json().catch(() => ({}))).error || "Upload failed.";
});

// Spotify settings live in Requests, not in public site branding settings.
let spotifyConfigLoaded = false;
let dmxSettingsLoaded=false;
function showRequestTab(kind='queue'){
 const spotify=kind===true||kind==='spotify',dmx=kind==='dmx';
 $('#spotifyHttpsWarning').classList.toggle('hidden',location.protocol==='https:'||['localhost','127.0.0.1',''].includes(location.hostname));
 for(const [tab,active] of [['reqTabQueue',!spotify&&!dmx],['reqTabSpotify',spotify],['reqTabDMX',dmx]])$('#'+tab).setAttribute('aria-selected',String(active));
 $('#reqQueuePanel').classList.toggle('hidden',spotify||dmx);
 $('#reqSpotifyPanel').classList.toggle('hidden',!spotify);
 $('#reqDMXPanel').classList.toggle('hidden',!dmx);
 if(spotify&&!spotifyConfigLoaded)loadSpotifyConfig();
 if(dmx)void loadDmxPushSettings();
}
$('#reqTabQueue').onclick=()=>{location.hash='requests';showRequestTab('queue');};
$('#reqTabSpotify').onclick=()=>{location.hash='requests/spotify';showRequestTab('spotify');};
$('#reqTabDMX').onclick=()=>{location.hash='requests/dmx';showRequestTab('dmx');};
async function loadDmxPushSettings(){
 const status=$('#dmxPushStatus');
 try{
  const r=await fetch('/api/admin/dmx',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Failed to load DMX configuration');
  $('#dmxEndpoint').value=d.endpoint||'';$('#dmxEnabled').checked=!!d.enabled;
  $('#dmxPushDetails').textContent=`Delivery acknowledgements: ${Number(d.delivered)||0} · Last attempt: ${d.lastAttempt?new Date(d.lastAttempt).toLocaleString():'never'} · ${d.supported?'Docker ready':'Docker deployment required'}`;
  status.textContent=d.lastError||'Configure the receiver before enabling automatic push.';
 }catch(e){status.textContent=e.message;}
}
$('#dmxSettingsForm').onsubmit=async e=>{
 e.preventDefault();const status=$('#dmxPushStatus');status.textContent='Saving…';
 try{const r=await post('/api/admin/dmx',{endpoint:$('#dmxEndpoint').value.trim(),enabled:$('#dmxEnabled').checked});const d=await r.json();if(!r.ok)throw Error(d.error||'Cannot save');status.textContent='Saved on this WASP deployment. Other WASP servers are unaffected.';await loadDmxPushSettings();}
 catch(e){status.textContent=e.message;}
};
$('#dmxPushNow').onclick=async()=>{
 const button=$('#dmxPushNow'),status=$('#dmxPushStatus');button.disabled=true;status.textContent='Sending pending requests…';
 try{const r=await post('/api/admin/dmx/push',{}),d=await r.json();if(!r.ok)throw Error(d.error||'Receiver unavailable');status.textContent=d.skipped?'Push is disabled. Enable and save the DMX address first.':`${d.delivered||0} new request(s) acknowledged by DMX-WASP.`;}
 catch(e){status.textContent=e.message;}
 finally{button.disabled=false;}
};
async function loadSpotifyConfig() {
  const state = $("#spotifyConfigState"), msg = $("#spotifyConfigMsg");
  state.textContent = "Loading Spotify settings…";
  try {
    const r = await fetch("/api/admin/spotify-config", { headers: { accept: "application/json" }, cache: "no-store" });
    const data = await r.json();
    if (!r.ok) throw Error(data.error || "Unable to load settings.");
    spotifyConfigLoaded = true;
    $("#spotifyClientId").value = data.client_id || "";
    $("#spotifyClientSecret").value = "";
    $("#spotifySecretHint").textContent = data.saved_in_admin
      ? "A secret is saved. Leave this field empty to keep it, or enter a new secret to replace it."
      : (data.secret_configured ? "Credentials are supplied by the server environment. Enter new values to override them." : "Enter the Client ID and Client Secret from your Spotify Developer app.");
    $("#spotifyConfigDelete").disabled = !data.saved_in_admin;
    state.textContent = data.locked
      ? "Saved credentials cannot be decrypted with the current server key. Enter a new secret to repair them."
      : (data.saved_in_admin ? "Spotify credentials saved securely on this server." : data.source === "environment" ? "Using credentials supplied by the server environment." : "Spotify playlist search is not configured.");
    if (!data.storage_ready) {
      state.textContent += " To save credentials in this page, first configure SPOTIFY_SETTINGS_KEY as a server secret.";
    }
    msg.textContent = "";
  } catch (e) {
    spotifyConfigLoaded = false;
    state.textContent = "";
    flashMsg("#spotifyConfigMsg", e.message || "Unable to load settings.", true);
  }
}
$("#spotifySettingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const save = $("#spotifyConfigSave");
  const id = $("#spotifyClientId").value.trim(), secret = $("#spotifyClientSecret").value;
  save.disabled = true;
  try {
    const r = await post("/api/admin/spotify-config", { client_id: id, client_secret: secret }, "PUT");
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(d.error || "Unable to save Spotify credentials.");
    $("#spotifyClientSecret").value = "";
    spotifyConfigLoaded = false;
    await loadSpotifyConfig();
    flashMsg("#spotifyConfigMsg", "Spotify credentials saved. Playlist search will use them if Spotify grants API access.");
  } catch (e) { flashMsg("#spotifyConfigMsg", e.message, true); }
  finally { save.disabled = false; }
});
$("#spotifyConfigDelete").addEventListener("click", async () => {
  if (!confirm("Remove saved Spotify credentials from this server? The paste-link option will still work.")) return;
  const btn = $("#spotifyConfigDelete"); btn.disabled = true;
  try {
    const r = await fetch("/api/admin/spotify-config", { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(d.error || "Unable to remove credentials.");
    spotifyConfigLoaded = false;
    await loadSpotifyConfig();
    flashMsg("#spotifyConfigMsg", "Saved Spotify credentials removed.");
  } catch (e) { flashMsg("#spotifyConfigMsg", e.message, true); }
  finally { btn.disabled = false; }
});

// ---------- requests ----------
const openReq = new Set();
const selectedRequests=new Set();let housekeepingBusy=false;
function paintRequestSelection(){
  const list=window.__reqs||[];
  $('#reqRemoveSelected').disabled=housekeepingBusy||!selectedRequests.size;
  $('#reqRefreshSelected').disabled=housekeepingBusy||!selectedRequests.size;
  $('#reqRefreshSelected').textContent=`Refresh selected${selectedRequests.size?' ('+selectedRequests.size+')':''}`;
  $('#reqRemoveSelected').textContent=`Remove selected${selectedRequests.size?' ('+selectedRequests.size+')':''}`;
  $('#reqSelectAll').textContent=list.length&&list.every(r=>selectedRequests.has(r.id))?'Clear selection':'Select visible';
  $('#reqSelectAll').disabled=housekeepingBusy||!list.length;
  $('#reqRemoveRemote').disabled=housekeepingBusy||!list.some(r=>r.remote);
  $('#reqRemoveAll').disabled=housekeepingBusy||!list.length;
}
async function requestHousekeeping(mode,ids=[]){
  if(housekeepingBusy)return;
  const local=mode==='all'||(mode==='selected'&&ids.some(id=>!id.includes('|')));
  if(!confirm(`${mode==='remote'?'Remove all received HIVE requests':mode==='all'?'Remove all active requests':`Remove ${ids.length} selected request(s)`}? Remote requests are permanently dismissed only on this WASP (including offline origins). Use Remove until online for temporary offline removal.${local?' Local requests will be cancelled on HIVE.':''} Music and completed history are kept.`))return;
  housekeepingBusy=true;paintRequestSelection();
  try{
    const batches=mode==='selected'?Array.from({length:Math.ceil(ids.length/8)},(_,i)=>ids.slice(i*8,i*8+8)):[[]];
    let removed=0,more=false;
    for(const batch of batches){
      let rounds=0;do{
        const res=await post('/api/admin/requests/housekeeping',{mode,ids:batch,confirm:true});
        const j=await res.json();if(!res.ok)throw Error(j.error||'Unable to remove requests');
        removed+=Number(j.local||0)+Number(j.remote||0);more=!!j.more;
      }while(more&&++rounds<64);
    }
    selectedRequests.clear();openReq.clear();flashMsg('#reqMsg',`${removed} request(s) removed.${more?' More requests remain; repeat to finish.':''}`);
  }catch(e){flashMsg('#reqMsg',e.message,true);}
  finally{housekeepingBusy=false;await loadRequests();}
}
$('#reqSelectAll').onclick=()=>{const list=window.__reqs||[];const all=list.every(r=>selectedRequests.has(r.id));selectedRequests.clear();if(!all)list.forEach(r=>selectedRequests.add(r.id));document.querySelectorAll('#reqRows [data-request-select]').forEach(x=>x.checked=selectedRequests.has(x.dataset.requestSelect));paintRequestSelection();};
async function reviewRequests(action,ids,confirmDone=false){
  if(housekeepingBusy||!ids.length)return;
  housekeepingBusy=true;paintRequestSelection();
  try{
    let all=[];for(let i=0;i<ids.length;i+=8){const res=await post('/api/admin/requests/review',{action,ids:ids.slice(i,i+8),confirm:confirmDone,live:action==='locate'});const j=await res.json();if(!res.ok)throw Error(j.error||'Review failed');all.push(...j.results);}
    const errors=all.filter(r=>r.error);const done=all.filter(r=>r.status==='done').length;
    if(action==='locate'){const first=all[0];flashMsg('#reqMsg',first.origin_domain?`${first.origin_domain} · ${first.origin_status==='offline'?'Requestee is offline':first.origin_status}`:'Origin not verified from directly connected peers.',!!first.error);}
    else flashMsg('#reqMsg',`${all.length-errors.length} request(s) ${action==='hide-offline'?'temporarily hidden':action==='complete'?'completed':'checked'}${done?` · ${done} moved to Previous requests`:''}${errors.length?' · '+errors.map(r=>r.error).join('; '):''}`,!!errors.length);
    selectedRequests.clear();
  }catch(e){flashMsg('#reqMsg',e.message,true);}finally{housekeepingBusy=false;await loadRequests();}
}
$('#reqRefreshSelected').onclick=()=>reviewRequests('refresh',[...selectedRequests]);
$('#reqRemoveSelected').onclick=async()=>{const ids=[...selectedRequests],offline=ids.filter(id=>(window.__reqs||[]).some(r=>r.id===id&&r.remote&&r.origin_status==='offline')),other=ids.filter(id=>!offline.includes(id));if(offline.length&&confirm(`Temporarily remove ${offline.length} offline request(s) until their origin reconnects?`))await reviewRequests('hide-offline',offline);if(other.length)await requestHousekeeping('selected',other);};
$('#reqRemoveRemote').onclick=()=>requestHousekeeping('remote');
$('#reqRemoveAll').onclick=()=>requestHousekeeping('all');
$('#reqRows').addEventListener('change',e=>{const id=e.target.dataset.requestSelect;if(!id)return;e.target.checked?selectedRequests.add(id):selectedRequests.delete(id);paintRequestSelection();});
async function loadRequests() {
  let list = [];
  try { let res=await fetch('/api/admin/requests',{cache:'no-store'});if(res.status>=500){await new Promise(r=>setTimeout(r,800));res=await fetch('/api/admin/requests',{cache:'no-store'});}if(!res.ok)throw Error(`Request queue temporarily unavailable (HTTP ${res.status}). Retry shortly.`);list=await res.json(); } catch(e) { if(!window.__reqs?.length)$("#reqRows").textContent=e.message;else flashMsg('#reqMsg',e.message,true);return; }
  if (!Array.isArray(list)) list = [];
  window.__reqs = list;
  const visible=new Set(list.map(r=>r.id));for(const id of selectedRequests)if(!visible.has(id))selectedRequests.delete(id);
  paintRequestSelection();
  $("#reqRows").innerHTML = list.length ? `<table><tbody>${list.map((r) => {
    const pl = r.kind === "playlist", isSong = r.kind === "song", songReview = isSong && !r.remote, albumReview = r.kind === "album" && !r.remote;
    const has = pl && r.total != null && Array.isArray(r.missing), canExpand = has || songReview || albumReview;
    const miss = has ? r.missing.length : 0;
    const sourceCount=Number.isSafeInteger(r.source_total)?r.source_total:null;
    const knownIncomplete=has && sourceCount!==null && sourceCount>r.total;
    const unverifiedBoundary=has && !!r.partial && !knownIncomplete;
    const progress = has ? `${r.matched}/${r.total}${knownIncomplete ? ` of ${sourceCount} reported` : unverifiedBoundary ? "+" : ""} · ${r.matched_local??r.matched} local · ${r.matched_peer||0} in peers · ${miss} missing song${miss === 1 ? "" : "s"}` : pl ? (r.total!=null ? "Availability check pending — refresh or wait for scheduled matching" : "Song list not available") : r.matched_local!=null ? `${r.matched_local} local · ${r.matched_peer||0} on peers` : "";
    const open = openReq.has(r.id);
    return `<tr data-r="${esc(r.id)}">
    <td style="width:76px"><label class="request-pick"><input type="checkbox" data-request-select="${esc(r.id)}" aria-label="Select ${esc(r.title)}" ${selectedRequests.has(r.id)?'checked':''}>${mini(r.image, r.title)}</label></td>
    <td>${esc(r.title)}${r.remote?' <span class="chip" title="Originating WASP retains ownership">HIVE peer</span>':''}<br><span class="muted">${KIND[r.kind]}${r.artist ? " · " + esc(r.artist) : ""}${r.url ? ` · <a href="${esc(r.url)}" target="_blank" rel="noopener">Open on ${r.url.includes("deezer.com")?"Deezer":"Spotify"}</a>` : ""}</span>${r.remote&&r.origin_status==='offline'?'<br><span class="muted">Requestee is offline</span>':''}${r.remote&&r.origin_domain?`<br><span class="muted">Origin: ${esc(r.origin_domain)} · ${esc(r.origin_status||'unknown')}</span>`:''}${progress ? `<br><span class="muted">${esc(progress)}${r.availability_checked_at?` · Checked ${esc(new Date(r.availability_checked_at).toLocaleString())}`:""}</span>` : ""}</td>
    <td style="text-align:right;white-space:nowrap">${canExpand ? `<button class="btn ghost" data-a="toggle" aria-expanded="${open}" aria-label="Show missing songs" ${small}>${open ? "▴" : "▾"}</button> ` : ""}<button class="btn ghost" data-a="${pl&&!r.remote?'refresh':'review-refresh'}" ${small}>Refresh</button> ${songReview||albumReview?`<button class="btn ghost" data-a="${albumReview?'album-scan':'song-scan'}" ${small}>Find potential match</button> `:''}${pl&&!r.remote?`<button class="btn ghost" data-a="scan-matches" ${small}>Scan potential matches</button> <button class="btn ghost" data-a="done" ${small}>Mark as done</button>`:''} ${['artist','album'].includes(r.kind)?`<button class="btn ghost" data-a="review-done" ${small}>Mark as done</button> `:''}${r.remote?`<button class="btn ghost" data-a="locate" ${small}>Locate origin</button> `:''}<button class="btn ghost" data-a="${r.remote&&r.origin_status==='offline'?'hide-offline':'remove'}" ${small} title="${r.remote?'Dismiss on this WASP only':'Cancel local request'}">${r.remote&&r.origin_status==='offline'?'Remove until online':'Remove'}</button></td></tr>
    ${has ? `<tr class="reqdetail${open ? "" : " hidden"}" data-d="${r.id}"><td></td><td colspan="2">
      ${miss ? `<ul class="missing req-missing">${r.missing.map((x) => `<li class="req-match-entry" data-req-index="${Number.isInteger(x.request_index)?x.request_index:-1}"><div class="req-miss-header"><span>${esc(x.t)}${x.a ? ` <span class="muted">· ${esc(x.a)}</span>` : ""}</span>${!r.remote?` <button class="btn ghost" data-a="match-scan" ${small}>Find potential match</button> <button class="btn ghost" data-a="match-request-track" ${small}>Request individual track</button> <button class="btn ghost" data-a="match-skip" ${small}>Remove from request</button>`:''}</div><div class="req-match-results"></div></li>`).join("")}</ul>` : `<p class="muted" style="margin:8px 0">Every song we can see is already in the library.</p>`}
      ${!r.remote?`<div class="request-manual-add"><label>Manually add a song to this request</label><input aria-label="Song title to add" data-req-song-title placeholder="Song title"><input aria-label="Artist to add" data-req-song-artist placeholder="Artist"><button type="button" class="btn ghost" data-a="match-add" ${small}>Add and find match</button></div>`:''}
      ${r.skipped?.length?`<details class="request-skipped"><summary>${r.skipped.length} removed request entries (restorable)</summary>${r.skipped.map(x=>`<div data-req-index="${x.request_index}">${esc(x.t)} · ${esc(x.a)} <button type="button" class="btn ghost" data-a="match-restore" ${small}>Undo removal</button></div>`).join('')}</details>`:''}
      ${knownIncomplete ? `<p class="muted" style="margin:4px 0;font-size:13px">${r.url?.includes("deezer.com")?"Deezer":"Spotify"} reports ${sourceCount} songs, but only ${r.total} were retrieved. Fetch the full song list before completion; known missing songs cannot be skipped.</p>` :
        unverifiedBoundary ? `<p class="muted" style="margin:4px 0;font-size:13px">${r.total} ${r.url?.includes("deezer.com")?"Deezer":"Spotify"} songs retrieved; full playlist length unverified. More songs may exist beyond those retrieved.</p>` :
        r.source_status==='verified' ? `<p class="muted" style="margin:4px 0;font-size:13px">${r.url?.includes("deezer.com")?"Deezer":"Spotify"} reports ${r.total} songs; all ${r.total} were retrieved.</p>` : ""}
      ${r.remote ? `<span class="muted">Completion is managed by the originating WASP.</span>` : miss ? `<span class="muted" style="font-size:13px">Waiting for ${miss} missing song${miss===1?'':'s'} before completion.</span>` :
        knownIncomplete ? `<span class="muted" style="font-size:13px">Cannot finish: complete source song list unavailable.</span>` :
        unverifiedBoundary ? `<span class="muted">Review and finish with the Mark as done button above.</span>` :
        `<span class="muted">Use Mark as done above to complete.</span>`}</td></tr>` : (songReview||albumReview) ? `<tr class="reqdetail${open ? "" : " hidden"}" data-d="${esc(r.id)}"><td></td><td colspan="2">
      <p class="muted" style="margin:4px 0">${albumReview?'Find an album group in local music and connected HIVE peer snapshots. A confirmed candidate remains pending until you review the album and click Mark as done; one song never proves a complete album.':'Find the exact recording in local music and connected HIVE peers. Reject wrong versions; an accepted match completes only this song request.'}</p>
      ${albumReview&&r.confirmed_album?`<p class="muted" role="status">Confirmed album candidate: <b>${esc(r.confirmed_album.album)}</b> · ${esc(r.confirmed_album.origin||'Local')} · ${Number(r.confirmed_album.track_count)||0} catalogued track(s). Review completeness before Mark as done.</p>`:''}
      <div class="req-match-entry" data-req-index="0"><div class="req-miss-header"><span>${esc(r.title)}${r.artist?` <span class="muted">· ${esc(r.artist)}</span>`:''}</span><button type="button" class="btn ghost" data-a="match-scan" ${small}>Find potential match</button></div><div class="req-match-results"></div></div>
    </td></tr>` : ""}`;
  }).join("")}</tbody></table>` : "The queue is empty.";
}
async function requestMatchAction(id,action,index,extra={}){
  try{const response=await post(`/api/admin/requests/${encodeURIComponent(id)}/match`,{action,index,...extra});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Request match failed');
    openReq.add(id);await loadRequests();return result;
  }catch(e){flashMsg('#reqMsg',e.message,true);return null;}
}
async function requestMissingTrack(id,index){
  if(!Number.isSafeInteger(index)||index<0)return;
  if(!confirm('Create a separate song request for this missing playlist entry? The original playlist request stays unchanged.'))return;
  try{
    const res=await post(`/api/admin/requests/${encodeURIComponent(id)}/request-track`,{index});
    const data=await res.json();if(!res.ok)throw Error(data.error||'Could not create an individual song request.');
    openReq.add(id);flashMsg('#reqMsg',data.already_requested?`Individual request already exists for “${data.title}” · ${data.artist}.`:`Individual track requested: “${data.title}” · ${data.artist}.`);
    await loadRequests();
  }catch(e){flashMsg('#reqMsg',e.message,true);}
}
async function requestFindCandidates(entry,id,query=''){
  const index=Number(entry.dataset.reqIndex),pane=entry.querySelector('.req-match-results');
  if(index<0){pane.textContent='Refresh the request first to locate its original song index.';return;}
  pane.textContent='Searching local music and connected peer snapshots…';
  try{const res=await fetch(`/api/admin/requests/${encodeURIComponent(id)}/candidates?index=${index}&q=${encodeURIComponent(query)}`,{cache:'no-store'});const data=await res.json();if(!res.ok)throw Error(data.error||'Search unavailable');
    const scope=data.searched||{};
    const isAlbum=data.kind==='album';
    pane.innerHTML=`<p class="muted" style="margin:6px 0">Searching ${Number(scope.local)||0} local and ${Number(scope.peer)||0} connected HIVE peer tracks (synchronized snapshots).</p><div class="req-match-search"><input aria-label="Search ${isAlbum?'album':'song'} or artist in local and HIVE peer music" placeholder="Search local music and HIVE peers" value="${esc(query)}"><button type="button" class="btn ghost" data-a="match-query" ${small}>Search</button></div>`+
      (data.candidates.length?data.candidates.map(c=>`<div class="req-candidate" data-origin="${esc(c.origin)}" ${isAlbum?`data-candidate-album="${esc(c.album)}"`:`data-candidate-id="${esc(c.id)}"`}><button type="button" data-a="match-reject" class="req-reject" title="Reject this suggestion" aria-label="Reject ${esc(c.title)}">❌</button><button type="button" data-a="match-accept" class="req-accept" title="${isAlbum?'Confirm album candidate':'Confirm this match'}" aria-label="Confirm ${esc(c.title)}">✅</button><span>${esc(c.title)} <small>· ${esc(c.artist)}${!isAlbum&&c.album?' · '+esc(c.album):''}${isAlbum?' · '+Number(c.track_count)+' catalogued track(s)':''} · ${c.origin?'HIVE peer: '+esc(c.origin):'Local'} · ${c.score}% match</small></span></div>`).join(''):`<p class="muted">No possible matches. Try a different search term.</p>`);
  }catch(e){pane.textContent=e.message;}
}
$("#reqRows").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const tr = b.closest("tr"), id = tr.dataset.r || tr.dataset.d, act = b.dataset.a;
  const r = (window.__reqs || []).find((x) => x.id === id) || {};
  const entry=b.closest('[data-req-index]'),index=entry?Number(entry.dataset.reqIndex):-1;
  if(act==='match-request-track'){
    await requestMissingTrack(id,index);return;
  }
  if(act==='song-scan'||act==='album-scan'){
    openReq.add(id);const detail=document.querySelector(`tr[data-d="${CSS.escape(id)}"]`);detail?.classList.remove('hidden');
    const song=detail?.querySelector('.req-match-entry');if(song)await requestFindCandidates(song,id);return;
  }
  if(act==='scan-matches'){
    openReq.add(id);const detail=document.querySelector(`tr[data-d="${CSS.escape(id)}"]`);detail?.classList.remove('hidden');
    for(const item of [...(detail?.querySelectorAll('.req-match-entry')||[])].slice(0,8))await requestFindCandidates(item,id);
    return;
  }
  if(act==='match-scan'||act==='match-query'){
    await requestFindCandidates(entry,id,act==='match-query'?entry.querySelector('.req-match-search input')?.value||'':'');return;
  }
  if(act==='match-reject'||act==='match-accept'){
    const candidate=b.closest('.req-candidate');if(!candidate)return;
    if(act==='match-accept'&&!confirm(`Match this Spotify entry to "${candidate.querySelector('span')?.textContent?.trim()}"? Review carefully before confirming.`))return;
    const isAlbum=r.kind==='album';
    const payload=isAlbum?{origin:candidate.dataset.origin,album:candidate.dataset.candidateAlbum}:{origin:candidate.dataset.origin,id:candidate.dataset.candidateId};
    const saved=await requestMatchAction(id,act==='match-accept'?'accept':'reject',index,payload);
    if(saved)flashMsg('#reqMsg',act==='match-accept'?(isAlbum?'Album candidate confirmed. Check that the album is complete before clicking Mark as done.':saved.status==='done'?'Song matched to the selected local or peer recording and moved to Previous requests.':'Match confirmed. Request counts updated.'):'Candidate rejected. Wrong versions will not automatically complete this request.');return;
  }
  if(act==='match-skip'||act==='match-restore'){
    if(act==='match-skip'&&!confirm('Remove this Spotify entry from the local requested playlist? It can be restored later. This will not delete any MP3.'))return;
    await requestMatchAction(id,act==='match-skip'?'skip':'restore',index);return;
  }
  if(act==='match-add'){
    const detail=tr.closest('tr.reqdetail'),title=detail.querySelector('[data-req-song-title]')?.value.trim(),artist=detail.querySelector('[data-req-song-artist]')?.value.trim();
    if(!title||!artist){flashMsg('#reqMsg','Enter both song title and artist.',true);return;}
    await requestMatchAction(id,'add',0,{title,artist});return;
  }
  if(act==='review-refresh' ||act==='locate'||act==='hide-offline'||act==='review-done'){
    if(act==='review-done'&&!confirm(`Mark ${r.title} as done?${r.kind==='album'?' Verify the album is complete: a matching song or album title alone does not prove every track is available.':''}${r.remote?' This completes it on this WASP only; the origin retains ownership.':''}`))return;
    if(act==='hide-offline'&&!confirm('Hide until the verified origin reconnects?'))return;
    await reviewRequests({'review-refresh':'refresh','review-done':'complete',locate:'locate','hide-offline':'hide-offline'}[act],[id],act==='review-done');return;
  }
  if (act === "toggle") {
    const d = $(`tr[data-d="${id}"]`), show = d.classList.contains("hidden");
    d.classList.toggle("hidden", !show); show ? openReq.add(id) : openReq.delete(id);
    b.setAttribute("aria-expanded", show); b.textContent = show ? "▴" : "▾"; return;
  }
  if (act === "refresh" || act === "done" || act === "done-unverified") {
    const isDone=act !== "refresh", unverified=act === "done-unverified";
    if (unverified && !confirm(`${r.url?.includes("deezer.com")?"Deezer":"Spotify"} provided ${r.total} retrieved songs for "${r.title}", but WASP cannot verify the full source playlist length.\n\nFinalize ONLY these ${r.total} retrieved songs? Any additional songs will NOT be included. This moves the request to Previous requests.`)) return;
    if (act === "done" && !confirm(`Finalize "${r.title}" with ${r.matched || 0} available songs and ${r.missing?.length||0} known missing?\n\nMissing songs will not be added now. You can add them later. This moves the request to Previous requests.${r.partial?'\n\nThe provider may have withheld additional songs not in the retrieved list.':''}`)) return;
    b.disabled = true; const label = b.textContent; b.textContent = isDone ? "Working…" : "Refreshing…";
    try {
      const res = await fetch(`/api/admin/requests/${id}/${isDone ? "complete" : "refresh"}`, {
        method: "POST", ...(isDone ? {headers:{"content-type":"application/json"},body:JSON.stringify({confirm_unverified:true,confirm_incomplete:true,confirm_missing:true})} : {})
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { flashMsg("#reqMsg", j.error || `${isDone ? "Completion" : "Refresh"} failed (HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}).`, true); return; }
      if (j.status === "done") {
        openReq.delete(id);
        flashMsg("#reqMsg", `"${r.title}" was added to Playlists with ${j.matched} retrieved songs${j.completed_unverified ? " (full Spotify length unverified)" : ""}, and moved to Previous requests.`);
        loadPlaylists();
      } else flashMsg("#reqMsg", `${j.matched}/${j.total}${j.partial ? "+" : ""} songs found; ${j.missing.length} missing.`);
      loadRequests();
    } catch(err) { flashMsg("#reqMsg", `${isDone ? "Completion" : "Refresh"} failed: ${err.message}`, true); }
    finally { b.disabled = false; b.textContent = label; }
    return;
  }
  if(act==='remove')await requestHousekeeping('selected',[id]);
});

// v18.2.2: credential-free collection assembly, resumable in D1.
let spotifyCollection=null,spotifyDraft=null,spotifyLookupResults=[],spotifyStagedFiles=[],spotifyFileTags=new Map(),spotifyChoice=new Map(),spotifyExistingChoice=new Map(),spotifyUnmatchedChoice=new Map();
let spotifyLookupSerial=0,spotifyLookupTimer=null;
const normalizedSong=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const songArtistOverlap=(names,other)=>{
  const a=(Array.isArray(names)?names:String(names||'').split(/[;]+/)).map(normalizedSong).filter(Boolean);
  const b=(Array.isArray(other)?other:String(other||'').split(/[;]+/)).map(normalizedSong).filter(Boolean);
  return a.some(x=>b.includes(x));
};
function spotifyCollectionStatus(message='',isError=false){const node=$('#spotifyCollectionStatus');node.textContent=message;node.classList.toggle('err',isError);}
function fileMatchChoices(){
  const used=new Set(),assignments=new Map();
  if(!spotifyCollection)return assignments;
  for(let i=0;i<spotifyCollection.tracks.length;i++){
    if(spotifyDraft?.matches?.[i])continue;
    const item=spotifyCollection.tracks[i];
    if(spotifyChoice.has(i)){
      const chosen=spotifyChoice.get(i);assignments.set(i,chosen);
      if(chosen>=0)used.add(chosen);
      continue;
    }
    let found=-1;
    for(let f=0;f<spotifyStagedFiles.length;f++){
      if(used.has(f))continue;
      const file=spotifyStagedFiles[f],tags=spotifyFileTags.get(file)||{};
      if(normalizedSong(item.title)===normalizedSong(tags.title||file.name.replace(/\.mp3$/i,''))&&songArtistOverlap(item.artists,tags.artists?.length?tags.artists:tags.artist)){found=f;break;}
    }
    if(found>=0)used.add(found);
    assignments.set(i,found);
  }
  return assignments;
}
const recreateCandidateRows=new Map();
function paintSpotifyManifest(){
 const place=$('#spotifyCollectionManifest');if(!spotifyCollection||!spotifyDraft){place.innerHTML='';return;}
 const rows=spotifyCollection.tracks||[],matches=spotifyDraft.matches||{},found=Object.keys(matches).length;
 $('#spotifyDraftState').textContent=`${spotifyDraft.status==='complete'?'Complete':'Pending'} · ${found}/${rows.length} matched · ${rows.length-found} require review${spotifyCollection.complete?'':' · source listing may be partial'}`;
 $('#spotifyVerifySource').classList.toggle('hidden',spotifyDraft.status==='complete'||found!==rows.length||spotifyCollection.complete);
 place.innerHTML=rows.map((item,i)=>{
  const assigned=matches[i],badge=assigned?`<span class="recreate-source-badge">✓ ${String(assigned).startsWith('peer:')?'HIVE peer':'Local'} match</span>`:'';
  return `<div class="recreate-manifest-row${assigned?' is-matched':''}" data-recreate-slot="${i}">
    <div><b>${i+1}. ${esc(item.title)}</b><small class="muted">${esc((item.artists||[]).join(', ')||'Artist unknown')} · ${spotifyCollection.kind==='album'?'Track '+(item.track_no||i+1):'Playlist entry'}</small>${badge}</div>
    <div class="recreate-manifest-actions">${assigned?`<small class="muted">${esc(assigned)} · retained</small>`:`<input type="search" data-recreate-q="${i}" placeholder="Find existing local/HIVE song" aria-label="Search matches for ${esc(item.title)}"><button type="button" class="btn ghost" data-recreate-find="${i}">Find potential match</button><select data-recreate-choice="${i}" aria-label="Candidate match for ${esc(item.title)}"><option value="">Choose candidate</option></select><button class="btn ghost" type="button" data-recreate-approve="${i}">Confirm match</button><button class="btn ghost" type="button" data-source-action="request" data-source-index="${i}">Request individual track</button>`}
      <span class="muted" data-source-feedback="${i}" role="status"></span></div>
  </div>`;
 }).join('')||'<p class="muted">No source entries could be retrieved.</p>';
}
let recreationRunning=false;
async function refreshRecreationMatches(){
 if(recreationRunning||!spotifyDraft)return;
 recreationRunning=true;const btn=$('#recreateRefresh');btn.disabled=true;
 const id=spotifyDraft.id,total=spotifyCollection.tracks.length;
 try{
  for(let offset=0;offset<total;){
   if(!spotifyDraft||spotifyDraft.id!==id)break;
   $('#recreateProgress').textContent=`Matching ${offset}/${total} source entries against local and synced HIVE tracks…`;
   const r=await post('/api/admin/collection-drafts/'+id+'/automatch',{offset,limit:3});
   const data=await r.json();if(!r.ok)throw Error(data.error||'Unable to match entries');
   offset=data.next;spotifyDraft=data;paintSpotifyManifest();
  }
  $('#recreateProgress').textContent=`Finished: ${spotifyDraft?.matched||0} / ${total} matched; verify the remaining entries.`;
 }catch(e){$('#recreateProgress').textContent='Match scan paused: '+e.message+' — matching already saved. Use Refresh HIVE matches to resume.';}
 finally{recreationRunning=false;btn.disabled=false;void loadCollectionDraftHistory();}
}
$('#recreateRefresh').onclick=refreshRecreationMatches;
async function findRecreateCandidates(slot){
 const line=document.querySelector(`[data-recreate-slot="${slot}"]`),input=line?.querySelector(`[data-recreate-q="${slot}"]`),select=line?.querySelector(`[data-recreate-choice="${slot}"]`);
 if(!line||!select||!spotifyDraft)return;
 const msg=line.querySelector(`[data-source-feedback="${slot}"]`);msg.textContent='Searching local and HIVE catalogues…';
 try{const qs=new URLSearchParams({slot:String(slot),q:input?.value.trim()||''});
  const r=await fetch('/api/admin/collection-drafts/'+spotifyDraft.id+'/candidates?'+qs,{cache:'no-store'}),d=await r.json();
  if(!r.ok)throw Error(d.error||'Could not search');
  const hits=d.items||[];recreateCandidateRows.set(slot,hits);
  select.innerHTML='<option value="">Choose matching recording</option>'+hits.map((t,i)=>`<option value="${i}">${esc(t.title)} — ${esc(t.artist)} (${t.source==='peer'?'HIVE peer':'Local'}${t.origin?' · '+esc(t.origin):''})</option>`).join('');
  msg.textContent=hits.length?`${hits.length} candidate(s). Confirm only the correct recording.`:'No potential matches. Try different search terms or request this track.';
 }catch(e){msg.textContent=e.message;}
}
$('#spotifyCollectionManifest').addEventListener('click',async e=>{
 const find=e.target.closest('[data-recreate-find]');if(find){await findRecreateCandidates(Number(find.dataset.recreateFind));return;}
 const approve=e.target.closest('[data-recreate-approve]');if(!approve||!spotifyDraft)return;
 const slot=Number(approve.dataset.recreateApprove),line=approve.closest('.recreate-manifest-row'),select=line.querySelector('[data-recreate-choice]');
 const candidate=(recreateCandidateRows.get(slot)||[])[Number(select.value)];if(!select.value||!candidate){line.querySelector('[data-source-feedback]').textContent='Select a candidate first.';return;}
 if(!confirm(`Confirm “${candidate.title}” by ${candidate.artist} as “${spotifyCollection.tracks[slot].title}”? The audio file will not be copied or deleted.`))return;
 approve.disabled=true;
 try{const r=await post('/api/admin/collection-drafts/'+spotifyDraft.id+'/approve',{slot,origin:candidate.origin,id:candidate.id}),d=await r.json();if(!r.ok)throw Error(d.error||'Could not approve candidate');spotifyDraft=d;paintSpotifyManifest();void loadCollectionDraftHistory();}
 catch(err){line.querySelector('[data-source-feedback]').textContent=err.message;}finally{approve.disabled=false;}
});
async function loadCollectionDraft(data){
  $('#recreateKind').value=data.source.kind;
  spotifyDraft=data;spotifyCollection=data.source;spotifyChoice.clear();spotifyExistingChoice.clear();spotifyUnmatchedChoice.clear();

  $('#spotifyCollectionSelected').classList.remove('hidden');
  $('#spotifyCollectionSummary').innerHTML=`<strong>${esc(spotifyCollection.title)}</strong><small class="muted">${esc(spotifyCollection.artist||spotifyCollection.provider||'Catalogue')} · ${spotifyCollection.tracks.length} listed entries${spotifyCollection.complete?'':' (partial)'} · <a href="${esc(spotifyCollection.url)}" target="_blank" rel="noopener noreferrer">View source</a></small>`;
  spotifyCollectionStatus(spotifyCollection.warning||'Draft saved. Strict matches are automatic; ambiguous matches require review.',!!spotifyCollection.warning);
  paintSpotifyManifest();
}
async function spotifySearchCollection(){
  const kind=recreateKind(),q=$('#spotifyCollectionSearch').value.trim(),box=$('#spotifyCollectionResults'),seq=++spotifyLookupSerial;
  if(!['album','playlist'].includes(kind)||q.length<2){box.innerHTML='';return;}
  if((/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:album|playlist)\/[A-Za-z0-9]{10,40}/.test(q)||kind==='playlist'&&/^https:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?playlist\/\d{1,15}/i.test(q))&&q.includes('/'+kind+'/')){
    spotifyLookupResults=[{kind,provider:q.includes('deezer.com')?'deezer-public':'spotify-public-embed',url:q,title:'Use this public '+kind,artist:'From the same public link reader used by WASP users'}];
    box.innerHTML=`<button type="button" class="spotify-result" data-spotify-index="0"><span><b>Use this public ${esc(kind)}</b><small class="muted">Read its public track list without credentials (may be partial)</small></span></button>`;
    $('#spotifyCollectionSearch').setAttribute('aria-expanded','true');return;
  }
  if(q.length>100){spotifyCollectionStatus('Search using a name up to 100 characters, or a public Spotify or Deezer playlist link.',true);return;}
  box.textContent='Searching public music catalogue…';spotifyCollectionStatus();
  try{
    const response=await fetch('/api/admin/collection-guide/search?'+new URLSearchParams({type:kind,q}),{cache:'no-store'});
    const data=await response.json();if(seq!==spotifyLookupSerial)return;
    if(!response.ok)throw Error(data.error||'Catalogue search failed');
    spotifyLookupResults=data.items||[];
    box.innerHTML=spotifyLookupResults.length?spotifyLookupResults.map((r,i)=>`<button type="button" class="spotify-result" role="option" data-spotify-index="${i}"><span class="spotify-result-art">${r.image?`<img src="${esc(r.image)}" alt="">`:''}</span><span><b>${esc(r.title)}</b><small class="muted">${esc(r.artist||'')} · ${r.total?'~'+r.total+' tracks · ':''}Public album/playlist catalogue</small></span></button>`).join(''):'<p class="muted">No matches. Try a different name or paste a Spotify or Deezer playlist link.</p>';
    $('#spotifyCollectionSearch').setAttribute('aria-expanded',String(!!spotifyLookupResults.length));
  }catch(error){if(seq!==spotifyLookupSerial)return;box.textContent='';spotifyCollectionStatus(error.message,true);}
}
$('#spotifyCollectionSearchButton').onclick=spotifySearchCollection;
$('#spotifyCollectionSearch').addEventListener('input',()=>{clearTimeout(spotifyLookupTimer);spotifyLookupTimer=setTimeout(spotifySearchCollection,280);});
$('#spotifyCollectionSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(spotifyLookupTimer);spotifySearchCollection();}if(e.key==='Escape'){$('#spotifyCollectionResults').innerHTML='';e.target.setAttribute('aria-expanded','false');}});
$('#spotifyCollectionResults').onclick=async e=>{
  const button=e.target.closest('[data-spotify-index]');if(!button)return;
  const selected=spotifyLookupResults[Number(button.dataset.spotifyIndex)];if(!selected)return;
  button.disabled=true;spotifyCollectionStatus('Creating a reviewable collection draft…');
  try{
    let b={kind:recreateKind(),id:selected.id||'',url:['spotify-public-embed','deezer-public'].includes(selected.provider)?selected.url:''};
    let response=await post('/api/admin/collection-drafts',b),data=await response.json();
    if(response.status===409&&data.code==='playlist_exists'&&confirm('A playlist with this name already exists. Reuse that playlist for this draft?')){
      response=await post('/api/admin/collection-drafts',{...b,reuse_existing:true});data=await response.json();
    }
    if(!response.ok)throw Error(data.error||'Cannot create collection draft');
    await loadCollectionDraft(data);void refreshRecreationMatches();$('#spotifyCollectionResults').innerHTML='';$('#spotifyCollectionSearch').setAttribute('aria-expanded','false');
  }catch(error){spotifyCollectionStatus(error.message,true);}finally{button.disabled=false;}
};
async function loadCollectionDraftHistory(){
  const el=$('#spotifyDraftHistory');el.textContent='Loading saved collections…';
  try{
    const r=await fetch('/api/admin/collection-drafts',{cache:'no-store'}),data=await r.json();if(!r.ok)throw Error(data.error||'Cannot load drafts');
    el.innerHTML=data.items?.length?data.items.map(d=>`<div class="spotify-draft-history-row"><span><b>${esc(d.title)}</b><small class="muted"> ${esc(d.kind)} · ${d.matched}/${d.source.tracks.length} matched · ${esc(d.status)}</small></span><div class="form"><button type="button" class="btn ghost" data-reopen-draft="${esc(d.id)}">Resume</button><button type="button" class="btn ghost" data-done-draft="${esc(d.id)}">Done</button></div></div>`).join(''):'<p class="muted">No pending drafts. Finished collections and their songs remain available.</p>';
  }catch(e){el.textContent=e.message;}
}
$('#spotifyDraftHistoryWrap').addEventListener('toggle',e=>{if(e.target.open)loadCollectionDraftHistory();});
$('#spotifyDraftHistoryRefresh').onclick=loadCollectionDraftHistory;
$('#spotifyDraftHistory').addEventListener('click',async e=>{
 const done=e.target.closest('[data-done-draft]');if(done){
  if(!confirm('Mark this assembly as done anyway, even if incomplete? It disappears from Pending drafts but preserves its matched music/playlist. You can search and recreate the same source later.'))return;
  done.disabled=true;try{const r=await post('/api/admin/collection-drafts/'+done.dataset.doneDraft+'/done',{}),d=await r.json();if(!r.ok)throw Error(d.error||'Could not complete draft');if(spotifyDraft?.id===done.dataset.doneDraft)$('#spotifyCollectionClear').click();await loadCollectionDraftHistory();}catch(e){spotifyCollectionStatus(e.message,true);done.disabled=false;}return;
 }
 const b=e.target.closest('[data-reopen-draft]');if(!b)return;
  b.disabled=true;try{const r=await fetch('/api/admin/collection-drafts/'+encodeURIComponent(b.dataset.reopenDraft)),d=await r.json();if(!r.ok)throw Error(d.error||'Cannot reopen');await loadCollectionDraft(d);}catch(err){spotifyCollectionStatus(err.message,true);}finally{b.disabled=false;}
});
async function loadSpotifyAttachHistory(){
  const box=$('#spotifyAttachmentHistory');if(!box)return;
  box.textContent='Loading attachment history…';
  try{
    const r=await fetch('/api/admin/collection-attach/history',{cache:'no-store'});
    const data=await r.json();if(!r.ok)throw Error(data.error||'Could not load attachment history');
    const rows=data.items||[];
    box.innerHTML=rows.length?rows.map(entry=>{
      const t=(window.__tracks||[]).find(track=>track.id===entry.track_id);
      return `<div class="spotify-attach-entry" data-attach-history="${esc(entry.id)}"><div><b>${esc(t?.title||entry.track_id)}</b><small class="muted">${esc(entry.old_album||'(no album)')} → ${esc(entry.new_album)} · ${new Date(Number(entry.at)||0).toLocaleString()}</small></div><button type="button" class="btn ghost" data-attach-undo="${esc(entry.id)}">Undo</button></div>`;
    }).join(''):'<p class="muted">No album attachments to undo.</p>';
  }catch(e){box.textContent=e.message;}
}
$('#spotifyAttachmentHistoryWrap').addEventListener('toggle',event=>{if(event.target.open)loadSpotifyAttachHistory();});
$('#spotifyAttachmentHistoryRefresh').onclick=loadSpotifyAttachHistory;
$('#spotifyAttachmentHistory').addEventListener('click',async event=>{
  const btn=event.target.closest('[data-attach-undo]');if(!btn)return;
  if(!confirm('Restore this track\'s previous album and track number? The MP3 file is not changed.'))return;
  btn.disabled=true;
  try{const r=await post('/api/admin/collection-attach/'+encodeURIComponent(btn.dataset.attachUndo)+'/undo',{});
    const data=await r.json();if(!r.ok)throw Error(data.error||'Undo failed');
    await refresh();await loadSpotifyAttachHistory();
  }catch(e){alert(e.message);btn.disabled=false;}
});
$('#spotifyCollectionClear').onclick=()=>{spotifyCollection=null;spotifyDraft=null;spotifyChoice.clear();spotifyExistingChoice.clear();
  $('#spotifyCollectionSelected').classList.add('hidden');$('#spotifyCollectionResults').innerHTML='';spotifyCollectionStatus('Draft closed; it remains saved and can be resumed from Pending assemblies.');};
async function stageSpotifyFiles(files){
  spotifyStagedFiles=[...files].filter(file=>/\.mp3$/i.test(file.name));
  const state=$('#spotifyCollectionStatus');state.textContent=`Reading metadata from ${spotifyStagedFiles.length} selected MP3s…`;
  for(let i=0;i<spotifyStagedFiles.length;i++){
    const file=spotifyStagedFiles[i];if(!spotifyFileTags.has(file))spotifyFileTags.set(file,await readTags(file));
    state.textContent=`Read ${i+1} of ${spotifyStagedFiles.length} MP3 tags locally…`;
  }
  spotifyChoice.clear();spotifyUnmatchedChoice.clear();paintSpotifyManifest();spotifyCollectionStatus(`${spotifyStagedFiles.length} MP3s selected for reviewed matching. Audio has not been uploaded.`);
}
$('#spotifyCollectionManifest').addEventListener('input',e=>{
  if(!e.target.matches('[data-source-find]'))return;
  const index=Number(e.target.dataset.sourceFind),line=e.target.closest('[data-source-index]');
  const select=line?.querySelector('[data-source-track]'),q=normalizedSong(e.target.value);
  if(!select)return;
  const matched=(window.__tracks||[]).filter(t=>!q||normalizedSong(t.title+' '+artistLine(t)+' '+albumName(t)).includes(q)).slice(0,30);
  const selected=spotifyExistingChoice.get(index)||'';
  select.innerHTML='<option value="">Choose existing track</option>'+matched.map(t=>`<option value="${esc(t.id)}"${t.id===selected?' selected':''}>${esc(t.title)} — ${esc(artistLine(t))}</option>`).join('');
});
$('#spotifyCollectionManifest').addEventListener('change',e=>{
  if(e.target.matches('[data-source-file]')){const index=Number(e.target.dataset.sourceFile);spotifyChoice.set(index,Number(e.target.value));paintSpotifyManifest();}
  if(e.target.matches('[data-source-track]')){const index=Number(e.target.dataset.sourceTrack);spotifyExistingChoice.set(index,e.target.value);paintSpotifyManifest();}
});
$('#spotifyUnmatchedFiles').addEventListener('change',e=>{if(e.target.matches('[data-unmatched-decision]'))spotifyUnmatchedChoice.set(Number(e.target.dataset.unmatchedDecision),e.target.value);});
$('#spotifyCollectionManifest').addEventListener('click',async e=>{
 const btn=e.target.closest('[data-source-action="request"]');if(!btn||!spotifyCollection||!spotifyDraft)return;
 const index=Number(btn.dataset.sourceIndex),item=spotifyCollection.tracks[index];if(!item)return;
 if(!confirm(`Create a separate song request for “${item.title}” by ${(item.artists||[]).join(', ')}?`))return;
 btn.disabled=true;
 try{const r=await post('/api/admin/collection-request-song',{title:item.title,artist:item.artists?.join(', ')||'Unknown Artist'}),d=await r.json();if(!r.ok)throw Error(d.error||'Could not request track');
  const feedback=document.querySelector(`[data-source-feedback="${index}"]`);if(feedback)feedback.textContent=d.already_requested?'Track already requested.':'Individual track request created.';
 }catch(error){spotifyCollectionStatus(error.message,true);}finally{btn.disabled=false;}
});
$('#spotifyVerifySource').onclick=async()=>{
  if(!spotifyDraft||spotifyDraft.remaining)return;
  const confirmed=prompt('The source was marked PARTIAL. Confirm you personally verified all entries of this album or playlist. Type complete to finish it.');
  if(confirmed!=='complete')return;
  try{const r=await post('/api/admin/collection-drafts/'+spotifyDraft.id+'/verify',{confirm:'complete'}),d=await r.json();if(!r.ok)throw Error(d.error||'Cannot verify collection');spotifyDraft=d;paintSpotifyManifest();spotifyCollectionStatus('Collection manually verified complete. Audio and matched entries remain unchanged.');}
  catch(e){spotifyCollectionStatus(e.message,true);}
};
$('#spotifyUploadMatched').onclick=async()=>{
  if(!spotifyCollection||!spotifyDraft||!spotifyStagedFiles.length)return;
  const selected=new Map(),assignments=fileMatchChoices();
  for(let i=0;i<spotifyCollection.tracks.length;i++){
    if(spotifyDraft.matches?.[i])continue;
    const n=assignments.get(i)??-1;
    if(n>=0){if(selected.has(n)){spotifyCollectionStatus('One MP3 is assigned to multiple entries. Correct the assignments before uploading.',true);return;}
      selected.set(n,{...spotifyCollection.tracks[i],slot:i});}
  }
  const separate=new Set();
  spotifyStagedFiles.forEach((f,i)=>{if(!selected.has(i)&&spotifyUnmatchedChoice.get(i)==='separate')separate.add(f);});
  if(!selected.size&&!separate.size){spotifyCollectionStatus('Assign MP3s to source entries or choose Keep as separate song for unmatched files.',true);return;}
  const files=[...selected.keys()].map(i=>spotifyStagedFiles[i]).concat([...separate]);
  if(!confirm(`Upload ${files.length} approved MP3(s): ${selected.size} assigned to “${spotifyCollection.title}” and ${separate.size} kept separate? Excluded files will not be uploaded. The collection remains pending while entries are missing.`))return;
  const assigned=new Map([...selected].map(([index,entry])=>[spotifyStagedFiles[index],entry]));
  await enqueue(files,assigned,separate);
  spotifyCollectionStatus(`${files.length} MP3s queued for approved upload. Follow progress below. Missing entries remain in the saved draft.`);
};

// ---------- add music, with an overall "10 out of 30" progress bar ----------
const jobs = [];
let running = false;
const stat = { total: 0, done: 0, up: 0, dup: 0, fail: 0, cur: "", frac: 0 };
function paintBatch(final) {
  $("#batch").classList.toggle("hidden", !stat.total);
  const pct = stat.total ? Math.round(((stat.done + (final ? 0 : stat.frac)) / stat.total) * 100) : 0;
  $("#batchBar").style.width = pct + "%";
  $("#batchBarWrap").setAttribute("aria-valuenow", pct);
  $("#batchText").textContent = final ? `Finished: ${stat.done} out of ${stat.total}` : `${stat.done} out of ${stat.total} done`;
  $("#batchSub").textContent = final ? "" : stat.cur ? `Now: ${stat.cur}` : "";
  $("#batchSummary").textContent = [`${stat.up} uploaded`, stat.dup ? `${stat.dup} already in the library` : "", stat.fail ? `${stat.fail} failed` : ""].filter(Boolean).join(" · ");
}
window.addEventListener("beforeunload", (e) => { if (running) { e.preventDefault(); e.returnValue = ""; } });

function send(file, meta, hash, pid, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/admin/upload");
    x.setRequestHeader("X-Meta", encodeURIComponent(JSON.stringify(meta)));
    x.setRequestHeader("X-Filename", encodeURIComponent(file.name));
    x.setRequestHeader("X-Hash", hash);
    if (pid) x.setRequestHeader("X-Playlist", pid);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => x.status < 300 ? resolve(JSON.parse(x.responseText)) : reject(new Error((JSON.parse(x.responseText || "{}")).error || "Upload failed"));
    x.onerror = () => reject(new Error("Network error"));
    x.send(file);
  });
}
const sha = async (file) => {
  if(!globalThis.crypto?.subtle)throw Error('File hashing requires a trusted HTTPS connection (or localhost). Please open WASP using HTTPS with a valid certificate.');
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))].map(b=>b.toString(16).padStart(2,"0")).join("");
};

async function enqueue(fileList,assignedTracks=null,separateFiles=null) {
  const m = mode(), msg = $("#upMsg");
  msg.textContent = "";
  let pid = null;
  if (m === "playlist" && assignedTracks && spotifyDraft?.playlist_id) {
    pid=spotifyDraft.playlist_id;
  } else if (m === "playlist") {
    const name = $("#plName").value.trim();
    if (!name) { msg.textContent = "Enter a playlist name first."; return; }
    const r = await post("/api/admin/playlists", { name });
    if (!r.ok) { msg.textContent = (await r.json()).error; return; }
    pid = (await r.json()).id;
  }
  const ctx = { m, pid, album: $("#alName").value.trim(), artist: $("#alArtist").value.trim(), assignedTracks,
    separateFiles, draftId:assignedTracks?spotifyDraft?.id:null };
  if (!running) Object.assign(stat, { total: 0, done: 0, up: 0, dup: 0, fail: 0, cur: "", frac: 0 });
  const files = [...fileList];
  files.forEach((file, i) => jobs.push({ file, ctx, n: i + 1 }));
  stat.total += files.length;
  paintBatch();
  if (!running) runJobs();
}
async function runJobs() {
  running = true;
  while (jobs.length) {
    await processOne(jobs.shift());
    stat.done++; stat.frac = 0;
    paintBatch();
  }
  running = false; stat.cur = "";
  paintBatch(true);
  page = 1; refresh(); loadPlaylists(); loadRequests();
  if(spotifyDraft?.id){
    try{const r=await fetch('/api/admin/collection-drafts/'+spotifyDraft.id);if(r.ok){spotifyDraft=await r.json();paintSpotifyManifest();}}
    catch{}
  }
}
async function processOne({ file, ctx, n }) {
  let { m, pid } = ctx;
  if(ctx.separateFiles?.has(file)){m='singles';pid=null;}
  stat.cur = file.name; stat.frac = 0; paintBatch();
  const item = document.createElement("div");
  item.style.margin = "10px 0";
  item.innerHTML = `<div>${esc(file.name)} <span class="muted">reading…</span></div><div class="bar"><i></i></div>`;
  $("#queue").prepend(item);
  const status = item.querySelector("span"), bar = item.querySelector("i");
  if (!/\.mp3$/i.test(file.name)) { status.textContent = "Skipped: only .mp3 files"; stat.fail++; return; }
  try {
    const tags = spotifyFileTags.get(file) || await readTags(file);
    const source=ctx.assignedTracks?.get(file);
    const confirmSourceTrack=async trackId=>{
      if(!ctx.draftId||!source||!Number.isInteger(source.slot))return;
      const result=await post('/api/admin/collection-drafts/'+ctx.draftId+'/assign',{slot:source.slot,track_id:trackId});
      const data=await result.json();if(!result.ok)throw Error(data.error||'Audio uploaded but collection assignment failed. Resume the draft to finish matching.');
      if(spotifyDraft?.id===ctx.draftId){spotifyDraft=data;paintSpotifyManifest();}
    };
    if(source){
      // Manual association to the Spotify entry is already confirmed by the admin.
      // Preserve contributors from the MP3 unless metadata is absent.
      if(!tags.title)tags.title=source.title;
      if(!tags.artist&&source.artists?.length){tags.artist=source.artists.join(', ');tags.artists=source.artists;}
      if(m==='album'){tags.album=ctx.album;if(source.track_no)tags.track=String(source.track_no);}
    }
    const hash = await sha(file);
    const found = (await (await post("/api/admin/check", { hash })).json()).id;
    if (found) { // already stored: never upload twice, but still add to the playlist
      if (pid) {const attached=await post(`/api/admin/playlists/${pid}/tracks`,{track_id:found});if(!attached.ok)throw Error('Could not add existing track to playlist');status.textContent = "Already in the library — added to the playlist"; }
      else if(m==='album'&&ctx.album){const attached=await post('/api/admin/collection-attach',{kind:'album',track_id:found,album:ctx.album,track_no:Number(source?.track_no)||n});const data=await attached.json();if(!attached.ok)throw Error(data.error||'Could not attach duplicate to album');status.textContent='Already in the library — attached to chosen album; audio unchanged';}
      else status.textContent = "Already in the library — skipped";
      await confirmSourceTrack(found);
      bar.style.width = "100%"; stat.dup++; return;
    }
    if (m === "album") { if (ctx.album) tags.album = ctx.album; if (ctx.artist) tags.artist = ctx.artist; if (!tags.track) tags.track = String(n); }
    status.textContent = `${(tags.artist || "Unknown Artist").replace(/;/g, ", ")} · ${tags.album || "Single"}`;
    const t = await send(file, tags, hash, pid, (p) => { bar.style.width = p * 100 + "%"; stat.frac = p; paintBatch(); });
    bar.style.width = "100%";
    if (tags.cover) await fetch(`/api/admin/tracks/${t.id}/cover`, { method: "PUT", headers: { "content-type": tags.cover.type }, body: tags.cover });
    await confirmSourceTrack(t.id);
    await warm([t], undefined, true); // fetch artwork and biographies now so listeners see them right away
    status.textContent += pid ? " — uploaded and added to the playlist" : source ? " — uploaded and assigned to source entry" : " — uploaded";
    stat.up++;
  } catch (err) { status.textContent = "Failed: " + err.message; status.style.color = "var(--danger)"; stat.fail++; }
}

async function warm(list, onStep = () => {}, withBio = false) {
  const urls = new Set();
  list.forEach((t) => { artistsOf(t).forEach((a) => { urls.add(artistArt(a)); if (withBio && !/^unknown/i.test(a)) urls.add("/api/bio?name=" + encodeURIComponent(a)); }); urls.add(albumArt(t)); });
  urls.delete("");
  let n = 0;
  for (const u of urls) { await fetch(u).catch(() => {}); onStep(++n, urls.size); await new Promise((r) => setTimeout(r, 200)); }
}
$("#refreshArt").addEventListener("click", async (e) => {
  const b = e.target; b.disabled = true;
  await post("/api/admin/art/reset", {});
  await warm(window.__tracks || [], (n, total) => (b.textContent = `Fetching artwork ${n}/${total}…`));
  b.textContent = "Refresh artwork"; b.disabled = false;
});
// Update artist bio: checks Wikipedia for every artist; only artists whose page changed are rewritten.
$("#updateBios").addEventListener("click", async (e) => {
  const b = e.target, msg = $("#bioMsg");
  const names = [...new Set((window.__tracks || []).flatMap((t) => artistsOf(t)))].filter((n) => !/^unknown/i.test(n));
  if (!names.length) { flashMsg("#bioMsg", "There are no artists yet.", true); return; }
  b.disabled = true; msg.className = "msg"; msg.textContent = "";
  const c = { added: 0, updated: 0, unchanged: 0, none: 0, failed: 0 };
  for (let i = 0; i < names.length; i++) {
    b.textContent = `Checking bios ${i + 1}/${names.length}…`;
    try {
      const r = await post("/api/admin/bio/refresh", { name: names[i] });
      const j = await r.json().catch(() => ({}));
      c[r.ok && c[j.status] !== undefined ? j.status : "failed"]++;
    } catch { c.failed++; }
    await new Promise((r) => setTimeout(r, 150));
  }
  b.textContent = "Update artist bio"; b.disabled = false;
  flashMsg("#bioMsg", `Checked ${names.length} artists: ${c.added} added, ${c.updated} updated, ${c.unchanged} unchanged, ${c.none} not found on Wikipedia${c.failed ? `, ${c.failed} could not be checked` : ""}.`, c.failed > 0);
});

const drop = $("#drop");
$("#files").addEventListener("change",async (e)=>{const files=[...e.target.files];e.target.value='';enqueue(files);});
["dragenter", "dragover"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop",async e=>{enqueue(e.dataTransfer.files);});

// WASP v16.0.5 Mobile Bridge: managed by Network → Mobile Bridge.
let mobileBridgeLoaded=false;
function mobileSetupMessage(message,error=false){
  const el=$('#mobileSecretFeedback');el.textContent=message||'';el.classList.toggle('err',!!error);
}
function showMobileBridgeState(data){
  const ready=!!data.secret_ready;
  $('#mobileBridgeToggle').checked=!!data.enabled;
  $('#mobileBridgeFeatureState').textContent='Bridge: '+(data.enabled?'Enabled':'Disabled');
  $('#mobileBridgeEncryptionState').textContent='Encryption: '+(ready?'Configured':'Missing');
  $('#mobileBridgeApiState').textContent='Mobile API: '+(ready&&data.enabled?'Ready':'Unavailable');
  const state=$('#mobileSecretState');
  state.textContent=ready?'✓ Encryption configured — mobile credentials can be issued when enabled.':'⚠ Setup required — server encryption secret is missing. Members cannot create mobile keys.';
  state.style.color=ready?'var(--accent, #c8f169)':'var(--danger, #ff6673)';
  $('#mobileSecretSetup').classList.toggle('hidden',ready);
  $('#mobileSecretResetControls').classList.toggle('hidden',!ready);
  $('#mobileSecretMigrateControls').classList.toggle('hidden',!ready||data.secret_source==='wasp');
  if(ready){$('#mobileSecretImportForm').classList.add('hidden');$('#mobileExistingSecret').value='';}
  $('#mobileBridgeAdminStatus').textContent=data.enabled?(ready?'Mobile Bridge is enabled and ready.':'Mobile Bridge enabled but setup is incomplete.'):'Mobile Bridge is disabled.';
  $('#mobileBridgeAdminStatus').classList.toggle('err',!!data.enabled&&!ready);
  $('#mobileBridgeUrl').textContent=location.origin+'/mobile';
}
async function loadMobileBridgeSettings(){
  try{
    const r=await fetch('/api/admin/mobile-bridge',{cache:'no-store'});
    const data=await r.json();if(!r.ok)throw Error(data.error||'Unable to read Mobile Bridge settings.');
    showMobileBridgeState(data);mobileBridgeLoaded=true;
  }catch(e){mobileSetupMessage(e.message,true);}
}
$('#mobileBridgeSave').addEventListener('click',async()=>{
  const button=$('#mobileBridgeSave');button.disabled=true;
  try{
    const r=await post('/api/admin/mobile-bridge',{enabled:$('#mobileBridgeToggle').checked},'PUT');
    const data=await r.json();if(!r.ok)throw Error(data.error||'Unable to save Mobile Bridge settings.');
    showMobileBridgeState(data);mobileSetupMessage('Mobile Bridge settings saved.');
  }catch(e){mobileSetupMessage(e.message,true);}finally{button.disabled=false;}
});
async function configureMobileSecret(payload,button){
  button.disabled=true;
  try{
    const r=await post('/api/admin/mobile-bridge/secret',payload);
    const data=await r.json();if(!r.ok)throw Error(data.error||'Could not configure the secret.');
    showMobileBridgeState(data);
    $('#mobileSecretResetForm').classList.add('hidden');$('#mobileSecretResetWord').value='';
    mobileSetupMessage(payload.action==='rotate'?'Secret reset. All previous mobile app keys have been revoked.':payload.action==='migrate'?'Existing secret moved into WASP storage. Previous mobile keys remain valid.':'Server secret configured. Members can now create mobile keys when Mobile Bridge is enabled.');
  }catch(e){mobileSetupMessage(e.message,true);}finally{button.disabled=false;}
}
$('#mobileSecretGenerate').addEventListener('click',e=>configureMobileSecret({action:'generate'},e.currentTarget));
$('#mobileSecretMigrate').addEventListener('click',e=>configureMobileSecret({action:'migrate'},e.currentTarget));
$('#mobileSecretImportToggle').addEventListener('click',e=>{
  const form=$('#mobileSecretImportForm');form.classList.toggle('hidden');e.currentTarget.setAttribute('aria-expanded',String(!form.classList.contains('hidden')));
});
$('#mobileSecretImportCancel').addEventListener('click',()=>{$('#mobileSecretImportForm').classList.add('hidden');$('#mobileExistingSecret').value='';});
$('#mobileSecretImportForm').addEventListener('submit',async e=>{
  e.preventDefault();const secret=$('#mobileExistingSecret').value.trim();
  await configureMobileSecret({action:'import',secret},e.currentTarget.querySelector('button[type="submit"]'));
});
$('#mobileSecretResetStart').addEventListener('click',()=>{$('#mobileSecretResetForm').classList.remove('hidden');$('#mobileSecretResetWord').focus();});
$('#mobileSecretResetCancel').addEventListener('click',()=>{$('#mobileSecretResetForm').classList.add('hidden');$('#mobileSecretResetWord').value='';});
$('#mobileSecretResetForm').addEventListener('submit',async e=>{
  e.preventDefault();const word=$('#mobileSecretResetWord').value;
  await configureMobileSecret({action:'rotate',confirm:word},e.currentTarget.querySelector('button[type="submit"]'));
});
$('#mobileBridgeCopyUrl').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(location.origin+'/mobile');mobileSetupMessage('Mobile Bridge URL copied.');}
  catch{mobileSetupMessage('Copy the address displayed above.',true);}
});
// ---------- instance-local GitHub release/update channel ----------
let lastReleaseCheck=null;
let savedReleaseChannel='stable';
// Invalidate in-flight checks when an admin changes or saves a channel. A slow
// response for Stable must never repaint the Test selection with Stable data.
let releaseRequestSerial=0;
const releaseRepos={stable:'https://github.com/KNDPZ/WASP',test:'https://github.com/kirbydepaz12/wasp-test'};
const releaseAcknowledged=key=>{try{return localStorage.getItem('wasp-release-dismissed:'+key)==='1';}catch{return false;}};
const selectedReleaseChannel=()=>document.querySelector('input[name="releaseChannel"]:checked')?.value||'stable';
function paintReleaseRepository(channel){
  const url=releaseRepos[channel]||releaseRepos.stable;
  $('#releaseRepoLink').href=url;
  $('#releaseRepoLink').textContent=url.slice('https://github.com/'.length);
}
let adWorker='', adsRead=null, adsToken='';
const adField=$('#guestAdsForm fieldset');
function paintWorker(pending=false){
  $('#guestWorkerState').textContent=(adWorker?'sw.js · '+new TextEncoder().encode(adWorker).length+' bytes':'No worker')+(pending?' · unsaved':' · stored');
}
function addTagRow(tag={title:'',code:''}){
  const row=document.createElement('div');
  row.className='card';row.dataset.adRow='';
  row.innerHTML='<label>Title / type <input maxlength="100" required></label><label>Provider tag <textarea rows="4" maxlength="32768" required></textarea></label><label>Import script or tag <input type="file" accept=".js,.html,.txt"></label><label><input type="checkbox" data-head> Guest page head</label><button type="button" class="btn ghost">Remove ad</button>';
  const title=row.querySelector('input'),code=row.querySelector('textarea'),upload=row.querySelector('[type=file]');
  title.value=tag.title;code.value=tag.code;row.querySelector('[data-head]').checked=!!tag.head;
  upload.onchange=async()=>{
    const f=upload.files[0];if(!f)return;
    try{
      if(f.size>32768)throw Error('File exceeds 32 KiB.');
      const source=await f.text();
      code.value=/^\s*<script\b/i.test(source)?source:'<script>'+source.replace(/<\/script/gi,'<\\/script')+'</script>';
      if(!title.value)title.value=f.name;
    }catch(e){$('#guestAdsStatus').textContent=e.message;}
  };
  row.querySelector('button').onclick=()=>row.remove();
  $('#guestAdRows').append(row);
}
async function loadAds(){
  if(adsRead)return adsRead;
  adsRead=(async()=>{
    try{
      const r=await fetch('/api/admin/ads',{cache:'no-store'});if(!r.ok)throw Error('Unable to read ad settings.');
      const cfg=await r.json();adsToken=cfg.csrf;$('#guestAdsEnabled').checked=cfg.enabled;$('#guestAdsNotice').checked=cfg.guestNotice;
      adWorker=cfg.worker;paintWorker();$('#guestAdRows').replaceChildren();cfg.tags.forEach(addTagRow);
      adField.disabled=false;
    }catch(e){$('#guestAdsStatus').textContent=e.message;adsRead=null;}
  })();return adsRead;
}
$('#settingsTabAds').onclick=()=>{location.hash='settings/ads';showSettingsSubtab('ads');};
$('#guestAdAdd').onclick=()=>addTagRow();
$('#guestWorkerRemove').onclick=()=>{adWorker='';$('#guestAdsWorker').value='';paintWorker(true);$('#guestAdsStatus').textContent='Save to apply removal.';};
$('#guestAdsWorker').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;adField.disabled=true;
  try{
    if(file.size>131072)throw Error('Worker exceeds 128 KiB.');
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());
    if(!text.trim())throw Error('Empty worker file.');
    adWorker=text;paintWorker(true);$('#guestAdsStatus').textContent='Save settings to publish the selected worker.';
  }catch(e){event.target.value='';$('#guestAdsStatus').textContent=e.message;}finally{adField.disabled=false;}
};
$('#guestAdsForm').onsubmit=async event=>{
  event.preventDefault();
  const tags=Array.from(document.querySelectorAll('[data-ad-row]'),row=>({title:row.querySelector('input').value,code:row.querySelector('textarea').value,head:row.querySelector('[data-head]').checked}));
  const config={enabled:$('#guestAdsEnabled').checked,guestNotice:$('#guestAdsNotice').checked,tags,worker:adWorker};
  adField.disabled=true;
  try{
    const r=await fetch('/api/admin/ads',{method:'PUT',headers:{'Content-Type':'application/json','X-WASP-Ads-Token':adsToken},body:JSON.stringify(config)});if(!r.ok)throw Error((await r.json()).error||'Save failed.');
    paintWorker();$('#guestAdsWorker').value='';
    $('#guestAdsStatus').textContent='Ad settings saved. No active worker.';
    if(config.enabled&&adWorker){
      $('#guestAdsStatus').textContent='Saved. Checking /sw.js…';
      let matches=false;
      try{
        const check=await fetch('/sw.js',{cache:'no-store'});
        const bytes=new Uint8Array(await check.arrayBuffer()),expected=new TextEncoder().encode(adWorker);
        matches=check.ok&&/javascript/i.test(check.headers.get('content-type'))&&bytes.length===expected.length&&bytes.every((v,i)=>v===expected[i]);
      }catch{}
      $('#guestAdsStatus').textContent=matches?'Saved. /sw.js matches the upload on '+location.origin+'. '+(window.isSecureContext?'Verify with your provider.':'Use the public HTTPS site for push.'):'Saved, but /sw.js could not be verified. Check the deployed build and proxy cache.';
    }
  }catch(e){$('#guestAdsStatus').textContent=e.message;}finally{adField.disabled=false;}
};

function showSettingsSubtab(which='general'){
  const updates=which==='release-updates',rss=which==='rss',ads=which==='ads';
  $('#settingsAdsPanel').classList.toggle('hidden',!ads);
  $('#settingsTabAds').setAttribute('aria-selected',String(ads));
  if(ads)void loadAds();
  $('#settingsGeneralPanel').classList.toggle('hidden',updates||rss||ads);
  $('#settingsUpdatesPanel').classList.toggle('hidden',!updates);
  $('#settingsRSSPanel').classList.toggle('hidden',!rss);
  $('#settingsTabGeneral').setAttribute('aria-selected',String(!updates&&!rss&&!ads));
  $('#settingsTabUpdates').setAttribute('aria-selected',String(updates));
  $('#settingsTabRSS').setAttribute('aria-selected',String(rss));
  if(updates && (!lastReleaseCheck || selectedReleaseChannel()===savedReleaseChannel))void checkReleases();
  if(updates)void refreshUbuntuUpdateStatus();
  if(rss&&!rssLoaded)void loadRSSAdmin();
}
$('#settingsTabGeneral').onclick=()=>{location.hash='settings';showSettingsSubtab('general');};
$('#settingsTabUpdates').onclick=()=>{location.hash='settings/release-updates';showSettingsSubtab('release-updates');};
$('#settingsTabRSS').onclick=()=>{location.hash='settings/rss';showSettingsSubtab('rss');};
function paintReleaseAlert(info){
  const node=$('#adminReleaseAlert');const decision=info?.decision;
  const available=!!decision?.available&&!releaseAcknowledged(decision.key);
  node.classList.toggle('hidden',!available);
  if(!available)return;
  const channel=info.channel==='test'?'Test':'Stable';
  $('#adminReleaseAlertChannel').textContent=channel;
  $('#adminReleaseAlertTitle').textContent=decision.kind==='release'?'New WASP release available':'New GitHub commit available';
  $('#adminReleaseAlertInfo').textContent=decision.kind==='release'?`${decision.version} is available · Installed: v${info.installed_version}`:
    `${info.repository} has a newer commit than this server's recorded build/baseline.`;
  $('#adminReleaseAlertLink').href=decision.url;
  $('#adminReleaseAlertLink').textContent=decision.kind==='release'?"See what's new":'View commit';
  $('#adminReleaseDismiss').onclick=()=>{
    try{localStorage.setItem('wasp-release-dismissed:'+decision.key,'1');}catch{}
    node.classList.add('hidden');
  };
}
function paintReleaseStatus(info,failed=false){
  lastReleaseCheck=info;
  const channel=info.channel==='test'?'test':'stable';
  savedReleaseChannel=channel;
  const chosen=document.querySelector(`input[name="releaseChannel"][value="${channel}"]`);
  if(chosen)chosen.checked=true;
  paintReleaseRepository(channel);
  $('#releaseInstalled').textContent='v'+(info.installed_version||'?');
  $('#releaseLatestVersion').textContent=failed?'Unavailable':info.release?.tag||'No published release';
  $('#releaseLatestCommit').href=info.commit?.url||releaseRepos[channel];
  $('#releaseLatestCommit').textContent=failed?'Unavailable':info.commit?.short_sha||'Unavailable';
  $('#releaseLastChecked').textContent=info.checked_at?new Date(info.checked_at).toLocaleString():'—';
  const message=$('#releaseResult');
  if(failed){
    $('#releaseSettingsMsg').textContent=info.error||'Could not check GitHub.';
    message.textContent=`Could not check ${channel==='test'?'Test / Preview':'Stable / Main'}. The selected repository is saved. Existing WASP services are unaffected.`;
  }else if(info.decision?.available){
    message.textContent=info.decision.kind==='release'?`New release: ${info.decision.version}. ${info.decision.title}`:
      `New commit available: ${info.commit?.short_sha||''} · ${info.decision.details||''}`;
  }else message.textContent=info.detection==='first-observed-commit'?
    'No newer release found. Commit-only monitoring is active from this server’s first observed GitHub commit.':'No new updates detected for this channel.';
  if(!failed && info.warning)$('#releaseSettingsMsg').textContent=info.warning;
  paintReleaseAlert(info);
}
for(const option of document.querySelectorAll('input[name="releaseChannel"]'))option.addEventListener('change',()=>{
  ++releaseRequestSerial;
  $('#releaseCheck').disabled=false;
  const channel=selectedReleaseChannel();
  paintReleaseRepository(channel); // Preview the selected channel immediately.
  $('#releaseLatestVersion').textContent='—';
  $('#releaseLatestCommit').href=releaseRepos[channel];
  $('#releaseLatestCommit').textContent='—';
  $('#releaseLastChecked').textContent='—';
  $('#adminReleaseAlert').classList.add('hidden');
  $('#releaseResult').textContent=channel===savedReleaseChannel?'Select Check now to refresh this channel.':
    'Channel change not yet saved. Save channel, or use Check now to save and check it.';
  $('#releaseSettingsMsg').textContent=channel===savedReleaseChannel?'':'Unsaved channel selection.';
});
async function checkReleases(force=false){
  if($('#panel').classList.contains('hidden'))return;
  if(selectedReleaseChannel()!==savedReleaseChannel)return;
  const serial=++releaseRequestSerial;
  $('#releaseCheck').disabled=true;
  if(force)$('#releaseSettingsMsg').textContent='Checking GitHub…';
  try{
    const response=await fetch('/api/admin/release-updates'+(force?'?refresh=1':''),{cache:'no-store'});
    const info=await response.json();
    if(serial!==releaseRequestSerial)return; // Superseded by selection or another check.
    if(info.channel!==savedReleaseChannel)throw Error('Server returned an unexpected release channel.');
    paintReleaseStatus(info,!response.ok);
    if(force&&response.ok)$('#releaseSettingsMsg').textContent=info.warning||'GitHub check complete.';
  }catch(e){
    if(serial!==releaseRequestSerial)return;
    $('#releaseSettingsMsg').textContent=e.message;
    $('#releaseResult').textContent='GitHub check unavailable. Existing WASP services are unaffected.';
    $('#adminReleaseAlert').classList.add('hidden');
  }finally{if(serial===releaseRequestSerial)$('#releaseCheck').disabled=false;}
}
async function saveReleaseChannel(force=false){
  const channel=selectedReleaseChannel();
  ++releaseRequestSerial; // Old checks cannot overwrite the new choice.
  const btn=$('#releaseSave');btn.disabled=true;$('#releaseCheck').disabled=true;
  const options=document.querySelectorAll('input[name="releaseChannel"]');
  for(const option of options)option.disabled=true;
  try{
    const response=await post('/api/admin/release-updates',{channel},'PUT');
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Could not save the channel');
    savedReleaseChannel=data.channel;
    $('#adminReleaseAlert').classList.add('hidden');lastReleaseCheck=null;
    paintReleaseRepository(savedReleaseChannel);
    $('#releaseSettingsMsg').textContent='Release channel saved for this WASP server. No deployment changes made.';
    await checkReleases(force);
  }catch(e){
    $('#releaseSettingsMsg').textContent=e.message;
    $('#releaseResult').textContent='Channel not saved. Existing WASP services are unaffected.';
  }finally{
    for(const option of options)option.disabled=false;
    btn.disabled=false;$('#releaseCheck').disabled=false;
  }
}
$('#releaseSave').onclick=()=>saveReleaseChannel();
// Check now checks the radio selection, not a previously saved channel.
$('#releaseCheck').onclick=()=>selectedReleaseChannel()===savedReleaseChannel?checkReleases(true):saveReleaseChannel(true);
// Safe optional native-Ubuntu updater. Docker and Cloudflare receive 404 and
// never render this control. The proxy-only EC2 topology has nothing to update.
let ubuntuUpdateInterval=null;
async function refreshUbuntuUpdateStatus(){
 const node=$('#nativeUbuntuUpdater');if(!node)return;
 try{
  const response=await fetch('/api/admin/native-update',{cache:'no-store'});
  if(response.status===404){node.classList.add('hidden');if(ubuntuUpdateInterval){clearInterval(ubuntuUpdateInterval);ubuntuUpdateInterval=null;}return;}
  const status=await response.json();node.classList.remove('hidden');
  $('#nativeUbuntuStatus').textContent=status.error||`${status.phase||'idle'} · ${status.message||'Ready'}${status.sha?' · '+status.sha.slice(0,8):''}`;
  $('#nativeUbuntuApply').disabled=!response.ok||!!status.running;
  if(status.running&&!ubuntuUpdateInterval)ubuntuUpdateInterval=setInterval(()=>{void refreshUbuntuUpdateStatus();},2500);
  if(!status.running&&ubuntuUpdateInterval){clearInterval(ubuntuUpdateInterval);ubuntuUpdateInterval=null;}
 }catch(e){node.classList.remove('hidden');$('#nativeUbuntuApply').disabled=true;$('#nativeUbuntuStatus').textContent='Native updater unavailable: '+e.message;}
}
$('#nativeUbuntuRefresh').onclick=()=>refreshUbuntuUpdateStatus();
$('#nativeUbuntuApply').onclick=async()=>{
 if(!confirm('Update THIS native Ubuntu WASP from KNDPZ/WASP main? WASP may briefly restart; the updater will attempt rollback if startup fails. This will NOT update your ZimaOS Docker server.'))return;
 const button=$('#nativeUbuntuApply');button.disabled=true;
 try{
  const response=await post('/api/admin/native-update',{});
  const status=await response.json();
  $('#nativeUbuntuStatus').textContent=status.message||status.error||'Update started';
  if(!response.ok)throw Error(status.error||'Update failed to start');
  setTimeout(()=>{void refreshUbuntuUpdateStatus();},500);
 }catch(e){$('#nativeUbuntuStatus').textContent=e.message;button.disabled=false;}
};

setInterval(()=>{if(!document.hidden&&!$('#panel').classList.contains('hidden')&&selectedReleaseChannel()===savedReleaseChannel)void checkReleases();},6*60*60*1000);

// -------- v18.3 RSS settings and safe previews --------
let rssLoaded=false,rssDraft={enabled:false,position:'left',heading:'',show_titles:true,tabs:[]},rssIndex=0,rssPreviewSeq=0;
const rssEscape=esc;
async function loadRSSAdmin(){
 try{const r=await fetch('/api/admin/rss',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Unable to load RSS');
  rssDraft={enabled:!!d.enabled,position:d.position||'left',heading:d.heading||'',show_titles:d.show_titles!==false,tabs:d.tabs||[]};rssLoaded=true;rssIndex=0;paintRSSAdmin();void loadRSSPreview();
 }catch(e){$('#rssSaveMsg').textContent=e.message;}
}
function rssPreviewIcon(url){try{const u=new URL(String(url||''));return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function rssTabLabel(t,i,active=false){
 const show=rssDraft.show_titles!==false,title=rssEscape(t.title||'RSS Tab '+(i+1)),icon=rssPreviewIcon(t.icon_url)||'/wasp-icon.png';
 return `<button type="button" class="rss-tab-button${show?'':' rss-icon-only'}" data-rss-focus="${i}" data-title="${title}" title="${title}" aria-label="${title}" aria-selected="${active}">${!show||rssPreviewIcon(t.icon_url)?`<img class="rss-tab-icon" src="${rssEscape(icon)}" alt="" referrerpolicy="no-referrer">`:''}${show?`<span>${title}</span>`:''}</button>`;
}
function rssTabPreview(){return `<div class="rss-tab-bar" data-position="${rssDraft.position}">${rssDraft.tabs.map((t,i)=>rssTabLabel(t,i,i===rssIndex)).join('')}</div>`;}

function paintRSSAdmin(){
 $('#rssEnabled').checked=rssDraft.enabled;
 $('#rssShowTitles').checked=rssDraft.show_titles!==false;
 $('#rssHeading').value=rssDraft.heading||'';
 $('#rssEnabledStatus').textContent=rssDraft.enabled?'ON (pending Save)':'OFF — saved feeds retained';
 document.querySelectorAll('[data-rss-position]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rssPosition===rssDraft.position)));
 $('#rssLayoutPreview').innerHTML=(rssDraft.heading?`<h3 class="rss-custom-heading">${rssEscape(rssDraft.heading)}</h3>`:'')+rssTabPreview()+`<p class="muted">${rssDraft.enabled?'RSS will appear below Playlists when saved.':'RSS is currently disabled; preview remains available to admins.'}</p>`;
 $('#rssTabsEditor').innerHTML=rssDraft.tabs.map((t,i)=>`<div class="rss-admin-tab${rssIndex===i?' is-selected':''}" data-rss-tab="${i}">
   <div class="rss-admin-tab-head"><span class="rss-drag-handle" role="button" tabindex="0" draggable="true" data-rss-drag="${i}" title="Drag to reorder RSS tab" aria-label="Drag ${rssEscape(t.title||'RSS Tab')} to reorder">⠿</span><button type="button" class="btn ghost" data-rss-focus="${i}">${rssEscape(t.title||'RSS Tab '+(i+1))}</button><button type="button" class="rss-small-move" data-rss-move="${i}" data-rss-direction="-1" title="Move up" aria-label="Move ${rssEscape(t.title)} up" ${i===0?'disabled':''}>↑</button><button type="button" class="rss-small-move" data-rss-move="${i}" data-rss-direction="1" title="Move down" aria-label="Move ${rssEscape(t.title)} down" ${i===rssDraft.tabs.length-1?'disabled':''}>↓</button><button type="button" class="btn ghost" data-rss-delete="${i}" title="Remove this saved RSS tab">Remove</button></div>
   ${rssIndex===i?`<label>Title</label><input data-rss-title="${i}" maxlength="70" value="${rssEscape(t.title)}"><label>Public HTTPS feed URL or static embed code</label><textarea class="rss-feed-code" data-rss-code="${i}" rows="1" maxlength="12000" placeholder="https://example.org/rss.xml">${rssEscape(t.code)}</textarea><label>Optional icon image URL (public HTTPS)</label><input data-rss-icon="${i}" type="url" maxlength="1600" value="${rssEscape(t.icon_url||'')}" placeholder="https://example.com/icon.png"><p class="muted" style="font-size:12px">When titles are hidden, WASP uses its own icon unless you provide one here.</p><button class="btn ghost" type="button" data-rss-expand="${i}">Expand editor</button>`:''}</div>`).join('');
 $('#rssContentTitle').textContent='Content preview — '+(rssDraft.tabs[rssIndex]?.title||'Select a tab');
 const t=rssDraft.tabs[rssIndex];$('#rssContentPreview').textContent=t?(t.kind==='embed'?'Static embed preview — scripts are disabled.':'Enter or paste a feed URL to preview current items.'):'Add a tab to preview its content.';
}
$('#rssEnabled').onchange=e=>{rssDraft.enabled=e.target.checked;paintRSSAdmin();};
$('#rssShowTitles').onchange=e=>{rssDraft.show_titles=e.target.checked;paintRSSAdmin();};
$('#rssHeading').oninput=e=>{rssDraft.heading=e.target.value;$('#rssLayoutPreview').innerHTML=(rssDraft.heading?`<h3 class="rss-custom-heading">${rssEscape(rssDraft.heading)}</h3>`:'')+rssTabPreview();};
$('#rssPositionControls').onclick=e=>{const b=e.target.closest('[data-rss-position]');if(!b)return;rssDraft.position=b.dataset.rssPosition;paintRSSAdmin();};
function rssFocus(i){rssIndex=i;paintRSSAdmin();void loadRSSPreview();}
$('#settingsRSSPanel').addEventListener('click',e=>{
 const focus=e.target.closest('[data-rss-focus]'),remove=e.target.closest('[data-rss-delete]'),expand=e.target.closest('[data-rss-expand]'),move=e.target.closest('[data-rss-move]');
 if(move){rssMove(Number(move.dataset.rssMove),Number(move.dataset.rssDirection));return;}
 if(focus){rssFocus(Number(focus.dataset.rssFocus));return;}
 if(remove){if(!confirm('Remove this RSS tab? This action is saved only after Save changes.'))return;rssDraft.tabs.splice(Number(remove.dataset.rssDelete),1);rssIndex=Math.max(0,Math.min(rssIndex,rssDraft.tabs.length-1));paintRSSAdmin();return;}
 if(expand){const textarea=document.querySelector(`[data-rss-code="${expand.dataset.rssExpand}"]`);if(textarea){textarea.classList.toggle('rss-expanded');textarea.rows=textarea.classList.contains('rss-expanded')?17:1;textarea.focus();}}
});
let rssPreviewDelay;
$('#rssTabsEditor').addEventListener('input',e=>{
 if(e.target.matches('[data-rss-title]')){rssDraft.tabs[Number(e.target.dataset.rssTitle)].title=e.target.value;$('#rssLayoutPreview').innerHTML=(rssDraft.heading?`<h3 class="rss-custom-heading">${rssEscape(rssDraft.heading)}</h3>`:'')+rssTabPreview();$('#rssContentTitle').textContent='Content preview — '+e.target.value;}
 if(e.target.matches('[data-rss-code]')){const t=rssDraft.tabs[Number(e.target.dataset.rssCode)];t.code=e.target.value;t.kind=t.code.trim().startsWith('<')?'embed':'feed';clearTimeout(rssPreviewDelay);rssPreviewDelay=setTimeout(loadRSSPreview,650);}
 if(e.target.matches('[data-rss-icon]')){rssDraft.tabs[Number(e.target.dataset.rssIcon)].icon_url=e.target.value;$('#rssLayoutPreview').innerHTML=(rssDraft.heading?`<h3 class="rss-custom-heading">${rssEscape(rssDraft.heading)}</h3>`:'')+rssTabPreview();}
});
let rssDragFrom=-1;
function rssMove(from,step){const to=from+step;if(from<0||to<0||to>=rssDraft.tabs.length)return;const selected=rssDraft.tabs[rssIndex];const [item]=rssDraft.tabs.splice(from,1);rssDraft.tabs.splice(to,0,item);rssIndex=rssDraft.tabs.indexOf(selected);paintRSSAdmin();}
$('#rssTabsEditor').addEventListener('dragstart',e=>{const handle=e.target.closest('[data-rss-drag]');if(!handle)return;rssPointerStart=null;rssDragFrom=Number(handle.dataset.rssDrag);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(rssDragFrom));});
$('#rssTabsEditor').addEventListener('dragover',e=>{const row=e.target.closest('[data-rss-tab]');if(row&&rssDragFrom>=0){e.preventDefault();e.dataTransfer.dropEffect='move';row.classList.add('drag-over');}});
$('#rssTabsEditor').addEventListener('dragleave',e=>{const row=e.target.closest('[data-rss-tab]');if(row&&!row.contains(e.relatedTarget))row.classList.remove('drag-over');});
$('#rssTabsEditor').addEventListener('drop',e=>{const row=e.target.closest('[data-rss-tab]');if(!row||rssDragFrom<0)return;e.preventDefault();rssPointerStart=null;const from=rssDragFrom,to=Number(row.dataset.rssTab);rssDragFrom=-1;if(from===to){paintRSSAdmin();return;}const selected=rssDraft.tabs[rssIndex];const [item]=rssDraft.tabs.splice(from,1);rssDraft.tabs.splice(to,0,item);rssIndex=rssDraft.tabs.indexOf(selected);paintRSSAdmin();});
$('#rssTabsEditor').addEventListener('dragend',()=>{rssDragFrom=-1;document.querySelectorAll('.rss-admin-tab.drag-over').forEach(el=>el.classList.remove('drag-over'));});
// Pointer fallback for touchscreens and browsers that suppress native drag events.
let rssPointerStart=null;
$('#rssTabsEditor').addEventListener('pointerdown',e=>{const handle=e.target.closest('[data-rss-drag]');if(!handle)return;rssPointerStart={index:Number(handle.dataset.rssDrag),x:e.clientX,y:e.clientY};});
document.addEventListener('pointerup',e=>{
 if(!rssPointerStart)return;
 const start=rssPointerStart;rssPointerStart=null;
 if(Math.abs(e.clientX-start.x)+Math.abs(e.clientY-start.y)<12)return;
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-rss-tab]');
 if(!target)return;
 const selected=rssDraft.tabs[rssIndex],to=Number(target.dataset.rssTab);
 if(start.index===to||start.index<0||to<0||to>=rssDraft.tabs.length)return;
 const [item]=rssDraft.tabs.splice(start.index,1);rssDraft.tabs.splice(to,0,item);rssIndex=rssDraft.tabs.indexOf(selected);paintRSSAdmin();
});
document.addEventListener('pointercancel',()=>{rssPointerStart=null;});


$('#rssAddTab').onclick=()=>{rssDraft.tabs.push({id:'',title:'RSS Tab '+(rssDraft.tabs.length+1),code:'',kind:'feed',icon_url:''});rssFocus(rssDraft.tabs.length-1);};
$('#rssReset').onclick=()=>loadRSSAdmin();
$('#rssSave').onclick=async()=>{
 const button=$('#rssSave');button.disabled=true;$('#rssSaveMsg').textContent='Saving RSS settings…';
 try{const r=await post('/api/admin/rss',rssDraft,'PUT'),d=await r.json();if(!r.ok)throw Error(d.error||'Unable to save RSS');rssDraft=d;rssLoaded=true;paintRSSAdmin();$('#rssSaveMsg').textContent='Saved. '+(rssDraft.enabled?'RSS is visible below Playlists.':'RSS is OFF; saved entries are preserved.');}
 catch(e){$('#rssSaveMsg').textContent=e.message;}finally{button.disabled=false;}
};
function rssPreviewImage(value){try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:'';}catch{return '';}}
function paintRSSPreviewItems(node,items){
 node.innerHTML=items.length?`<div class="rss-feed-grid">${items.map(item=>{
   const image=rssPreviewImage(item.image),href=rssPreviewImage(item.url);
   return `<article class="rss-feed-item"><div class="rss-feed-media">${image?`<img src="${rssEscape(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'<span aria-hidden="true">◉</span>'}</div><div class="rss-feed-info">${href?`<a href="${rssEscape(href)}" target="_blank" rel="noopener noreferrer nofollow">${rssEscape(item.title)}</a>`:`<b>${rssEscape(item.title)}</b>`}<p class="muted">${rssEscape(item.description||'')}</p></div></article>`;
  }).join('')}</div>`:'<p class="muted">No items returned from feed.</p>';
}
$('#rssForceRefresh').onclick=async()=>{
 const t=rssDraft.tabs[rssIndex],msg=$('#rssRefreshMsg'),button=$('#rssForceRefresh');
 if(!t?.id){msg.textContent='Save this tab first, then refresh its published feed.';return;}
 button.disabled=true;++rssPreviewSeq;msg.textContent='Checking the published feed…';
 try{
   const r=await post('/api/admin/rss/refresh',{id:t.id}),d=await r.json();
   if(!r.ok)throw Error(d.error||'Unable to refresh feed');
   msg.textContent=d.refresh_throttled?'Recently refreshed; showing the latest cached copy.':'Published feed refreshed. Reload Home to see these articles.';
   if(t.code.trim()===String(rssDraft.tabs[rssIndex]?.code||'').trim())paintRSSPreviewItems($('#rssContentPreview'),d.items||[]);
 }catch(e){msg.textContent=e.message;}finally{button.disabled=false;}
};
async function loadRSSPreview(){
 const t=rssDraft.tabs[rssIndex],node=$('#rssContentPreview'),serial=++rssPreviewSeq;if(!t)return;
 if(t.code.trim().startsWith('<')){
  node.textContent='Static embed (sandboxed, no JavaScript).';
  if(/<script\b|on\w+\s*=|javascript\s*:/i.test(t.code)){node.textContent='Active scripts are not permitted in RSS embeds.';return;}
  const iframe=document.createElement('iframe');iframe.className='rss-embed-preview';iframe.setAttribute('sandbox','');iframe.setAttribute('referrerpolicy','no-referrer');iframe.srcdoc=t.code;node.replaceChildren(iframe);return;
 }
 if(!/^https:\/\//i.test(t.code.trim())){node.textContent='Enter a public HTTPS RSS or Atom URL.';return;}
 node.textContent='Loading feed preview…';
 try{const r=await post('/api/admin/rss/preview',{title:t.title,code:t.code}),d=await r.json();if(serial!==rssPreviewSeq)return;if(!r.ok)throw Error(d.error||'Preview unavailable');
  paintRSSPreviewItems(node,d.items||[]);
 }catch(e){if(serial===rssPreviewSeq)node.textContent='Preview unavailable: '+e.message;}
}
// ---------- general settings: branding + advertising ----------
let site = null;
function paintFavicon() {
  const on = !!(site && site.favicon);
  $("#favPrev").classList.toggle("hidden", !on); $("#favNone").classList.toggle("hidden", on); $("#favRm").classList.toggle("hidden", !on);
  $("#favicon").href = on ? `/site/favicon?v=${site.favicon}` : "/wasp-icon.png";
  if (on) { $("#favPrev").src = `/site/favicon?v=${site.favicon}`; }
}
async function loadSite() {
  try { site = await (await fetch("/api/site")).json(); } catch { return; }
  $("#siteName").value = site.name; $("#tabTitle").value = site.title; $("#brandIconOn").checked = !!site.show_brand_icon;
  $("#brandMode").value=site.brand_mode||"text";paintBrandImage();
  $("#sidebarOn").checked=!!site.sidebar?.enabled;$("#sidebarCode").value=site.sidebar?.bbcode!==null && site.sidebar?.bbcode!==undefined ? site.sidebar.bbcode : (site.sidebar?.html ? legacySidebarToBBCode(site.sidebar.html) : "");paintSidebarPreview();
  $("#spOn").checked = site.ad.enabled; $("#spH").value = site.ad.height; $("#spCode").value = site.ad.html;
  document.title = `Admin · ${site.title || site.name}`;
  paintFavicon();
}
const flashMsg = (sel, text, err) => { const m = $(sel); m.className = "msg" + (err ? " err" : ""); m.textContent = text; };
async function saveSettings(body, msgSel) {
  const r = await post("/api/admin/settings", body, "PUT");
  if (!r.ok) { flashMsg(msgSel, (await r.json().catch(() => ({}))).error || "Couldn't save.", true); return false; }
  site = await r.json(); flashMsg(msgSel, "Saved."); document.title = `Admin · ${site.title || site.name}`; return true;
}
function paintBrandImage(){
  const on=!!site?.brand_v;
  $("#brandPreview").classList.toggle("hidden",!on);
  if(on)$("#brandPreview").src=`/site/brand?v=${site.brand_v}`;
  $("#brandImageRemove").classList.toggle("hidden",!on);
}
$("#brandSave").addEventListener("click", () => saveSettings({ site_name: $("#siteName").value, tab_title: $("#tabTitle").value, show_brand_icon: $("#brandIconOn").checked,brand_mode:$("#brandMode").value }, "#brandMsg"));
$("#brandImageBtn").onclick=()=>$("#brandImageFile").click();
$("#brandImageFile").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  const r=await fetch("/api/admin/brand-image",{method:"PUT",headers:{"content-type":f.type},body:f});
  const data=await r.json().catch(()=>({}));
  if(r.ok){site.brand_v=data.brand_v;$("#brandMode").value="image";paintBrandImage();flashMsg("#brandMsg","Image uploaded; click Save branding to activate.");}
  else flashMsg("#brandMsg",data.error||"Image upload failed",true);
};
$("#brandImageRemove").onclick=async()=>{
  if(!confirm("Remove the site name image?"))return;
  const r=await fetch("/api/admin/brand-image",{method:"DELETE"});
  if(r.ok){site.brand_v=0;$("#brandMode").value="text";paintBrandImage();flashMsg("#brandMsg","Image removed. Save branding to switch to text.");}
};
function paintSidebarPreview(){
  const preview=$("#sidebarPreview");if(!preview)return;
  renderSidebarBBCode(preview,$("#sidebarCode").value);
}
$("#sidebarCode").addEventListener("input",paintSidebarPreview);
$("#sidebarSave").onclick=()=>saveSettings({sidebar_enabled:$("#sidebarOn").checked,sidebar_bbcode:$("#sidebarCode").value},"#sidebarMsg");
$("#favBtn").addEventListener("click", () => $("#favFile").click());
$("#favFile").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  const type = f.type || (/\.ico$/i.test(f.name) ? "image/x-icon" : "");
  const r = await fetch("/api/admin/favicon", { method: "PUT", headers: { "content-type": type }, body: f });
  const j = await r.json().catch(() => ({}));
  if (r.ok) { site.favicon = j.favicon; paintFavicon(); flashMsg("#brandMsg", "Browser icon updated."); } else flashMsg("#brandMsg", j.error || "Upload failed.", true);
});
$("#favRm").addEventListener("click", async () => {
  await fetch("/api/admin/favicon", { method: "DELETE" }); site.favicon = 0; paintFavicon(); flashMsg("#brandMsg", "Browser icon removed.");
});

const SAMPLE_FEATURED = `<style>
  .deck{position:relative;height:100%;min-height:300px;overflow:hidden;border-radius:16px;isolation:isolate}
  .slide{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:32px 72px;opacity:0;visibility:hidden;transition:opacity .6s,visibility .6s;color:#fff}
  .slide.on{opacity:1;visibility:visible}
  .kicker{margin:0;font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:800;color:#C8F169}
  .slide h2{margin:0;font-size:clamp(22px,3vw,34px);line-height:1.15;letter-spacing:-.01em}
  .slide p{margin:0;max-width:46ch;font-size:16px;color:rgba(255,255,255,.82)}
  .slide a{align-self:flex-start;margin-top:4px;padding:12px 24px;border-radius:24px;background:#C8F169;color:#131211;font-weight:800;text-decoration:none;transition:transform .15s,filter .15s}
  .slide a:hover{filter:brightness(1.08);transform:translateY(-1px)}
  .slide a:focus-visible,.nav:focus-visible,.pause:focus-visible,.dots button:focus-visible{outline:2px solid #fff;outline-offset:3px}
  .count{font-size:1.35em;font-weight:800;color:#C8F169;font-variant-numeric:tabular-nums}

  .s1{background:linear-gradient(135deg,#3a1010,#120a0a 65%)}
  .s2{background:linear-gradient(135deg,#12303a,#08131a 65%)}
  .s3{background:linear-gradient(135deg,#4a1226,#16070d 65%)}   /* most hearted */
  .s4{background:linear-gradient(135deg,#4a3410,#150f05 65%)}   /* most starred */
  .s5{background:linear-gradient(135deg,#16412a,#09160f 65%)}   /* WASP for Android */
  .s6{background:linear-gradient(135deg,#44310d,#171107 65%)}   /* join the HIVE */
  .s7{background:linear-gradient(135deg,#2b1b4d,#0d0819 65%)}   /* random play */
  .s8{background:linear-gradient(135deg,#152b16,#09130a 65%)}   /* HIVE Telemetry */

  /* Registration-first slides: existing WASP palette, no external assets */
  .s9{background:radial-gradient(circle at 86% 42%,rgba(200,241,105,.21),transparent 30%),linear-gradient(120deg,#1c3523,#101d19 63%,#08110e)}
  .s10{background:radial-gradient(circle at 89% 38%,rgba(160,146,240,.23),transparent 32%),linear-gradient(120deg,#2b2046,#161526 65%,#0b0d14)}
  .slide .benefits{font-size:12px;letter-spacing:.02em;color:#e0f4c3;font-weight:650}
  .slide .join-note{font-size:11px;color:rgba(255,255,255,.66)}

  .slide .cta-row{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:4px}
  .slide .cta-row a{margin-top:0}
  .slide .cta-row .secondary{background:transparent;color:#C8F169;border:1px solid #C8F169}

  .dots{position:absolute;bottom:14px;left:0;right:0;display:flex;justify-content:center;gap:8px;z-index:2}
  .dots button{width:12px;height:12px;border-radius:50%;border:0;background:rgba(255,255,255,.35);cursor:pointer;padding:0}
  .dots button.on{background:#C8F169}
  .nav,.pause{position:absolute;border:0;background:rgba(0,0,0,.45);color:#fff;cursor:pointer;z-index:2;line-height:1}
  .nav{top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;font-size:22px}
  .prev{left:12px}.next{right:12px}
  .pause{top:12px;right:12px;width:30px;height:30px;border-radius:50%;font-size:11px}
  .pause[hidden]{display:none}

  /* ============================================================
     SLIDE ART — pure CSS/SVG, no images, GPU-friendly transforms
     ============================================================ */
  .slide .art{
    position:absolute; right:60px; top:50%;
    transform:translateY(-50%);
    width:min(30%, 280px);
    aspect-ratio:1;
    pointer-events:none;
    z-index:0;
    box-sizing:border-box;
  }
  .slide .art svg{width:100%;height:100%;display:block}
  .slide .art [aria-hidden]{display:block}

  /* ---- 1. Playlists: fanned cards + waveform ---- */
  .art-playlist .pl-card{
    position:absolute; left:50%; top:50%;
    width:56%; height:74%;
    border-radius:14px;
    transform-origin:50% 100%;
    box-shadow:0 12px 28px rgba(0,0,0,.45);
    border:1px solid rgba(255,255,255,.06);
    box-sizing:border-box;
  }
  .art-playlist .pl-1{transform:translate(-50%,-50%) rotate(-15deg) translateY(7%);background:linear-gradient(160deg,#2f5d3f,#0e1c14)}
  .art-playlist .pl-2{transform:translate(-50%,-50%) rotate(-8deg) translateY(3%);background:linear-gradient(160deg,#2a5a68,#0c1a20)}
  .art-playlist .pl-3{transform:translate(-50%,-50%) rotate(8deg) translateY(3%);background:linear-gradient(160deg,#4a3566,#160f22)}
  .art-playlist .pl-4{
    transform:translate(-50%,-50%) rotate(-2deg);
    background:linear-gradient(160deg,#1e3a28,#0a1710);
    border-color:rgba(200,241,105,.35);
  }
  .art-playlist .pl-play{
    position:absolute; left:12%; top:12%;
    width:24%; aspect-ratio:1; border-radius:50%;
    background:#C8F169; display:grid; place-items:center;
  }
  .art-playlist .pl-play::after{
    content:""; width:0; height:0;
    border-left:8px solid #131211;
    border-top:5.5px solid transparent;
    border-bottom:5.5px solid transparent;
    margin-left:3px;
  }
  .art-playlist .pl-wave{
    position:absolute; left:10%; right:10%; bottom:12%;
    height:30%; display:flex; align-items:flex-end; gap:4%;
  }
  .art-playlist .pl-wave i{
    flex:1; border-radius:3px;
    background:linear-gradient(180deg,rgba(200,241,105,.9),rgba(200,241,105,.3));
    transform-origin:50% 100%;
  }
  .art-playlist .pl-wave i:nth-child(1){height:44%}
  .art-playlist .pl-wave i:nth-child(2){height:74%}
  .art-playlist .pl-wave i:nth-child(3){height:56%}
  .art-playlist .pl-wave i:nth-child(4){height:94%}
  .art-playlist .pl-wave i:nth-child(5){height:66%}
  .art-playlist .pl-wave i:nth-child(6){height:100%}
  .art-playlist .pl-wave i:nth-child(7){height:52%}
  .slide.on .art-playlist .pl-wave i{animation:plWave 1.4s ease-in-out infinite alternate}
  .slide.on .art-playlist .pl-wave i:nth-child(2){animation-delay:-.12s}
  .slide.on .art-playlist .pl-wave i:nth-child(3){animation-delay:-.24s}
  .slide.on .art-playlist .pl-wave i:nth-child(4){animation-delay:-.36s}
  .slide.on .art-playlist .pl-wave i:nth-child(5){animation-delay:-.48s}
  .slide.on .art-playlist .pl-wave i:nth-child(6){animation-delay:-.60s}
  .slide.on .art-playlist .pl-wave i:nth-child(7){animation-delay:-.72s}
  @keyframes plWave{from{transform:scaleY(.5)}to{transform:scaleY(1)}}

  /* ---- 2. Social: avatar network ---- */
  .art-social .soc-center{transform-box:fill-box;transform-origin:50% 50%}
  .art-social .soc-ring{transform-box:fill-box;transform-origin:50% 50%;opacity:0}
  .slide.on .art-social .soc-center{animation:avPulse 2.6s ease-in-out infinite}
  .slide.on .art-social .soc-ring{animation:ringPulse 2.6s ease-out infinite}
  @keyframes avPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
  @keyframes ringPulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(2.3);opacity:0}}

  /* ---- 3. Request line: spinning vinyl ---- */
  .art-vinyl .disc{
    position:absolute; inset:4%; border-radius:50%;
    background:
      radial-gradient(circle at 50% 50%, #050505 0 2%, #C8F169 2% 9%, #1a1a1a 9% 10%, transparent 10%),
      repeating-radial-gradient(circle at 50% 50%, #181818 0 2.5px, #0c0c0c 2.5px 5px);
    box-shadow:0 14px 34px rgba(0,0,0,.55), inset 0 0 50px rgba(0,0,0,.7);
  }
  .art-vinyl .sheen{
    position:absolute; inset:4%; border-radius:50%;
    background:conic-gradient(from 200deg,
      transparent 0 14%, rgba(255,255,255,.16) 14% 20%, transparent 20% 60%,
      rgba(255,255,255,.10) 60% 66%, transparent 66%);
    mix-blend-mode:screen;
  }
  .slide.on .art-vinyl .sheen{animation:spin 10s linear infinite}
  .art-vinyl .arm{
    position:absolute; right:14%; top:2%;
    width:4%; height:56%;
    background:linear-gradient(180deg,#e8e8e8,#7a7a7a);
    border-radius:3px;
    transform-origin:50% 6%; transform:rotate(28deg);
    box-shadow:0 4px 10px rgba(0,0,0,.45);
  }
  .art-vinyl .arm::before{
    content:""; position:absolute; left:50%; top:-2%;
    width:120%; aspect-ratio:1; border-radius:50%;
    background:#8a8a8a; transform:translateX(-50%);
  }
  .art-vinyl .arm::after{
    content:""; position:absolute; left:50%; bottom:-4%;
    width:220%; height:7%; background:#c8c8c8;
    border-radius:2px; transform:translateX(-50%);
  }

  /* ---- 4. Queue: stacked tracks + equalizer ---- */
  .art-queue{
    display:flex; flex-direction:column; justify-content:center; gap:7px;
  }
  .art-queue .q-row{
    display:flex; align-items:center; gap:9px;
    padding:9px 11px; border-radius:10px;
    background:rgba(255,255,255,.045);
    border:1px solid rgba(255,255,255,.07);
    box-sizing:border-box;
  }
  .art-queue .q-now{background:rgba(200,241,105,.1);border-color:rgba(200,241,105,.35)}
  .art-queue .q-bar{flex:1 1 auto;height:6px;border-radius:3px;background:rgba(255,255,255,.14)}
  .art-queue .q-now .q-bar{background:rgba(200,241,105,.55)}
  .art-queue .q-row:nth-child(2) .q-bar{max-width:86%}
  .art-queue .q-row:nth-child(3) .q-bar{max-width:68%}
  .art-queue .q-row:nth-child(4) .q-bar{max-width:78%}
  .art-queue .q-row:nth-child(5) .q-bar{max-width:58%}
  .art-queue .q-num{width:16px;text-align:center;font-size:11px;font-weight:800;color:rgba(255,255,255,.35);flex:0 0 auto}
  .art-queue .q-play{width:16px;height:16px;border-radius:50%;background:#C8F169;position:relative;flex:0 0 auto}
  .art-queue .q-play::after{
    content:""; position:absolute; left:50%; top:50%;
    width:0; height:0;
    border-left:5px solid #131211;
    border-top:3.5px solid transparent;
    border-bottom:3.5px solid transparent;
    transform:translate(-40%,-50%);
  }
  .art-queue .q-eq{display:flex;align-items:flex-end;gap:3px;height:14px;flex:0 0 auto}
  .art-queue .q-eq i{width:3px;height:100%;background:#C8F169;border-radius:2px;transform-origin:50% 100%}
  .slide.on .art-queue .q-eq i{animation:eq .9s ease-in-out infinite alternate}
  .slide.on .art-queue .q-eq i:nth-child(2){animation-delay:-.3s}
  .slide.on .art-queue .q-eq i:nth-child(3){animation-delay:-.6s}
  @keyframes eq{from{transform:scaleY(.35)}to{transform:scaleY(1)}}

  /* ---- 5. Most hearted: pulsing heart + floaters ---- */
  .art-heart .hglow{
    position:absolute; inset:0; border-radius:50%;
    background:radial-gradient(circle,rgba(255,79,154,.35),transparent 65%);
  }
  .slide.on .art-heart svg{animation:heartPulse 1.6s ease-in-out infinite}
  @keyframes heartPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
  .art-heart .hmini{position:absolute;color:#ff7ab8;opacity:.7;line-height:1}
  .art-heart .m1{left:6%;top:22%;font-size:12px}
  .art-heart .m2{right:4%;top:12%;font-size:16px}
  .art-heart .m3{right:14%;bottom:14%;font-size:11px}
  .slide.on .art-heart .hmini{animation:float 3s ease-in-out infinite}
  .slide.on .art-heart .m2{animation-delay:-1s}
  .slide.on .art-heart .m3{animation-delay:-2s}
  @keyframes float{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-8px);opacity:.9}}

  /* ---- 6. Most starred: twinkling stars ---- */
  .art-stars .sglow{
    position:absolute; inset:8%; border-radius:50%;
    background:radial-gradient(circle,rgba(245,166,35,.28),transparent 65%);
  }
  .art-stars .star{
    position:absolute;
    background:linear-gradient(150deg,#fff0a8,#f5a623);
    clip-path:polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);
    transform-origin:50% 50%;
    transform:rotate(var(--r,0deg));
  }
  .art-stars .st1{--r:-10deg;left:26%;top:24%;width:46%;aspect-ratio:1}
  .art-stars .st2{--r:14deg;left:66%;top:10%;width:22%;aspect-ratio:1}
  .art-stars .st3{--r:-22deg;left:6%;top:56%;width:18%;aspect-ratio:1}
  .art-stars .st4{--r:8deg;left:72%;top:64%;width:16%;aspect-ratio:1}
  .art-stars .st5{--r:-6deg;left:44%;top:2%;width:12%;aspect-ratio:1}
  .art-stars .st6{--r:18deg;left:40%;top:76%;width:14%;aspect-ratio:1}
  .slide.on .art-stars .star{animation:twinkle 2.4s ease-in-out infinite}
  .slide.on .art-stars .st2{animation-delay:-.4s}
  .slide.on .art-stars .st3{animation-delay:-.9s}
  .slide.on .art-stars .st4{animation-delay:-1.4s}
  .slide.on .art-stars .st5{animation-delay:-.6s}
  .slide.on .art-stars .st6{animation-delay:-1.8s}
  @keyframes twinkle{
    0%,100%{opacity:.55;transform:scale(.88) rotate(var(--r,0deg))}
    50%{opacity:1;transform:scale(1.05) rotate(var(--r,0deg))}
  }

  /* ---- 7. Android app: phone (absolute-centered, border-box) ---- */
  .art-phone{display:block}
  .art-phone .phone{
    position:absolute;
    left:50%;
    top:50%;
    transform:translate(-50%,-50%);
    height:88%;
    aspect-ratio:9/19;
    box-sizing:border-box;
    border-radius:18px;
    background:linear-gradient(180deg,#1c1c1c,#0a0a0a);
    padding:5px;
    box-shadow:0 16px 36px rgba(0,0,0,.6), inset 0 0 0 1px rgba(255,255,255,.07);
  }
  .art-phone .p-notch{
    position:absolute; left:50%; top:7px; transform:translateX(-50%);
    width:32%; height:5px; border-radius:3px; background:#000; z-index:2;
  }
  .art-phone .screen{
    position:relative; width:100%; height:100%;
    box-sizing:border-box;
    border-radius:14px; overflow:hidden;
    background:radial-gradient(circle at 50% 18%, #1f3a2a, #08120c 72%);
    display:flex; flex-direction:column; align-items:center; justify-content:center;
    gap:8px; padding:14px 8px 10px;
  }
  .art-phone .p-hex{
    width:26%; aspect-ratio:1;
    background:linear-gradient(160deg,#C8F169,#6ea83c);
    clip-path:polygon(50% 0%,93% 25%,93% 75%,50% 100%,7% 75%,7% 25%);
  }
  .art-phone .p-pp{
    width:34%; aspect-ratio:1; border-radius:50%;
    background:#C8F169; position:relative;
    display:grid; place-items:center;
  }
  .art-phone .p-pp::after{
    content:""; width:0; height:0;
    border-left:8px solid #131211;
    border-top:5px solid transparent;
    border-bottom:5px solid transparent;
    margin-left:2px;
  }
  .art-phone .p-wave{display:flex;align-items:flex-end;gap:3px;height:18px;width:70%}
  .art-phone .p-wave i{flex:1;background:rgba(200,241,105,.5);border-radius:2px;transform-origin:50% 100%}
  .art-phone .p-wave i:nth-child(1){height:45%}
  .art-phone .p-wave i:nth-child(2){height:80%}
  .art-phone .p-wave i:nth-child(3){height:60%}
  .art-phone .p-wave i:nth-child(4){height:100%}
  .art-phone .p-wave i:nth-child(5){height:50%}
  .slide.on .art-phone .p-wave i{animation:eq .9s ease-in-out infinite alternate}
  .slide.on .art-phone .p-wave i:nth-child(2){animation-delay:-.2s}
  .slide.on .art-phone .p-wave i:nth-child(3){animation-delay:-.4s}
  .slide.on .art-phone .p-wave i:nth-child(4){animation-delay:-.6s}
  .slide.on .art-phone .p-wave i:nth-child(5){animation-delay:-.8s}

  /* ---- 8. Join HIVE: honeycomb ---- */
  .art-hive .hive-center{transform-box:fill-box;transform-origin:50% 50%}
  .slide.on .art-hive .hive-center{animation:hivePulse 3s ease-in-out infinite}
  @keyframes hivePulse{0%,100%{transform:scale(.97)}50%{transform:scale(1.04)}}

  /* ---- 9. Shuffle: scattered cards + arrows ---- */
  .art-shuffle .sc{
    position:absolute; width:22%; aspect-ratio:1;
    border-radius:6px;
    background:linear-gradient(160deg,#4a3a80,#1a1430);
    border:1px solid rgba(200,241,105,.2);
    box-shadow:0 6px 16px rgba(0,0,0,.4);
    transform:rotate(var(--r,0deg));
    box-sizing:border-box;
  }
  .art-shuffle .sc1{--r:-16deg;left:6%;top:14%}
  .art-shuffle .sc2{--r:12deg;right:6%;top:10%;background:linear-gradient(160deg,#3a5a80,#141f30)}
  .art-shuffle .sc3{--r:18deg;left:10%;bottom:12%;background:linear-gradient(160deg,#5a3a80,#22143a)}
  .art-shuffle .sc4{--r:-12deg;right:8%;bottom:10%}
  .art-shuffle .sh-ring{
    position:absolute; inset:6%; border-radius:50%;
    border:1px dashed rgba(139,111,224,.35);
  }
  .slide.on .art-shuffle .sh-ring{animation:spin 24s linear infinite}
  .art-shuffle svg{
    position:absolute; left:50%; top:50%;
    width:66%; height:66%;
    transform:translate(-50%,-50%);
  }
  .slide.on .art-shuffle svg{animation:shPulse 2.4s ease-in-out infinite}
  @keyframes shPulse{
    0%,100%{transform:translate(-50%,-50%) scale(1)}
    50%{transform:translate(-50%,-50%) scale(1.06)}
  }

  /* ---- 10. Telemetry: chart ---- */
  .art-tel .tel-ripple{transform-box:fill-box;transform-origin:50% 50%;opacity:0}
  .slide.on .art-tel .tel-ripple{animation:telPulse 1.8s ease-out infinite}
  @keyframes telPulse{0%{transform:scale(1);opacity:.9}100%{transform:scale(3);opacity:0}}

  /* ---- shared rotation keyframe ---- */
  @keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}

  /* ---- Responsive: reserve text space, then shrink, then hide ---- */
  @media (min-width:761px){
    .slide{padding-right:calc(min(30%, 280px) + 80px)}
  }
  @media (max-width:1100px){
    .slide .art{width:min(30%, 240px); right:44px}
  }
  @media (max-width:760px){
    .slide .art{display:none}
  }

  @media (max-width:560px){
    .slide{padding:20px 50px 32px;gap:8px}
    .slide h2{font-size:22px}
    .slide p{font-size:14px}
    .slide .cta-row{gap:7px}
    .slide .cta-row a{padding:9px 12px;font-size:12px}
    .slide .benefits{font-size:11px}
    .slide .join-note{font-size:10px}
    /* Keep arrows away from text and CTA buttons on phones. */
    .nav{top:auto;bottom:10px;transform:none;width:32px;height:32px;font-size:19px}
    .prev{left:9px}.next{right:9px}
    .dots{bottom:20px;gap:6px}
    .dots button{width:9px;height:9px}
  }
  @media (prefers-reduced-motion:reduce){
    .slide,.slide a{transition:none}
    .slide .art *{animation:none !important}
  }
</style>

<div class="deck" id="deck" aria-roledescription="carousel" aria-label="Featured WASP features, playlists, members and updates">
  <!-- NEW 1: Personal playlists + registration -->
  <div class="slide s9 on" data-feature="playlists">
    <p class="kicker">Create your own collection</p>
    <h2>YOUR MUSIC. YOUR PLAYLISTS.</h2>
    <p>Build playlists song by song, drag albums into your collection, or recreate a Spotify or Deezer playlist. Keep it private or share it with the HIVE.</p>
    <p class="benefits">Create &bull; Arrange &bull; Share</p>
    <div class="cta-row">
      <a href="#settings/bio" target="_top" data-cta="playlist-register" title="Open account settings to sign in or register">Register &amp; create playlists</a>
      <a class="secondary" href="#playlists" target="_top" data-cta="playlist-explore">Explore playlists</a>
    </div>
    <div class="art art-playlist" aria-hidden="true">
      <div class="pl-card pl-1"></div>
      <div class="pl-card pl-2"></div>
      <div class="pl-card pl-3"></div>
      <div class="pl-card pl-4">
        <span class="pl-play"></span>
        <span class="pl-wave">
          <i></i><i></i><i></i><i></i><i></i><i></i><i></i>
        </span>
      </div>
    </div>
  </div>

  <!-- NEW 2: WASP member discovery + social Bio -->
  <div class="slide s10" data-feature="social">
    <p class="kicker">Your music has a community</p>
    <h2>FIND YOUR PEOPLE IN THE HIVE.</h2>
    <p>Search for WASP members, discover their Bio and public playlists, and make your own profile. Share your music taste and choose what listening stats others can see.</p>
    <p class="benefits">Discover &bull; Connect &bull; Express yourself</p>
    <div class="cta-row">
      <a href="#settings/bio" target="_top" data-cta="social-register" title="Open account settings to sign in or register">Join WASP &amp; make your Bio</a>
      <a class="secondary" href="#settings/discover" target="_top" data-cta="social-discover">Find WASP users</a>
    </div>
    <div class="art art-social" aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <defs>
          <radialGradient id="av1" cx="35%" cy="30%" r="75%">
            <stop offset="0" stop-color="#e2d6ff"/>
            <stop offset="1" stop-color="#6a54b8"/>
          </radialGradient>
          <radialGradient id="av2" cx="35%" cy="30%" r="75%">
            <stop offset="0" stop-color="#d6ffe6"/>
            <stop offset="1" stop-color="#3f8a68"/>
          </radialGradient>
          <radialGradient id="av3" cx="35%" cy="30%" r="75%">
            <stop offset="0" stop-color="#ffe0d0"/>
            <stop offset="1" stop-color="#a85a4a"/>
          </radialGradient>
        </defs>
        <g stroke="#a092f0" stroke-opacity=".45" stroke-width="1.5" fill="none">
          <line x1="100" y1="100" x2="44" y2="52"/>
          <line x1="100" y1="100" x2="156" y2="56"/>
          <line x1="100" y1="100" x2="52" y2="152"/>
          <line x1="100" y1="100" x2="150" y2="148"/>
          <line x1="100" y1="100" x2="100" y2="38"/>
          <line x1="100" y1="100" x2="100" y2="162"/>
        </g>
        <g class="soc-center">
          <circle cx="100" cy="100" r="27" fill="url(#av1)"/>
          <circle cx="100" cy="100" r="27" fill="none" stroke="#c8b8ff" stroke-width="2" stroke-opacity=".7"/>
        </g>
        <circle cx="44" cy="52" r="13" fill="url(#av2)"/>
        <circle cx="156" cy="56" r="13" fill="url(#av3)"/>
        <circle cx="52" cy="152" r="13" fill="url(#av2)"/>
        <circle cx="150" cy="148" r="13" fill="url(#av3)"/>
        <circle cx="100" cy="38" r="13" fill="url(#av1)"/>
        <circle cx="100" cy="162" r="13" fill="url(#av1)"/>
        <circle class="soc-ring" cx="100" cy="100" r="27" fill="none" stroke="#c8b8ff" stroke-width="1.5"/>
      </svg>
    </div>
  </div>

  <!-- 3 (original slide 1) -->
  <div class="slide s1">
    <p class="kicker">Request line open</p>
    <h2>You pick what plays next</h2>
    <p>Drop a track and it goes straight into the live queue — no algorithm, no gatekeepers.</p>
    <a href="#request/new" target="_top" data-cta="request">Request a track</a>
    <div class="art art-vinyl" aria-hidden="true">
      <div class="disc"></div>
      <div class="sheen"></div>
      <div class="arm"></div>
    </div>
  </div>

  <!-- 2 -->
  <div class="slide s2">
    <p class="kicker">Live right now</p>
    <h2>See what's up next</h2>
    <p>Every track in the queue, who asked for it, and how long until it hits the speakers.</p>
    <a href="#request" target="_top" data-cta="queue">See the queue</a>
    <div class="art art-queue" aria-hidden="true">
      <div class="q-row q-now">
        <span class="q-play"></span>
        <span class="q-bar"></span>
        <span class="q-eq"><i></i><i></i><i></i></span>
      </div>
      <div class="q-row"><span class="q-num">2</span><span class="q-bar"></span></div>
      <div class="q-row"><span class="q-num">3</span><span class="q-bar"></span></div>
      <div class="q-row"><span class="q-num">4</span><span class="q-bar"></span></div>
      <div class="q-row"><span class="q-num">5</span><span class="q-bar"></span></div>
    </div>
  </div>

  <!-- 3 — most hearted -->
  <div class="slide s3" data-live="hearts">
    <p class="kicker">Most hearted this week</p>
    <h2>What the pit is loving</h2>
    <p><span class="count" data-fill="heart-count">The community</span> hearts and counting. See the tracks your fellow listeners can't stop hitting.</p>
    <a href="#hearts" target="_top" data-cta="hearts">See most hearted</a>
    <div class="art art-heart" aria-hidden="true">
      <div class="hglow"></div>
      <svg viewBox="0 0 100 100">
        <defs>
          <radialGradient id="hg" cx="35%" cy="28%" r="80%">
            <stop offset="0" stop-color="#ffc0dd"/>
            <stop offset=".45" stop-color="#ff4f9a"/>
            <stop offset="1" stop-color="#a81b4c"/>
          </radialGradient>
        </defs>
        <path d="M50 86 C50 86 10 62 10 36 C10 22 21 12 34 12 C43 12 50 19 50 27 C50 19 57 12 66 12 C79 12 90 22 90 36 C90 62 50 86 50 86 Z" fill="url(#hg)"/>
      </svg>
      <span class="hmini m1">♥</span>
      <span class="hmini m2">♥</span>
      <span class="hmini m3">♥</span>
    </div>
  </div>

  <!-- 4 — most starred -->
  <div class="slide s4" data-live="stars">
    <p class="kicker">Most starred on WASP</p>
    <h2>The crowd favourites</h2>
    <p>Ranked by real five-star votes from listeners, with no editorial picks or paid placement.</p>
    <a href="#stars" target="_top" data-cta="stars">See most starred</a>
    <div class="art art-stars" aria-hidden="true">
      <div class="sglow"></div>
      <span class="star st1"></span>
      <span class="star st2"></span>
      <span class="star st3"></span>
      <span class="star st4"></span>
      <span class="star st5"></span>
      <span class="star st6"></span>
    </div>
  </div>

  <!-- 5 — NEW: official WASP Android app -->
  <div class="slide s5">
    <p class="kicker">WASP for Android is here</p>
    <h2>YOUR MUSIC. YOUR SERVER. YOUR PHONE.</h2>
    <p>Take WASP wherever you go. Stream from your own server, manage playlists, and download supported songs for offline listening — all in the official Android app.</p>
    <div class="cta-row">
      <a href="https://github.com/KNDPZ/WASP-mobile/releases/latest/download/WASP-Mobile-Slate.apk" target="_blank" rel="noopener noreferrer" data-cta="android-apk">Download Android APK</a>
      <a class="secondary" href="https://playy.online/wasp.html#wasp-android" target="_blank" rel="noopener noreferrer" data-cta="android-preview">Preview the app</a>
    </div>
    <div class="art art-phone" aria-hidden="true">
      <div class="phone">
        <span class="p-notch"></span>
        <div class="screen">
          <span class="p-hex"></span>
          <span class="p-pp"></span>
          <span class="p-wave"><i></i><i></i><i></i><i></i><i></i></span>
        </div>
      </div>
    </div>
  </div>

  <!-- 6 — become part of the WASP HIVE (previously slide 5) -->
  <div class="slide s6">
    <p class="kicker">Join the WASP network</p>
    <h2>BE PART OF THE SWARM. EXPAND THE HIVE.</h2>
    <p>Host your own WASP server with Docker or Cloudflare. Already have a public WASP link? Register, request publishing permission, and share your server to grow the HIVE.</p>
    <div class="cta-row">
      <a href="https://github.com/KNDPZ/WASP" target="_blank" rel="noopener noreferrer" data-cta="host">Host a WASP server</a>
      <a class="secondary" href="#settings" target="_top" data-cta="publish">Register &amp; publish</a>
    </div>
    <div class="art art-hive" aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <defs>
          <linearGradient id="hiveg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#C8F169"/>
            <stop offset="1" stop-color="#5a9a3a"/>
          </linearGradient>
          <radialGradient id="hiveglow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#C8F169" stop-opacity=".35"/>
            <stop offset="1" stop-color="#C8F169" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="86" fill="url(#hiveglow)"/>
        <g fill="none" stroke="#C8F169" stroke-opacity=".4" stroke-width="1.8" stroke-linejoin="round">
          <polygon points="145,74 167.5,87 167.5,113 145,126 122.5,113 122.5,87"/>
          <polygon points="55,74 77.5,87 77.5,113 55,126 32.5,113 32.5,87"/>
          <polygon points="122.5,35 145,48 145,74 122.5,87 100,74 100,48"/>
          <polygon points="77.5,35 100,48 100,74 77.5,87 55,74 55,48"/>
          <polygon points="122.5,113 145,126 145,152 122.5,165 100,152 100,126"/>
          <polygon points="77.5,113 100,126 100,152 77.5,165 55,152 55,126"/>
        </g>
        <g class="hive-center">
          <polygon points="100,74 122.5,87 122.5,113 100,126 77.5,113 77.5,87" fill="url(#hiveg)"/>
        </g>
        <g fill="#C8F169">
          <circle cx="100" cy="74" r="2.5" fill-opacity=".9"/>
          <circle cx="122.5" cy="87" r="2.5" fill-opacity=".9"/>
          <circle cx="122.5" cy="113" r="2.5" fill-opacity=".9"/>
          <circle cx="100" cy="126" r="2.5" fill-opacity=".9"/>
          <circle cx="77.5" cy="113" r="2.5" fill-opacity=".9"/>
          <circle cx="77.5" cy="87" r="2.5" fill-opacity=".9"/>
        </g>
      </svg>
    </div>
  </div>

  <!-- 7 — random play (previously slide 6) -->
  <div class="slide s7">
    <p class="kicker">Can't decide?</p>
    <h2>Shuffle the pit</h2>
    <p>One tap drops a random track from the whole library into your player. No browsing, no picking.</p>
    <a href="#recent/songs" target="_top" data-random data-cta="random">Surprise me</a>
    <div class="art art-shuffle" aria-hidden="true">
      <span class="sc sc1"></span>
      <span class="sc sc2"></span>
      <span class="sc sc3"></span>
      <span class="sc sc4"></span>
      <span class="sh-ring"></span>
      <svg viewBox="0 0 100 100">
        <path d="M14 30 H30 L66 70 H86" fill="none" stroke="#C8F169" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M14 70 H30 L66 30 H86" fill="none" stroke="#C8F169" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M76 21 L89 30 L76 39" fill="none" stroke="#C8F169" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M76 61 L89 70 L76 79" fill="none" stroke="#C8F169" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
  </div>

  <!-- 8 — HIVE Telemetry (previously slide 7) -->
  <div class="slide s8">
    <p class="kicker">Discover HIVE Telemetry</p>
    <h2>ONE HIVE. EVERY BEAT.</h2>
    <p>Explore the listening trends connecting WASP servers. Discover top music, listening hours, favorite periods and the history of the HIVE — by week, month or year.</p>
    <a href="#top/telemetry" target="_top" data-cta="telemetry">Explore HIVE Telemetry</a>
    <div class="art art-tel" aria-hidden="true">
      <svg viewBox="0 0 200 160">
        <defs>
          <linearGradient id="tbar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#C8F169"/>
            <stop offset="1" stop-color="#4a7a2a"/>
          </linearGradient>
        </defs>
        <g stroke="rgba(200,241,105,.1)" stroke-width="1">
          <line x1="6" y1="40" x2="194" y2="40"/>
          <line x1="6" y1="80" x2="194" y2="80"/>
          <line x1="6" y1="120" x2="194" y2="120"/>
        </g>
        <g fill="url(#tbar)">
          <rect x="9" y="110" width="14" height="40" rx="3"/>
          <rect x="33" y="85" width="14" height="65" rx="3"/>
          <rect x="57" y="100" width="14" height="50" rx="3"/>
          <rect x="81" y="70" width="14" height="80" rx="3"/>
          <rect x="105" y="55" width="14" height="95" rx="3"/>
          <rect x="129" y="80" width="14" height="70" rx="3"/>
          <rect x="153" y="40" width="14" height="110" rx="3" fill="#C8F169"/>
          <rect x="177" y="90" width="14" height="60" rx="3"/>
        </g>
        <polyline points="16,110 40,85 64,100 88,70 112,55 136,80 160,40 184,90"
          fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2"
          stroke-linejoin="round" stroke-linecap="round"/>
        <g fill="#C8F169">
          <circle cx="16" cy="110" r="3"/>
          <circle cx="40" cy="85" r="3"/>
          <circle cx="64" cy="100" r="3"/>
          <circle cx="88" cy="70" r="3"/>
          <circle cx="112" cy="55" r="3"/>
          <circle cx="136" cy="80" r="3"/>
          <circle cx="184" cy="90" r="3"/>
        </g>
        <circle cx="160" cy="40" r="4" fill="#fff"/>
        <circle class="tel-ripple" cx="160" cy="40" r="4" fill="none" stroke="#C8F169" stroke-width="2"/>
      </svg>
    </div>
  </div>

  <button class="nav prev" type="button" aria-label="Previous slide">‹</button>
  <button class="nav next" type="button" aria-label="Next slide">›</button>
  <button class="pause" type="button" aria-label="Pause slideshow">❚❚</button>
  <div class="dots"></div>
</div>

<script>
(function () {
  var deck = document.getElementById('deck');
  var slides = [].slice.call(deck.querySelectorAll('.slide'));
  var dots = deck.querySelector('.dots');
  var pauseBtn = deck.querySelector('.pause');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DURATION = 6500;
  var i = 0, timer = null, paused = false;

  slides.forEach(function (_, k) {
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'Slide ' + (k + 1) + ' of ' + slides.length);
    b.onclick = function () { go(k); restart(); };
    dots.appendChild(b);
  });

  function go(n) {
    i = (n + slides.length) % slides.length;
    slides.forEach(function (el, k) {
      var on = k === i;
      el.classList.toggle('on', on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    [].forEach.call(dots.children, function (b, k) {
      b.classList.toggle('on', k === i);
      b.setAttribute('aria-current', k === i ? 'true' : 'false');
    });
  }

  function start() { if (paused || reduce) return; stop(); timer = setInterval(function () { go(i + 1); }, DURATION); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function restart() { stop(); start(); }

  deck.querySelector('.prev').onclick = function () { go(i - 1); restart(); };
  deck.querySelector('.next').onclick = function () { go(i + 1); restart(); };

  function setPaused(p) {
    paused = p;
    pauseBtn.textContent = p ? '▶' : '❚❚';
    pauseBtn.setAttribute('aria-label', p ? 'Play slideshow' : 'Pause slideshow');
    p ? stop() : start();
  }
  pauseBtn.onclick = function () { setPaused(!paused); };
  if (reduce) pauseBtn.hidden = true;

  deck.addEventListener('mouseenter', stop);
  deck.addEventListener('mouseleave', function () { if (!paused) start(); });
  deck.addEventListener('focusin', stop);
  deck.addEventListener('focusout', function () { if (!paused) start(); });

  var x0 = null;
  deck.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  deck.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); restart(); }
    x0 = null;
  });

  deck.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { go(i - 1); restart(); }
    if (e.key === 'ArrowRight') { go(i + 1); restart(); }
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries[0].isIntersecting ? (paused || start()) : stop();
    }, { threshold: 0.3 }).observe(deck);
  }

  document.addEventListener('visibilitychange', function () {
    document.hidden ? stop() : (paused || start());
  });

  /* Live data injection — see hook below */
  if (typeof window.adStats === 'object' && window.adStats) {
    [].forEach.call(deck.querySelectorAll('[data-fill]'), function (el) {
      var v = window.adStats[el.getAttribute('data-fill')];
      if (v != null) el.textContent = v;
    });
  }

  deck.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    /* Random play: ask the app to shuffle via postMessage from this sandboxed frame. */
    var r = t.closest('[data-random]');
    if (r) {
      e.preventDefault();
      try { window.parent.postMessage({ type: 'wasp:featured-shuffle' }, '*'); } catch (_) {}
      return;
    }

    /* Normal links */
    var a = t.closest('a[data-cta]');
    if (!a) return;
  });

  go(0);
  start();
})();
</script>`;
$("#spSample").addEventListener("click", () => { if (!$("#spCode").value.trim() || confirm("Replace the code in the box with the sample slider?")) $("#spCode").value = SAMPLE_FEATURED; });
$("#spPreviewBtn").addEventListener("click", () => {
  const f = document.createElement("iframe");
  f.title = "Featured slides preview"; f.setAttribute("sandbox", AD_SANDBOX); f.className = "spframe";
  f.style.height = (Math.min(1000, Math.max(60, +$("#spH").value || 340))) + "px";
  const sum = (k) => (window.__tracks || []).reduce((n, t) => n + (t[k] || 0), 0), stats = { "song-count": (window.__tracks || []).length.toLocaleString() };
  if (sum("hearts")) stats["heart-count"] = sum("hearts").toLocaleString();
  if (sum("likes")) stats["like-count"] = sum("likes").toLocaleString();
  f.srcdoc = adDoc($("#spCode").value, stats);
  $("#spPrev").replaceChildren(f);
});
$("#spSave").addEventListener("click", () => saveSettings({ ad_enabled: $("#spOn").checked, ad_html: $("#spCode").value, ad_height: $("#spH").value }, "#spMsg"));

// Administrator role remains bound to the server-side session, never to a username.
$("#adminNameForm").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget;
  const r=await post("/api/admin/username",{username:$("#adminNewName").value,password:$("#adminNamePassword").value},"PUT");
  const j=await r.json().catch(()=>({}));
  $("#adminNamePassword").value="";
  if(r.ok){$("#adminAccountName").textContent=j.username;flashMsg("#acctMsg","Administrator username updated.");}
  else flashMsg("#acctMsg",j.error||"Could not change username.",true);
});
// ---------- account settings: the password window only opens on click ----------
const pwDlg = $("#pwDlg");
$("#pwOpen").addEventListener("click", () => { $("#pwForm").reset(); $("#pwMsg").textContent = ""; pwDlg.showModal(); $("#cur").focus(); });
$("#pwCancel").addEventListener("click", () => pwDlg.close());
$("#pwForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if ($("#nw").value !== $("#nw2").value) { $("#pwMsg").textContent = "The new passwords don't match."; $("#nw2").focus(); return; }
  const r = await post("/api/admin/password", { current: $("#cur").value, next: $("#nw").value, confirm: $("#nw2").value });
  if (r.ok) { pwDlg.close(); flashMsg("#acctMsg", "Password changed. Other devices were logged out."); }
  else $("#pwMsg").textContent = (await r.json()).error;
});

// ---------- danger: local artist and song delists ----------
let delistsBusy=false;
function showDangerTab(name='delists'){
  const delists=name!=='clean';
  $('#dangerDelistsPanel').classList.toggle('hidden',!delists);
  $('#dangerCleanPanel').classList.toggle('hidden',delists);
  $('#dangerTabDelists').setAttribute('aria-selected',String(delists));
  $('#dangerTabClean').setAttribute('aria-selected',String(!delists));
  if(delists)void loadDelists();
}
$('#dangerTabDelists').onclick=()=>{location.hash='danger/delists';showDangerTab('delists');};
$('#dangerTabClean').onclick=()=>{location.hash='danger/clean';showDangerTab('clean');};
const delistsType=$('#delistsType');
function paintDelistsType(){
 const song=delistsType.value==='song';$('#delistsTitleWrap').classList.toggle('hidden',!song);
 $('#delistsTitle').required=song;closeDelistSuggest('artist');closeDelistSuggest('song');
}
delistsType.addEventListener('change',paintDelistsType);
const delistSuggestConfig={artist:{input:$('#delistsArtist'),menu:$('#delistsArtistSuggestions')},song:{input:$('#delistsTitle'),menu:$('#delistsTitleSuggestions')}};
let delistSuggestTicket={artist:0,song:0};
let delistSuggestTimer={artist:0,song:0};
const suppressDelistFocus={artist:false,song:false};
function closeDelistSuggest(which){const c=delistSuggestConfig[which];c.menu.classList.add('hidden');c.menu.replaceChildren();c.input.setAttribute('aria-expanded','false');}
function showDelistSuggestions(which,items){
 const c=delistSuggestConfig[which];c.menu.replaceChildren();
 for(const item of items){
  const b=document.createElement('button');b.type='button';b.className='delist-suggestion';b.setAttribute('role','option');
  b.dataset.artist=item.artist||'';b.dataset.title=item.title||'';
  const main=document.createElement('strong');main.textContent=which==='artist'?item.artist:item.title;
  const meta=document.createElement('small');meta.textContent=which==='artist'?item.source||'Local / HIVE':`${item.artist||''}${item.album?' · '+item.album:''} · ${item.source||'HIVE'}`;
  b.append(main,meta);c.menu.appendChild(b);
 }
 c.menu.classList.toggle('hidden',items.length===0);c.input.setAttribute('aria-expanded',String(items.length>0));
}
async function updateDelistSuggestions(which){
 const ticket=++delistSuggestTicket[which],c=delistSuggestConfig[which],q=c.input.value.trim();
 if(q.length<2){closeDelistSuggest(which);return;}
 try{
  const u=new URL('/api/admin/delists/suggest',document.baseURI);u.searchParams.set('kind',which);u.searchParams.set('q',q);
  if(which==='song')u.searchParams.set('artist',$('#delistsArtist').value.trim());
  const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error('Search unavailable');const d=await r.json();
  if(ticket!==delistSuggestTicket[which]||c.input.value.trim()!==q)return;
  showDelistSuggestions(which,Array.isArray(d.candidates)?d.candidates:[]);
 }catch{if(ticket===delistSuggestTicket[which])closeDelistSuggest(which);}
}
for(const which of ['artist','song']){
 const c=delistSuggestConfig[which];
 c.input.addEventListener('input',()=>{clearTimeout(delistSuggestTimer[which]);delistSuggestTimer[which]=setTimeout(()=>void updateDelistSuggestions(which),320);});
 c.input.addEventListener('focus',()=>{if(!suppressDelistFocus[which]&&c.input.value.trim().length>=2)void updateDelistSuggestions(which);});
 c.input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeDelistSuggest(which);return;}
  if(e.key==='ArrowDown'&&!c.menu.classList.contains('hidden')){e.preventDefault();c.menu.querySelector('button')?.focus();}
 });
 c.menu.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeDelistSuggest(which);c.input.focus();}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();const buttons=[...c.menu.querySelectorAll('button')];const i=buttons.indexOf(document.activeElement);
   buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();
  }
 });
 c.menu.addEventListener('click',e=>{
  const b=e.target.closest('.delist-suggestion');if(!b)return;
  $('#delistsArtist').value=b.dataset.artist||'';
  if(which==='song')$('#delistsTitle').value=b.dataset.title||'';
  delistSuggestTicket[which]++;suppressDelistFocus[which]=true;closeDelistSuggest(which);c.input.focus();suppressDelistFocus[which]=false;
 });
}
document.addEventListener('pointerdown',e=>{for(const which of ['artist','song'])if(!e.target.closest('.delist-combobox')||!delistSuggestConfig[which].menu.parentElement.contains(e.target))closeDelistSuggest(which);});
paintDelistsType();
async function loadDelists(){
 if(delistsBusy)return;
 try{
  const r=await fetch('/api/admin/delists',{cache:'no-store'}),d=await r.json();
  if(!r.ok)throw Error(d.error||'Could not retrieve delists');
  $('#delistsEntries').innerHTML=d.rules.length?d.rules.map(rule=>`<div class="delist-entry">
    <div class="delist-entry-name"><strong>${esc(rule.kind==='song'?rule.title+' · '+rule.artist:rule.artist)}</strong><span class="muted">${rule.kind==='artist'?'All credited songs':'Specific song and credited artist'}</span></div>
    <div class="delist-entry-actions"><label class="check"><input type="checkbox" data-delist-hidden="${esc(rule.id)}" ${Number(rule.hide_search)?'checked':''}> Hide from search</label>
      <button type="button" class="btn ghost" data-delist-remove="${esc(rule.id)}">Restore playback</button></div>
  </div>`).join(''):'<p class="muted">No active delists. All otherwise available music can play.</p>';
 }catch(e){$('#delistsStatus').textContent=e.message;}
}
$('#delistsRefresh').onclick=()=>void loadDelists();
$('#delistsAddForm').onsubmit=async e=>{
 e.preventDefault();if(delistsBusy)return;
 delistsBusy=true;const submit=e.currentTarget.querySelector('[type=submit]');submit.disabled=true;
 try{
  const r=await post('/api/admin/delists',{kind:delistsType.value,artist:$('#delistsArtist').value,title:$('#delistsTitle').value,hide_search:$('#delistsHideSearch').checked});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to delist');
  $('#delistsStatus').textContent='Delist saved. Playback blocked on this instance; search visibility saved. No files deleted.';
  $('#delistsTitle').value='';$('#delistsArtist').value='';$('#delistsHideSearch').checked=false;
  closeDelistSuggest('artist');closeDelistSuggest('song');
 }catch(err){$('#delistsStatus').textContent=err.message;}
 finally{delistsBusy=false;submit.disabled=false;await loadDelists();}
};
$('#delistsEntries').addEventListener('change',async e=>{
 const check=e.target.closest('[data-delist-hidden]');if(!check)return;
 check.disabled=true;
 try{
  const r=await post('/api/admin/delists/'+encodeURIComponent(check.dataset.delistHidden)+'/visibility',{hide_search:check.checked},'PUT');
  const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to save visibility');
  $('#delistsStatus').textContent=check.checked?'This delist is hidden from search; playback remains blocked.':'This delist is searchable but playback remains blocked.';
 }catch(err){check.checked=!check.checked;$('#delistsStatus').textContent=err.message;}
 finally{check.disabled=false;}
});
$('#delistsEntries').onclick=async e=>{
  const b=e.target.closest('[data-delist-remove]');if(!b)return;
  if(!confirm('Remove this local restriction and allow this music to play again?'))return;
  b.disabled=true;
  try{const r=await fetch('/api/admin/delists/'+encodeURIComponent(b.dataset.delistRemove),{method:'DELETE'}),d=await r.json();if(!r.ok)throw Error(d.error||'Unable to remove rule');
    $('#delistsStatus').textContent='Restriction removed. This change does not alter the source server or music files.';
  }catch(err){$('#delistsStatus').textContent=err.message;}
  finally{b.disabled=false;await loadDelists();}
};

// ---------- danger: clean database ----------
const cleanDlg = $("#cleanDlg");
const cCheck = () => ($("#cGo").disabled = !($("#cPw").value && $("#cWord").value.trim() === "confirm"));
$("#cleanBtn").addEventListener("click", () => { $("#cleanForm").reset(); $("#cMsg").textContent = ""; cCheck(); cleanDlg.showModal(); $("#cPw").focus(); });
$("#cCancel").addEventListener("click", () => cleanDlg.close());
$("#cPw").addEventListener("input", cCheck);
$("#cWord").addEventListener("input", cCheck);
$("#cleanForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const go = $("#cGo"); go.disabled = true; go.textContent = "Deleting…";
  const r = await post("/api/admin/clean", { password: $("#cPw").value, confirm: $("#cWord").value });
  const j = await r.json().catch(() => ({}));
  go.textContent = "Delete everything";
  if (r.ok) {
    cleanDlg.close(); $("#queue").innerHTML = ""; $("#upMsg").textContent = "";
    flashMsg("#cleanMsg", `Done. ${j.removed} stored files deleted and the library is empty.`);
    page = 1; refresh(); loadPlaylists(); loadRequests();
  } else { $("#cMsg").textContent = j.error || "Something went wrong."; cCheck(); }
});

// ---------- Network → Crons ----------
const CRON_LABELS={peers:"Check connected peers for new tracks",artwork:"Fetch missing artist/album artwork",biography:"Check artist biographies and lineups",hash:"SHA-256 hash local /music folder (Docker only)",telemetry:"Share my HIVE telemetry with connected peers"};
const CRON_KEYS=Object.keys(CRON_LABELS);
const cronWeekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const availableZones=()=>{
  let zones=[];
  try{zones=Intl.supportedValuesOf("timeZone");}catch{}
  return [...new Set(["Asia/Manila","UTC",...zones])].sort();
};
let cronsLoaded=false;
function showNetworkTab(section='peers'){
  if(typeof section==='boolean')section=section?'crons':'peers'; // v14 compatibility
  const selected=['peers','mobile','crons','telemetry'].includes(section)?section:'peers';
  for(const [tab,panel,name] of [['netTabPeers','netPeersPanel','peers'],['netTabMobile','netMobilePanel','mobile'],['netTabCrons','netCronsPanel','crons'],['netTabTelemetry','netTelemetryPanel','telemetry']]){
    $('#'+tab).setAttribute('aria-selected',String(selected===name));
    $('#'+panel).classList.toggle('hidden',selected!==name);
  }
  if(selected==='telemetry'){loadMetadataSettings();void loadTelemetryPeerChoices();}
  if(selected==='crons'&&!cronsLoaded)loadCrons();
  if(selected==='mobile'&&!mobileBridgeLoaded)loadMobileBridgeSettings();
}
$('#netTabPeers').onclick=()=>{location.hash='network';showNetworkTab('peers');};
$('#netTabMobile').onclick=()=>{location.hash='network/mobile';showNetworkTab('mobile');};
$('#netTabTelemetry').onclick=()=>{location.hash='network/telemetry';showNetworkTab('telemetry');};
// Manual selection is managed below. Cron configuration remains independent.
// v18.1.0: deliberate manual telemetry pull from selected managed peers.
let telemetryPeers=[],telemetryPullBusy=false;
async function loadTelemetryPeerChoices(){
  const list=$('#telemetryPeerChoices');
  try {
    const r=await fetch('/api/admin/telemetry/peers',{cache:'no-store'});
    const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to load managed peers');
    const previous=new Set([...list.querySelectorAll('input:checked')].map(x=>x.value));
    telemetryPeers=d.peers||[];
    list.replaceChildren();
    if(!telemetryPeers.length){list.textContent='No administrator-connected peers. Add a peer under Connected peers first.';return;}
    for(const p of telemetryPeers){
      const label=document.createElement('label');label.className='telemetry-peer-choice';
      const input=document.createElement('input');input.type='checkbox';input.value=p.url;input.checked=previous.has(p.url);
      const details=document.createElement('span');details.className='telemetry-peer-details';
      const name=document.createElement('strong');name.textContent=p.name||p.url;
      const url=document.createElement('small');url.textContent=p.url;
      const state=document.createElement('small');state.textContent=p.last_error?'Last known check: unavailable':p.last_ok?'Last connected successfully':'Not yet checked';
      details.append(name,url,state);label.append(input,details);list.append(label);
    }
  }catch(e){list.textContent='Unable to load peers: '+e.message;}
}
$('#telemetryRefreshPeers').onclick=loadTelemetryPeerChoices;
$('#telemetrySelectAll').onclick=()=>{
  const boxes=[...$('#telemetryPeerChoices').querySelectorAll('input[type="checkbox"]')];
  const check=boxes.some(x=>!x.checked);for(const box of boxes)box.checked=check;
  $('#telemetrySelectAll').textContent=check?'Deselect all peers':'Select all peers';
};
$('#telemetryPullInteractions').onclick=async()=>{
  const btn=$('#telemetryPullInteractions'),status=$('#telemetryInteractionsStatus');
  const peers=[...$('#telemetryPeerChoices').querySelectorAll('input:checked')].map(x=>x.value);
  if(!peers.length){status.textContent='Select at least one connected peer.';return;}
  if(peers.length>5){status.textContent='Select at most five peers per pull.';return;}
  btn.disabled=true;status.textContent='Pulling public, aggregate hearts and stars; no user identities are copied…';
  try{
    const response=await post('/api/admin/telemetry/interactions/pull',{peers});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Interaction pull failed');
    status.textContent=(data.results||[]).map(r=>r.error?`${r.origin}: ${r.error}`:`${r.origin}: ${r.saved} aggregate entries saved`).join(' · ')+'. Run again later to refresh these snapshots.';
  }catch(e){status.textContent='Pull failed: '+e.message;}
  finally{btn.disabled=false;}
};
$('#telemetryPullSelected').onclick=async()=>{
 if(telemetryPullBusy)return;
 const peers=[...$('#telemetryPeerChoices').querySelectorAll('input:checked')].map(x=>x.value);
 const status=$('#telemetryPullStatus'),progress=$('#telemetryPullProgress');
 if(!peers.length){status.textContent='Select one or more connected peers first.';return;}
 telemetryPullBusy=true;$('#telemetryPullSelected').disabled=true;progress.hidden=false;progress.removeAttribute('value');
 let imported=0,completed=0,failed=0,pages=0,interrupted=false;
 try{
  // Each call imports one durable page (up to 200 listening events). Cursor is
  // committed with the rows. Resume after browser failure without duplicates.
  for(const peer of peers){
   let done=false,peerFailed=false;
   for(let batch=0;batch<500;batch++){
    status.textContent=`Recovering HIVE telemetry from peer ${completed+1}/${peers.length} · page ${batch+1} · ${imported.toLocaleString()} new events saved…`;
    const r=await post('/api/admin/telemetry/pull',{peers:[peer]});
    const d=await r.json();if(!r.ok)throw Error(d.error||'Telemetry pull failed');
    const item=(d.progress||[])[0];pages++;imported+=Number(d.imported)||0;
    if(!item||item.error){failed++;peerFailed=true;status.textContent=`${peer}: ${item?.error||'No progress reported'}. Remaining peers will continue.`;break;}
    if(item.totalCursor!=null&&item.totalCursor>0){
     const current=(completed+Math.min(1,(item.cursor||0)/item.totalCursor))/peers.length;
     progress.value=Math.min(99,Math.round(current*100));
    }else if(!item.hasMore){progress.value=Math.round((completed+1)*100/peers.length);}
    else progress.removeAttribute('value'); // Older peer: total unknown.
    status.textContent=`Peer ${completed+1}/${peers.length}, page ${batch+1}: ${Number(item.cursor||0).toLocaleString()}${item.totalCursor!=null?' / '+Number(item.totalCursor).toLocaleString():''} cursor · ${imported.toLocaleString()} new plays imported`; 
    if(item.complete||!item.hasMore){done=true;break;}
   }
   if(!done&&!peerFailed){interrupted=true;status.textContent='Reached 500-page safety limit; run again to resume.';break;}
   completed++;
   if(!failed||completed<peers.length)progress.value=Math.round(completed*100/peers.length);
  }
  if(!interrupted&&failed===0){progress.value=100;status.textContent=`Recovery complete: ${imported.toLocaleString()} new confirmed plays saved across ${completed} peer(s), ${pages} pages. The stored peer cursors are caught up to the last observed feed page. Run again before shutting down AWS to pick up new plays.`;}
  else status.textContent+=` · ${imported.toLocaleString()} imported; ${failed} failed feed(s). Saved cursors allow safe retry.`;
 }catch(e){status.textContent=`Paused after ${pages} pages and ${imported.toLocaleString()} imported plays: ${e.message}. Run again to resume.`;}
 finally{telemetryPullBusy=false;$('#telemetryPullSelected').disabled=false;progress.hidden=false;}
};
// Refresh the current server's derived summaries, without pulling any peers.
$('#telemetryRecalculate').onclick=async()=>{
  const button=$('#telemetryRecalculate'),status=$('#telemetryRecalculateStatus');
  if(button.disabled)return;
  button.disabled=true;status.textContent='Updating this WASP server’s telemetry summaries…';
  try{
    const r=await post('/api/admin/telemetry/recalculate',{});
    const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to update telemetry');
    status.textContent=`Current telemetry updated: ${d.localPlays} local confirmed plays, ${d.hivePlays} total HIVE confirmed plays. Peer feeds were not pulled.`;
  }catch(e){status.textContent='Update failed: '+e.message;}
  finally{button.disabled=false;}
};
// v18.0.7: reorganize existing controls without duplicating forms or saved
// settings. All four panes belong to the same metadata form.
const metadataFormNode=$('#metadataForm');
const metadataSections=[...metadataFormNode.querySelectorAll(':scope > section')];
const metadataNav=document.createElement('div');metadataNav.className='metadata-subtabs';metadataNav.setAttribute('role','tablist');metadataNav.setAttribute('aria-label','Telemetry and metadata sections');
const metadataPanels={};
for(const [key,label] of [['offline','Offline Metadata'],['online','Online Metadata'],['telemetry','Telemetry'],['others','Others']]){
 const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.dataset.metadataTab=key;btn.className='btn ghost';btn.setAttribute('role','tab');metadataNav.append(btn);
 const pane=document.createElement('div');pane.dataset.metadataPane=key;pane.className='metadata-subpane';pane.setAttribute('role','tabpanel');pane.hidden=key!=='offline';metadataPanels[key]=pane;metadataFormNode.append(pane);
}
metadataFormNode.before(metadataNav);
[metadataSections[1]].forEach(el=>metadataPanels.offline.append(el));
[metadataSections[2],metadataSections[3],metadataSections[4]].forEach(el=>metadataPanels.online.append(el));
metadataPanels.telemetry.append(metadataSections[0]);
[metadataSections[5],metadataSections[6]].forEach(el=>metadataPanels.others.append(el));
// Keep Save settings and the status message visible on every metadata tab.
const saveActions=metadataSections[5]?.querySelector('.metadata-actions:has(button[type="submit"])');
const saveStatus=document.querySelector('#metadataStatus');
const metadataFooter=document.createElement('div');metadataFooter.className='metadata-global-footer';
if(saveActions)metadataFooter.append(saveActions);
if(saveStatus)metadataFooter.append(saveStatus);
metadataFormNode.append(metadataFooter);
// Peer-tag extraction is a form of offline metadata enrichment.
const peerTags=document.querySelector('#metadataPeerTagsRow');if(peerTags)metadataPanels.offline.append(peerTags);

const offlineAction=document.createElement('button');offlineAction.className='btn';offlineAction.type='button';offlineAction.id='metadataOfflineMatchNow';offlineAction.textContent='Match missing metadata using offline database';offlineAction.disabled=true;metadataPanels.offline.append(offlineAction);
const offlineInfo=document.createElement('p');offlineInfo.className='muted';offlineInfo.textContent='The offline database must be fully installed before matching. File and peer metadata remain read-only.';metadataPanels.offline.append(offlineInfo);
const onlineAction=document.createElement('button');onlineAction.className='btn ghost';onlineAction.type='button';onlineAction.id='metadataOnlineRun';onlineAction.textContent='Scan missing metadata using online APIs';metadataPanels.online.append(onlineAction);
const sharePanel=document.querySelector('#telemetryManualPull')?.closest('.card');if(sharePanel){metadataPanels.telemetry.prepend(sharePanel);sharePanel.querySelector('h2').textContent='Telemetry · Pull and Push';}
const pushAction=document.createElement('button');pushAction.type='button';pushAction.className='btn ghost';pushAction.id='telemetryPushSettingsShortcut';pushAction.textContent='Configure PUSH / sharing in Crons';metadataPanels.telemetry.prepend(pushAction);
metadataNav.addEventListener('click',e=>{const btn=e.target.closest('[data-metadata-tab]');if(!btn)return;for(const el of metadataNav.querySelectorAll('[data-metadata-tab]'))el.setAttribute('aria-selected',String(el===btn));for(const [key,pane] of Object.entries(metadataPanels))pane.hidden=key!==btn.dataset.metadataTab;});
metadataNav.querySelector('[data-metadata-tab="offline"]').setAttribute('aria-selected','true');
$('#telemetryPushSettingsShortcut').onclick=()=>{location.hash='network/crons';showNetworkTab('crons');document.querySelector('#cron-telemetry')?.scrollIntoView({block:'center'});};
$('#metadataOfflineMatchNow').onclick=()=>$('#metadataScan').click();
$('#metadataOnlineRun').onclick=()=>{if(!metadataReady||metadataDirty){metadataStatus('Save your metadata settings first.',true);return;}$('#metadataForm').dispatchEvent(new CustomEvent('metadata-online-run'));};
const metadataFields={lastfm:'metadataLastfm',musicbrainz:'metadataMusicbrainz',enabled:'metadataEnabled',fallback:'metadataFallback',trustPeers:'metadataTrust',shareLastfm:'metadataShareLastfm',wikidata:'metadataWikidata',prioritizePlayed:'metadataPriority',readPeerTags:'metadataPeerTags',offlineFallback:'metadataOfflineFallback'};
let metadataBusy=false,metadataDirty=false,metadataReady=false,metadataLoading=null,metadataRuntime='cloudflare',metadataScanState='idle',metadataPollBusy=false,metadataLastMetrics=0;
const metadataStatus=(text,error=false)=>{const el=$('#metadataStatus');el.textContent=text;el.classList.toggle('err',error);};
const providerStatus=(provider,text,type='')=>{const el=$('#'+(provider==='lastfm'?'metadataLastfmStatus':'metadataMusicbrainzStatus'));el.textContent=text;el.className='metadata-provider-status'+(type?' '+type:'');};
async function metadataResponse(r){let d;try{d=await r.json();}catch{throw Error(r.status===503?'HTTP 503 — Worker unavailable or resource limit exceeded. Check Worker logs for Error 1102.':`HTTP ${r.status} — server returned a non-JSON response. Check server logs.`);}if(!r.ok)throw Error(d?.error||`Request failed (HTTP ${r.status}).`);if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Invalid server response.');return d;}
function renderMetadataCredentials(d){const source=d.credentialSource==='runtime'?'API key configured via runtime environment.':d.apiKeyConfigured?'API key saved.':'No API key saved.';$('#metadataCredentialState').textContent=[source,d.secretConfigured?'Shared secret configured.':'',d.encryptionReady?'Encrypted storage ready.':'Configure METADATA_SETTINGS_KEY before saving credentials.',d.legacyKey?'Previous encryption key is still readable. Saving new credentials uses the dedicated key.':'',d.credentialError||''].filter(Boolean).join(' ');$('#metadataReplaceRow').classList.toggle('hidden',!d.credentialError);if(!d.credentialError)$('#metadataReplace').checked=false;}
function renderCoverage(d){const c=d.coverage;for(const [field,prefix] of [['years','Year'],['origins','Origin']]){const total=Number(c?.total||0),n=Number(c?.[field]||0),pct=total>0?Math.max(0,Math.min(100,n/total*100)):0;$('#metadata'+prefix+'Percent').textContent=!c||!total?'—':pct.toFixed(2)+'%';$('#metadata'+prefix+'Bar').value=pct;$('#metadata'+prefix+'Count').textContent=c?`${n.toLocaleString()} / ${total.toLocaleString()} plays classified`:'Coverage unavailable; retry later.';}}
function renderMetadataScan(d){
 if(d.runtime){metadataRuntime=d.runtime;$('#metadataRuntime').textContent=metadataRuntime==='docker'?'Docker · local metadata processing':'Cloudflare · bounded resource mode';$('#metadataCloudWarning').classList.toggle('hidden',metadataRuntime!=='cloudflare');}
 $('#metadataPeerTagsRow').classList.toggle('hidden',metadataRuntime!=='docker');
 $('#metadataOfflinePanel').classList.toggle('hidden',metadataRuntime!=='docker');
 if(metadataRuntime!=='docker'){offlineAction.disabled=true;return;}
 const fs=d.fileScan;if(fs){$('#metadataFileProgress').classList.remove('hidden');const done=Number(fs.processed)||0,left=Number(fs.remaining)||0;$('#metadataFileBar').value=fs.state==='complete'?100:done+left?100*done/(done+left):0;$('#metadataFileText').textContent=`${done.toLocaleString()} files checked · ${left.toLocaleString()} pending · ${fs.verified||0} tag fields indexed · ${fs.errors||0} file read errors · ${fs.pendingRetries||0} awaiting retry`;}
 const s=d.scan||{state:'idle'};metadataScanState=s.state||'idle';const active=['running','paused'].includes(metadataScanState);$('#metadataScanControls').classList.toggle('hidden',!active);$('#metadataScanProgress').classList.toggle('hidden',metadataScanState==='idle');$('#metadataScan').textContent=metadataScanState==='paused'?'Resume scan':metadataScanState==='running'?'Scanning metadata…':'Scan missing metadata';$('#metadataPause').textContent='Pause scan';$('#metadataPause').disabled=metadataBusy||metadataScanState!=='running';$('#metadataStop').disabled=metadataBusy||!active;$('#metadataScan').disabled=metadataBusy||metadataScanState==='running';$('#metadataRescanFiles').disabled=metadataBusy||metadataScanState==='running';
 const n=Number(s.processed)||0,left=Number(s.remaining)||0,bar=$('#metadataScanBar');if(metadataScanState==='running'&&['discovering','offline','offline download'].includes(s.phase))bar.removeAttribute('value');else bar.value=metadataScanState==='complete'?100:(n+left?100*n/(n+left):0);
 const stale=metadataScanState==='running'&&s.updated&&Date.now()-s.updated>180000;
 $('#metadataScanText').textContent=`${metadataScanState==='complete'?'Scan pass complete':metadataScanState==='running'?(s.phase==='offline'?'Matching offline facts · '+(s.offlineChecked||0)+' checked · '+(s.offlineMatched||0)+' matched':s.phase==='offline download'?'Waiting for offline metadata database':s.retryAt>Date.now()?'Provider cooldown · '+Math.ceil((s.retryAt-Date.now())/1000)+'s remaining · until '+new Date(s.retryAt).toLocaleTimeString():stale?'Waiting for Docker worker to resume':s.phase==='discovering'?'Discovering missing metadata…':s.phase==='files'?'Reading local tags…':s.phase==='peer tags'?'Reading trusted peer tags…':'Processing queued metadata…'):metadataScanState} · ${n.toLocaleString()} jobs processed · ${left.toLocaleString()} currently due · ${s.verified||0} fields verified · ${s.errors||0} lookup errors${s.lastError?' · '+s.lastError:''}`;
 $('#metadataCoverageStatus').textContent=active?'Runs independently of your browser. Unresolved lookups may be retried later.':metadataScanState==='complete'?'Scan pass complete; unresolved fields remain in the coverage totals.':'Start a continuous scan using saved settings.';
}
async function pollMetadataScan(){if(metadataPollBusy||metadataBusy||metadataRuntime!=='docker'||$('#netTelemetryPanel').classList.contains('hidden')||document.hidden||!metadataReady)return;metadataPollBusy=true;try{const d=await metadataResponse(await fetch('/api/admin/telemetry/metadata/status',{cache:'no-store'}));const old=metadataScanState;renderMetadataScan(d);if(!metadataDirty&&(Date.now()-metadataLastMetrics>30000||old!==metadataScanState)){metadataLastMetrics=Date.now();await loadMetadataSettings();}}catch(e){$('#metadataCoverageStatus').textContent='Scanner status temporarily unavailable: '+e.message;}finally{metadataPollBusy=false;}}
setInterval(pollMetadataScan,5000);
let offlineBusy=false,offlineLoading=false;
const offlineGiB=n=>Number.isFinite(n)?(n/1073741824).toFixed(1)+' GiB':'unknown';
function renderOffline(d){offlineAction.disabled=!d.installed?.version||metadataBusy;
 const active=!!d.active,installed=d.installed,stage=d.state||'not-installed',bar=$('#metadataOfflineBar');
 if(stage==='downloading'&&d.totalBytes>0)bar.value=Math.min(100,100*d.bytes/d.totalBytes);
 else if(stage==='indexing'&&d.totalUncompressedBytes>0)bar.value=Math.min(100,100*d.uncompressedBytes/d.totalUncompressedBytes);
 else if(active)bar.removeAttribute('value');else bar.value=installed?100:0;
 const detail=stage==='downloading'?`Downloading ${d.entity||''} · ${offlineGiB(d.bytes)} / ${offlineGiB(d.totalBytes)}`:stage==='indexing'?`Indexing ${d.entity||''} · ${Number(d.records||0).toLocaleString()} records`:stage==='building-indexes'?'Building search indexes and checking integrity…':stage==='ready'?'Offline database ready':stage==='checking'?'Checking official snapshot…':stage==='not-installed'?'Offline database not installed':stage;
 $('#metadataOfflineText').textContent=detail+(installed?` · Installed ${installed.version} · ${Number(installed.artists||0).toLocaleString()} artists · ${Number(installed.albums||0).toLocaleString()} albums`:'');
 $('#metadataOfflineDisk').textContent=`Free storage: ${offlineGiB(d.freeBytes)} · Recommended 15–20 GiB free; minimum 10 GiB to begin. ${d.autoUpdate?'Weekly automatic update enabled.':'Manual updates; optionally configure weekly updates in Docker.'}`;
 const p=d.progress||{};$('#metadataOfflineMatch').textContent=p.version===installed?.version?`Offline matching · ${Number(p.checked||0).toLocaleString()} identities checked · ${Number(p.matched||0).toLocaleString()} new facts matched`:'Start the metadata scan to apply this snapshot.';
 $('#metadataOfflineError').textContent=d.error||'';$('#metadataOfflineDownload').disabled=active||offlineBusy;$('#metadataOfflineCancel').disabled=!active||offlineBusy;
}
async function refreshOffline(){if(offlineLoading||metadataRuntime!=='docker'||$('#netTelemetryPanel').classList.contains('hidden')||document.hidden)return;offlineLoading=true;try{renderOffline(await metadataResponse(await fetch('/api/admin/telemetry/metadata/offline-status',{cache:'no-store'})));}catch(e){$('#metadataOfflineError').textContent='Offline engine status unavailable: '+e.message;}finally{offlineLoading=false;}}
$('#metadataOfflineRefresh').onclick=()=>refreshOffline();
for(const [id,action] of [['metadataOfflineDownload','download'],['metadataOfflineCancel','cancel']])$('#'+id).onclick=async()=>{if(offlineBusy)return;if(action==='download'&&!confirm('Download/update the MusicBrainz artist and release-group database? This may use several GB of data and disk space. Existing music and the current index will be preserved.'))return;offlineBusy=true;$('#metadataOfflineDownload').disabled=true;$('#metadataOfflineCancel').disabled=true;try{const d=await metadataResponse(await post('/api/admin/telemetry/metadata/offline-'+action,{}));if(!d.ok)throw Error(d.error||'Request was not accepted');}catch(e){$('#metadataOfflineError').textContent=e.message;}finally{offlineBusy=false;await refreshOffline();}};
setInterval(refreshOffline,5000);

function renderMetadataMetrics(d){renderCoverage(d);renderMetadataScan(d);$('#metadataVerifiedAlbums').textContent=d.verifiedAlbums??0;$('#metadataVerifiedTracks').textContent=d.verifiedTracks??0;$('#metadataVerifiedArtists').textContent=d.verifiedArtists??0;$('#metadataVerifiedFields').textContent=d.verified??0;$('#metadataStats').textContent=`${d.verified||0} verified fields`+(d.lastRun?` · Last batch: ${new Date(d.lastRun.at).toLocaleString()} · ${d.lastRun.verified||0} updated · ${d.lastRun.imported||0} imported · ${d.lastRun.errors||0} errors`:'');$('#metadataLastError').textContent=d.lastError?'Last enrichment error: '+d.lastError:'';}
async function loadMetadataSettings({force=false}={}){if(metadataLoading)return metadataLoading;if(metadataDirty&&!force)return;metadataLoading=(async()=>{try{const d=await metadataResponse(await fetch('/api/admin/telemetry/metadata',{cache:'no-store'}));if(!metadataDirty||force){document.querySelectorAll('[name="metadata-preference"]').forEach(el=>el.checked=el.value===(d.preferred==='lastfm'?'lastfm':'musicbrainz'));$('#metadataContact').value=d.contact||'';const ps=$('#metadataPreferredPeer');ps.replaceChildren(new Option('Rotate trusted admin peers',''));for(const peer of d.peers||[])ps.add(new Option(peer.name||peer.url,peer.url));ps.value=d.preferredPeer||'';$('#metadataMinutes').value=String(d.minutes||5);const bs=$('#metadataBatchSize');bs.replaceChildren(...(d.runtime==='docker'?[1,2,3,5,10,20,50]:[1,2,3]).map(v=>new Option(v===1&&d.runtime!=='docker'?'1 · Cloudflare Free recommended':String(v),String(v))));bs.value=String(d.batchSize||1);for(const [k,id] of Object.entries(metadataFields))$('#'+id).checked=!!(d[k]??(['wikidata','prioritizePlayed','offlineFallback'].includes(k)));renderMetadataCredentials(d);if(!$('#metadataLastfmStatus').classList.contains('ok'))providerStatus('lastfm',d.credentialError?'Saved credentials unreadable':d.apiKeyConfigured?'Configured — not tested':'API key not configured');if(!$('#metadataMusicbrainzStatus').classList.contains('ok'))providerStatus('musicbrainz',d.contact?'Configured — not tested':'Contact not configured');}renderMetadataMetrics(d);metadataReady=true;void refreshOffline();}catch(e){metadataStatus(e.message,true);}finally{metadataLoading=null;}})();return metadataLoading;}
$('#metadataForm').addEventListener('input',()=>{metadataDirty=true;});$('#metadataForm').addEventListener('change',()=>{metadataDirty=true;});
$('#metadataKey').addEventListener('input',()=>{if($('#metadataKey').value)$('#metadataLastfm').checked=true;providerStatus('lastfm','Entered key — not saved or tested');});$('#metadataSecret').addEventListener('input',()=>providerStatus('lastfm','Credentials edited — not saved'));$('#metadataContact').addEventListener('input',()=>providerStatus('musicbrainz','Contact edited — not saved or tested'));
function metadataLock(on){metadataBusy=on;$('#metadataForm').querySelectorAll('button,input,select').forEach(el=>el.disabled=on);if(!on&&metadataRuntime==='docker'){$('#metadataScan').disabled=metadataScanState==='running';$('#metadataPause').disabled=metadataScanState!=='running';$('#metadataStop').disabled=!['running','paused'].includes(metadataScanState);$('#metadataRescanFiles').disabled=metadataScanState==='running';}}
$('#metadataForm').addEventListener('submit',async e=>{e.preventDefault();if(metadataBusy)return;if(!metadataReady){metadataStatus("Settings could not be loaded. Reopen the Telemetry tab before saving.",true);return;}const b={preferred:$('[name="metadata-preference"]:checked').value,contact:$('#metadataContact').value,minutes:Number($('#metadataMinutes').value),batchSize:Number($('#metadataBatchSize').value),preferredPeer:$('#metadataPreferredPeer').value,apiKey:$('#metadataKey').value,secret:$('#metadataSecret').value,replaceCredentials:$('#metadataReplace').checked};for(const [k,id] of Object.entries(metadataFields))b[k]=$('#'+id).checked;metadataLock(true);metadataStatus('Saving settings…');try{const d=await metadataResponse(await post('/api/admin/telemetry/metadata',b,'PUT'));if(d.ok!==true)throw Error('Settings were not confirmed saved.');if(b.apiKey&&d.apiKeyConfigured===false)throw Error('The server did not confirm the API key was saved.');$('#metadataKey').value='';$('#metadataSecret').value='';$('#metadataReplace').checked=false;metadataDirty=false;providerStatus('lastfm','Saved settings — test to verify');providerStatus('musicbrainz','Saved settings — test to verify');if('apiKeyConfigured' in d)renderMetadataCredentials(d);metadataStatus('Metadata settings saved.');await loadMetadataSettings({force:true});}catch(e){metadataStatus(e.message,true);}finally{metadataLock(false);}});
$('#metadataForm').addEventListener('click',async e=>{const provider=e.target.dataset.metadataTest;if(!provider&&!['metadataRun','metadataScan','metadataPause','metadataStop','metadataPull','metadataRescanFiles'].includes(e.target.id))return;if(metadataBusy)return;if(!metadataReady){metadataStatus('Settings could not be loaded. Reopen the Telemetry tab and retry.',true);return;}if(!provider&&metadataDirty&&!['metadataPause','metadataStop'].includes(e.target.id)){metadataStatus('Save your settings before running enrichment.',true);$('#metadataCoverageStatus').textContent='Save your settings below before scanning.';return;}if(e.target.id==='metadataRescanFiles'&&!confirm('Rescan all file metadata? Original music files will remain unchanged. Stop the active scanner first.'))return;const scanAction=metadataRuntime==='docker'?({metadataScan:'start',metadataPause:'pause',metadataStop:'stop',metadataRescanFiles:'rescan-files'}[e.target.id]):null;
if(scanAction){metadataLock(true);try{const d=await metadataResponse(await post('/api/admin/telemetry/metadata/'+scanAction,{}));renderMetadataScan({scan:d});}catch(err){metadataStatus(err.message,true);}finally{metadataLock(false);}return;}
const pull=e.target.id==='metadataPull';metadataLock(true);if(provider)providerStatus(provider,'Testing…');else{$('#metadataProgressWrap').classList.remove('hidden');$('#metadataProgress').removeAttribute('value');$('#metadataProgressText').textContent='Running a bounded metadata batch…';metadataStatus('Running batch…');$('#metadataCoverageStatus').textContent='Scanning a bounded batch…';}try{const body=provider?{provider,...(provider==='lastfm'?{apiKey:$('#metadataKey').value}:{contact:$('#metadataContact').value})}:{};const d=await metadataResponse(await post('/api/admin/telemetry/metadata/'+(provider?'test':pull?'pull':'run'),body));if(provider){providerStatus(provider,d.source==='entered'?'Connection successful · entered value, not saved':'Connection successful · saved configuration','ok');}else{const skipped=d.skipped||d.disabled,failed=Number(d.errors)>0||!!d.error;const message=skipped?((d.reason||'Batch skipped')+(d.retryAt?' · retry after '+new Date(d.retryAt).toLocaleTimeString():'')):d.error||`Batch complete: ${d.verified||0} verified, ${d.imported||0} imported, ${d.errors||0} errors.`;$('#metadataProgress').value=skipped||failed?0:100;$('#metadataProgressText').textContent=message;metadataStatus(message,failed);$('#metadataCoverageStatus').textContent=message+(skipped?'':' Enable scheduled enrichment to continue automatically.');await loadMetadataSettings({force:true});}}catch(e){if(provider)providerStatus(provider,e.message,'err');else{$('#metadataProgress').value=0;$('#metadataProgressText').textContent='Batch not confirmed complete.';$('#metadataCoverageStatus').textContent=e.message;metadataStatus(e.message,true);}}finally{metadataLock(false);}});
$('#metadataForm').addEventListener('metadata-online-run',async()=>{
 if(metadataBusy||!metadataReady||metadataDirty)return;metadataLock(true);metadataStatus('Scanning online metadata in a bounded batch…');
 try{const d=await metadataResponse(await post('/api/admin/telemetry/metadata/online-scan',{}));const msg=d.error||d.skipped?d.error||d.reason:`Online batch finished · ${d.verified||0} verified · ${d.errors||0} errors`;metadataStatus(msg,!!d.error);await loadMetadataSettings({force:true});}
 catch(e){metadataStatus(e.message,true);}finally{metadataLock(false);}
});
$('#netTabCrons').onclick=()=>{location.hash='network/crons';showNetworkTab('crons');};
function cronJobTemplate(key){
  const id="cron-"+key;
  if(key==='telemetry')return `<fieldset class="cron-job" id="${id}" style="border:1px solid var(--line2);border-radius:12px;padding:14px;margin:14px 0 20px">
    <legend><label><input type="checkbox" data-cron="telemetry" data-field="enabled" checked> Share my telemetry with the HIVE</label></legend>
    <p class="muted">Enabled by default: exchange telemetry every five minutes. When unchecked, this server can still <b>pull</b> peer telemetry, but its own feed is unavailable.</p>
    <div class="form" style="display:flex;flex-wrap:wrap;gap:12px;align-items:end">
      <label>Automatic sync interval <select data-cron="telemetry" data-field="minutes">${[5,10,15,30,60,120].map(n=>`<option value="${n}">${n<60?n+' minutes':n/60+' hour'+(n>60?'s':'')}</option>`).join('')}</select></label>
      <button class="btn ghost cron-manual" type="button" data-run-cron="telemetry">Grab telemetry now</button>
    </div>
    <div class="cron-progress" data-progress="telemetry" hidden><progress max="100" value="0"></progress><span class="muted" role="status"></span></div>
  </fieldset>`;
  return `<fieldset class="cron-job" id="${id}" style="border:1px solid var(--line2);border-radius:12px;margin:16px 0;padding:14px">
    <legend><label><input type="checkbox" data-cron="${key}" data-field="enabled"> ${CRON_LABELS[key]}</label></legend>
    ${key==="peers"?`<label class="check" style="margin:8px 0 12px 12px"><input type="checkbox" data-cron="peers" data-field="sync_catalogue"> Sync peer catalogues and playlists (metadata only)</label>`:""}
    <div class="cron-fields">
      <label>Repeat
        <select data-cron="${key}" data-field="frequency"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select>
      </label>
      <label data-schedule="daily">Time (24-hour)
        <input type="time" data-cron="${key}" data-field="time" value="02:00" step="60">
      </label>
      <label data-schedule="weekly" class="hidden">Day of week
        <select data-cron="${key}" data-field="weekday">${cronWeekdays.map((day,i)=>`<option value="${i}">${day}</option>`).join("")}</select>
      </label>
      <label data-schedule="monthly" class="hidden">Day of month
        <select data-cron="${key}" data-field="monthday">${Array.from({length:30},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join("")}</select>
      </label>
    </div>
    <div style="margin-top:12px"><button class="btn ghost cron-manual" type="button" data-run-cron="${key}">Run now</button></div>
    <div class="cron-progress" data-progress="${key}" hidden><progress max="100" value="0"></progress><span class="muted" role="status"></span></div>
  </fieldset>`;
}
$("#cronJobs").innerHTML=CRON_KEYS.map(cronJobTemplate).join("");
const cronField=(key,field)=>document.querySelector(`[data-cron="${key}"][data-field="${field}"]`);
function syncCronFields(key){
  if(key==='telemetry')return;
  const group=$("#cron-"+key),enabled=cronField(key,"enabled").checked,frequency=cronField(key,"frequency").value;
  group.querySelectorAll("[data-schedule]").forEach(el=>el.classList.toggle("hidden",el.dataset.schedule!==frequency));
  group.querySelector(".cron-fields").classList.toggle("cron-disabled",!enabled);
}
$("#cronJobs").addEventListener("change",e=>{
  const key=e.target.dataset.cron;if(key)syncCronFields(key);
});
async function loadCrons(){
  try{
    const res=await fetch("/api/admin/crons",{cache:"no-store"});
    if(!res.ok)throw Error("Unable to load schedules");
    const config=await res.json(),tz=$("#cronTimezone");
    const zones=availableZones();
    if(config.timezone&&!zones.includes(config.timezone))zones.unshift(config.timezone);
    tz.innerHTML=zones.map(z=>`<option value="${esc(z)}">${esc(z)}</option>`).join("");
    tz.value=config.timezone||"UTC";
    for(const key of CRON_KEYS){
      const job=config.jobs?.[key]||{};
      for(const field of ["enabled","frequency","time","weekday","monthday"]){
        const input=cronField(key,field);if(job[field]!==undefined){
          if(field==="enabled")input.checked=!!job[field];else input.value=String(job[field]);
        }
      }
      if(key==="peers")cronField(key,"sync_catalogue").checked=!!job.sync_catalogue;
      if(key==="telemetry"){
        cronField(key,'enabled').checked=job.enabled!==false;
        cronField(key,'minutes').value=String(job.minutes||5);
      }
      syncCronFields(key);
    }
    cronsLoaded=true;
  }catch(e){$("#cronMsg").textContent=e.message||"Unable to load schedules";}
}
$("#cronForm").addEventListener("submit",async e=>{
  e.preventDefault();const btn=$("#cronSave");btn.disabled=true;
  const config={timezone:$("#cronTimezone").value,jobs:{}};
  for(const key of CRON_KEYS){
    if(key==='telemetry'){
      config.jobs.telemetry={enabled:cronField(key,'enabled').checked,minutes:Number(cronField(key,'minutes').value)};
      continue;
    }
    config.jobs[key]={enabled:cronField(key,"enabled").checked,
      ...(key==="peers"?{sync_catalogue:cronField(key,"sync_catalogue").checked}:{}),
      frequency:cronField(key,"frequency").value,time:cronField(key,"time").value,
      weekday:Number(cronField(key,"weekday").value),monthday:Number(cronField(key,"monthday").value)};
  }
  try{const res=await post("/api/admin/crons",config,"PUT");const result=await res.json();
    if(!res.ok)throw Error(result.error||"Unable to save schedules");
    flashMsg("#cronMsg","Schedules saved successfully.");
  }catch(e){flashMsg("#cronMsg",e.message,true);}finally{btn.disabled=false;}
});

// Manual jobs are async on the Worker; the progress bar polls actual persisted status.
$('#cronJobs').addEventListener('click',async e=>{
  const button=e.target.closest('button[data-run-cron]');if(!button)return;
  const kind=button.dataset.runCron,panel=$(`[data-progress="${kind}"]`);
  if(!panel)return;
  const progress=panel.querySelector('progress'),status=panel.querySelector('span');
  panel.hidden=false;progress.value=0;status.textContent='Starting…';button.disabled=true;
  try{
    const r=await post('/api/admin/crons/run',{kind});const data=await r.json();
    if(!r.ok)throw Error(data.error||'Unable to start job');
    for(let attempt=0;attempt<75;attempt++){
      await new Promise(resolve=>setTimeout(resolve,1200));
      const v=await fetch('/api/admin/crons/run-status?id='+encodeURIComponent(data.runId),{cache:'no-store'});
      if(!v.ok)throw Error('Unable to get job status');
      const state=await v.json();progress.value=Math.max(0,Math.min(100,Number(state.progress)||0));
      status.textContent=state.message||state.state;
      if(['complete','error'].includes(state.state))break;
    }
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
});

// ---------- network (peer-to-peer) ----------
function paintNetShare(on) {
  $("#netShare").checked = !!on;
  $("#netShareBox").classList.toggle("hidden", !on);
  if (on) $("#netLink").value = location.origin;
}
function peerRow(p) {
  const ok = !p.last_error && p.online!==false && !!p.last_ok;
  const stale=ok && Date.now()-Number(p.last_ok)>3600000;
  const status = ok
    ? `<span style="color:var(--accent)">${stale?"Last check over 1 hour ago":"Last check successful"}</span> · ${p.track_count || 0} songs`
    : `<span style="color:var(--danger)">${p.last_error||p.online===false?"Unavailable":"Not yet checked"}</span>${p.last_error ? ` · ${esc(p.last_error)}` : ""}`;
  return `<tr data-peer="${p.id}">
    <td style="width:46px"><input type="radio" name="primaryPeer" data-primary="${esc(p.id)}" aria-label="Treat ${esc(p.name||p.url)} as local" ${p.is_primary?"checked":""}></td>
    <td><b>${esc(p.name || p.url)}</b><br><span class="muted" style="word-break:break-all">${esc(p.url)}</span><br><span class="muted">${status}</span></td>
    <td style="text-align:right;white-space:nowrap">
      <button class="btn ghost" data-a="sync" title="Sync metadata only; no music files downloaded" aria-label="Cloud sync metadata" ${small}>☁ ↻</button>
      <button class="btn ghost" data-a="refresh" ${small}>Refresh</button>
      <button class="btn danger" data-a="rm" ${small}>Remove</button>
    </td></tr>`;
}
async function loadNetwork() {
  try {
    const d = await (await fetch("/api/admin/network")).json();
    paintNetShare(d.share);
    window.__peers = d.peers || [];
    $("#netPeers").innerHTML = window.__peers.length
      ? `<p class="muted">Select one peer to treat its catalogue as local, without downloading its audio. <label><input type="radio" name="primaryPeer" data-primary="" ${!d.primary_peer_id?"checked":""}> None</label></p><table><tbody>${window.__peers.map(peerRow).join("")}</tbody></table>`
      : "No peers yet.";
  } catch {
    $("#netPeers").textContent = "Could not load network settings.";
  }
}
$("#netShare").addEventListener("change", async () => {
  const on = $("#netShare").checked;
  const r = await post("/api/admin/network", { share: on }, "PUT");
  if (!r.ok) {
    paintNetShare(!on);
    flashMsg("#netShareMsg", (await r.json().catch(() => ({}))).error || "Couldn't save.", true);
    return;
  }
  paintNetShare(on);
  flashMsg("#netShareMsg", on ? "Sharing is on. Others can add your link." : "Sharing is off.");
});
$("#netCopy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#netLink").value);
    flashMsg("#netShareMsg", "Link copied.");
  } catch {
    $("#netLink").select();
    flashMsg("#netShareMsg", "Select the link and copy it manually.", true);
  }
});
$("#netAddBtn").addEventListener("click", () => {
  $("#netAddForm").classList.remove("hidden");
  $("#netAddMsg").textContent = "";
  $("#netPeerUrl").value = "";
  $("#netPeerUrl").focus();
});
$("#netAddCancel").addEventListener("click", () => {
  $("#netAddForm").classList.add("hidden");
  $("#netAddMsg").textContent = "";
});
$("#netConnect").addEventListener("click", async () => {
  const url = $("#netPeerUrl").value.trim();
  if (!url) { flashMsg("#netAddMsg", "Paste a peer link first.", true); return; }
  const b = $("#netConnect");
  b.disabled = true; b.textContent = "Connecting…";
  const r = await post("/api/admin/network/peers", { url });
  const j = await r.json().catch(() => ({}));
  b.disabled = false; b.textContent = "Connect";
  if (!r.ok) { flashMsg("#netAddMsg", j.error || "Couldn't connect.", true); return; }
  flashMsg("#netAddMsg", `Connected to “${j.name || j.url}” (${j.track_count || 0} songs).`);
  $("#netAddForm").classList.add("hidden");
  await loadNetwork();
});
$("#netPeers").addEventListener("change",async e=>{
  if(e.target.name!=="primaryPeer")return;
  const id=e.target.dataset.primary;
  const response=await post("/api/admin/network/primary",{peer_id:id},"PUT");
  const result=await response.json().catch(()=>({}));
  flashMsg("#netMsg",response.ok?(id?"Primary peer selected. Its catalogue will appear as local on the website.":"Using only this server as local."):(result.error||"Could not select primary peer"),!response.ok);
  await loadNetwork();
  if(response.ok)try{localStorage.setItem("wasp_peer_sync",String(Date.now()));}catch{}
});
$("#netPeers").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b || !b.dataset.a) return;
  const id = b.closest("tr").dataset.peer;
  if (b.dataset.a === "rm") {
    if (!confirm("Remove this peer? Its songs will no longer appear here.")) return;
    await fetch("/api/admin/network/peers/" + id, { method: "DELETE" });
    await loadNetwork();
    return;
  }
  if (b.dataset.a === "refresh" || b.dataset.a === "sync") {
    const hard=b.dataset.a==="refresh",label=b.textContent, buttons=[...b.closest("tr").querySelectorAll("button")];
    buttons.forEach(x=>x.disabled=true);b.textContent="Syncing…";
    const meter=$("#netSyncProgress"),bar=$("#netSyncBar"),message=$("#netSyncStatus");
    meter.hidden=false;bar.value=0;message.textContent=hard?"Refreshing peer information…":"Syncing peer metadata…";
    try {
      if(hard){const r=await fetch(`/api/admin/network/peers/${encodeURIComponent(id)}/refresh`,{method:"POST",cache:"no-store"});
        const j=await r.json();if(!r.ok)throw Error(j.error||"Peer refresh failed");}
      const totals={};let federation=null;const phases=[["tracks",40],["playlists",70],["users",86],["finish",100]];
      for(const [phase,percent] of phases){
        message.textContent=`${phase==="finish"?"Publishing":`Syncing ${phase}`}…`;
        const r=await post(`/api/admin/network/peers/${encodeURIComponent(id)}/sync`,{phase});
        const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||`Unable to sync ${phase}`);
        totals[phase]=j.count||0;if(phase==="finish")federation=j.federation||null;bar.value=percent;
      }
      const extra=federation?` + ${federation.tracks||0} songs from ${federation.sources||0} connected downstream peers`:'';
      const warning=federation?.errors?.length?` (${federation.errors.length} source warning(s); see Mobile Bridge deployment guide)`:'';
      message.textContent=`Complete: ${totals.tracks} gateway songs, ${totals.playlists} server playlists, ${totals.users} user playlists${extra}${warning}.`;
      flashMsg("#netMsg",`Synced ${totals.tracks+(federation?.tracks||0)} songs and ${totals.playlists+totals.users+(federation?.playlists||0)} playlists. No audio files downloaded.${federation?.errors?.length?" Some downstream peers unavailable.":""}`);
      // Notify other tabs on the same origin. Their periodic revision check will reload.
      try{localStorage.setItem("wasp_peer_sync",String(Date.now()));}catch{}
      await loadNetwork();
    } catch(err){message.textContent=err.message;flashMsg("#netMsg",err.message,true);}
    finally{buttons.forEach(x=>x.disabled=false);b.textContent=label;}
  }
});

show();

// Admin-only, read-only documentation viewer. Markdown source is bundled at
// build time; the public static directory never exposes these files.
let docsLoaded=false;
const mdEscape=(s)=>esc(String(s||""));
function mdInline(text){
  let safe=mdEscape(text);
  safe=safe.replace(/`([^`]+)`/g,(_,t)=>`<code>${t}</code>`);
  safe=safe.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  safe=safe.replace(/\*([^*]+)\*/g,'<em>$1</em>');
  safe=safe.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,label,url)=>`<a href="${url.replace(/&amp;/g,'&amp;')}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  return safe;
}
function docsMarkdown(src){
  let html='',code=[],mode=false,ul=false,ol=false,table=false;
  const close=()=>{if(ul){html+='</ul>';ul=false;}if(ol){html+='</ol>';ol=false;}if(table){html+='</tbody></table>';table=false;}};
  for(const line of String(src||"").split(/\r?\n/)){
    if(/^```/.test(line)){close();if(mode){html+=`<pre><code>${mdEscape(code.join('\n'))}</code></pre>`;code=[];mode=false;}else mode=true;continue;}
    if(mode){code.push(line);continue;}
    if(!line.trim()){close();continue;}
    const h=/^(#{1,6})\s+(.+)$/.exec(line);
    if(h){close();html+=`<h${h[1].length}>${mdInline(h[2])}</h${h[1].length}>`;continue;}
    if(/^\s*---+\s*$/.test(line)){close();html+='<hr>';continue;}
    if(line.includes('|') && /^\s*\|?\s*:?[-]{3}/.test(line)){continue;}
    if(/^\s*\|(.+)\|\s*$/.test(line)){
      if(ul){html+='</ul>';ul=false;}if(ol){html+='</ol>';ol=false;}
      if(!table){html+='<table><tbody>';table=true;}
      html+='<tr>'+line.trim().replace(/^\||\|$/g,'').split('|').map(c=>`<td>${mdInline(c.trim())}</td>`).join('')+'</tr>';continue;
    }
    const bullet=/^\s*[-*]\s+(.+)$/.exec(line),number=/^\s*\d+\.\s+(.+)$/.exec(line);
    if(bullet||number){if(table){html+='</tbody></table>';table=false;}
      if(bullet&&!ul){if(ol){html+='</ol>';ol=false;}html+='<ul>';ul=true;}
      if(number&&!ol){if(ul){html+='</ul>';ul=false;}html+='<ol>';ol=true;}
      html+=`<li>${mdInline((bullet||number)[1])}</li>`;continue;}
    close();if(/^>/.test(line))html+=`<blockquote>${mdInline(line.replace(/^>\s?/,''))}</blockquote>`;
    else html+=`<p>${mdInline(line)}</p>`;
  }
  close();if(mode)html+=`<pre><code>${mdEscape(code.join('\n'))}</code></pre>`;
  return html;
}
async function loadDocs(){
  if(docsLoaded)return;
  try{
    const r=await fetch('/api/admin/docs',{cache:'no-store'});if(!r.ok)throw Error('Unable to load documentation');
    const docs=await r.json();const select=$('#docsSelect');
    select.innerHTML=docs.map(d=>`<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('');
    docsLoaded=true;if(docs.length)await showDoc(docs[0].name);
    else $('#docsMsg').textContent='No release notes available.';
  }catch(e){flashMsg('#docsMsg',e.message,true);}
}
async function showDoc(name){
  try{
    const r=await fetch('/api/admin/docs?name='+encodeURIComponent(name),{cache:'no-store'});
    if(!r.ok)throw Error('Unable to load document');
    const doc=await r.json();$('#docsBody').innerHTML=docsMarkdown(doc.content);
    $('#docsMsg').textContent=doc.name;
  }catch(e){flashMsg('#docsMsg',e.message,true);}
}
$('#docsSelect').onchange=e=>showDoc(e.target.value);

// WASP v15: read-only exact-file duplicate audit. Deletion is allowed only
// for an unreferenced, unplayed, web-uploaded duplicate; /music stays read-only.
let duplicateRefreshBusy=false;
const consolidationSelected=new Set();
let consolidationBusy=false;
const consolidationBulkButton=()=>$('#duplicateBulkConsolidate');
function syncConsolidationBulk(){
  const btn=consolidationBulkButton();if(!btn)return;
  btn.textContent=`Bulk consolidation (${consolidationSelected.size})`;
  btn.disabled=consolidationBusy||consolidationSelected.size===0;
}

async function loadDuplicates(){
  if(duplicateRefreshBusy)return;duplicateRefreshBusy=true;
  try{
    const r=await fetch('/api/admin/duplicates',{cache:'no-store'});
    const result=await r.json();if(!r.ok)throw Error(result.error||'Unable to load duplicates');
    $('#duplicateCount').textContent=result.duplicate_count||0;
    const st=result.status||{},pct=st.total?Math.round((st.scanned||0)*100/st.total):0;
    $('#hashScanProgress').value=Math.max(0,Math.min(100,pct));
    $('#hashScanState').textContent=`${st.state||'not_run'} · ${(st.scanned||0).toLocaleString()} / ${(st.total||0).toLocaleString()} files · ${(st.changed||0).toLocaleString()} newly hashed`+(st.error?' · '+st.error:'');
    // Preserve only group selections still visible and having a designated Master.
    const eligibleShas=new Set((result.groups||[]).filter(g=>(g.items||[]).some(i=>i.is_master)).map(g=>g.sha));
    for(const sha of consolidationSelected)if(!eligibleShas.has(sha))consolidationSelected.delete(sha);
    const recycleOn=result.recycle_enabled===true;
    $('#duplicateList').innerHTML=result.groups?.length?result.groups.map(g=>`<section class="card" style="background:transparent"><div class="duplicate-group-heading"><b>${g.qty} identical files</b><label class="duplicate-select"><input type="checkbox" data-consolidation-select="${esc(g.sha)}" ${consolidationSelected.has(g.sha)?'checked':''} ${(g.items||[]).some(i=>i.is_master)?'':'disabled'} aria-label="Select exact-duplicate group for bulk consolidation"> Select</label><button type="button" class="btn ghost" data-duplicate-consolidate="${esc(g.sha)}" ${(g.items||[]).some(i=>i.is_master)?'':'disabled title="Select Make Master before consolidating"'}>Consolidate into Master</button></div><p class="muted">SHA-256: <code>${esc(g.sha)}</code></p><table><thead><tr><th>Song</th><th>Source</th><th>Size</th><th>Action</th></tr></thead><tbody>${(g.items||[]).map(item=>`<tr><td>${esc(item.title||item.id)}<br><span class="muted">${esc(item.source_path||item.artist||'')}</span></td><td>${esc(item.source)}</td><td>${(Number(item.size)||0).toLocaleString()} bytes</td><td><div style="display:flex;flex-direction:column;align-items:flex-start;gap:5px"><div class="duplicate-actions"><button class="btn danger" data-duplicate-delete="${esc(item.id)}" ${item.can_delete||item.can_recycle?'':'disabled'} title="${esc(item.reason||'Delete this duplicate after confirming a surviving copy')}">${recycleOn?'Move to Recycle Bin':'Delete duplicate'}</button><button type="button" class="btn ${item.is_master?'':'ghost'} duplicate-master-button" data-duplicate-master="${esc(item.id)}" data-duplicate-sha="${esc(g.sha)}" ${item.is_master?'disabled aria-current="true"':''} title="${item.is_master?'Selected protected master':'Retain this verified exact file as the master'}">${item.is_master?'★ Master':'Make Master'}</button></div>${item.can_delete||item.can_recycle?'':`<small class="muted" style="max-width:265px;line-height:1.35">${esc(item.reason||'Deletion is not eligible for this file')}</small>`}</div></td></tr>`).join('')}</tbody></table></section>`).join(''):'<p class="muted">No exact duplicates indexed yet. Schedule a scan or scan now.</p>';
  recycleEnabledCached=result.recycle_enabled===true;
  syncConsolidationBulk();
  }catch(e){flashMsg('#duplicateMsg',e.message,true);}finally{duplicateRefreshBusy=false;}
}
$('#hashScanClear').onclick=async()=>{
  if(!confirm('Clear all saved SHA-256 duplicate-scan fingerprints and progress? This only resets scan metadata. Music files, folder listings, playlists, and telemetry remain untouched. You must scan again to rebuild duplicate groups.'))return;
  const clear=$('#hashScanClear'),scan=$('#hashScanNow');
  clear.disabled=true;scan.disabled=true;
  try{
    const r=await post('/api/admin/hash-scan/clear',{});
    const data=await r.json().catch(()=>({}));
    flashMsg('#hashScanMsg',r.ok?`Previous scan cleared (${Number(data.removed)||0} fingerprint records). You can now start a fresh scan.`:(data.error||'Could not clear scan.'),!r.ok);
    if(r.ok)await loadDuplicates();
  }catch(e){flashMsg('#hashScanMsg',e.message,true);}
  finally{clear.disabled=false;scan.disabled=false;}
};
$('#hashScanNow').onclick=async()=>{
  const r=await post('/api/admin/hash-scan',{}),data=await r.json().catch(()=>({}));
  flashMsg('#hashScanMsg',r.ok?'Folder scan queued; progress updates here.':(data.error||'Failed to queue scan'),!r.ok);
  if(r.ok)loadDuplicates();
};
function consolidationSummaryText(group){
  const s=group.summary||{};
  return `${group.master_title||'Master'} (${group.copies||0} exact copies)\n`+
    `Server playlist references: ${s.playlist_references||0}\n`+
    `User playlist references: ${s.user_playlist_references||0}\n`+
    `Listening totals transferred: ${s.plays_to_transfer||0}\n`+
    `Recent/history events: ${(s.recent_events||0)+(s.telemetry_events||0)}\n`+
    `Reactions: ${(s.reactions||0)+(s.user_reactions||0)}\n`+
    `Star votes: ${s.star_votes||0}`;
}
async function consolidatePreview(sha){
  const res=await fetch('/api/admin/duplicates/consolidate/preview?sha='+encodeURIComponent(sha),{cache:'no-store'});
  const body=await res.json().catch(()=>({}));if(!res.ok)throw Error(body.error||'Cannot preview consolidation');
  return body;
}
async function consolidateConfirm(group){
  const res=await post('/api/admin/duplicates/consolidate',{
    sha:group.sha,master_id:group.master_id,confirm:'consolidate into master'});
  const body=await res.json().catch(()=>({}));if(!res.ok)throw Error(body.error||'Cannot consolidate this group');
  return body;
}
async function consolidateOne(sha){
  if(consolidationBusy)return;
  try{
    const preview=await consolidatePreview(sha);
    if(preview.active_sessions){flashMsg('#duplicateMsg','This recording is being played. Consolidate after playback stops.',true);return;}
    if(!preview.has_work){flashMsg('#duplicateMsg','Nothing to transfer: references and listening totals are already consolidated.');return;}
    if(!confirm('Consolidate local references into the selected Master?\n\n'+consolidationSummaryText(preview)+'\n\nNO music files will be moved or deleted.'))return;
    consolidationBusy=true;syncConsolidationBulk();
    const done=await consolidateConfirm(preview);
    flashMsg('#duplicateMsg',done.unchanged?'Already consolidated.':'References transferred to the protected Master; no files deleted.');
    consolidationSelected.delete(sha);
    await loadDuplicates();
  }catch(error){flashMsg('#duplicateMsg',error.message,true);}finally{consolidationBusy=false;syncConsolidationBulk();}
}
consolidationBulkButton().onclick=async()=>{
  if(consolidationBusy||!consolidationSelected.size)return;
  const requested=[...consolidationSelected];
  const ready=[],skipped=[];
  consolidationBusy=true;syncConsolidationBulk();
  try{
    // Preview each selected group. One group per request bounds D1 work and
    // leaves unrelated groups untouched if a peer or folder becomes unavailable.
    for(const sha of requested){
      try{const v=await consolidatePreview(sha);
        if(v.active_sessions)skipped.push('Active playback: '+sha.slice(0,12));
        else if(v.has_work)ready.push(v);
        else skipped.push('Already consolidated: '+sha.slice(0,12));
      }catch(error){skipped.push(sha.slice(0,12)+': '+error.message);}
    }
    if(!ready.length){flashMsg('#duplicateMsg','No selected groups eligible for consolidation. '+skipped.join(' | '),true);return;}
    const total=ready.reduce((v,g)=>v+Number(g.summary?.playlist_references||0)+Number(g.summary?.user_playlist_references||0),0);
    if(!confirm(`Bulk consolidate ${ready.length} selected groups into their existing Masters?\n\n${total} local playlist links will be processed. Listening history, counts and reactions also transfer.\n${skipped.length} groups will be skipped.\n\nNO audio will be moved or deleted.\n\nContinue?`))return;
    let completed=0;const errors=[...skipped];
    for(let i=0;i<ready.length;i++){
      const g=ready[i];$('#hashScanMsg').textContent=`Consolidating group ${i+1} of ${ready.length}…`;
      try{await consolidateConfirm(g);completed++;consolidationSelected.delete(g.sha);}
      catch(error){errors.push(g.sha.slice(0,12)+': '+error.message);}
    }
    $('#hashScanMsg').textContent='';
    flashMsg('#duplicateMsg',`${completed} group(s) consolidated; ${errors.length} skipped or failed.`+(errors.length?' '+errors.slice(0,5).join(' | '):''),errors.length>0);
    await loadDuplicates();
  }catch(error){flashMsg('#duplicateMsg',error.message,true);}finally{consolidationBusy=false;syncConsolidationBulk();$('#hashScanMsg').textContent='';}
};

$('#duplicateList').onclick=async e=>{
  const selected=e.target.closest('input[data-consolidation-select]');
  if(selected){const sha=selected.dataset.consolidationSelect;if(selected.checked)consolidationSelected.add(sha);else consolidationSelected.delete(sha);syncConsolidationBulk();return;}
  const individual=e.target.closest('button[data-duplicate-consolidate]');
  if(individual){void consolidateOne(individual.dataset.duplicateConsolidate);return;}
  const master=e.target.closest('button[data-duplicate-master]');
  if(master){
    const id=master.dataset.duplicateMaster,sha=master.dataset.duplicateSha;
    if(!confirm('Keep this verified file as the protected master of its exact SHA-256 group? Other copies will NOT be deleted and their playlist/history references will NOT be transferred yet.'))return;
    master.disabled=true;
    try{
      const r=await post('/api/admin/duplicates/master',{id,sha});
      const data=await r.json().catch(()=>({}));
      flashMsg('#duplicateMsg',r.ok?'Master selected and protected. Existing playlist and listening references remain unchanged.':(data.error||'Could not choose master.'),!r.ok);
      if(r.ok)await loadDuplicates();else master.disabled=false;
    }catch(error){flashMsg('#duplicateMsg',error.message,true);master.disabled=false;}
    return;
  }
  const btn=e.target.closest('button[data-duplicate-delete]');if(!btn)return;
  const id=btn.dataset.duplicateDelete;
  if((await recycleIsEnabled())){
    if(!confirm('Move this verified duplicate into the mounted Recycle Bin? The Master must survive and all references must already be consolidated. No file will be permanently deleted.'))return;
    const r=await post('/api/admin/duplicates/recycle/move',{track_id:id,confirm:'move to recycle bin'});
    const data=await r.json().catch(()=>({}));flashMsg('#duplicateMsg',r.ok?'Duplicate transferred to Recycle Bin.':(data.error||'Recycle refused'),!r.ok);
    if(r.ok){await loadDuplicates();void loadRecycleItems();refresh();}
    return;
  }
  if(!confirm('Permanently delete this exact duplicate from its storage only after verifying a surviving identical copy? Read-only /music files and the last copy are protected. This cannot be undone.'))return;
  const word=prompt('To confirm, type: delete duplicate');if(word!=='delete duplicate')return;
  const r=await fetch('/api/admin/duplicates/'+encodeURIComponent(id),{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({confirm:word})});
  const data=await r.json().catch(()=>({}));flashMsg('#duplicateMsg',r.ok?'Eligible duplicate deleted.':(data.error||'Deletion refused'),!r.ok);
  if(r.ok){await loadDuplicates();refresh();}
};
// v18.4.0f: filename search does not treat numbered file names as proof
// of duplicate content. Every delete re-enters the existing verified backend.
let fileNameRows=[],fileNameNext=null,fileNameBusy=false;
let recycleSort='created_at',recycleDirection='desc',recycleOffset=0,recycleEnabledCached=false;
async function recycleIsEnabled(){return recycleEnabledCached;}
async function loadRecycleSettings(){
  try{
    const r=await fetch('/api/admin/duplicates/recycle/settings',{cache:'no-store'});
    const j=await r.json();if(!r.ok)throw Error(j.error||'Storage status unavailable');
    recycleEnabledCached=j.enabled===true;
    $('#duplicateRecycleEnabled').checked=recycleEnabledCached;
    const storage=j.storage||{};
    $('#duplicateRecycleStatus').textContent=`Mount: ${j.container_path||'/wasp-recycle'} · ${storage.ready?'Ready':storage.reason||'Not configured'} · Authorized writable sources: ${(j.writable_roots||[]).join(', ')||'none'}`;
  }catch(e){$('#duplicateRecycleStatus').textContent=e.message;}
}
async function loadRecycleItems(){
  const tbody=$('#duplicateRecycleRows');if(!tbody)return;
  try{
    const q=new URLSearchParams({sort:recycleSort,direction:recycleDirection,offset:String(recycleOffset)});
    const r=await fetch('/api/admin/duplicates/recycle/items?'+q,{cache:'no-store'}),j=await r.json();
    if(!r.ok)throw Error(j.error||'Cannot list recycled files');
    if(j.storage_warning)flashMsg('#duplicateRecycleMsg',j.storage_warning,true);
    const pending=j.pending||[];
    const note=$('#duplicateRecyclePending');note.hidden=!j.pending_count;note.textContent=j.pending_count?`${j.pending_count} interrupted transfer(s) require inspection. Recover available transferred copies below; never re-run a pending transfer automatically.`:'';
    const viewRows=[...(j.items||[]),...pending];
    tbody.innerHTML=viewRows.length?viewRows.map(item=>`<tr><td>${esc(item.title)}${item.state==='pending'?' <small class="muted">(interrupted transfer)</small>':''}</td><td>${esc(item.artist)}</td><td>${(Number(item.size)||0).toLocaleString()} bytes</td><td><small>${esc(item.original_path)}</small></td><td>${new Date(Number(item.created_at)).toLocaleString()}</td><td><button class="btn ghost" type="button" data-recycle-recover="${esc(item.id)}">Recover</button></td></tr>`).join(''):'<tr><td colspan="6" class="muted">No recycled files in this page.</td></tr>';
    $('#duplicateRecyclePageInfo').textContent=`${j.total} recycled file(s) · showing ${recycleOffset+1}–${Math.min(recycleOffset+(j.items||[]).length,j.total)}`;
    $('#duplicateRecyclePrev').disabled=recycleOffset===0;
    $('#duplicateRecycleNext').disabled=recycleOffset+100>=j.total;
  }catch(e){tbody.innerHTML=`<tr><td colspan="6" class="muted">${esc(e.message)}</td></tr>`;}
}
$('#duplicateRecycleEnabled').onchange=async e=>{
  const checkbox=e.target;checkbox.disabled=true;
  try{
    const r=await fetch('/api/admin/duplicates/recycle/settings',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:checkbox.checked})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to update Recycle Bin');
    flashMsg('#duplicateRecycleMsg',j.enabled?'Recycle Bin enabled. File moves still require authorized writable source mounts.':'Recycle Bin disabled. Previously recycled files remain recoverable.');
    await loadRecycleSettings();await loadDuplicates();
  }catch(err){flashMsg('#duplicateRecycleMsg',err.message,true);await loadRecycleSettings();}
  finally{checkbox.disabled=false;}
};
$('#duplicateRecyclePanel').onclick=async e=>{
  const sort=e.target.closest('[data-recycle-sort]');
  if(sort){const name=sort.dataset.recycleSort;if(recycleSort===name)recycleDirection=recycleDirection==='asc'?'desc':'asc';else{recycleSort=name;recycleDirection=name==='created_at'||name==='size'?'desc':'asc';}recycleOffset=0;await loadRecycleItems();return;}
  const btn=e.target.closest('[data-recycle-recover]');if(!btn)return;
  if(!confirm('Recover this exact file to its original folder? An existing file will NEVER be overwritten.'))return;
  btn.disabled=true;
  try{
    const res=await post('/api/admin/duplicates/recycle/recover',{id:btn.dataset.recycleRecover,confirm:'recover'});
    const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error||'Recovery failed');
    flashMsg('#duplicateRecycleMsg','File restored. WASP is re-indexing the original music folder.');await loadRecycleItems();
  }catch(error){flashMsg('#duplicateRecycleMsg',error.message,true);btn.disabled=false;}
};
$('#duplicateRecyclePrev').onclick=()=>{recycleOffset=Math.max(0,recycleOffset-100);loadRecycleItems();};
$('#duplicateRecycleNext').onclick=()=>{recycleOffset+=100;loadRecycleItems();};
function duplicateView(which){
  const files=which==='filename',recycle=which==='recycle';
  $('#duplicateExactPanel').hidden=files||recycle;
  $('#duplicateRecyclePanel').hidden=!recycle;
  $('#duplicateFilenamePanel').hidden=!files;
  $('#duplicateExactTab').classList.toggle('active',!files&&!recycle);
  $('#duplicateRecycleTab').classList.toggle('active',recycle);
  $('#duplicateRecycleTab').setAttribute('aria-selected',String(recycle));
  $('#duplicateFilenameTab').classList.toggle('active',files);
  $('#duplicateExactTab').setAttribute('aria-selected',String(!files&&!recycle));
  $('#duplicateFilenameTab').setAttribute('aria-selected',String(files));
  if(files&&$('#duplicateFilenameQuery').value.trim().length>=2&&!fileNameRows.length)void loadFileNameDuplicates();
  if(recycle){void loadRecycleSettings();void loadRecycleItems();}
}
$('#duplicateExactTab').onclick=()=>duplicateView('exact');
$('#duplicateFilenameTab').onclick=()=>duplicateView('filename');
$('#duplicateRecycleTab').onclick=()=>duplicateView('recycle');
async function loadFileNameDuplicates(more=false){
  if(fileNameBusy)return;
  const q=$('#duplicateFilenameQuery').value.trim(),result=$('#duplicateFilenameResults');
  if(q.length<2){$('#duplicateFilenameMsg').textContent='Enter at least two filename characters.';return;}
  fileNameBusy=true;$('#duplicateFilenameSearch').disabled=true;
  $('#duplicateFilenameMore').disabled=true;
  try{
    const r=await fetch('/api/admin/duplicates/filenames?q='+encodeURIComponent(q)+(more&&fileNameNext!=null?'&offset='+fileNameNext:''),{cache:'no-store'});
    const j=await r.json();if(!r.ok)throw Error(j.error||'Filename lookup failed');
    if(!more)fileNameRows=[];
    fileNameRows.push(...(j.items||[]));fileNameNext=j.next_offset;
    result.innerHTML=fileNameRows.length?`<table><thead><tr><th>Stored file name</th><th>Exact SHA-256 copies</th><th>Size</th><th>Action</th></tr></thead><tbody>${fileNameRows.map(i=>`<tr class="${Number(i.copies)<=1?'filename-unique':'filename-copy'}" data-filename-id="${esc(i.id)}"><td><b>${esc(i.filename)}</b>${i.is_master?'<span class="duplicate-master-flag">★ Master</span>':''}<small class="muted filename-path">${esc(i.source_path)}</small><small class="muted">${esc(i.title||'')} · ${esc(i.artist||'')}</small></td><td>${Number(i.copies)||0}${Number(i.copies)<=1?' · no duplicate':''}</td><td>${(Number(i.size)||0).toLocaleString()} bytes</td><td><button type="button" class="btn danger" data-filename-delete="${esc(i.id)}" ${i.can_delete&&!recycleOn?'':'disabled'} title="${esc(i.reason||'Delete verified extra copy')}">Delete</button>${i.reason?`<small class="muted filename-reason">${esc(i.reason)}</small>`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="muted">No scanned filenames match this search.</p>';
    const recycleOn=await recycleIsEnabled();
    const eligible=fileNameRows.filter(x=>x.can_delete).length;
    $('#duplicateFilenameSummary').textContent=`${fileNameRows.length} matching files (${eligible} currently eligible for deletion, ${fileNameRows.filter(x=>x.copies<=1).length} without exact duplicates). Only results shown here are considered.`;
    $('#duplicateFilenameBulk').disabled=recycleOn||eligible===0;
    $('#duplicateFilenameMore').hidden=fileNameNext==null;
    $('#duplicateFilenameMsg').textContent=recycleOn?'Recycle Bin enabled: use Exact duplicates to select a Master and move a verified folder copy. Filename-only deletion is disabled.':'Deleting a copy is permanent. A SHA-256-identical survivor is required and checked again by the server.';
  }catch(error){$('#duplicateFilenameMsg').textContent=error.message;}
  finally{fileNameBusy=false;$('#duplicateFilenameSearch').disabled=false;$('#duplicateFilenameMore').disabled=false;}
}
$('#duplicateFilenameSearch').onclick=()=>loadFileNameDuplicates(false);
$('#duplicateFilenameQuery').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();loadFileNameDuplicates(false);}});
$('#duplicateFilenameMore').onclick=()=>loadFileNameDuplicates(true);
async function deleteFilenameMatches(ids){
  if(fileNameBusy||!ids.length)return;
  if(!confirm(`Permanently delete up to ${ids.length} selected verified duplicate file(s)? Files without surviving exact copies, referenced tracks and read-only folders remain protected. This cannot be undone.`))return;
  const typed=prompt('To delete these files, type: confirm');
  if(typed!=='confirm')return;
  fileNameBusy=true;$('#duplicateFilenameBulk').disabled=true;$('#duplicateFilenameSearch').disabled=true;
  const msg=$('#duplicateFilenameMsg');let removed=0,failed=[];
  try{
    for(let i=0;i<ids.length;i++){
      msg.textContent=`Checking and deleting ${i+1} / ${ids.length}… ${removed} deleted.`;
      try{
        const r=await fetch('/api/admin/duplicates/'+encodeURIComponent(ids[i]),{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({confirm:'delete duplicate'})});
        const j=await r.json().catch(()=>({}));
        if(!r.ok)throw Error(j.error||'Deletion refused');removed++;
      }catch(error){failed.push(ids[i]+': '+error.message);}
    }
    await loadDuplicates();
    // Clear the lock before refreshing; refresh itself reacquires it.
  }finally{fileNameBusy=false;$('#duplicateFilenameSearch').disabled=false;}
  await loadFileNameDuplicates(false);
  msg.textContent=`${removed} duplicate file(s) deleted${failed.length?'; '+failed.length+' refused ('+failed.slice(0,3).join('; ')+')':''}. Advice: refresh the affected Music Folders, then run a fresh SHA-256 scan before another cleanup. Playback uses the remaining indexed copies; any broken playlist reference should be repaired under Collection → Location.`;
  refresh();
}
$('#duplicateFilenameResults').onclick=e=>{
  const b=e.target.closest('[data-filename-delete]');if(!b)return;
  const eligible=fileNameRows.find(x=>x.id===b.dataset.filenameDelete&&x.can_delete);
  if(eligible)deleteFilenameMatches([eligible.id]);
};
$('#duplicateFilenameBulk').onclick=()=>deleteFilenameMatches(fileNameRows.filter(x=>x.can_delete).map(x=>x.id));

setInterval(()=>{if(location.hash.startsWith('#duplicates'))loadDuplicates();},12000);
setInterval(()=>{if(location.hash.startsWith('#collection/music-folders'))void loadDockerMusicFolders();},2500);

// Low-frequency polling for outstanding publishing requests; no user addresses are exposed.
setInterval(pollAdminPublishRequests,30000);

// WASP v18.1.5 — temporary Windows npm metadata source. The route is
// implemented only by the local Node proxy, never by Cloudflare or Docker.
let pcScanActive=false,pcScanLoading=false;
async function readPcScan(){if(pcScanLoading)return;pcScanLoading=true;
 try{const r=await fetch('/api/admin/pc-source/status',{cache:'no-store'});if(!r.ok)return;const d=await r.json();if(!d.local_pc)return;
  $('#pcMetadataSourcePanel').classList.remove('hidden');if(document.activeElement!==$('#pcMusicPath')&&!$('#pcMusicPath').value)$('#pcMusicPath').value=d.folder||'';
  const s=d.scan||{},total=s.discovered||0,done=s.processed||0;$('#pcScanProgress').value=total?Math.round(100*done/total):0;
  pcScanActive=s.state==='running';$('#pcScanNow').disabled=pcScanActive;
  $('#pcScanProgressText').textContent=`${s.state||'idle'} · ${done.toLocaleString()} / ${total.toLocaleString()} MP3 files processed · ${s.changed||0} changed · ${s.skipped||0} unchanged · ${s.errors||0} errors · ${(d.entries||0).toLocaleString()} indexed`;
  if(s.lastError)$('#pcScanMessage').textContent=s.lastError;
 }catch{}finally{pcScanLoading=false;}
}
$('#pcScanNow').onclick=async()=>{const folder=$('#pcMusicPath').value.trim();if(!folder){$('#pcScanMessage').textContent='Enter an absolute Windows folder path, e.g. D:\\MUSIC.';return;}
 if(!confirm('Scan this folder read-only and update the local Picard metadata catalogue? No MP3s will be uploaded or modified.'))return;
 $('#pcScanMessage').textContent='Starting read-only metadata scan…';try{const r=await post('/api/admin/pc-source/scan',{folder});const d=await r.json();if(!r.ok)throw Error(d.error||'Scan failed');$('#pcScanMessage').textContent='Scan started. Keep the PC app running until complete.';await readPcScan();}catch(e){$('#pcScanMessage').textContent=e.message;}
};
void readPcScan();setInterval(()=>{if(pcScanActive||location.hash.startsWith('#collection'))void readPcScan();},1800);

// Administrator-only metadata pull: secrets and peer URLs are validated on the
// server, never stored in browser storage or accepted from arbitrary user URLs.
let metadataBankSources=[],metadataBankOffset=0,metadataBankBusy=false,metadataBankLastBatch='',metadataBankCurrentSource='';
const bankMessage=(message,error=false)=>{const el=$('#metadataBankStatus');el.textContent=message;el.classList.toggle('err',error);};
async function bankApi(route,body){const r=body===undefined?await fetch('/api/admin/metadata-bank/'+route,{cache:'no-store'}):await post('/api/admin/metadata-bank/'+route,body);return metadataResponse(r);}
async function loadBankSources(){const root=$('#metadataBankSources'),selectAll=$('#metadataBankSelectAll');
 root.replaceChildren();selectAll.textContent='Select all sources';const loading=document.createElement('p');loading.className='muted';loading.textContent='Loading configured metadata sources…';root.append(loading);selectAll.disabled=true;
 try{const r=await bankApi('sources');metadataBankSources=r.sources||[];root.replaceChildren();
  if(!metadataBankSources.length){const note=document.createElement('p');note.className='muted';note.textContent='No authorized metadata source configured. Connected music peers do not automatically grant metadata access. Configure the PC metadata feed URL and read-only token in this deployment’s private server settings: WASP_METADATA_SOURCE_URL and WASP_METADATA_PULL_TOKEN (or WASP_METADATA_SOURCES_JSON).';root.append(note);bankMessage('No metadata sources configured. Existing music and metadata are unchanged.');return;}
  for(const s of metadataBankSources){const label=document.createElement('label');label.className='metadata-bank-source-choice';const input=document.createElement('input');input.type='checkbox';input.value=s.url;input.dataset.bankSource='1';const span=document.createElement('span');const title=document.createElement('strong');title.textContent=s.name;const detail=document.createElement('small');detail.textContent=s.url;span.append(title,detail);label.append(input,span);root.append(label);}
  if(metadataBankSources.length===1)root.querySelector('input').checked=true;
  selectAll.disabled=false;bankMessage(`${metadataBankSources.length} authorized metadata source${metadataBankSources.length===1?'':'s'} ready. Select sources to pull; no changes are applied without review.`);
 }catch(e){root.replaceChildren();const note=document.createElement('p');note.className='err';note.textContent='Unable to load metadata sources: '+e.message;root.append(note);metadataBankSources=[];bankMessage(e.message,true);}}
const bankSelected=()=>[...document.querySelectorAll('[data-bank-source]:checked')].map(e=>e.value);
$('#metadataBankSelectAll').onclick=()=>{const inputs=[...document.querySelectorAll('[data-bank-source]')];const next=!inputs.every(e=>e.checked);for(const input of inputs)input.checked=next;$('#metadataBankSelectAll').textContent=next?'Clear selection':'Select all sources';};
$('#metadataBankRefresh').onclick=()=>void loadBankSources();void loadBankSources();
async function runBankRematch(source,{quiet=false}={}){
 if(!source)return {processed:0,matched:0,review:0};
 let cursor=0,processed=0,matched=0,review=0,steps=0;
 // Pages always advance through pending records; manually assigned and applied
 // entries are excluded by the server. Reopening the page is safe.
 while(true){const d=await bankApi('rematch',{source,after:cursor});
  processed+=d.processed||0;matched+=d.matched||0;review+=d.review||0;steps++;
  if(d.cursor<=cursor||!d.more)break;
  cursor=d.cursor;
  if(steps%20===0)await new Promise(resolve=>setTimeout(resolve,0));
  if(steps>100000)throw Error('Rematch safety limit reached');
  if(!quiet)bankMessage(`Rematching ${source}: ${processed.toLocaleString()} pending records checked · ${matched} new exact audio matches · ${review} review candidates. You can leave this page and resume later.`);
 }
 bankMessage(`Rematch complete: ${processed.toLocaleString()} pending records checked · ${matched} new exact audio matches · ${review} review candidates. Nothing was applied.`);
 return {processed,matched,review};
}
$('#metadataBankRematch').onclick=async()=>{if(metadataBankBusy)return;const sources=bankSelected();if(!sources.length){bankMessage('Select a metadata source to rematch.',true);return;}
 metadataBankBusy=true;$('#metadataBankRematch').disabled=true;
 try{for(const source of sources){metadataBankCurrentSource=source;await runBankRematch(source);}metadataBankOffset=0;await reviewBank();}
 catch(e){bankMessage('Rematch stopped: '+e.message+'. Pending entries are preserved. Click Rematch again to retry.',true);}
 finally{metadataBankBusy=false;$('#metadataBankRematch').disabled=false;}
};
$('#metadataBankFingerprint').onclick=async()=>{if(metadataBankBusy)return;metadataBankBusy=true;const btn=$('#metadataBankFingerprint');btn.disabled=true;
 try{let s=await bankApi('fingerprints/status');if(!confirm(`Prepare exact audio-content fingerprints for ${s.remaining} locally hosted songs? WASP will read its existing audio internally in bounded batches. No MP3s will be uploaded or changed.`))return;
  const total=Number(s.total)||0;while(s.remaining){const d=await bankApi('fingerprints',{});if(d.remaining>=s.remaining&&!d.processed)break;s={...s,remaining:d.remaining};$('#metadataBankProgress').value=total?Math.round(100*(total-d.remaining)/total):100;bankMessage(`Audio identity index: ${total-d.remaining} / ${total} tracks prepared${d.reason?' · '+d.reason:''}. Keep this tab open to continue.`);}
  const sources=bankSelected();if(sources.length){for(const source of sources){metadataBankCurrentSource=source;await runBankRematch(source);}metadataBankOffset=0;await reviewBank();}
  else bankMessage('Local audio identity preparation complete. Select a source and click Rematch staged metadata; no new PC pull is necessary.');
 }catch(e){bankMessage(e.message,true);}finally{btn.disabled=false;metadataBankBusy=false;}}
$('#metadataBankPull').onclick=async()=>{if(metadataBankBusy)return;const sources=bankSelected();if(!sources.length){bankMessage('Select at least one configured source.',true);return;}
 if(!confirm('Manually fetch new Picard metadata from the selected sources and stage differences for review? Previously staged records will be preserved. No existing tracks will be changed.'))return;
 metadataBankBusy=true;$('#metadataBankPull').disabled=true;$('#metadataBankProgress').value=0;let total=0,checked=0;
 try{for(let i=0;i<sources.length;i++){const source=sources[i];const fullScan=$('#metadataBankFullSync').checked;const progress=fullScan?{cursor:0}:await bankApi('pull/progress?source='+encodeURIComponent(source));let cursor=Number(progress.cursor)||0,iterations=0,batchSize=2;
  bankMessage(`${fullScan?'Rechecking':'Resuming'} ${source} after source sequence ${cursor}. Previously staged metadata is preserved.`);
  do{let d;try{d=await bankApi('pull',{source,cursor,batch_size:batchSize});}
   catch(e){if(batchSize>1&&/HTTP 503|1102|CPU time limit|resource limit/i.test(e.message||'')){batchSize=1;bankMessage('Cloudflare resource limit: reducing this pull to one metadata record per request and retrying safely.');d=await bankApi('pull',{source,cursor,batch_size:1});}else throw e;}total+=d.staged||0;checked+=d.count||0;const next=Number(d.cursor);if(next<cursor||(!d.count&&d.more))throw Error('Source did not advance its cursor');cursor=next;iterations++;bankMessage(`Pulling ${source}: ${checked.toLocaleString()} new source records examined · ${total} differences staged · resume sequence ${cursor}…`);$('#metadataBankProgress').value=Math.min(98,Math.round((i+0.9)/sources.length*100));if(!d.more)break;if(iterations>100000)throw Error('Page safety limit reached');}while(true);
  metadataBankCurrentSource=source;}
 $('#metadataBankProgress').value=100;bankMessage(`Pull complete: ${total} new or changed entries staged. Existing staged records were kept. Click Rematch staged metadata if audio fingerprints were prepared later.`);metadataBankOffset=0;await reviewBank();
 }catch(e){bankMessage('Pull stopped: '+e.message+'. Earlier staged entries are preserved. Retry resumes from the last staged sequence.',true);}finally{metadataBankBusy=false;$('#metadataBankPull').disabled=false;}}
function bankDataList(){let list=$('#metadataBankTrackOptions');if(!list){list=document.createElement('datalist');list.id='metadataBankTrackOptions';$('#metadataBankReview').append(list);}list.replaceChildren();for(const t of (window.__tracks||[]).slice(0,2000)){const opt=document.createElement('option');opt.value=t.id;opt.label=`${t.title} · ${t.artist}`;list.append(opt);}}
async function bankHistory(){if(!metadataBankCurrentSource)return;try{const r=await bankApi('history?source='+encodeURIComponent(metadataBankCurrentSource));const sel=$('#metadataBankHistory'),current=sel.value;sel.replaceChildren(new Option('Previous applied batches…',''));
  for(const b of r.batches||[]){const date=new Date(b.applied_at).toLocaleString();const option=new Option(`${date} · ${b.total} tracks · ${b.undone||0} restored`,b.batch_id);sel.add(option);}sel.value=metadataBankLastBatch||current||'';
 }catch{}}
async function reviewBank(){const source=metadataBankCurrentSource||bankSelected()[0];if(!source){bankMessage('Choose a metadata source first.');return;}metadataBankCurrentSource=source;
 try{const d=await bankApi('pending?source='+encodeURIComponent(source)+'&offset='+metadataBankOffset);$('#metadataBankReview').classList.remove('hidden');$('#metadataBankReviewStats').textContent=`${d.count} unapplied metadata records · ${d.audio_matches} exact audio matches · ${d.review} require confirmation · ${d.unresolved} unmatched or ambiguous.`;
 const box=$('#metadataBankRows');box.replaceChildren();bankDataList();if(!d.items.length){const p=document.createElement('p');p.className='muted';p.textContent='No pending items on this page. Return to earlier results or pull changed metadata.';box.append(p);}for(const entry of d.items){const t=entry.tags||{},div=document.createElement('div');div.className='metadata-bank-item';
 div.innerHTML=`<label><input type="checkbox" data-bank-approve="${esc(entry.entry_id)}" ${['audio','manual'].includes(entry.match_type)?'':'disabled'}> <b>${esc(t.title||'Untitled')}</b> · ${esc(t.artist||'Unknown artist')} <span class="muted">${esc(t.album||'')} · ${esc(entry.match_type)}</span></label><p class="muted">Current: ${esc(entry.old_title||'No match')} · ${esc(entry.old_artist||'')} · ${esc(entry.old_album||'')}<br>Picard: ${esc(t.title)} · ${esc(t.artist)} · ${esc(t.album)} · ${esc((t.genre||[]).join('; '))}</p><label class="muted">Existing WASP track ID <input type="text" list="metadataBankTrackOptions" data-bank-target="${esc(entry.entry_id)}" placeholder="Choose an existing track" value="${esc(entry.track_id||'')}" spellcheck="false" style="max-width:360px"></label> <button type="button" class="btn ghost" data-bank-match="${esc(entry.entry_id)}">Confirm manual match</button>`;
 box.append(div);}$('#metadataBankNext').disabled=metadataBankOffset+40>=d.count;void bankHistory();
 }catch(e){bankMessage(e.message,true);}}
$('#metadataBankPreview').onclick=()=>{metadataBankOffset=0;void reviewBank();};$('#metadataBankNext').onclick=()=>{metadataBankOffset+=40;void reviewBank();};
$('#metadataBankRows').onclick=async e=>{const btn=e.target.closest('[data-bank-match]');if(!btn)return;const id=btn.dataset.bankMatch;const target=$('#metadataBankRows').querySelector(`[data-bank-target="${CSS.escape(id)}"]`)?.value.trim();if(!target){bankMessage('Enter an existing WASP track ID.',true);return;}
 if(!confirm('Manually match this Picard entry to WASP track '+target+'? Verify they are the same recording before proceeding.'))return;
 try{await bankApi('assign',{source:metadataBankCurrentSource,entry_id:id,track_id:target,confirm:'match manually'});bankMessage('Manual match saved for review. No track metadata has changed.');await reviewBank();}catch(error){bankMessage(error.message,true);}}
$('#metadataBankApply').onclick=async()=>{if(metadataBankBusy)return;const ids=[...$('#metadataBankRows').querySelectorAll('[data-bank-approve]:checked')].map(e=>e.dataset.bankApprove).slice(0,20);if(!ids.length){bankMessage('Select exact audio matches or confirmed manual matches.',true);return;}
 if(prompt(`Apply corrected Picard title, artist, album, track number and additional saved tags to ${ids.length} existing WASP tracks? To confirm, type: apply metadata`)!=='apply metadata')return;
 metadataBankBusy=true;try{const d=await bankApi('apply',{source:metadataBankCurrentSource,ids,confirm:'apply metadata'});metadataBankLastBatch=d.batch_id||'';bankMessage(`Applied ${d.applied} track updates. Audio, playlists and reactions remain unchanged. Undo batch: ${metadataBankLastBatch||'none'}`);await refresh();await reviewBank();}catch(e){bankMessage(e.message,true);}finally{metadataBankBusy=false;}}
$('#metadataBankUndo').onclick=async()=>{const batch=$('#metadataBankHistory').value||metadataBankLastBatch||prompt('Enter the metadata batch ID to restore:');if(!batch)return;if(prompt('Restore the previous metadata for this batch? To confirm, type: undo metadata')!=='undo metadata')return;
 try{const d=await bankApi('undo',{batch_id:batch,confirm:'undo metadata'});bankMessage(`Rolled back ${d.undone} tracks; ${d.conflicts} were changed afterward and were not overwritten.`);await refresh();await reviewBank();}catch(e){bankMessage(e.message,true);}}

// Optional BioScrapper integration (administrator-only configuration API).
async function loadBioSettings(){
 const status=$('#bioStatus');
 try{const r=await fetch('/api/bioscrapper/admin/config',{cache:'no-store'});if(!r.ok)throw Error('Administrator login required');const cfg=await r.json();
   $('#bioEnable').checked=!!cfg.enabled;$('#bioServer').value=cfg.url||'';$('#bioPriority').value=cfg.priority||'bioscrapper';
   $('#bioReadKey').value='';$('#pollenSyncKey').value='';$('#bioRemoveKey').checked=false;
   $('#bioKeyHint').textContent=cfg.key_configured?'Existing API key configured ('+(cfg.key_source==='saved'?'saved in WASP':'legacy environment')+'). Leave blank to retain it.':'No key saved yet. Paste the read-only key from PollenForager → API Access.';
   status.textContent=cfg.key_configured?'Read API key ready.':'Add a read API key to enable integration.';
 }catch(e){status.textContent=e.message;}
}
$('#bioSave').onclick=async()=>{
 const status=$('#bioStatus');status.textContent='Saving PollenForager settings…';
 try{const r=await post('/api/bioscrapper/admin/config',{enabled:$('#bioEnable').checked,url:$('#bioServer').value.trim(),priority:$('#bioPriority').value,api_key:$('#bioReadKey').value.trim(),remove_api_key:$('#bioRemoveKey').checked,sync_key:$('#pollenSyncKey').value.trim()},'PUT');
 const data=await r.json();if(!r.ok)throw Error(data.error||'Save failed');$('#bioReadKey').value='';$('#pollenSyncKey').value='';$('#bioRemoveKey').checked=false;
 status.textContent='Saved. '+(data.key_configured?'API key configured.':'No API key configured.');await loadBioSettings();}
 catch(e){status.textContent=e.message;}
};
$('#bioTest').onclick=async()=>{
 const status=$('#bioStatus');status.textContent='Testing PollenForager connection…';
 try{const r=await fetch('/api/bioscrapper/admin/test',{cache:'no-store'});const d=await r.json();status.textContent=d.ok?'Connection succeeded.':'Connection failed: '+(d.reason||'Unknown error');}
 catch(e){status.textContent='Connection failed: '+e.message;}
};

$('#bioKeyReveal').onclick=()=>{const el=$('#bioReadKey'),shown=el.type==='text';el.type=shown?'password':'text';$('#bioKeyReveal').textContent=shown?'Show':'Hide';};


// v18.9.7b — separate Artist Merge Manager with a catalogue-backed credit picker.
// No music/playlist/track records are modified by the merge workflow.
let pollenMergePreview=[],pollenSelectedMasterId='',pollenMergeLoaded=false,pollenMergePending=null;
const pollenMergeChosen=new Set(),pollenMergeExtras=new Map(),pollenMergeArea=$('#pollenMergeRows'),pollenMergeMessage=$('#pollenMergeStatus');
let pollenSearchTimer=null,pollenSearchAbort=null,pollenSearchMatches=[];
const pollenAliasKey=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
const pollenText=value=>esc(String(value??''));
const pollenSafeArt=name=>artistArt(String(name||'').trim());
async function getPollenMerge(path){const r=await fetch(path,{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;}
function pollenGroup(id){return pollenMergePreview.find(g=>g.master_artist_id===id);}
function pollenGroupExtras(id){return pollenMergeExtras.get(id)||[];}
function pollenGroupAllAliases(g){return [...new Set([...(g.wasp_aliases||[]),...pollenGroupExtras(g.master_artist_id)].map(x=>String(x||'').trim()).filter(Boolean))];}
function pollenPopulate(groups,applied=[],enabled=false){
 pollenMergePreview=Array.isArray(groups)?groups:[];
 pollenMergeChosen.clear();pollenMergeExtras.clear();
 for(const saved of applied){
   if(!pollenGroup(saved.master_artist_id))continue;
   pollenMergeChosen.add(saved.master_artist_id);
   const fromSource=new Set((pollenGroup(saved.master_artist_id).wasp_aliases||[]).map(pollenAliasKey));
   pollenMergeExtras.set(saved.master_artist_id,(saved.wasp_aliases||[]).filter(name=>!fromSource.has(pollenAliasKey(name))));
 }
 $('#pollenMergeEnable').checked=!!enabled;
 if(!pollenGroup(pollenSelectedMasterId))pollenSelectedMasterId=applied.find(x=>pollenGroup(x.master_artist_id))?.master_artist_id||groups[0]?.master_artist_id||'';
 pollenMergeRender();
}
function pollenMergeRender(){
 const query=pollenAliasKey($('#pollenMasterSearch').value);
 const groups=pollenMergePreview.filter(g=>!query||[g.master_name,g.primary_wasp_name,...(g.wasp_aliases||[])].some(x=>pollenAliasKey(x).includes(query)));
 pollenMergeArea.innerHTML=groups.length?groups.slice(0,72).map(g=>{
   const selected=pollenMergeChosen.has(g.master_artist_id),active=pollenSelectedMasterId===g.master_artist_id;
   const name=g.primary_wasp_name||g.master_name;
   return `<div class="pollen-master-card${active?' is-current':''}" data-pollen-master-card="${pollenText(g.master_artist_id)}">
     <button class="pollen-master-pick" type="button" data-pollen-select="${pollenText(g.master_artist_id)}" aria-pressed="${active}">
       <span class="pollen-master-avatar"><img src="${pollenText(pollenSafeArt(name))}" loading="lazy" alt="" ></span>
       <strong>${pollenText(g.master_name)}</strong>
       <small class="muted">${(g.wasp_aliases||[]).length+pollenGroupExtras(g.master_artist_id).length} artist credits</small>
     </button>
     <label class="pollen-master-checkbox"><input type="checkbox" data-pollen-approved="${pollenText(g.master_artist_id)}" ${selected?'checked':''}> Include this master</label>
   </div>`;}).join(''):`<p class="muted">${pollenMergePreview.length?'No matching master profile. Try another name.':'Load profiles from PollenForager to begin.'}</p>`;
 $('#pollenMergeEditor').classList.toggle('hidden',!pollenGroup(pollenSelectedMasterId));
 pollenRenderSelected();
}
function pollenRenderSelected(){
 const g=pollenGroup(pollenSelectedMasterId);if(!g)return;
 $('#pollenSelectedMaster').innerHTML=`<img src="${pollenText(pollenSafeArt(g.primary_wasp_name||g.master_name))}" loading="lazy" alt=""><div><small class="muted">SELECTED MASTER ARTIST</small><h2>${pollenText(g.master_name)}</h2><small class="muted">${pollenText(g.master_artist_id)} · Source: ${pollenText(g.primary_wasp_name||'PollenForager')}</small></div>`;
 const base=new Set((g.wasp_aliases||[]).map(pollenAliasKey));
 const aliases=pollenGroupAllAliases(g);
 $('#pollenSelectedAliases').innerHTML=aliases.length?aliases.map(name=>{
   const extra=g.manual?pollenAliasKey(name)!==pollenAliasKey(g.primary_wasp_name):!base.has(pollenAliasKey(name));return `<div class="pollen-alias-card"><img src="${pollenText(pollenSafeArt(name))}" loading="lazy" alt=""><div><strong>${pollenText(name)}</strong><small class="muted">${extra?'Added WASP credit':g.manual?'WASP master credit':'PollenForager approved credit'}</small></div>${extra?`<button class="btn ghost" type="button" data-pollen-remove="${pollenText(name)}" aria-label="Remove ${pollenText(name)}">Remove</button>`:''}</div>`;
 }).join(''):'<p class="muted">No credits have been assigned yet.</p>';
 pollenRenderMatches();
}
function pollenRenderMatches(){
 const g=pollenGroup(pollenSelectedMasterId);if(!g)return;
 const aliases=new Set(pollenGroupAllAliases(g).map(pollenAliasKey));
 const conflict=new Map();for(const other of pollenMergePreview){
   if(other.master_artist_id===g.master_artist_id||!pollenMergeChosen.has(other.master_artist_id))continue;
   for(const name of pollenGroupAllAliases(other))if(!/(?:\s(?:&|and|x|feat\.?|ft\.?|featuring|with)\s|\s[+×]\s|\s\/\s)/i.test(name))conflict.set(pollenAliasKey(name),other.master_name);
 }
 $('#pollenArtistResults').innerHTML=pollenSearchMatches.length?pollenSearchMatches.map((entry,i)=>{
   const inGroup=aliases.has(pollenAliasKey(entry.name)),belongs=conflict.get(pollenAliasKey(entry.name));
   return `<div class="pollen-credit-result"><img src="${pollenText(pollenSafeArt(entry.name))}" loading="lazy" alt=""><div><strong>${pollenText(entry.name)}</strong><small class="muted">${Number(entry.local_songs||0).toLocaleString()} local · ${Number(entry.peer_songs||0).toLocaleString()} cached peer songs${belongs?' · Assigned to '+pollenText(belongs):''}</small></div><button type="button" class="btn ${inGroup?'ghost':''}" data-pollen-add="${i}" ${inGroup||belongs?'disabled':''}>${inGroup?'Added':belongs?'Assigned elsewhere':'Add artist'}</button></div>`;
 }).join(''):'<p class="muted">Type at least two characters to search saved WASP and HIVE artist credits.</p>';
}
async function pollenSearchArtists(){
 const q=$('#pollenArtistSearch').value.trim();
 if(pollenSearchAbort)pollenSearchAbort.abort();pollenSearchMatches=[];
 if(q.length<2){pollenRenderMatches();return;}
 const current=new AbortController();pollenSearchAbort=current;
 $('#pollenArtistResults').innerHTML='<p class="muted">Searching indexed local and cached peer artists…</p>';
 try{
   const r=await fetch('/api/bioscrapper/admin/artist-search?q='+encodeURIComponent(q),{signal:current.signal,cache:'no-store'}),d=await r.json();
   if(!r.ok)throw Error(d.error||'Search unavailable');
   if(pollenSearchAbort!==current)return;
   pollenSearchMatches=d.items||[];pollenRenderMatches();
   if(!pollenSearchMatches.length)$('#pollenArtistResults').innerHTML='<p class="muted">No indexed artist credits match that search. Try an exact artist name or collaboration credit.</p>';
 }catch(e){if(e.name!=='AbortError'&&pollenSearchAbort===current)$('#pollenArtistResults').textContent=e.message;}
}
$('#pollenMasterSearch').addEventListener('input',pollenMergeRender);
$('#pollenMergeRows').addEventListener('click',e=>{
 const btn=e.target.closest('[data-pollen-select]');if(!btn)return;
 pollenSelectedMasterId=btn.dataset.pollenSelect;
 if(pollenSearchAbort)pollenSearchAbort.abort();
 // Selecting a master for review is not the same as approving it for merging.
 pollenSearchMatches=[];$('#pollenArtistSearch').value='';pollenMergeRender();
});
$('#pollenMergeRows').addEventListener('change',e=>{
 const input=e.target.closest('[data-pollen-approved]');if(!input)return;
 if(input.checked)pollenMergeChosen.add(input.dataset.pollenApproved);else pollenMergeChosen.delete(input.dataset.pollenApproved);
 pollenMergeRender();
});
$('#pollenArtistSearch').addEventListener('input',()=>{clearTimeout(pollenSearchTimer);pollenSearchTimer=setTimeout(()=>void pollenSearchArtists(),320);});
$('#pollenArtistResults').addEventListener('click',e=>{
 const btn=e.target.closest('[data-pollen-add]');if(!btn||btn.disabled)return;
 const g=pollenGroup(pollenSelectedMasterId),entry=pollenSearchMatches[Number(btn.dataset.pollenAdd)];if(!g||!entry)return;
 const names=new Set(pollenGroupAllAliases(g).map(pollenAliasKey));
 if(!names.has(pollenAliasKey(entry.name))){
   pollenMergeExtras.set(g.master_artist_id,[...pollenGroupExtras(g.master_artist_id),entry.name]);
   pollenMergeChosen.add(g.master_artist_id);
 }
 pollenMergeRender();
});
$('#pollenSelectedAliases').addEventListener('click',e=>{
 const btn=e.target.closest('[data-pollen-remove]');if(!btn)return;
 const id=pollenSelectedMasterId,remove=pollenAliasKey(btn.dataset.pollenRemove);
 const group=pollenGroup(id);
 if(group?.manual){group.wasp_aliases=(group.wasp_aliases||[]).filter(name=>pollenAliasKey(name)!==remove);}
 else pollenMergeExtras.set(id,pollenGroupExtras(id).filter(name=>pollenAliasKey(name)!==remove));
 pollenMergeRender();
});
async function pollenLoadApplied(){
 try{const d=await getPollenMerge('/api/bioscrapper/admin/merge-config');
   pollenPopulate(d.items||[],d.items||[],!!d.enabled);pollenMergeMessage.textContent=`${(d.items||[]).length} locally approved master profile(s). Load PollenForager profiles to discover more.`;
   return d;
 }catch(e){pollenMergeMessage.textContent=e.message;throw e;}
}
async function pollenLoadRemote(){
 pollenMergeMessage.textContent='Loading master artists from PollenForager…';
 try{const d=await getPollenMerge('/api/bioscrapper/admin/merge-preview');
   const enabled=$('#pollenMergeEnable').checked;
   const local=pollenMergePreview.filter(g=>g.manual);
   pollenPopulate([...d.items.filter(g=>!local.some(l=>l.master_artist_id===g.master_artist_id)),...local],d.applied||[],enabled);
   pollenMergeMessage.textContent=`${(d.items||[]).length} published master profiles available. Select a master, search artists, then review and apply.`;
 }catch(e){pollenMergeMessage.textContent=e.message;}
}
async function loadMergeManager(){
 if(pollenMergeLoaded)return;
 if(pollenMergePending)return pollenMergePending;
 pollenMergePending=(async()=>{
   try{await pollenLoadApplied();}catch{}
   if($('#bioEnable')?.checked){await pollenLoadRemote();}pollenMergeLoaded=true;
 })().finally(()=>{pollenMergePending=null;});
 return pollenMergePending;
}
// v18.9.7c — catalogue-backed WASP-only master creation, saved immediately.
// Search reads the existing cached catalogue, never initiates a fresh scan.
let waspMasterMatches=[],waspMasterChosen=null,waspMasterActive=-1,waspMasterTimer=null,waspMasterAbort=null;
const waspMasterInput=$('#waspNewMasterName'),waspMasterList=$('#waspMasterSuggestions'),waspMasterHint=$('#waspMasterHint');
function waspMasterClose(){
 waspMasterList.classList.add('hidden');waspMasterInput.setAttribute('aria-expanded','false');
 waspMasterInput.removeAttribute('aria-activedescendant');
}
function waspMasterRenderMatches(){
 if(!waspMasterMatches.length){waspMasterClose();return;}
 waspMasterList.innerHTML=waspMasterMatches.slice(0,12).map((entry,i)=>`<button type="button" class="wasp-master-suggestion${i===waspMasterActive?' is-active':''}" role="option" id="wasp-master-result-${i}" data-wasp-master-result="${i}" aria-selected="${i===waspMasterActive}">
   <img src="${pollenText(pollenSafeArt(entry.name))}" alt="" loading="lazy">
   <span class="wasp-master-match-name"><strong>${pollenText(entry.name)}</strong><small class="muted">${Number(entry.local_songs||0).toLocaleString()} local · ${Number(entry.peer_songs||0).toLocaleString()} cached peer songs</small></span>
 </button>`).join('');
 waspMasterList.classList.remove('hidden');waspMasterInput.setAttribute('aria-expanded','true');
 if(waspMasterActive>=0)waspMasterInput.setAttribute('aria-activedescendant','wasp-master-result-'+waspMasterActive);
 else waspMasterInput.removeAttribute('aria-activedescendant');
}
function waspMasterPick(index){
 const entry=waspMasterMatches[index];if(!entry)return;
 waspMasterChosen=entry.name;waspMasterInput.value=entry.name;
 waspMasterHint.textContent=`Selected WASP artist: ${entry.name}. Click Create master to save it, or edit the name to search again.`;
 clearTimeout(waspMasterTimer);if(waspMasterAbort)waspMasterAbort.abort();
 waspMasterMatches=[];waspMasterActive=-1;waspMasterClose();
}
async function waspMasterSearch(){
 const q=waspMasterInput.value.trim();
 if(waspMasterAbort)waspMasterAbort.abort();
 waspMasterMatches=[];waspMasterActive=-1;
 if(q.length<2){waspMasterClose();waspMasterHint.textContent='Type at least 2 characters to search the WASP artist catalogue.';return;}
 const controller=new AbortController();waspMasterAbort=controller;
 waspMasterHint.textContent='Searching saved local and HIVE artists…';
 try{
   const r=await fetch('/api/bioscrapper/admin/artist-search?q='+encodeURIComponent(q),{signal:controller.signal,cache:'no-store'});
   const d=await r.json();if(!r.ok)throw Error(d.error||'Artist search failed');
   if(waspMasterAbort!==controller)return;
   waspMasterMatches=Array.isArray(d.items)?d.items.slice(0,12):[];
   waspMasterHint.textContent=waspMasterMatches.length?`${waspMasterMatches.length} matching artist${waspMasterMatches.length===1?'':'s'}. Click a result to select it.`:'No matching indexed artists. You can still create a custom master name.';
   waspMasterRenderMatches();
 }catch(e){if(e.name!=='AbortError'&&waspMasterAbort===controller){waspMasterClose();waspMasterHint.textContent='Catalogue lookup unavailable: '+e.message;}}
}
waspMasterInput.addEventListener('input',()=>{
 waspMasterChosen=null;clearTimeout(waspMasterTimer);
 if(waspMasterAbort)waspMasterAbort.abort();
 waspMasterMatches=[];waspMasterClose();
 waspMasterTimer=setTimeout(()=>void waspMasterSearch(),250);
});
waspMasterInput.addEventListener('focus',()=>{
 if(waspMasterInput.value.trim().length>=2&&!waspMasterChosen){clearTimeout(waspMasterTimer);waspMasterTimer=setTimeout(()=>void waspMasterSearch(),170);}
});
waspMasterInput.addEventListener('keydown',e=>{
 if(e.key==='Escape'){waspMasterClose();return;}
 if((e.key==='ArrowDown'||e.key==='ArrowUp')&&waspMasterMatches.length){
   e.preventDefault();const n=waspMasterMatches.length;
   waspMasterActive=e.key==='ArrowDown'?(waspMasterActive+1)%n:(waspMasterActive+n-1)%n;waspMasterRenderMatches();return;
 }
 if(e.key==='Enter'){
   e.preventDefault();if(waspMasterMatches.length)waspMasterPick(Math.max(waspMasterActive,0));
   else $('#waspCreateMaster').click();
 }
});
waspMasterList.addEventListener('click',e=>{
 const hit=e.target.closest('[data-wasp-master-result]');if(hit)waspMasterPick(Number(hit.dataset.waspMasterResult));
});
waspMasterInput.addEventListener('blur',()=>setTimeout(waspMasterClose,150));
$('#waspCreateMaster').onclick=async()=>{
 if(pollenMergePending)await pollenMergePending;
 const name=waspMasterInput.value.trim();
 if(!name||name.length>200){pollenMergeMessage.textContent='Enter or select a valid artist name.';return;}
 const already=pollenMergePreview.find(g=>pollenAliasKey(g.master_name)===pollenAliasKey(name));
 if(already){
   pollenSelectedMasterId=already.master_artist_id;$('#pollenMasterSearch').value='';pollenMergeRender();
   pollenMergeMessage.textContent='This master already exists. Selected it for editing below.';
   $('#pollenMergeEditor').scrollIntoView({behavior:'smooth',block:'nearest'});return;
 }
 clearTimeout(waspMasterTimer);if(waspMasterAbort)waspMasterAbort.abort();
 const button=$('#waspCreateMaster');button.disabled=true;
 pollenMergeMessage.textContent='Creating and saving master artist…';
 try{
   const r=await post('/api/bioscrapper/admin/master-create',{name,source_artist:waspMasterChosen||name},'POST');
   const d=await r.json();if(!r.ok)throw Error(d.error||'Could not create master');
   const g=d.item;
   if(!pollenGroup(g.master_artist_id))pollenMergePreview.push(g);
   pollenMergeChosen.add(g.master_artist_id);pollenSelectedMasterId=g.master_artist_id;
   $('#pollenMasterSearch').value='';waspMasterInput.value='';waspMasterChosen=null;
   waspMasterMatches=[];waspMasterClose();pollenMergeRender();
   pollenMergeMessage.textContent=`Saved WASP-only master “${g.master_name}”. Add other artists below. ${d.enabled?'Grouping is already enabled.':'To show grouped artists in the web player, check Enable grouping and click Apply selected profiles.'}`;
   $('#pollenMergeEditor').scrollIntoView({behavior:'smooth',block:'nearest'});
 }catch(e){pollenMergeMessage.textContent='Master creation failed: '+e.message;}
 finally{button.disabled=false;}
};
$('#pollenPreview').onclick=pollenLoadRemote;
$('#pollenReload').onclick=pollenLoadApplied;
$('#pollenMergeApply').onclick=async()=>{
 const entries=pollenMergePreview.filter(g=>pollenMergeChosen.has(g.master_artist_id)).map(g=>({...g,wasp_aliases:pollenGroupAllAliases(g)}));
 const enabled=$('#pollenMergeEnable').checked;
 if(enabled&&!entries.length){pollenMergeMessage.textContent='Select at least one master profile before enabling.';return;}
 const owners=new Map();for(const g of entries){for(const name of [g.master_name,...g.wasp_aliases]){
   const key=pollenAliasKey(name),owner=owners.get(key);if(owner&&owner!==g.master_artist_id&&!/(?:\s(?:&|and|x|feat\.?|ft\.?|featuring|with)\s|\s[+×]\s|\s\/\s)/i.test(name)){pollenMergeMessage.textContent=`Conflict: ${name} is assigned to multiple masters. Remove one assignment before applying.`;return;}owners.set(key,g.master_artist_id);
 }}
 if(prompt(`Apply ${entries.length} reviewed artist group(s) to WASP? Original song credits and audio are unchanged. Type: apply master artist merges`)!=='apply master artist merges')return;
 pollenMergeMessage.textContent='Validating master profiles and saving…';
 try{const r=await post('/api/bioscrapper/admin/merge-config',{enabled,items:entries,confirm:'apply master artist merges'},'PUT'),d=await r.json();if(!r.ok)throw Error(d.error||'Apply failed');
   pollenMergeMessage.textContent=`Saved ${d.groups} master groups and ${d.aliases} exact credits. Refresh the WASP player to update artist cards.`;
 }catch(e){pollenMergeMessage.textContent=e.message;}
};
$('#pollenSyncWasp').onclick=async()=>{
 if(!confirm('Send your currently approved WASP master profile names and exact credits to PollenForager? No songs or images will be uploaded.'))return;
 pollenMergeMessage.textContent='Synchronizing approved master profile mapping…';
 try{
   const response=await post('/api/bioscrapper/admin/sync-masters',{confirm:'sync wasp masters'},'POST');
   const data=await response.json();if(!response.ok)throw Error(data.error||'Synchronization failed');
   pollenMergeMessage.textContent=`Sent ${data.received} reviewed master mappings to PollenForager. Original audio and galleries are unchanged.`;
 }catch(e){pollenMergeMessage.textContent=e.message;}
};
$('#pollenMergeDisable').onclick=async()=>{
 if(!confirm('Disable grouping? Original artist pages reappear after a WASP player refresh.'))return;
 try{const d=await getPollenMerge('/api/bioscrapper/admin/merge-config'),r=await post('/api/bioscrapper/admin/merge-config',{enabled:false,items:d.items||[],confirm:'apply master artist merges'},'PUT'),result=await r.json();
   if(!r.ok)throw Error(result.error||'Disable failed');$('#pollenMergeEnable').checked=false;
   pollenMergeMessage.textContent='Grouping disabled. Refresh the WASP player to restore the original artist display.';
 }catch(e){pollenMergeMessage.textContent=e.message;}
};



// Explicit admin-only snapshot. No scans while the panel is closed.
$("#storageRead")?.addEventListener("click",async event=>{
 const button=event.currentTarget,output=$("#storageOutput");
 button.disabled=true;
 output.textContent="Checking local storage…";
 try{
  const response=await fetch('/api/admin/storage',{cache:'no-store'});
  if(!response.ok)throw Error(response.status===404?"Available on Docker only.":"Storage report unavailable.");
  const data=await response.json();
  const gib=n=>Number.isFinite(n)?(n/1073741824).toFixed(3)+" GiB":"unavailable";
  const rows=[
   "State filesystem free  "+gib(data.free)+" of "+gib(data.total),
   "Response cache  "+gib(data.cache),
   "Expired cache entries  "+(Number.isInteger(data.expired)?data.expired+" of "+data.entries:"unavailable"),
   "Local traces  "+gib(data.traces),
   "Catalogue database  "+gib(data.catalogue),
   "R2 objects  "+gib(data.objects),
   "Offline metadata  "+gib(data.offline),
   "Legacy catalogue cache protection  "+(data.guard?"On":"Off"),
   "Measured "+new Date(data.measuredAt).toLocaleString()
  ];
  if(data.free<data.total*0.1)rows.unshift("Warning — less than 10% free on the state filesystem.");
  if(data.cache>=5*1073741824)rows.push("Large response cache. Preview the offline cleanup utility.");
  if(data.traces>=1073741824)rows.push("Local traces exceed 1 GiB. Check runtime logs.");
  output.textContent=rows.join("\n");
 }catch(error){output.textContent=error.message;}
 finally{button.disabled=false;}
});

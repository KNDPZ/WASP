// WASP v18.5.0d hotfix 3: display-only artist identity. Never modify audio tags,
// database artist keys, or delist rules as a side effect of presentation.
// Align Cyrillic lookalikes with the backend (notably KoЯn -> Korn).
const LOOKALIKE={
  'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x',
  'і':'i','ї':'i','ј':'j','ѕ':'s','я':'r','в':'b','н':'h','к':'k','м':'m','т':'t'
};
export function artistIdentity(name){
  const transliterated=String(name||'').normalize('NFKD').replace(/[а-яіїјѕ]/gi,c=>LOOKALIKE[c.toLowerCase()]||c);
  const ascii=transliterated.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  // Keep legacy ASCII keys unchanged; rescue fully non-Latin artist names
  // (e.g. +α/あるふぁきゅん。), previously all normalized to the empty key.
  return ascii || ('unicode '+transliterated.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim());
}
// "AC" may also be an independent artist. Repair only recognizable AC/DC
// recordings, and only when AC/DC is present in the same catalogue.
const ACDC_TITLES=new Set([
  'thunderstruck','highway to hell','back in black','hells bells','touch too much',
  'you shook me all night long','whole lotta rosie','rock n roll train',
  'for those about to rock we salute you','if you want blood youve got it',
  'dirty deeds done dirt cheap','let there be rock','tnt','shoot to thrill',
  'stiff upper lip','high voltage','the jack','its a long way to the top',
  'who made who','moneytalks','hell aint a bad place to be','down payment blues',
  'have a drink on me','ride on','problem child','live wire',
  'heatseeker','hard as a rock','rock or bust','realize','shot in the dark',
]);
const ACDC_ALBUMS=new Set([
  'highway to hell','back in black','the razors edge','black ice',
  'for those about to rock we salute you','dirty deeds done dirt cheap',
  'powerage','let there be rock','high voltage','tnt','ballbreaker',
  'stiff upper lip','fly on the wall','blow up your video','flick of the switch',
  'who made who','bonfire','rock or bust','power up','if you want blood youve got it',
  'overdriven and uncut the interviews',
]);
// AC_DC, AC-DC, AC/DC and AC/DC's stylized bolt all have the same
// normalized identity. Do not equate the entirely separate name "AC" unless
// a recording provides convincing evidence for the AC/DC attribution.
const GENERIC_ALBUMS=new Set(['greatest hits','the best of','best of','live','collection','unknown album','singles','compilation']);
const hasDirectAcDcCredit=name=>{
  const key=artistIdentity(name);
  return key==='ac dc'||key==='acdc';
};
export function acDcAlbumEvidence(catalogue,artistsOf){
  const albums=new Set();
  for(const track of catalogue||[]){
    if(!artistsOf(track).some(hasDirectAcDcCredit))continue;
    const album=artistIdentity(track.album);
    if(album&&!GENERIC_ALBUMS.has(album))albums.add(album);
  }
  return albums;
}
export function artistKeyForTrack(name,track,hasAcDc=false,acdcAlbums){
  const key=artistIdentity(name);
  if(key==='acdc')return 'ac dc';
  if(key!=='ac'||!hasAcDc||!track)return key;
  const title=artistIdentity(track.title);
  const album=artistIdentity(track.album);
  const explicitAlbumArtist=[track.album_artist,track.albumartist,track.albumArtist,...
    (Array.isArray(track.album_artists)?track.album_artists:[])].some(hasDirectAcDcCredit);
  // Artist name AC is ambiguous. Avoid tribute/cover compilations and avoid
  // extending a match based solely on an artist named AC somewhere else.
  const explicitAlbum=album.includes('ac dc') && !/\b(tribute|karaoke|cover|covers)\b/.test(album);
  const sharedRelease=album&&!GENERIC_ALBUMS.has(album)&&acdcAlbums?.has(album);
  return ACDC_TITLES.has(title)||ACDC_ALBUMS.has(album)||explicitAlbumArtist||explicitAlbum||sharedRelease?'ac dc':key;
}
export function preferredArtistName(current,candidate,key){
  if(key==='ac dc')return 'AC/DC';
  if(key==='korn')return 'Korn';
  if(!current)return candidate;
  // Prefer already-authored mixed-case spelling over all-uppercase variants.
  const allCaps=s=>s===s.toUpperCase()&&/[A-Z]/.test(s)&&s.length>2;
  return allCaps(current)&&!allCaps(candidate)?candidate:current;
}

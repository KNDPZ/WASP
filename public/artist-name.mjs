// WASP v18.5.0c: display-only artist identity. Never modify audio tags,
// database artist keys, or delist rules as a side effect of presentation.
// Align Cyrillic lookalikes with the backend (notably KoЯn -> Korn).
const LOOKALIKE={
  'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x',
  'і':'i','ї':'i','ј':'j','ѕ':'s','я':'r','в':'b','н':'h','к':'k','м':'m','т':'t'
};
export function artistIdentity(name){
  const transliterated=String(name||'').normalize('NFKD').replace(/[а-яіїјѕ]/gi,c=>LOOKALIKE[c.toLowerCase()]||c);
  return transliterated.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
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
]);
const ACDC_ALBUMS=new Set([
  'highway to hell','back in black','the razors edge','black ice',
  'for those about to rock we salute you','dirty deeds done dirt cheap',
  'powerage','let there be rock','high voltage','tnt','ballbreaker',
  'stiff upper lip','fly on the wall','blow up your video','flick of the switch',
  'who made who','bonfire','rock or bust','power up','if you want blood youve got it',
]);
export function artistKeyForTrack(name,track,hasAcDc=false){
  const key=artistIdentity(name);
  if(key!=='ac'||!hasAcDc||!track)return key;
  const title=artistIdentity(track.title).replace(/\s+/g,' ');
  const album=artistIdentity(track.album);
  return ACDC_TITLES.has(title)||ACDC_ALBUMS.has(album)?'ac dc':key;
}
export function preferredArtistName(current,candidate,key){
  if(key==='ac dc')return 'AC/DC';
  if(key==='korn')return 'Korn';
  if(!current)return candidate;
  // Prefer already-authored mixed-case spelling over all-uppercase variants.
  const allCaps=s=>s===s.toUpperCase()&&/[A-Z]/.test(s)&&s.length>2;
  return allCaps(current)&&!allCaps(candidate)?candidate:current;
}

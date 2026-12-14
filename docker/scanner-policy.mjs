// v18.9.3: all registered mounted folders are scanned at startup and on
// the normal interval. Operators can still set WASP_MUSIC_AUTO_SCAN=0 as
// an emergency override while keeping cached playback and manual Refresh.
export function automaticMusicScanEnabled(value){
 return value!=='0';
}

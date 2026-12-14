// Emergency scanner-stability policy: playback comes from the durable cache.
// Periodic/startup rescans are opt-in; manual folder Refresh is unaffected.
export function automaticMusicScanEnabled(value){
 return value==='1';
}

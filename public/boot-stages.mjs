// The initial API requests run in parallel. The displayed stage is always a
// request that is still pending (rather than the label at a completed count).
export const BOOT_STAGE_ICONS = Object.freeze({
  'Songs, artists and playlists': '/nav-icons/singer.gif',
  'Songs': '/nav-icons/songs.gif',
  'Playlists': '/nav-icons/playlist.gif',
  'Site': '/nav-icons/internet.gif',
  'Reactions': '/nav-icons/reactions.gif',
  'Network peers': '/nav-icons/global-connection.gif?rev=1850d-netgif1',
});

export function createBootStageTracker(names, update) {
  const stages = [...names];
  const pending = new Set(stages);
  let completed = 0;
  return {
    get current() { return stages.find(name => pending.has(name)) || null; },
    get completed() { return completed; },
    complete(name) {
      if (!pending.delete(name)) return;
      completed += 1;
      const active = stages.find(stage => pending.has(stage)) || 'Songs, artists and playlists';
      update(active, completed, stages.length);
    },
  };
}

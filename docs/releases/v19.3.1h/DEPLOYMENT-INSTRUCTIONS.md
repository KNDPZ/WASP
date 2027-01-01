# WASP v19.3.1h staging guide

## Before deploying

Keep the active listening instance running. Use a separate staging stack with independent volumes and ports or schedule a maintenance window. Take a consistent backup of the state, settings, uploads, certificates and Caddy data on separate storage and verify restoration on an isolated copy. Keep source music protected. Save the Portainer stack, variables, mounts and exact previous image. The existing wasp-v16:rollback-19.3.1g tag preserves the image only.

Extract one archive locally. For an exact 19.3.1g base overlay GITHUB-UPDATE at repository root. Compare local edits against UPDATE-MANIFEST.json first. In particular, retain local Compose settings. The full archive is an alternative source tree. Upload extracted contents to a staging branch, preserving dotfiles, workflows and permissions. Keep credentials out of Git. Review GitHub validation and build from that branch. Never overwrite running application files.

Keep existing v19.3.1g flags including hardening, all progressive flags, collections, rich details, HIVE search and peer recovery enabled. Preserve WASP_V19_FORCE_LEGACY=0, WASP_DOCKER_RESPONSE_CACHE=0, X_LOCAL_EXPLORER=false and X_LOCAL_OBSERVABILITY=false. Keep ports and mounts unchanged when upgrading in place.

## Check off, then on

Add WASP_V19_INSTANT_LIBRARY=0 in Portainer and rebuild the staged stack. Substitute the actual staging container name and origin. Use the public URL only when it serves this candidate.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-library-check.py off &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py on --suite
```

Set WASP_V19_INSTANT_LIBRARY=1 and redeploy staging. No per-user opt-in is needed. Verify both paths.

```bash
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-library-check.py on &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-library-check.py on --base https://nullsec.site &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py on --suite --base https://nullsec.site &&
sudo docker exec wasp-v16-staging python3 /app/scripts/v19-health-sample.py
```

An empty or skipped peer result leaves peer coverage open. Confirm at least one reachable peer with known public songs and playlists. Do not delete or rebuild the index to force a pass.

## Incognito acceptance

1. Close all private windows between cold samples. Keep browser cache enabled for paired warm samples. Open Home and verify the diagnostic screen, recent songs, HIVE row and absence of the manual prompt. Check the browser Network panel from navigation.
2. Sign in with a test account. Before visiting any legacy view, play a private playlist of over 50 tracks from the sidebar. Verify audible playback, queue count and order across positions 50 and 51. Repeat from the cover and a later row, then test shuffle, copy, editing and resume separately. Verify a second account cannot read the first private playlist.
3. Search for a peer-only song, a playlist beyond page one, a nonrecent artist and a multi-artist album. Browse Recently Added and HIVE songs. Verify delists, peer loss, fallback, return and playback continuity while navigating. Compare missing results against known visible IDs.
4. Optional measurement on desktop. Review scripts/v19-library-browser.js and run as a DevTools Snippet after Home loads and before clicking Play. It prints counts and timings, sends nothing and ends on refresh. Use window.waspLibraryProbe.report() for another snapshot. Use the Network panel for complete counts if browser resource timing entries roll over. Repeat on LAN and bridge, cold and warm, desktop and mobile. Record sample count, median and p95 for Home ready and click to audible playback.
5. Check cache, observability, free space, CPU, memory, restart count and span/relay errors after one hour, one day and seven days. Compare equivalent traffic and inspect any continuing growth.

## Rollback

For one browser use /?wasp_instant=0#home in a fresh tab. For stack rollback set WASP_V19_INSTANT_LIBRARY=0, redeploy staging and repeat the off check. For an image rollback use the saved v19.3.1g configuration and pinned rollback image with automatic pull and rebuild disabled. Verify the version, mounts, counts, sign-in, playback and queues. Keep all volumes. Test restores on an isolated copy to avoid losing newer writes.

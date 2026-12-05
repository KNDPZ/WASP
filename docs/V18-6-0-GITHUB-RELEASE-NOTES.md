# WASP v18.6.0 — Real-Time Listening Presence

Major listening-activity update for the WASP HIVE. Continues the existing anonymous, session-based presence model and retains a maximum of 30 distinct song cards.

## New and improved

- **Concurrent listeners on every song card:** "Streaming" now includes a user icon and the count of active playback sessions for that song. Multiple streams of the same song occupy one card. The existing overall session count is retained.
- **Push-assisted updates on Docker/native WASP:** The Node gateway supports a same-origin server-sent event endpoint (`/api/presence/events`) for playback starts, changes and stops. It emits only change signals, never session identifiers. Heartbeats do not flood the event feed. The browser refetches the authoritative aggregate after each signal.
- **Automatic refresh on both listening views:** `/#listened` and `/#listened/streaming` both reconcile live activity automatically, rather than refreshing only the full subtab. Connected peer servers are polled in bounded intervals and update independently, so an unavailable peer does not freeze local presence.
- **Graceful fallback:** Cloudflare Workers, older WASP peers and networks that block SSE continue using regular polling; manual refresh still works. Docker SSE is not guaranteed across every intermediary proxy.
- **Cached confirmed-play history:** Recently Listened displays up to 50 cached events immediately when available, fetches each source independently, and survives temporary peer failures without clearing its last known results.
- **Reduced database and DOM work:** Worker in-isolate caching coalesces concurrent live reads for 1.25 seconds and recent-listen reads for 4 seconds, with immediate invalidation on API playback changes. Unchanged live cards skip DOM reconstruction.
- **Privacy preserved:** counts represent anonymous active playback sessions, **not authenticated unique people**. No usernames, IP addresses or tab identifiers appear in public live streams.

## Compatibility

- Based on v18.5.0d including the three cumulative hotfixes (corrected Network GIF, icon-only refresh, AC/DC and Recently Added refresh).
- No D1/SQLite schema migration or new npm runtime dependency.
- Portainer stack `wasp`, service `wasp-v16`, container `wasp-v16-staging`, named state volumes, and `MUSIC2_FOLDER`–`MUSIC4_FOLDER` mount configuration remain unchanged.
- Existing playback, heart/stars, telemetry, playlists, delists and audio relay routes are not changed.
- Web clients report presence with the existing 25-second heartbeat, 65-second expiration window; mobile and peer presence remain best effort.

## Testing and deployment

- `npm test` includes dedicated v18.6 SSE behavior and Worker cache tests.
- Browser smoke testing on localhost may be restricted by the test environment; validate live on an authorized staging server.
- Back up persistent state and Portainer variables, replace source on the Git branch tracked by your existing stack, then **Pull and redeploy** the same stack; do not create another WASP container.
- Verify two browsers on the same song show a per-song count of 2, and that pausing or stopping reduces the count. Test slow/offline peers and ensure the persistent player does not pause during live refresh.

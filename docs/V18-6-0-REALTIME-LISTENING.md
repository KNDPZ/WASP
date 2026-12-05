# WASP v18.6.0 — Real-Time Listening Presence

This release upgrades `/#listened` and `/#listened/streaming` without replacing the persistent audio player or queue.

- **One card per distinct song, up to 30**, with an anonymous active playback-session count next to **Streaming** on each card (user icon + count). The existing top-level session total stays in the full streaming view. A session is not necessarily a unique person.
- **Push on Docker/native WASP:** the existing Node gateway exposes `GET /api/presence/events` as a server-sent event stream. Validated playback starts, track changes and stops notify subscribers. Heartbeat renewals do not trigger unnecessary refreshes. No session IDs or usernames are sent over the stream.
- **Fallback for Cloudflare and peers:** both streaming views reconcile every five seconds while visible. A missing SSE endpoint falls back automatically; the manual refresh remains functional. Remote peer activity is eventual and may take several seconds or longer if a peer is unreachable.
- **Fast listening history:** the most recent 50 confirmed plays are displayed from a short-lived session cache when available. Local and peer history requests complete independently; an offline peer does not erase the last known history immediately. The Worker coalesces concurrent history reads with a four-second in-isolate cache.
- **DB efficiency:** live counts use a 1.25-second in-isolate cache, invalidated by playback changes. The read cache is not a user count, a durable presence store or a privacy-invasive account tracker.
- **Presence TTL:** clients renew live sessions while actually playing; unrenewed sessions expire after 65 seconds. Third-party mobile playback is best effort and may not emit pause/stop immediately.

The change does not expose identities, persist live session details to listening history, or change confirmed-play counting rules. No migration and no new npm dependencies. Existing Portainer stack, service, `wasp-v16-staging` container name and optional music mounts are retained.

## Verification

Run `npm test` and the new `tests/v18_6_0_live_presence.test.mjs` suite. After staging deployment, test concurrent listeners playing the same song, pause/stop/track change, browser backgrounding, an unavailable peer, and uninterrupted playback. Confirm the Cloudflare Worker fallback when the SSE gateway is not present. Docker reverse proxies should avoid buffering `text/event-stream`; polling remains functional if streaming is buffered or blocked.

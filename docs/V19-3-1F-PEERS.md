# WASP v19.3.1f — Peer Access and Recovery

Deploy first with WASP_V19_PEER_RECOVERY=0. Enable with 1 alongside WASP_V19_PEER_BACKOFF=1 and WASP_V19_FORCE_LEGACY=0. Keep the previous settings including rich details and cache protection. No schema change.

The peer registry distinguishes healthy, unavailable, stale (over 24 hours) and unverified registrations. Health is independent of permission and HIVE shard readiness. A successful check cannot grant publication permission. Previously verified community peers with a catalogue sync error can rejoin scheduled checks. Health updates are scoped to the source and URL. Revocation hides published sources without deleting snapshots.

Docker checks current registry membership per relay request and shares simultaneous lookups. Metadata cooldowns are per peer and route. Playback retains its policy gate, range support and bounded retry. Removing access does not terminate a response already streaming. Additional registry reads can increase database load.

With network polish, the artwork queue remembers up to 256 failed relative artwork URLs for 45 seconds per page. Existing tile placeholders remain visible. A first failure, simultaneous requests and images outside this queue can still show errors. A new URL can load immediately. Use ?wasp_recovery=0 before the hash to bypass only this browser behavior.

Run scripts/v19-peer-check.py off then on in the container, matching the active flag. Repeat on with --base https://nullsec.site. Verify audio, revocation and recovery separately using a controlled staging peer. Revert the switch and redeploy if problems occur.

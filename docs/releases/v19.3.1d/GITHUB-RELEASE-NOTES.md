# WASP v19.3.1d — Progressive Collections

Staging candidate based on v19.3.1c. This update extends Fast Home to server, public user and indexed peer playlists. Open a playlist in pages of 50, then play or shuffle the selected list without fetching the entire music library. Owner details require the matching session. Management and editing remain available in the full view.

Playlist actions check for unavailable songs before changing the queue. Longer saved queues can restore in batches. Revision changes and incomplete reads stop assembly. Missing saved tracks can still trigger the existing full-library recovery path. Playlist search filters loaded cards.

WASP_V19_COLLECTIONS defaults to 0. Rebuild with the switch off, check delivery, then activate on staging. Use ?wasp_collections=0 before the hash for tab rollback. No new migration, storage cleanup, mount or port changes are required.

Local validation passed the nine focused checks and 83 critical tests. The full suite had 669 passes and the same 34 inherited failures as the baseline. Local browser and Worker fixtures are documented in VALIDATION-REPORT.md. Live GitHub, Docker, bridge, account, playback, rollback and soak checks remain open.

See DEPLOYMENT-INSTRUCTIONS.md, RELEASE-CHECKLIST.md, LOW-PRIORITY-ISSUES.md and docs/roadmap/V19-PROGRESS.md. New product features remain deferred until M4 acceptance.

# WASP v19.3.1f — Peer Access and Recovery

Staging candidate based on v19.3.1e. Peer health now distinguishes stale, unverified and failed registrations when enabled. Previously verified community sources can recover from catalogue sync failures. Refresh checks the source and publication permission before committing. Docker relay lookups refresh membership and isolate cooldowns by metadata route. The browser artwork queue pauses repeated failed requests for the same eligible URL for 45 seconds.

Deploy with WASP_V19_PEER_RECOVERY=0. Run the off check, then set it to 1 and redeploy with peer backoff enabled and forced legacy off. No migration, volume replacement or cache cleanup. Disable the switch to roll back behavior.

Local regression testing found 34 inherited failures and zero new failures. Live access changes, playback, artwork and load remain pending. See RELEASE-CHECKLIST.md, VALIDATION-REPORT.md, DEPLOYMENT-INSTRUCTIONS.md and ../../roadmap/V19-PROGRESS.md in the release package.

# WASP v19.3.1g Docker configuration update

Disable Wrangler local observability capture by default in the wasp-v16 Compose service. This controls local trace collection and associated captured logs. The application version stays at 19.3.1g. Existing trace data stays on disk. No migration or volume cleanup.

## Checklist and validation

- [x] The only runtime change is one service environment entry. Parsed YAML matches the original v19.3.1g full package after removing that entry. The archive was read back and checked. No Docker or live test of this change has run.
- [ ] Record the prior commit, working image and stack variables. Confirm the current backup and mounted volumes before redeploying.
- [ ] Upload the extracted contents at the root of the stock v19.3.1g repository. If using custom Compose settings, merge only the X_LOCAL_OBSERVABILITY line under services.wasp-v16.environment next to X_LOCAL_EXPLORER. Keep both false and redeploy from the updated Compose file. The previous image may be rebuilt by this stack.
- [ ] Check the running container with sudo docker exec wasp-v16-staging printenv X_LOCAL_OBSERVABILITY. Expect false.
- [ ] Exercise Home, artist, playlist and playback. Run sudo docker exec wasp-v16-staging python3 /app/scripts/v19-hardening-check.py on --suite --base https://nullsec.site
- [ ] After five minutes of traffic, count new OTLP export errors and compare storage samples. A zero count indicates a quiet interval only. If failures persist, retain the data and investigate the runtime.
- [ ] To restore capture explicitly set X_LOCAL_OBSERVABILITY=true in the stack and redeploy. To restore original defaults revert the Compose change and remove the override.

## M4 roadmap tracker

The operator reported local and bridge checks passed with hardening on, peer playlist scope empty, warm Home ready in 1,649 ms and five cached assets. Six relay timeouts involved the registered AWS WASP peer. The trace capture change does not address peer availability. Live functional, account isolation, peer recovery, storage trend, rollback and paired performance acceptance remain open. See docs/roadmap/V19-PROGRESS.md.

Wrangler opt-out reference https://newreleases.io/project/github/cloudflare/workers-sdk/release/wrangler%404.118.0

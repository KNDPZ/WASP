# WASP v19.3.1d · Release checklist

## Implemented and locally tested

- [x] Default-off flag propagated through Compose, Docker start, status, capabilities and browser opt-in.
- [x] Server, user and eligible peer lists, owner detail, paged assembly, missing reference reporting, saved queue batches and explicit full view.
- [x] Version sync, admin release guide and 28-module frontend build. Existing CSS and default slide document retained.
- [x] Nine focused tests and 83 critical tests passed. Same 34 inherited failures, zero new failures.
- [x] Local Worker canaries off and on, bundle delivery checks and browser fixture. See VALIDATION-REPORT.md.

## Before approval

- [ ] Verify backup, recovery plan, saved image, current commit, private stack variables and mounts.
- [ ] Confirm GitHub includes .env.example, CI results on Node 22 and Docker rebuild. Verify version on web, admin and update notification.
- [ ] Record staging switch-off check and public bundle delivery. Enable collections, then verify switch-on and indexed peers.
- [ ] Check owner, guest, second account, blocked, hidden, mixed HIVE, stale and offline paths.
- [ ] Test playlist hover, playback, shuffle, queue order, copy, refresh, editor, mobile and navigation with uninterrupted audio.
- [ ] Verify dashboard, retry behavior and storage after 1 hour, 24 hours and 7 days.
- [ ] Verify tab and stack rollback. Preserve prior M4 gates and record results before release approval.

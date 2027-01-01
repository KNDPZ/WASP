# WASP v19.3.1h — Release checklist

## Completed locally

- [x] Compared Navidrome selected-playlist reads and list pagination against the WASP browser paths.
- [x] Added feature-gated server pages, HIVE shelf, progressive browsing, playlist title search and queue hydration.
- [x] Updated source versions and generated browser assets. Preserved the default slideshow HTML and stylesheet.
- [x] Tested flag states, account and policy changes, empty browser playback and queue order with synthetic data.
- [x] Ran regression gate. The same 34 known failures remain. See VALIDATION-REPORT.md.

## Before rollout

- [ ] Review hosted CI and the exact diff against the deployed commit. Retain local Compose settings.
- [ ] Verify a consistent backup and isolated restore. Keep the previous tagged image and stack definition.
- [ ] Check the off and on states in real staging, both on LAN and through the bridge.
- [ ] Verify cold private, server, user and HIVE playback from cover, sidebar and selected row. Test a later page, missing sources, policy changes, logout, queue replacement, resume and restricted content.
- [ ] Confirm catalogue coverage, delists, artwork, gallery, artist merging, album grouping, playlists, radio, profile, editing, shuffle and live peer recovery.
- [ ] Measure real audio start, browser resource counts, p50/p95 and storage growth. Demonstrate flag and image rollback.
- [ ] Keep v19.3 open pending operator acceptance. No new service milestone in this package.

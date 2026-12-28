# v19.2.1 release checklist

## Source candidate
- [x] Exact v19.2.0b source baseline used.
- [x] Default-off independent flag and FORCE_LEGACY kill switch.
- [x] Additive operator migration, incremental dirty-shard indexing, revision protection.
- [x] Local/peer bounded search, permissions, delists, origin identity and legacy fallback.
- [x] Browser search integration and existing relay routing implemented.
- [x] Seven focused tests passed, 100k synthetic case included.
- [x] Full offline baseline/candidate comparison: 34 inherited failures, zero new failed test names.
- [x] All release metadata synchronized and default slides/assets preserved.
- [x] Root-ready full and changes-only packages, manifest, release notes and roadmap.

## Required before production approval
- [ ] Stage 3 real-browser acceptance including ongoing playback/queue and full-catalogue fallback.
- [ ] Confirm repository HEAD matches base before upload. Build and verify immutable image SHA.
- [ ] Fresh WAL-consistent DB backup, current stack/mounts and previous image; verify restore in isolation.
- [ ] Deploy flag OFF and run baseline API/browser/player smoke tests.
- [ ] Stage and validate SQL migration on backup; apply additive migration during maintenance.
- [ ] Enable HIVE flag, verify status and capabilities, watch pending shards reach zero for eligible sources.
- [ ] Test 10 local/peer tracks, hidden and visible delists, permission revoke/regrant, duplicate IDs, old peers, offline/reconnect, browser relay, rapid typing, legacy fallback and Android.
- [ ] Check 10–30 minute soak, 24-hour monitoring, RAM/CPU/DB disk/WAL/rows-read/latency, no rescans, and 1–100 concurrent browser/load tests.
- [ ] Rehearse flag rollback and previous image with additive schema. No stale data restore over fresh user activity.
- [ ] Production approval only after live evidence. No v19.3.0 work before acceptance.

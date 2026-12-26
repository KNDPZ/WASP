# WASP v19.1.1 — Validation Report

**Release:** v19.1.1 — Fast Home & Independent Player Startup  
**Exact source baseline:** v19.1.0  
**Date:** 2026-12-27  
**Verdict:** SOURCE-TESTED RELEASE CANDIDATE; NOT PRODUCTION-APPROVED.

## Verified with actual local test evidence

- **73/73 focused tests passed** covering v19 capability gates, indexed APIs, playback-queue contracts, delist controls, Worker request handling, the boot loader, guest routes, and a 100,000-record SQLite indexed queue lookup.
- **Full suite:** 620 tests; **586 passed, 34 failed**. The unchanged v19.1.0 baseline: 606 tests; **572 passed, 34 failed**. The differential gate reports **zero newly failing test names**. The 34 inherited failures remain unresolved and must be triaged, not dismissed.
- **100,000-track SQLite shadow catalogue fixture** passed artist/album parity checks and checked index selection. This is not D1 production evidence.
- **100,000-track isolated SQLite FTS5 search fixture** passed: P50 **2.03 ms**, P95 **4.54 ms**, and index selected in its query plan. These are local fixture metrics; not nullsec.site, D1, or AWS bridge response times.
- **Worker-level integration:** feature switches and read-only track resolution handled through the real Worker request handler in a local test environment.
- `npm run build:docs`, checked JavaScript module syntax and shell startup script syntax passed; visible release version metadata synchronized.
- Confirmed legacy `/api/tracks` endpoint remains available; fast mode OFF by default; no music scanner change and no automatic D1 migrations.
- Changes-only ZIP SHA-256 manifest, archive integrity, and exact-base reconstruction verified separately at packaging time.

## Failed to verify / production release blockers

- **Actual interactive browser playback and visual rendering:** attempted Chromium localhost navigation failed with `net::ERR_BLOCKED_BY_ADMINISTRATOR`. No claim of end-to-end browser validation.
- **Real Docker/Portainer stack:** Docker unavailable in this environment; no live scanner restart/24-hour soak.
- **Cloudflare D1:** no staging D1 binding or measured index/FTS5 backfill, read quota, or backup/restore rehearsal.
- **Real clients and peers:** no 1/10/25/50/100-user load, AWS Tailscale / nullsec.site latency checks, or offline HIVE failure exercise.
- **Security/user flows:** end-to-end session transitions, authenticated/private routes, playlist and reaction persistence during playback not exercised in live browser.
- **Rollback:** no production-like previous-image rollback rehearsal, D1 recovery, or post-rollback audio test.
- **Existing failures:** 34 inherited tests require severity classification before production approval.

## Staging deployment gate

1. Confirm current GitHub deployed commit matches v19.1.0 exactly, and secure previous image, data, D1 state and configurations.
2. Install candidate with experimental flags OFF; prove old loader/audio/scanner behavior unchanged in staging.
3. Manually apply v19.0.2 indexes and v19.1.0 FTS5 backfill on staging D1; monitor quota and verify D1 backup/restore.
4. Set `WASP_V19_FORCE_LEGACY=0`, `WASP_V19_QUERY_APIS=1`, `WASP_V19_SEARCH_APIS=1`, `WASP_V19_FAST_HOME=1` in staging; verify `/api/v19/capabilities` reports `resources.fastHome=true`.
5. On real browsers, verify Fast Home song playback, index lookup, search, public/private routing, queue restoration, fallback transitions, and **no initial `/api/tracks`** request. Compare `?wasp_fast=0`.
6. Test high latency, network loss, slow/offline peers, music scanner restart, concurrent clients and rollback. Approve before any live activation.

**No GitHub push, staging deployment, live server migration or production verification was performed.**

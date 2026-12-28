# WASP v19.2.0a — Progressive Artists & Albums (Stage 2)

**Base:** exact WASP v19.2.0 Stage 1 full source. **Type:** additive, opt-in local catalogue browsing improvement. **State:** SOURCE-TESTED CANDIDATE; not yet deployed or production-approved.

## Added

1. **Progressive local Artists grid**: 25 alphabetical artist groups per API page, cursor-based Load more, local artist artwork fallback, visible local scope disclosure. No initial `/api/tracks` fetch for the list when Stage 2 is approved and enabled.
2. **Progressive local Albums grid**: 25 indexed album groups per page, grouped by normalized artist+album; alphabetical local group list. Links preserve original detailed album route.
3. **Independent canary flag:** `WASP_V19_PROGRESSIVE_GROUPS=0` by default. Existing `WASP_V19_PROGRESSIVE_BROWSE=1` users keep their proven Stage 1 behavior after updating until they separately enable the new flag.
4. **Read-only indexed endpoints**: Existing `/api/v19/artists` and `/api/v19/albums` can be used under the Stage 2 canary even when `GROUP_APIS=0`; only when catalogue index, FTS5 marker and Fast Home prerequisites are all ready. Delist filtering and stale-cursor 409 remain enforced.
5. **Version labels**: website sidebar, admin build, server status, readiness report, mobile bridge metadata and cache-busting asset URLs synchronized to v19.2.0a. New release documentation and roadmap updates included.

## Preserved

Stage 1 Progressive Playlists, Fast Home, Indexed Search, HIVE, profiles, authentication, server/user/private playlist rules, mounted audio/player, streaming, music scanners and existing Docker bind mounts. No SQL migration or background full-scan required. Artist/album **detail** pages intentionally continue the complete local+HIVE catalogue path; all other original routes retain legacy behavior.

## Known caveats

- Stage 2 is currently a **list-only** upgrade. Artist merge-aware detail, album reactions/compilation correctness, full catalog/peer source grouping and recently-added albums sorting remain on the roadmap. Albums are explicitly labeled A–Z rather than pretending to retain newest-first sorting.
- Progressive-list search only filters already-loaded entries. Global indexed song search is unchanged. HIVE artist/album groups are out of scope.
- Existing delist source fixtures were tested; guest+real-production privacy and all-language normalization/alias parity still need live verification.
- Delay of the Stage 1 playlist detail skeleton/early Load more remains tracked P2. It is not silently marked fixed.
- Prior inherited regression failures remain open; see validation report.

## Rollout

Source-only upgrade first, **without changing existing Portainer environment settings**. Confirm `release=19.2.0a`, `PROGRESSIVE_BROWSE=1` and `progressiveGroups.enabled=false`; verify Home, Playlists, playback and account routes. Then in a supervised window set **only** `WASP_V19_PROGRESSIVE_GROUPS=1`, redeploy without image pull, and verify capabilities `resources.artists=true`, `resources.albums=true` (with `GROUP_APIS=0`). Browser `/#artists` and `/#recent/albums` should request small group pages rather than initial `/api/tracks`. Confirm clicking details still deliberately enters legacy with music playing.

To rollback Stage 2 set `WASP_V19_PROGRESSIVE_GROUPS=0`; do not restore an older database simply to disable a feature. See included release checklist, roadmap ledger and installation notes.

**No real Docker/Portainer, Cloudflare D1 cost, production browser, HIVE outages or concurrency soak tests were performed in this package build.**

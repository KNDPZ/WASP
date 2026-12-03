# WASP v18.5.0 — Search Performance Optimization

**Base:** v18.4.0m (commit confirmed on the user's deployment: `f83d9ba`)  
**Scope:** federated catalogue browsing/search; no schema migration or peer-protocol changes  
**Release kind:** feature/performance release, not a v18.4 hotfix

## Problem

The global search box previously called the full-page `render()` synchronously on each `input` event. On larger HIVE catalogues this repeated song metadata normalization, per-artist full-track scans, album grouping/sorting, and sidebar redraws. Recently Added limited visible items to 100/20 but still sorted every matching track on each update.

## Changes

1. **240 ms debounced results** after typing; Enter and clearing search update immediately. Search input supports IME composition. Navigating to another route cancels any pending search so old timers cannot redraw the new page.
2. **Catalogue-scoped track index:** title + credited artist line + album text are lowercased once per catalogue refresh, then reused by matching operations. Off-catalogue reaction tracks are indexed lazily. The existing case-insensitive *substring* search semantics remain unchanged.
3. **Delist-aware visible-artist keys:** the search index records which artists have at least one non-hidden song, avoiding a nested `tracks.some(...)` scan for each artist card. On delist or catalogue changes, the search and artist indexes are invalidated together.
4. **Recently Added songs:** the catalogue is sorted once, and the first 100 matching results are collected without sorting all matching tracks for every keystroke. Existing 20-card progressive rendering remains in effect.
5. **Recently Added albums:** unfiltered grouping and sorting are cached. Filtered album results retain the prior behavior of regrouping the matching songs, including multi-performer compilations.
6. **Home albums and playlists:** full/visible album groups, searchable album/artist text, and playlist play summaries are cached per catalogue revision.
7. **Home rails:** linear top-five selections replace two full catalogue sorts for fresh/popular items, with the existing 5 fresh + 5 popular + 10 mixed presentation and randomized ordering preserved.
8. **Sidebar:** unchanged navigation markup is no longer replaced on each render.
9. **Version and asset cache keys:** backend build version, package, main/app/admin pages, telemetry entry, and new search module use v18.5.0.

## Non-goals and compatibility

- Does **not** change server-side `/api/tracks`, D1, R2, peers, Tailscale, reverse proxy settings, ranking algorithms, delist rules, track matching semantics, playback routing, or audio quality.
- Does **not** move/remount the persistent HTML audio player. Queue, streaming origin, lyrics and other controls are unchanged.
- Existing account data, playlists, uploads, peer state, and telemetry must be retained in the original persistent volumes/databases.
- The update-only archive is valid **only when applied to exact v18.4.0m source**. Use the full source release otherwise. Do not overlay `node_modules` or replace `.env`/secret files.
- For Docker/ZimaOS/Portainer, rebuild and restart the application using the **same storage mounts and environment**. For Cloudflare Workers, deploy to test first and verify the bindings and runtime secrets. Native installation requires the usual source/update-service procedure; do not assume the older native installer supports all Linux distributions.
- If an upstream browser asset cache serves old JavaScript, hard refresh after deployment. Admin version indicator should display `v18.5.0`.

## Validation

- `node --test tests/*.test.mjs`: **285/285 passed**, including 8 added search optimization tests. Baseline v18.4.0m: 277/277.
- `node --check` passed for `public/app.js`, `public/search-index.mjs` and server code.
- `node scripts/benchmark-search-v18.5.mjs`: deterministic equivalence checks and a local CPU benchmark with 20,000 synthetic tracks and 12 query fragments. This benchmark excludes DOM, image and network time and is **not** a promise of production speed.
- Optional browser smoke fixture `python tests/ui_v18_5_search.py` was not executable in the packaging environment: the bundled Chromium instance returned `ERR_BLOCKED_BY_ADMINISTRATOR` for local HTTP. No claim of a full end-to-end browser or live ZimaOS test.
- No live deployments or GitHub repository changes performed while packaging.

## Post-deployment checklist

1. Verify current search behavior on Home, Artists, Recently Added songs/albums/artists, and playlists using partial and full phrases.
2. Confirm typing feels responsive; Enter and clearing the field refresh results promptly.
3. Play music and search during playback; queue/stream must remain uninterrupted.
4. Confirm hidden delisted songs do not appear in search and blocked content does not play.
5. Check connected peer catalogue refresh and offline peer snapshots.
6. Confirm playlists, stars/hearts, album credits, telemetry and mobile clients still work.
7. Compare browser Performance profiles and memory on the real deployed catalogue.

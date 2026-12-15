# WASP v18.9.5b — Artists Name & Song Count Sorting

A targeted `/#artists` improvement that preserves the existing server, scanner and music data.

## Changes
- **Sort by Name** (default): alphabetically A–Z.
- **Sort by Songs**: most server-catalogue songs first, then alphabetical A–Z for ties.
- **Reverse**: Name Z–A; Songs fewest to most, with ties Z–A.
- Dropdown and reverse control appear beside Search only on the `/#artists` grid, styled to match WASP and responsive on phones.
- Sorting is applied to the whole cached artist index **before progressive pagination**. This prevents the first 48 artists from being the only ones sorted.
- Search, artist cards, source icons, song totals, and Load More remain in place.
- v18.9.5b displayed build version sync uses the existing `scripts/sync-version.mjs` during deployment.

## Compatibility & deployment
- Target: WASP v18.9.5a current GitHub main. The updater refuses to run on another version or missing source anchors.
- No schema migrations, music rescans, mount changes, scan changes, or backend API changes.
- Existing playlists and Android application are unchanged.
- Deploy/rebuild Docker or Cloudflare Worker after pushing; clear browser cache if needed.

## Verification
- Dedicated unit tests for default/reverse name sorting, descending/ascending song counts, alphabetical tie-breaking and no source mutation.
- Source transformer stops before modifying files if upstream anchors or version-sync prerequisites differ.
- Full live production deployment has not been tested here.

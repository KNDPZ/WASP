# WASP v19.3.0 — Revision-Aware Browser Delta Cache

This candidate adds optional IndexedDB caching to Fast Home and progressive local browsing. Returning clients validate each page against the current server response. Unchanged pages receive a short acknowledgement. Changed pages can reuse unchanged rows while applying updates, removals and the current sort order.

The cache is limited to 32 bounded public pages. Search, private playlists, queue resolution and audio bypass it. Existing clients keep their ordinary API responses. The ten default slides are unchanged.

Upgrade from v19.2.1 with WASP_V19_BROWSER_DELTA_CACHE=0. No migration is required. Enable only after checking the deployed version and existing features. Use HTTPS or localhost. Disable the switch and redeploy to roll back.

Eight focused tests passed. A local browser module test exercised IndexedDB. See VALIDATION-REPORT.md for inherited failures and outstanding production tests. No live performance claim.

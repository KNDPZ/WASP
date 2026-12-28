# WASP v19.3.1b — Frontend Delivery and Static Asset Optimization

This optional M4 update targets the long gap between HTML delivery and the first API request observed over the AWS bridge. It preserves the existing Home, HIVE, profile, player, playlist controls and ten default slides.

- Preload one linked startup module and discover one combined local stylesheet early. Load the navigation icon pack asynchronously and keep profile code lazy.
- Use smaller WebP versions of the supplied 100-frame singer and default logo. Keep original files for fallback.
- Verify fingerprinted static files against the build manifest before serving them with immutable caching. Keep the optimized HTML private and uncached.
- Use /?wasp_assets=0#home to compare the original frontend. Script or stylesheet load errors trigger the same bypass. A new read-only delivery check and browser timing sample accompany the release.

Upgrade from exact v19.3.1a. Rebuild the image with WASP_V19_FRONTEND_ASSETS=0. Check the deployment guide before enabling it. No database migration, rescan, HIVE reindex or AWS change is needed. Disable the flag and redeploy for rollback.

Local validation covered six delivery tests, 83 critical tests, two synthetic 100k fixtures and the complete regression gate. All 34 inherited failures remain, with zero new failures. Browser checks used local fixtures. Production latency, resource use, live recovery and rollback remain unverified.

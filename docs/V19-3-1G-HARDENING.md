# WASP v19.3.1g — Final Hardening

This staging release clears the private playlist index, playlist rail and star caches on a detected account or role switch. Late account, playlist and rating responses are checked before reuse. Page fallbacks after storage or validation errors reject responses from an expired session generation. These protections apply in both modes. Audio and the existing queue remain mounted.

Deploy first with WASP_V19_HARDENING=0. Set to 1 to avoid rescanning unchanged delist rules and skip selected background reads from peers marked unavailable, stale or unverified. Older registries without a health field retain previous behavior. The browser override ?wasp_hardening=0 before the hash disables those optimizations for that page. Existing peer probes, access and playback checks remain active.

Use scripts/v19-hardening-check.py off --suite then on --suite in the matching deployment. Repeat with --base https://nullsec.site. The script checks the APIs and frontend delivery. An empty scope cannot prove real playback. Use scripts/v19-health-sample.py for resource observations. See docs/releases/v19.3.1g for deployment, rollback, issues and acceptance steps.

No migration or cleanup. Keep the existing state, music, uploads and prior image. Turn off the optional switch to compare behavior. Return to v19.3.1f to undo the always-on changes.

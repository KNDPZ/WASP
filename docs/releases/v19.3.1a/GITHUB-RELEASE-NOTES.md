# WASP v19.3.1a — Fast Home Resilience

This optional hotfix gives Fast Home one more chance to recover from temporary network failures. It also avoids a second download of the same local tracks and playlists during the immediate HIVE refresh when the current revision, policy and account checks permit reuse.

The startup trace identifies retry and fallback reasons without logging search terms, track identifiers or credentials. The full catalogue remains available for long queues, full views, unsupported routes and unavailable Fast Home services.

Deploy over v19.3.1 with WASP_V19_FAST_HOME_RESILIENCE=0. After baseline checks set it to 1 and redeploy. Restore 0 and reload tabs for feature rollback. No SQL migration, scanner changes, new disk cache or proxy edits. The verified playlist control fix and default slideshow remain in place.

All ten focused tests and 83 critical tests passed locally. Full regression has 648 passes and 34 inherited failures, with no new failing names. Live performance, deployment and operational rollback still require verification.

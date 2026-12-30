# WASP v19.3.1g — Final Hardening

Staging candidate for the final planned v19 performance patch. Clears cached playlist and rating views when WASP detects a change of account or role. Guards late responses and storage fallback reads. Keeps the player and queue mounted.

Optional background controls skip selected metadata reads to unavailable peers and reduce repeated work on unchanged delist rules. Adds a combined read-only deployment check and container sampler. No database migration or volume change.

Deploy with WASP_V19_HARDENING=0, verify, then opt in with 1. Keep peer recovery and existing flags active. Disable the switch for background rollback. Restore the v19.3.1f image for a full rollback.

83 critical tests passed locally. Full gate recorded 686 passes and 34 inherited failures with no new failures. Live staging, hosted CI and M4 acceptance remain pending. See RELEASE-CHECKLIST.md, VALIDATION-REPORT.md, DEPLOYMENT-INSTRUCTIONS.md and ../../roadmap/V19-PROGRESS.md.

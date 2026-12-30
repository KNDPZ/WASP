# WASP v19.3.1e — Rich Artist and Album Details

An opt-in staging release based on v19.3.1d Profile Hotfix 1. Artist, discography and album views can now assemble a selected catalogue from local tracks and eligible HIVE snapshots, with 100 candidates per request. Existing biography, gallery, Popular, release filters and playback controls are reused. Approved PollenForager groups, secondary artist credits, non-generic compilation titles and stored release years are included where available.

WASP_V19_RICH_DETAILS defaults to 0. Retain Collections, Profile patch 1, Docker cache protection and existing frontend flags. No new SQL or storage cleanup. Roll back the tab with ?wasp_rich=0 or disable the new stack variable and redeploy.

Local checks passed six focused tests and 83 critical tests. The full offline comparison retained 34 inherited failures with zero new failures. Production providers, audio, performance and rollback remain unverified. Global playlist discovery still uses an explicit full view. See the checklist, roadmap, deployment guide and validation report.

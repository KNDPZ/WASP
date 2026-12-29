# WASP v19.3.1d — Profile navigation hotfix 1

Keep Fast Home active when opening Profile, Find Users and public profile links. Retain existing guest checks, account APIs and the mounted player. The profile screen can now open without switching subsequent playlist browsing to the full library.

This maintenance build keeps release 19.3.1d and adds profileRoutePatch = 1 to status. It has a new startup bundle and original-module asset query. No new flag or migration. It does not repair peer outages or missing artwork. Local regression comparison shows zero new failures and 34 inherited failures. Live verification is pending.

# WASP v19.3.1i — On-Demand HIVE Radio

Radio now supports direct links and navigation from Fast Home without an automatic full catalogue download. The optional server route selects up to 100 tracks from local metadata and eligible indexed HIVE peers. Artist, Genre, Decade and Top songs keep the existing queue and player. Artist suggestions use paged library search. Artist and track quick radio can also use the selector. Saving the generated list opens the playlist through the existing collection path.

## Activation

Upgrade from v19.3.1h3. Keep the existing Instant Library prerequisites enabled. WASP_V19_RADIO defaults to 0. Verify the disabled state first, then set it to 1 and redeploy. No migration, provider reupload or volume replacement is needed. See DEPLOYMENT-INSTRUCTIONS.md.

## Release checklist and roadmap

- [x] Local browser playback on two routes, Worker and SQLite checks, disabled and enabled probes and regression comparison.
- [x] 704 passing tests. The same 34 inherited failures remain.
- [ ] Stage with a backup. Check real peer audio, member saves, autoplay, local and bridge latency, guest behavior and rollback.
- [ ] Continue the 19.3 route audit with shuffle and remaining legacy dependencies. See RELEASE-CHECKLIST.md and ../../roadmap/V19-PROGRESS.md.

Random sampling, exact metadata matching and the availability of peer tags can change station composition. Desktop and mobile live acceptance remains pending.

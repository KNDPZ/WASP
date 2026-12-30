# WASP v19 — Deferred issue ledger (noncritical unless evidence changes)

- **P2 UI/Loading:** Playlist detail can briefly show a large blank area and early 'Load more songs' while detail data fetches. Stage 1 production browser checks 8/8 passed; preserve roadmap priority.
- **P2 Fallback:** HIVE/user playlists and unreconciled local playlist references still call full legacy catalogue. Federated search does not replace these paths.
- **P2 Detail completeness:** Stage 3 local artist/album previews do not display complete BioScrapper/PollenForager data, aliases, gallery, HIVE discography, multi-artist soundtracks, or all-song album queues without using full view. Preserve original rich view until parity is safe.
- **P2 Navigation polish:** Re-rendering progressive list after a page fetch may visibly repaint/placeholders before records arrive; improve skeletons and scroll restoration only after roadmap gates.
- **P2 Search:** HIVE search was enabled on v19.2.1. Positive live search delist test wasn't completed while an active hidden artist rule existed (the owner intentionally removed rules for listening), though separate resolver delist test passed 5/5.
- **P2 Operations:** Occasional Caddy broken-pipe log on cancelled large `/api/tracks` delivery; no evidence of database corruption and CPU spike later returned to normal. Monitor trends rather than treat one warning as a blocker.
- **Safety escalation:** Any actual hidden track exposure, private data leak, missing playlist tracks, queue truncation, playback interruption, unexpected full rescan, persistent high CPU/OOM, or user data loss is **P0/P1** and halts canary activation.

## v19.2.1 additions
- P2: Saved snapshot results are partial. Existing legacy peer sync caps, unsynchronized peers, second-hop Mobile Bridge catalogues and rich HIVE detail/playlist coverage still use the full library. Source health is based on last observed probe, with a 24-hour cutoff; catalogue may change between syncs.
- P2: A partially reindexed peer is deliberately omitted until all its shards are ready. Search pages alternate local and peer slots and may be short, especially for hidden or sparse peer matches. Window is capped at 500 candidates and 100 origins.
- P2: Orphaned community snapshot metadata may remain in existing storage after permission removal; read authorization excludes it immediately. No destructive cleanup in this release.
- P2: Need real browser and Worker/D1 measurements, DB growth and backfill costs. Existing 34 baseline failures remain tracked, including historical version assertions, older UI and scanner checks. Production acceptance requires separate evidence.

## v19.3.0 follow-up

- P2. AWS WASP showed Connected with zero songs despite a health error and roughly 616 hours since success. Verify the health indicator separately.
- P2. The search sample showed one indexed peer. Later storage had two ready peers. Recheck eligibility, timing and distinct source identities before claiming both are served.
- P2. Measure request headers, hashing CPU, storage eviction, long queues and full-library fallback. Warm savings may be small for compressed pages. The browser store does not purge expired data on a timer.
- Stop activation for stale or unauthorized results, broken playback, lost queues or operational instability. Keep v19.3.1 artwork and bridge work separate.

## v19.3.1 status

- Mosaic play control. Reproduced with the old CSS and fixed in local browser tests. Confirm on the deployed Users playlists grid with real audio.
- HIVE. Later v19.3.0 query returned two indexed peers. AWS WASP health display remains separate.
- Repeated announcements and site settings. Candidate reduces request frequency. Verify arrival delay, focus and editing behavior.
- External latency spikes. Individual API requests reached 6,359 ms in the supplied v19.3.0 capture. No attribution to AWS, Nginx or Tailscale yet.
- Artwork. First downloads still use original images. Independent artwork changes without a catalogue revision may wait for normal cache expiry. Test slow connections and large image sets.
- Keep 34 inherited suite failures visible. Stop rollout for privacy, delist, playback, missing tracks, stale settings affecting access or sustained resource regressions.

## v19.3.1a

- Playlist control issue closed by user confirmation on deployed v19.3.1. Retain regression coverage.
- Slow-network startup remains open pending live verification. Trace the actual reason before attributing any full load to the bridge.
- Single-attempt status discovery and automatic full-library routes can still trigger a large download. Repeated outages can lengthen startup. Check revision availability on the deployed instance.
- Validate queue and HIVE behavior after peer sync. Do not suppress policy-driven reloads to meet transfer targets.
- GitHub file uploads may omit .env.example. Check both NETWORK_POLISH and FAST_HOME_RESILIENCE lines. CI diagnostics retained. No known-failure additions.

## v19.3.1b additions

- High latency before HTML finishes is still open. A bundle cannot remove the first document round trip. Measure AWS ingress, upstream timing and Tailscale independently.
- The linker targets the current named-import graph. Future syntax, new mutable exports, relative CSS URLs or new startup entries need review. The pack includes icons for hidden tabs and loads separately. Measure the trade-off on mobile.
- Older embedded browsers may lack replaceChildren or Array.at. The local browser fixture provided those APIs. Verify real target browsers including transparent animation rendering.
- Delayed tabs can reference a previous build. Unknown hashes return 404. Test the original frontend recovery path during deployment. Do not rely on a frontend retry to recover a runtime exception.
- Static digest checks read each selected file into memory. Measure concurrent load and Worker CPU before wider activation. Confirm the bridge retains the intended response headers.
- GitHub upload must preserve WASP_V19_FRONTEND_ASSETS=0 in .env.example. Prior Actions warnings and remote CI results remain separate from local test evidence.

## v19.3.1c maintenance · escalated items

- P1 · User measured 51.295 GiB of expired indexed responses on a 93% full filesystem. Docker bypass and separate offline cleanup prepared. Verify actual free space and recurrence. Do not clear R2, D1 or the full state directory.
- P1 · The user recorded 373 OTLP export errors in three minutes and 922 MiB of observability state. Local Explorer opt-out is a mitigation attempt. Confirm runtime support and check export errors and trace growth. Existing trace history is retained. Docker log rotation applies only to the configured logging driver.
- P2 · AWS WASP was repeatedly unreachable. Monitor optional relay and scheduled catalogue cooldowns. Other peer jobs can still make requests. Relay cooldown and Worker cooldown are independent and reset on process restart. Healthy catalogue downloads and playback need verification.
- P2 · Monitor CPU, reads and latency on legacy clients after bypassing the shared catalogue response cache. Temporary rollback can reintroduce growth.
- P2 · Keep the 11 unreferenced blobs from the observed snapshot. No ownership claim or automatic deletion. Concurrent changes can affect preview counts.
- P2 · Source pins follow reported versions. Verify installation on Node 22 and registry availability. Prior release asset retained to keep the overlay additive. Only the current manifest is served by the optimized route.

## v19.3.1d disposition

- The operator recovered 51.362 GiB, verified D1 and confirmed the cache guard. Keep the trace store and durable state. Recurrence, logging and retry cadence need a longer observation period.
- Local candidate covers public, server, eligible peer and owned detail loading, selected reference recovery, scroll on append and saved queues. Confirm under real latency and on touch devices. A status line replaces early page controls during reads. Navigation back to a route currently starts a fresh list.
- Peer playlist snapshots are JSON chunks. Response pages are bounded, but scanning chunks and sorting can still cost CPU. Measure large peer lists and compare live membership and artwork.
- The account management grid keeps the existing owner API and import form. Its cover hydration caps at 450 references, with a fallback cover on missing data. Editing opens the full view. Verify playlist import, reactions and copy on signed-in accounts.
- Resolve requests carry IDs in the query string. Keep access logs private and remove query strings before sharing diagnostics. No session token is added to these URLs.
- Open fallback cases include unsupported routes, unavailable saved queue rows, changed IDs, missing peer snapshots and user-requested full view. Track the reason with the startup trace. Keep the existing 3,000 saved-ID cap visible in acceptance testing.
- GitHub Actions on Node 22 and the earlier missing .env.example key issue need confirmation on the actual commit. Do not skip a failed test or expand the failure allowance.

## Profile patch 1
- The profile fallback was a blocking issue for collections acceptance. Fix tested locally. Repeat the operator sequence on staging.
- Separate 503s from the AWS WASP and TEST relay paths, artwork 404s and remote 500s remain open. Check affected playback and image loading. A 503 alone does not establish why the upstream request failed.

## v19.3.1e
- The user confirmed profile navigation and the 70-song queue without a legacy download. Prior peer availability and artwork errors remain open. A fallback hero icon does not recover a broken upstream.
- A page is limited to 100 candidate rows. Alias, credit and compilation grouping can scan the database on each page. Measure before enabling on quota-limited Workers. For selections beyond 5,000 candidates use explicit full view.
- Features requiring global metadata, including Featuring playlists, still offer full view. Similar artist availability can be incomplete outside the selected set. Compare ambiguous album editions, non-Latin spellings, punctuation variants, peer listen counts and duplicate recordings before promotion.
- Peer recovery is planned for v19.3.1f. Investigate if only one peer remains eligible. Stop promotion on access-control failures, unplayable queues or incorrect identities.

## v19.3.1f staging observations

- v19.3.1e had two indexed peers again. The browser recorded repeated artist 404s, 82 API calls and 3,147.52 KB overall. Five detail pages accounted for about 42 KB. Measure other endpoints separately before assigning a cause.
- Missing upstream images, concurrent misses and nonqueued hero images can still produce errors. Check identical URLs and revision changes separately.
- Sample CPU again after startup. One 146.01% observation cannot establish a trend. Compare relay lookup load and database reads with recovery off and on.
- Confirm real playback when an alternate source is available and when none exists. Recheck HTTP errors and stale indexes after recovery. Access leaks and repeated playback regressions block promotion.

## v19.3.1g update to the historical ledger

- Bounded collection and rich detail routes now exist. Earlier blanket statements on legacy-only playlists and previews describe older stages. Verify private and large selections, explicit full view and unsupported routes separately. Admin playlist rail still reads the server playlist list.
- v19.3.1f returned two healthy and one unavailable on both origins. Registry agreement alone cannot prove recovery, revocation or alternate playback. Do not assume the unavailable identity from counts.
- 240.71% CPU occurred on the replacement container. The earlier 13.05% came from a different container. Collect steady intervals and compare similar traffic before assigning cause.
- Initial or parallel 404s, real gallery and album parity, repeated artwork traffic, volume growth and 34 baseline failures remain open. Review the hosted CI result separately.
- Account changes are detected on account refresh. A background tab may lag a cookie change. Test fresh navigation and active sessions separately. Preserving the current queue is deliberate. Do not promote if a new viewer can browse another user's private playlists.

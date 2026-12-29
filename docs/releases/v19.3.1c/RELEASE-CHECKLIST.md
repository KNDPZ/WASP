# WASP v19.3.1c checklist

## Local verification

- [x] Exact source baseline hash recorded. Source, API, website, admin, versioned imports and generated manifest synchronized.
- [x] Full and update ZIP overlays checked. Original slide document, playlist CSS and known failure list retained.
- [x] Docker bypass, Cloudflare and rollback writes, cooldowns, guest denial, gateway authorization and maintenance safety tested.
- [x] Local delivery on/off, critical suite, synthetic 100k fixtures and full regression comparison run.

## Before release acceptance

- [ ] Review actual GitHub tree, dotfiles, CI and Node 22 image build. Retain current stack, image ID, credentials outside Git and a verified backup of durable data.
- [ ] Confirm correct volumes, Docker cache bypass, existing flags and both public and direct delivery checks. Review Admin storage totals.
- [ ] Preview eligible records, schedule quiet window, run offline tool, verify actual free space and post-start counts. Do not run during other maintenance.
- [ ] Confirm login, private data, playlists, HIVE search and identities, delists, queue, audio playback and artwork. Verify manual peer refresh and optional backoff independently.
- [ ] Record container health, cache growth, trace usage, log rotation, OTLP counts, legacy client latency and database load over 1 h, 24 h and 7 days.
- [ ] Compare cold and returning LAN and bridge P95. Perform operational rollback exercise. Keep M4 open until verified.

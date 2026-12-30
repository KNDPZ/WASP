# WASP v19.3.1g checklist

- [x] Account change resets playlist index, rail, ratings, collection and rich view state. Late reads and delta fallback have generation checks.
- [x] Optional background peer and delist polling controls with explicit opt-in.
- [x] Source version sync, frontend build, local synthetic API checks and browser fixture. See VALIDATION-REPORT.md for limits.
- [x] Package overlay, default featured HTML, stylesheet and baseline failure list compared against v19.3.1f.
- [ ] Record current image, Git SHA, stack settings and volume paths. Verify backup and restore on isolated storage. Check GitHub CI and version in sidebar, website and notifications.
- [ ] Compare off/on staging checks, bridge and local. Sample idle CPU, memory and disk before and after enabling.
- [ ] Test two accounts, guest redirect, private rail and artist listings, queue continuity, real playback and album gallery.
- [ ] Verify delists, peer outage, revocation and recovery on a controlled test instance. Rehearse full rollback.
- [ ] Complete M4 desktop and mobile timing, storage trend and issue review per ../../roadmap/V19-PROGRESS.md.

Stop promotion for unauthorized content, lost queue entries, incorrect playback, unexpected full catalogue downloads, persistent resource spikes or data loss.

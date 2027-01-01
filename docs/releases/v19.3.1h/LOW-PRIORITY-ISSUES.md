# WASP v19.3.1h — Open issues

## Acceptance blockers before leaving v19.3

- Verify access parity using known IDs and accounts. Primary artist grouping uses stored credits and SQLite lower/trim. Compilation grouping, aliases, non-ASCII search, missing album tags and featured credits can differ from legacy views. Home artist and album suggestions derive from recent songs or the visible search results.
- Test mixed remote queues on real peers, including peer availability changing mid-page. A selected song still waits for preceding pages. The sidebar song list reads the selected playlist before painting. Rapid queue changes, late edits with unchanged counts, refresh during loading and auto-advance at a page boundary need live tests.
- Some paths still load full metadata. Examples include global or artist shuffle, editing, featured playlist lookup, radio, compatibility and recovery. Admin sidebar still reads server playlist metadata. Owner grid reads the signed-in user's playlist references. Some failures and unusually large selections can trigger expensive reads. Large grids accumulate DOM nodes as pages append.
- HIVE eligibility follows existing snapshot freshness, permissions and the 100-peer index cap. Empty, stale or unreachable peers cannot supply playable tracks. Confirm recovery and monitor relay errors. A failed registry read can temporarily omit peers.
- Compare latency on actual storage and the bridge. Hidden-result policy checks, unindexed group scans, search filters and peer JSON parsing can add database work. No continuous server push or persistent catalogue response cache was introduced.
- Existing limits include 50,000 playlist items for full queue preparation and 5,000 rows before rich detail fallback. Test long saved queues and slow networks. A complete backup, isolated rollback, long-duration storage monitoring and hosted CI remain open.

## Earlier history

The previous release ledger is preserved in docs/releases/v19.3.1g/LOW-PRIORITY-ISSUES.md. Earlier manual catalogue controls remain available with the new feature disabled. The 34 inherited test failure names are in VALIDATION-REPORT.md.

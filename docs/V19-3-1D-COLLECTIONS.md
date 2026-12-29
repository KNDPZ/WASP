# WASP v19.3.1d — Progressive Collections

Optional staging build for the playlist and queue work remaining in M4. Enable WASP_V19_COLLECTIONS only after the default-off check. Requires Fast Home, progressive browse, query and search APIs, ready indexes and force legacy off. Keep HIVE Search on for indexed peer reads.

## What changes

- Server, Users and Peer lists fetch ten cards at a time. Each preview resolves up to nine artwork candidates. The configured primary peer is included with local lists. Search within lists filters loaded cards.
- Playlist detail reads up to 50 references at once. Owner detail requires the matching account. The account grid retains its existing management API. Select Manage and edit for the full editor.
- Play, shuffle, row selection and copy assemble the selected playlist before acting. A missing or blocked entry requires confirmation before partial playback. Copy stops on unavailable entries. No partial queue is committed on a failed page. Use Open complete library to investigate.
- The resolver uses local tracks, known duplicate survivors and eligible indexed HIVE records. It does not call arbitrary upstream addresses. Unsupported or stale references can be unavailable. Remote playback still uses the normal relay.
- Saved queues beyond 12 or with remote IDs use bounded resolution with a 20-second batch budget. The existing 3,000-ID session limit remains. On missing or substituted IDs the original restoration path runs. Full playlist actions have a separate 50,000-reference ceiling.
- The tab switch ?wasp_collections=0 before the hash restores prior browsing. Disable the environment flag and redeploy for stack rollback.

## Verification

Use scripts/v19-collections-check.py and docs/releases/v19.3.1d/DEPLOYMENT-INSTRUCTIONS.md. This version adds no schema migration or cleanup. The old cache maintenance utility remains restricted to its supported versions. Do not run it for this release.

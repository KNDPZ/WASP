# WASP v18.9.0 — Validation report

**Source baseline:** actual GitHub commit `96fe44e` exported by the user as `WASP-current-HEAD.zip`. Quick Facts source and tests were verified in that archive. The release patch was generated and reconstructed against this exact source tree.

## Tests

- Node.js API/source regression suite: **374 passed, 0 failed** (`node --test tests/*.test.mjs`). See `tests/v18_9_0_hive_startup.test.mjs` for newly added coverage.
- Fast peer cache: registry allow-list prevents unregistered peer snapshot entries from appearing.
- Timeout: a deliberately stalled peer JSON fetch aborts and returns a safe fallback.
- Load sequence: source contract asserts quick cached stage, first render and later background sync.
- Version identity: numeric package/Worker/html alignment, public no-store build API, admin SHA display.
- Existing playback queue restoration and sound element remain unchanged.

## Limits

- Chromium was not available in the build container (browser executable missing); the new optional `tests/ui_v18_9_0_progressive_startup.py` browser integration smoke check could not run here.
- Docker image build, real Cloudflare Workers deployment, AWS bridge, real offline peers, D1/R2 and live user playback continuity were not tested.
- Actual response time benefit must be measured against production before/after with identical network and cache conditions.
- Documentation release base is not necessarily identical to the current repo HEAD; a patch conflict requires a manual merge, not a forced replacement.

## Windows preexisting failures

The user ran Node v26.13.0 on Windows and reported 13 failures among 373 tests in the earlier partial v18.9.0 tree, including Windows path/rename/permissions/symlink assumptions in historical tests. These results do not establish production regressions and have **not** been declared passing on Windows. Run the focused `node --test tests/v18_9_0_hive_startup.test.mjs` check in the isolated worktree; investigate the broader failures separately before a production rollout.

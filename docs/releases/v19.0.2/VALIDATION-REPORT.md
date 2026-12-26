# v19.0.2 validation evidence (local only)

- Baseline: user-provided v19.0.1 full-source ZIP, extracted and modified; no GitHub or live deployment performed.
- `node --test tests/v19_0_0_performance.test.mjs tests/v19_0_1_catalogue.test.mjs tests/v19_0_2_indexes.test.mjs`: 31 passed, 0 failed.
- `node scripts/check-v19-regressions.mjs`: 597 total, 563 passed, 34 known baseline failures, 0 new failures.
- `node scripts/v19_0_2_shadow_fixture.mjs 100000`: success, index exists; artist and album reference parity true; EXPLAIN uses group index.
- Worker route tested via native SQLite emulating D1; default off=404, missing index=503, installed index=200.
- Code syntax (`node --check`) and Docker start shell syntax (`sh -n`) pass.

**Unverified:** actual Cloudflare D1 query costs and write quotas; Docker image build; real browser audio/peer flow; real 100-client load; scanner process/boot drive behavior; rollback rehearsal. Passing tests do not imply live deployment readiness.

# v19.3.1i issue ledger

- Radio limits the response, but database work can still grow with catalogue size. Decade joins and random ordering may be expensive on large D1 deployments. Profile real CPU, rows read and concurrency before broad rollout.
- Matching uses SQLite case handling, normalized whitespace, direct artist credits, optional similar artists and shared genre tags. It can differ from legacy accent, substring and related-genre matching. Peer metadata may lack a year or genre. The genre menu returns up to 4096 labels. Artist suggestions rely on primary artist groups.
- Selection filters a sample of up to 300 candidate references for visibility. Delists, duplicate chart matches, offline peers or missing metadata can yield short queues. Top songs uses up to 100 public aggregate rows. No raw listening history is returned.
- Other routes and error recovery can still trigger legacy loading. Audit Shuffle All, Artist Shuffle, Surprise Mix, chart and history routes, requests and playlist editing before closing 19.3.
- h2 remains skipped. The h3 refresh reminder is retained. Known ad listener, artwork and peer issues and the inherited regression list remain open.

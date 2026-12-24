# v19.0.0 — Baseline observation and safety

The original `/api/tracks` endpoint, legacy loading, HIVE peers, player,
scanner, authentication, privacy and delisting remain unchanged. Server-side
startup timing is opt-in with `WASP_V19_PERF_ENABLED=1`, and client timing is
opt-in via `?wasp_perf=1`. No request body, URL with parameters, credentials
or user data is recorded or uploaded. All future fast-loading APIs are
unavailable/disabled and the legacy kill switch defaults to on.

See `docs/releases/v19.0.0/` for deployment, recovery and verification steps.

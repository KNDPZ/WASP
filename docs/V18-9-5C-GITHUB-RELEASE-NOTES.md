# WASP v18.9.5c — Public Catalogue Timeout Reliability

## Fix

- The full `/api/tracks` catalogue receives up to **240 seconds** for transfer and JSON parsing instead of the previous 20 seconds.
- Other small API calls retain the existing 20-second timeout.
- No changes to song IDs, scanner paths, Docker volumes, playlist matching, metadata, or Cloudflare settings.
- Keeps v18.9.5b Artist Name/Songs sorting.
- Synchronizes package and static asset/browser version strings to v18.9.5c. Docker/Worker build-time version sync is expected to update `src/index.js` when `npm run build:docs` runs.

## Why

An existing public route returned a valid decoded 47.35 MB music catalogue in 16.1 seconds, but another attempt was cancelled at 20.0 seconds with no complete body. The old `getJson` handler aborted *every* request at 20 seconds. A large catalogue sometimes finished fetching headers (HTTP 200) before the abort interrupted the response body, leading to misleading `answered 200` parse failures.

## Deployment

Upload the files inside `GITHUB_FILES` to the matching repository paths on `main`, preserving directories. Build and redeploy your WASP Docker image, then hard-refresh the page. Confirm `/#artists` still has the sort controls and check `/api/tracks` on the public route.

## Testing and limitations

Syntax checks and source-contract tests run locally. A full live end-to-end Docker/Cloudflare test is not available here. This is a **temporary reliability improvement**, not a substitute for future paginated catalogue APIs. Transfers that last more than four minutes or fail for unrelated reasons will still fail.

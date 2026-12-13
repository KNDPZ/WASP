# v18.9.2 — Persistent Playback Index & Fast Folder Scans

## Objective

Restore a previously indexed, unchanged song as soon as the Docker gateway starts, **without waiting for every mounted music root to finish a new scan**. This helps large ZimaOS and mergerfs installations with `/music`, `/music2`, `/music3`, and `/music4`.

## What changed

- The Docker gateway loads the last successfully committed `folder-index-v183.json`, checks the registered Docker music mounts and optional mergerfs protection, then restores validated cached track references into the playback catalogue **before opening its HTTP listener**.
- Playback of a cached track checks that the path and server-derived ID are valid, that the file still exists as a regular file under its allowed music root, and that the resolved path has not escaped that root. The delist policy is still checked before streaming.
- The background scan processes roots with saved tracks before uncached roots. An unchanged file is identified using its size and modification time and its embedded tags are **not reparsed**.
- Each root is indexed and marked **Complete independently** after its database batches have succeeded. A long scan of `/music` does not hold a ready `/music2` or `/music3` hostage.
- New files become eligible for playback as the scan verifies them. The durable cache is saved per completed root, not only after all roots have finished.
- If the source mount disappears, the scanner reports an error for that root instead of committing a destructive empty catalogue. The v18.9.1 mergerfs marker checks remain enabled where configured.

## Important limitations

- If a root has **never** had a successful scan, it cannot be restored from cache; its first scan still reads and parses each new file.
- To detect additions and deletions reliably, a background directory walk still runs. The change avoids *reparsing* unchanged files; it does not falsely claim zero disk operations.
- Existing files whose content or timestamps have changed may require metadata reprocessing. Files absent from their approved mount are not streamed even if the cache references them.
- This is a Docker gateway improvement. The Cloudflare Worker code only changes its release identifiers and supporting documentation.
- Never delete your last copy of a music file until the alternate storage location has been validated and backed up.

## Expected behavior for the reported ZimaOS server

The 53,573 previously cached `/music2` and `/music3` tracks can be restored for on-demand verified playback immediately after startup. `/music` had zero cached tracks at the time of diagnosis, so that root requires one successful complete scan before the new index can accelerate its next restart. An empty `/music4` legitimately remains empty.

## Verification

1. Redeploy the Docker image (not merely the Cloudflare Worker).
2. Check Docker logs for `WASP playback cache restored:`; the number should reflect validated cached tracks on mounted roots.
3. Check that songs from `/music2` and `/music3` play while `/music` is being scanned.
4. Confirm each root independently becomes `complete` under Admin → Music Folders.
5. After `/music` completes successfully, confirm `folder-index-v183.json` contains its path entries; then reboot once and retest.
6. Check `GET /api/version` on each deployment. It should identify `18.9.2` only where deployed.

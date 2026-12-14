# Required GitHub edits after uploading `GITHUB_FILES`

**Do not skip these two edits:** the uploaded file alone cannot register a new API case inside your existing Worker or change its installed-version API. They are intentionally small to preserve the complete latest Worker code.

## 1 — Connect the per-artist telemetry endpoint

Open `https://github.com/KNDPZ/WASP/edit/main/src/telemetry.js`.

At the top of `src/telemetry.js`, with the other imports, add:

```js
import {artistListeningTrend} from './artist-listening-trend.js';
```

Near the bottom, locate the existing block:

```js
  if(url.pathname==='/api/telemetry') {
    try{return result(await telemetrySummary(env,url));}
    catch(e){return result({error:text(e.message)},400);}
  }
```

Replace **only that block** with:

```js
  if(url.pathname==='/api/telemetry') {
    try{
      if(url.searchParams.has('artist')){
        await ensureTelemetrySchema(env);
        return await artistListeningTrend(env,url);
      }
      return result(await telemetrySummary(env,url));
    } catch(e){return result({error:text(e.message)},400);}
  }
```

Save/commit. The normal telemetry endpoint continues to behave as before for requests without `artist=`.

## 2 — Sync installed-version information

Open `https://github.com/KNDPZ/WASP/edit/main/src/index.js`.

Find the existing `const BUILD_VERSION = ...` and `const BUILD_LABEL = ...` lines. Update **only these two constants** to:

```js
const BUILD_VERSION = '18.9.4a';
const BUILD_LABEL = '12-Month Artist Listening Trend';
```

Save/commit.

## Verify

The two new files should exist in GitHub:
- `public/artist-listening-trend.mjs`
- `src/artist-listening-trend.js`

After rebuilding the Docker image, open an artist such as ATEEZ and check the graph between the song-count line and Biography buttons. A direct `GET /api/telemetry?artist=ATEEZ` must return JSON with `ok:true`, `months` (length 12), and `days`.

No changes to Docker mounts or `WASP_MUSIC_AUTO_SCAN` are required.

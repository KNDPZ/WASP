# WASP v18.9.5 — Featured Slides Marque

## Feature

The new **Marque** block is under **Admin → Settings → Featured Slides**. It has:

- **Enable marque** checkbox, unchecked by default.
- **Top / Bottom** radio buttons for placement relative to the Home Featured Slides carousel (Top is the default).
- **Repeating message** field (default `MESSAGE`).
- **Background color** picker (default `#e9c804`, caution-tape yellow).
- **Text color** picker (default `#000000`, black).
- Fixed Poppins SemiBold font, repeating text moving right-to-left for 60 seconds per loop, a drop shadow, and reduced-motion support. No admin font selector.

Only Home displays the marquee. When no Featured Slides carousel is enabled, an enabled marquee appears above the first Home content rail.

## Persistence and backward compatibility

**No database schema or new API is required.** Marque settings are encoded as a non-executable HTML metadata comment at the end of the existing `ad_html` field of the Featured Slides settings. The existing `/api/site` and administrator-only `PUT /api/admin/settings` endpoints read and write the value. Saving a marquee preserves the existing slide HTML, and saving Featured Slides via the existing button also preserves marque settings when the module has loaded. The comment is intentionally ignored by HTML rendering.

This is a compatibility approach for v18.9.5, not a separate D1 table. Administrators should avoid manually deleting the `WASP_MARQUEE_V1895` HTML comment from the underlying saved slide code outside the admin UI. If the slide code is replaced by an older version of WASP, the marquee configuration may be lost; no audio or playlists are affected.

## Deployment

1. Upload the files inside `GITHUB_FILES` to the matching repository paths on `main`; do not upload the outer `GITHUB_FILES` directory.
2. Update `BUILD_VERSION` and `BUILD_LABEL` in the current `src/index.js` to `18.9.5` and `Featured Slides Marque`. **Do not replace `src/index.js` from an older release.** The full Worker file is excluded deliberately to preserve your v18.9.4a artist-telemetry fix and other newer code.
3. Review GitHub Actions and rebuild/redeploy the Docker image (not just restart the container). Preserve existing mounts, volumes, D1 state, and `WASP_MUSIC_AUTO_SCAN=0` if currently set.
4. Open `/admin.html#settings` → Featured Slides → Marque. With the checkbox off, Home must appear unchanged. Enable the marquee, configure and save; visit `/#home` to check top/bottom placement. Reload and verify persistence.
5. Verify `curl -sS http://127.0.0.1:8080/api/version` reports 18.9.5 after the rebuild.

## Known limitations

- The complete current `src/index.js` was not available; the version-constant change is a separate required two-line GitHub edit. Skipping it causes `/api/version` and the dynamically updated sidebar to show the previous version.
- The standalone HTML entry points were prepared from the latest local v18.9.4a release artifact available to this build. Check the GitHub comparison before committing; do not overwrite unrelated changes that may have landed after that artifact.
- Poppins loads from Google Fonts when available; otherwise the fallback sans-serif font is used.
- Local Node.js syntax and configuration tests pass. Live ZimaOS/browser end-to-end testing was not performed.

# WASP v18.9.6a — BioScrapper Settings & Artist UI Refinements

## What's changed

1. **Admin connection settings:** Under `/admin#artistbio`, administrators may enter a BioScrapper URL and **read-only API key directly in the WASP WebUI**. The key is saved server-side in WASP's existing D1/Miniflare `settings` table, never returned from the configuration GET endpoint, never placed in browser-accessible app metadata, and is masked in the form. A blank key preserves the previous key; the remove checkbox removes the saved key. Legacy `BIOSCRAPPER_API_KEY` Worker/Docker env bindings remain supported as fallback for existing deployments. A saved key takes precedence.
2. **HTTPS access:** HTTPS BioScrapper origins are accepted. Private LAN HTTP origins remain supported for LAN deployments. The key is sent by the WASP server-side adapter. WASP's own gallery and metadata URLs remain same-origin to users of S1 or nullsec.site. A public/remote WASP server must be able to reach the configured HTTPS BioScrapper origin or private network route; entering a LAN-only IP cannot grant access to an external server.
3. **Live artist search:** While on an artist page, the global search bar displays animated matching artist results with image, name, and HIVE song count. Click to visit; Enter selects the top result; arrow keys navigate. Existing general catalogue search and artist-grid sorting remain intact.
4. **Gallery:** Removes the "Original image page" link. Navigation arrows become subtle translucent side overlays. The gallery dialog, main image stage, header, and thumbnail strip keep constant dimensions while photos change; images are contained at natural size unless reduction is required. Desktop and mobile layouts are supported.
5. **Tags:** Tag clicks show up to nine matching scraped-artist tiles, using similar-artist styling, with Show more when necessary. `/#tag/<tag>` lists the full saved tag matches in pages of up to 60, with Previous/Next navigation. Results come from BioScrapper's saved public archive, not a WASP full-catalogue scan.
6. **Biography:** Removes the narrow character-width cap in the artist information panel, allowing the paragraph to use the entire available panel width.
7. **Release sync:** Build labels, CSS/JS asset versions, navigation and admin sidebar identify v18.9.6a.

## Security / API-key storage

The saved read API key is stored as a **server-side value in the existing WASP database**. It is not encrypted separately at rest: protect D1 access and backups as secrets. Only authenticated WASP administrators can save or check configuration, and `/api/bioscrapper/admin/config` returns `key_configured` but never returns the key. Operators using a managed Worker secret may continue using the environment-variable method instead. Use HTTPS for remote WASP administration and BioScrapper connections.

## Migration / deployment

Apply the root-ready update ZIP to WASP v18.9.6. No database migration is required; the existing `settings` table is reused. Upload files directly to the matching GitHub repository paths and rebuild/redeploy the current Worker or Docker image. **Do not replace the persistent WASP local-state volume, delete music mounts, or run Docker prune with volumes.** Existing `BIOSCRAPPER_URL` and `BIOSCRAPPER_API_KEY` settings remain optional fallbacks.

Open `/admin#artistbio`; paste the desired origin and API key, **Save settings**, then **Test connection**. Test from the public S1/nullsec.site origins separately. If remote WASP cannot reach `http://192.168.x.x`, use a trusted reachable HTTPS BioScrapper reverse proxy or private tunnel.

## Known limitations

- Production GitHub/Portainer/Cloudflare deployment was not performed from this environment; HTTPS connectivity depends on routing, DNS, TLS and server reachability.
- BioScrapper's distinct identities do not yet trigger automatic HIVE track reassignment. The existing ambiguity safeguards remain.
- This release does not rename BioScrapper. The proposed WASP-themed branding (e.g. PolenForger) remains a separate decision.
- Older WASP tests pin obsolete release numbers; those baseline-only failures remain until the legacy test fixtures are modernized.

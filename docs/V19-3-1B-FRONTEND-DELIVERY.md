# WASP v19.3.1b — Frontend Delivery and Static Asset Optimization

Optional within v19.3.1 (M4). Start with WASP_V19_FRONTEND_ASSETS=0. With force legacy disabled, set this switch to 1 to opt into the bundled Home entry. Open /?wasp_assets=0#home for the original frontend. This change requires no catalogue migration.

The build links 27 startup modules into a single module, preloads it early and merges three local stylesheets. The Poppins stylesheet loads separately. Navigation icons use one asynchronous module with the original images as fallback. The original animation and logo remain available alongside smaller WebP versions. The profile module stays lazy. Critical file load errors navigate to the original entry with the same route. This recovery does not cover arbitrary script execution errors.

Only five manifest-listed static files with verified SHA-256 bytes receive year-long immutable caching. The optimized HTML uses private, no-store. Run npm run build:frontend after editing startup sources. The linker supports only this flat, acyclic named-import graph. Review any new syntax, live bindings, import aliases or new module side effects before release. Never edit generated assets by hand. Validate fresh and returning sessions on the public bridge. See docs/releases/v19.3.1b for the deployment checklist and rollback.

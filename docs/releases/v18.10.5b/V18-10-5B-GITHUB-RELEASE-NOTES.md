# WASP v18.10.5b — Full-Screen Mobile Boot Trace Hotfix

## What's changed

- Removes the faint green horizontal scanlines entirely, leaving the live boot screen solid black with green diagnostic text.
- The startup log now uses the **full available viewport height on narrow/mobile browsers**, from below its title to the bottom, rather than being confined to a short lower strip.
- The original WASP loading GIF, progress bar and stage labels remain in front of scrolling green diagnostic text, even on minimum-width windows.
- Hides the scrollbar while preserving log scrolling, stage diagnostics, Copy diagnostic report and retry behavior.
- Updates version labels and asset cache-busting references to `18.10.5b`.

## Compatibility

Upgrade baseline: **WASP v18.10.5a**. Styling and version-only update. No database migration, music scan, Docker setting change or server endpoint change is needed. Existing player and user accounts are not changed.

## Verification

Focused Node startup and mobile boot-layout tests passed. Browser behavior on your deployed domain has not been tested in this environment. The built artifacts must be deployed to take effect.

# WASP v18.10.0b — Browser Startup Hotfix

Baseline: v18.10.0a. Upload the files from the changes-only ZIP to the matching paths in your WASP GitHub repository. Commit, rebuild and redeploy with existing Docker volumes and music mounts unchanged.

Confirmed root cause: missing `)` in `public/app.js` Publish WASP links renderer (original source line 4386) triggers an `Uncaught SyntaxError` and prevents any player startup code from executing. No database or scanner change is needed.

After deployment, verify `/api/version` returns 18.10.0b and Ctrl+Shift+R to bypass the cached broken script. Open F12 Console and confirm no syntax error is shown.

# WASP v18.10.0a — Hotfix from v18.10.0

This is a changes-only patch for the exact WASP v18.10.0 GitHub repository. Extract the ZIP locally and upload the extracted files into the corresponding repository paths. Uploading the ZIP as one GitHub file will NOT update WASP. Commit, rebuild, and redeploy the container. Do not remove the Docker volumes or music mounts. `/api/version` should report `18.10.0a` after deployment. Hard-refresh (Ctrl+Shift+R).

Main change: optional social-profile browser module is now loaded on demand rather than before the player starts. A 45-second informational message will explain how to diagnose a loading stall. Last.fm/PollenForager, audio storage, scanning, D1 records and metadata worker schedules are unchanged.

Read `V18-10-0A-GITHUB-UPLOAD-INSTRUCTIONS.md` for details.

# WASP v19.3.1h — On-Demand Library

This M4 staging candidate keeps the existing startup diagnostics and audio player. Enable WASP_V19_INSTANT_LIBRARY=1 after verifying v19.3.1g settings, the staged build and the off check. The default is 0. Keep Fast Home, query and search APIs, progressive browsing, groups, details, collections, rich details and HIVE search enabled, with force legacy off.

- Home displays recent songs immediately after bootstrap. A separate HIVE row loads from eligible indexed peers. Browse HIVE songs from Recently Added or the Home row.
- Artist and album pages combine primary credits across local and eligible peer libraries. Scroll for further pages. Search also finds playlist names beyond the loaded cards.
- Play reads the selected playlist under the current session, starts at the first available page or requested song, then adds remaining pages in order. Missing tracks produce a notice. Shuffle and copy prepare the selected list first.
- Global shuffle, editing, featured playlist discovery, unsupported routes, oversized details and recovery can still use the compatibility loader. Full metadata can be expensive over a bridge. Music availability depends on permissions, index health, delists and reachable peers.

For testing and rollback see docs/releases/v19.3.1h/DEPLOYMENT-INSTRUCTIONS.md. No new migrations, music moves, telemetry service or background catalogue broadcasts.

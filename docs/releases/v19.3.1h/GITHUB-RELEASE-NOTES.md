# WASP v19.3.1h — On-Demand Library

This v19.3 staging candidate removes the Home catalogue prompt when enabled. Home, HIVE browsing and playlist playback can start with an empty browser cache. The boot animation and diagnostic trace stay in place.

- Browse eligible HIVE songs separately and browse primary artists and albums across indexed sources. Further pages load as you scroll. Server and shared playlist searches include unloaded pages.
- Play a playlist directly from its cover, sidebar or detail view. Start with the first playable page and append the remaining songs in order. Selecting a later song waits for its page. Shuffle and copy still prepare the selected list first.
- Keep private reads scoped to the current account. Reuse existing server indexes and browser caches. No migration or continuous catalogue push. Includes the Docker local observability setting.

Upgrade from 19.3.1g. Keep WASP_V19_INSTANT_LIBRARY=0 for the initial check, then set it to 1 on staging. Local browser and Worker fixtures only. The regression gate retains 34 known failures. Real listening, peer outages, bridge timing, backup, rollback and sustained load checks remain open. Some compatibility routes still fetch full metadata. See the checklist and validation report before rollout.

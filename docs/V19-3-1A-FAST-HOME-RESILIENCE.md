# WASP v19.3.1a — Fast Home Resilience

This hotfix addresses slow startup within v19.3.1. A previous Home capture showed a 4,509 ms capabilities request and two full track transfers. A timeout is plausible. The capture does not establish the triggering route or cause. Code inspection confirmed the scheduled peer refresh could download both local lists again immediately after legacy startup.

Enable WASP_V19_FAST_HOME_RESILIENCE=1 with Fast Home, query and search APIs enabled and force legacy disabled. Default 0. The switch is independent of network polish. Use /?wasp_resilience=0#home for a per-tab control. The server status request stays single-attempt because it determines whether this option is enabled.

Capabilities, bootstrap, public settings and queue resolution permit one retry after 200 ms for timeout, network failure or HTTP 408/502/503/504. Initial budgets are 4.5 s for capabilities and 6.5 s for the others. Second attempts allow 3.5 s except for the shared site request, which keeps 6.5 s. Settings discovery overlaps capabilities. Delist policy must succeed within 6.5 s for the new Fast Home path. Unavailable policy switches to the existing full loader. There is no offline authorization or cached permission override. Failed attempts can extend startup on sustained outages.

Early navigation is rendered against the current route when bootstrap settles. Full-view navigation, unsupported routes, changed or long queues and explicit legacy selection retain their full-library behavior. Initial navigation guards and diagnostics are always present.

The scheduled peer refresh can reuse local rows for one pass in the same page. It checks a fresh nonzero catalogue revision, the delist policy, account changes observed by the tab and a 30-second age limit. No new persistent storage. Missing or changed checks and explicit refreshes use ordinary fetches. Peer sync, playlist source resolution, reaction counts and current playback still use the existing logic.

Inspect console.table(window.__waspStartupTrace()) in DevTools. The latest 24 events contain step, outcome and relative milliseconds. Example outcomes include retry-timeout, capabilities-failed-timeout, entry-route, navigation, saved-queue-requires-library, reuse-local and reload-local. These diagnostics do not send data anywhere. See docs/releases/v19.3.1a for the deployment and rollback procedure.

// v19.0.0 safety foundation. Stateless and deliberately free of DB and I/O.
// Future experimental code may only be entered through explicit feature flags
// after FORCE_LEGACY is disabled. v19.1.1 ships fast Home behind opt-in only.
export const V19_TIMED_ENDPOINTS = Object.freeze(new Set([
  '/api/catalog-version', '/api/tracks', '/api/playlists',
  '/api/site', '/api/entity-reactions'
]));

const enabled = value => String(value ?? '').trim() === '1';
const finiteDuration = value => Number.isFinite(value) ? Math.max(0, Math.min(value, 300000)) : 0;

// Central kill switch for future v19 features. A feature must additionally be
// declared as shipped by its release and opted in explicitly. A feature remains disabled unless each call explicitly allowlists its shipped name.
export function v19FeatureEnabled(env={},name='',shippedFeatureNames=[]) {
  const cfg=v19Configuration(env);
  return !cfg.forceLegacy && shippedFeatureNames.includes(name) &&
    enabled(env['WASP_V19_'+String(name).toUpperCase()]);
}

export function v19Configuration(env = {}) {
  const forceLegacy = !('WASP_V19_FORCE_LEGACY' in env) || !['0', 'false'].includes(String(env.WASP_V19_FORCE_LEGACY).toLowerCase());
  // The following features are intentionally unavailable until their
  // separately tested releases. Do not advertise them as operational.
  return {
    schema: 1,
    release: '19.3.1i',
    profileRoutePatch: 1,
    mode: !forceLegacy && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) ? 'fast-home-opt-in' : 'legacy',
    performanceHeaders: enabled(env.WASP_V19_PERF_ENABLED),
    forceLegacy,
    features: {
      fastHome: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) },
      indexedSearch: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) },
      progressiveBrowse: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_PROGRESSIVE_BROWSE) },
      // Stage 2 is a separate default-off gate: existing playlist deployments
      // must not activate artist/album grids automatically on image upgrade.
      progressiveGroups: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_PROGRESSIVE_BROWSE) && enabled(env.WASP_V19_PROGRESSIVE_GROUPS) },
      // Stage 3 is independent of existing Stage 1/2 switches on upgrade.
      progressiveDetails: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_PROGRESSIVE_BROWSE) && enabled(env.WASP_V19_PROGRESSIVE_GROUPS) && enabled(env.WASP_V19_PROGRESSIVE_DETAILS) },
      richDetails: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_RICH_DETAILS) && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_PROGRESSIVE_BROWSE) && enabled(env.WASP_V19_PROGRESSIVE_GROUPS) && enabled(env.WASP_V19_PROGRESSIVE_DETAILS) },
      hiveSearch: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) && enabled(env.WASP_V19_HIVE_SEARCH) },
      fastHomeResilience: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_FAST_HOME_RESILIENCE) && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) },
      instantLibrary: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_INSTANT_LIBRARY) && ['QUERY_APIS','SEARCH_APIS','FAST_HOME','PROGRESSIVE_BROWSE','PROGRESSIVE_GROUPS','PROGRESSIVE_DETAILS','RICH_DETAILS','COLLECTIONS','HIVE_SEARCH'].every(k=>enabled(env['WASP_V19_'+k])) },
      radio: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_RADIO) && enabled(env.WASP_V19_INSTANT_LIBRARY) && ['QUERY_APIS','SEARCH_APIS','FAST_HOME','PROGRESSIVE_BROWSE','PROGRESSIVE_GROUPS','PROGRESSIVE_DETAILS','RICH_DETAILS','COLLECTIONS','HIVE_SEARCH'].every(k=>enabled(env['WASP_V19_'+k])) },
      hardening: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_HARDENING) },
      peerRecovery: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_PEER_BACKOFF) && enabled(env.WASP_V19_PEER_RECOVERY) },
      peerBackoff: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_PEER_BACKOFF) },
      collections: {available:true,enabled:!forceLegacy&&enabled(env.WASP_V19_COLLECTIONS)&&enabled(env.WASP_V19_PROGRESSIVE_BROWSE)&&enabled(env.WASP_V19_QUERY_APIS)&&enabled(env.WASP_V19_FAST_HOME)&&enabled(env.WASP_V19_SEARCH_APIS)},
      frontendAssets: { available:true, enabled:!forceLegacy && enabled(env.WASP_V19_FRONTEND_ASSETS) },
      networkPolish: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_NETWORK_POLISH) },
      browserDeltaCache: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_FAST_HOME) && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) && enabled(env.WASP_V19_BROWSER_DELTA_CACHE) },
      queryApis: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) },
      searchApis: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_SEARCH_APIS) },
      groupedApis: { available: true, enabled: !forceLegacy && enabled(env.WASP_V19_QUERY_APIS) && enabled(env.WASP_V19_GROUP_APIS) }
    }
  };
}

// Adds only response headers; never reads or clones the body. Request query
// parameters, identities and credentials are not emitted or logged.
export function v19ServerTiming(response, {env = {}, pathname = '', startedAt = 0, now = () => performance.now()} = {}) {
  if (!enabled(env.WASP_V19_PERF_ENABLED) || !V19_TIMED_ENDPOINTS.has(pathname)) return response;
  const headers = new Headers(response.headers);
  const duration = finiteDuration(now() - startedAt);
  const metric = 'wasp_backend;dur=' + duration.toFixed(1);
  const original = headers.get('Server-Timing');
  headers.set('Server-Timing', original ? original + ', ' + metric : metric);
  return new Response(response.body, {
    status: response.status, statusText: response.statusText, headers
  });
}

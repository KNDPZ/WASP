# WASP v19.1.1b — Admin readiness query compatibility

The v19.1.1a readiness handler returned `{"error":"Unsupported parameters"}` when `new URL(request.url).search` was nonempty. Since the report ignores query parameters and uses existing administrator-only session auth, the v19.1.1b handler now ignores any query suffix rather than rejecting it before auth.

No URL query values are interpreted, reflected into JSON, logged by the WASP handler or passed to database statements. A guest still gets 403, the authenticated administrator gets a read-only report. Optional migrations and Fast Home remain disabled.

This does not establish **why** a query suffix appeared in the original production request. To trace that separately, inspect the exact request line in browser DevTools or Nginx with sensitive values redacted; do not share cookies or tokens.

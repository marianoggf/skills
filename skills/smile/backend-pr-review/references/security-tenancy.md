# Security & tenancy checklist

Read this whenever the diff touches an entry point (route/controller/endpoint), a credential or token path, data access, or output shape (serializers, webhooks, exports, logs). Smile-core is multi-tenant with several distinct principals — merchant user, platform customer, admin, external platforms via tokens/webhooks — and its highest-severity bug class is authorization and account-scoping, not off-by-ones.

The questions are deliberately about **principals, tenants, and trust** — not code mechanics — so they can't be discharged by spotting a familiar code shape. An authorization call against the wrong policy passes a mechanics check and is still the bug; ask who can do what, not whether a check exists.

## Authentication — who is the caller?

- **Principal classification.** Every credential/token the change touches must map to exactly one principal type. Can a credential of one kind be *misclassified* as another (e.g. a customer token resolving to a merchant user)? Trace the classification branch, not the happy path.
- **Verification vs. parsing.** Are inbound tokens/webhooks/callbacks actually *verified* (signature, issuer, audience, expiry) before anything trusts their claims — or just decoded?
- **The absent/malformed path.** When the credential is missing, blank, expired, or garbage — does the request become a guest, an error, or (worst) silently a *different, more privileged* principal? Degradation must be downward.

## Authorization — what may this principal do?

- **Reachability per principal.** For every new/changed action, name the set of principals that can reach it and check it against the intended set. The question is "who else can get here?", not "is there an auth check?"
- **Privilege boundaries.** Does the change let a lower-privilege principal reach a capability that belonged to a higher one (customer → merchant-user data, merchant → admin/internal, one platform's principal → another's)?
- **Object-level authorization (IDOR).** Every identifier accepted from the caller — is *ownership by this principal* verified, or only that the record exists? Existence ≠ entitlement.

## Tenancy — which account's data?

- **Scoping derived from the authenticated context, not the request.** Reads/writes should start from the authenticated account/principal and narrow down; anything that starts from a caller-supplied id and looks up globally is suspect.
- **Cross-tenant reach via side doors.** Association traversal, bulk/aggregate queries, uniqueness checks, and background jobs can all cross tenant lines even when the controller is scoped. Does the boundary hold on *every* path the change touches?
- **Tenant context propagation.** When work goes async (jobs, outbound webhooks, scheduled sweeps), does the tenant travel *with* the work, or get re-derived later — and from what?

## Exposure — what leaves the system?

- **New output fields** (serializers, webhooks, exports, logs): does anything now leave that this principal shouldn't see — PII, credentials, another tenant's data (including via aggregates/counts)?
- **Error-path disclosure.** Do failures reveal the *existence* of other tenants' records (403-vs-404 semantics, distinct error messages for "not found" vs "not yours")?

## Input trust — what can the caller now influence?

- **Caller-controlled values reaching sensitive sinks:** queries, external requests, redirects, file paths — enumerate what the change lets the caller steer.
- **Privilege/tenancy fields via mass state change.** Can caller-supplied params set anything that alters privilege or tenant membership (roles, flags, account/owner ids)?

## Discharging the check

For most diffs one line does it: "no new entry points, no credential or output changes — n/a." It earns its keep on auth, token, serializer, and data-access changes. A confirmed security/tenancy finding is almost always `blocking`.

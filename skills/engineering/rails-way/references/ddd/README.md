# Domain-Driven Design — Good vs. Bad Reference

A side-by-side DDD reference across nine topics. Each topic has a **GOOD** doc drawn from **fizzy** (treated as the idiomatic-Rails baseline) and a **BAD** doc cataloging verified anti-patterns in **smile-core**.

## Scope

- Analysis covers `app/models`, `db/schema.rb`, `app/controllers`, and `app/jobs`. View templates are out of scope and ignored.
- Every BAD example was **adversarially verified** against the actual source in both repos and contrasted against fizzy's idiomatic baseline — so none of the smile-core violations is excusable by appeal to "Rails just does it that way." If fizzy faces the same pressure and stays clean, the smile-core case is kept as a real violation.

## Topics

| Topic | Good (fizzy) | Bad (smile-core) | Good vs. Bad in one line | Verified BAD examples |
|---|---|---|---|---|
| Ubiquitous Language | [good](ubiquitous-language-good.md) | [bad](ubiquitous-language-bad.md) | fizzy names code after the domain's own verbs and nouns (`close`, `gild`, `Closure`, `Goldness`); smile-core names after technical roles and mechanisms (`*Data` bags, `Manager`, `process`, raw SQL predicates). | 9 |
| Bounded Contexts & Context Mapping | [good](bounded-contexts-and-context-mapping-good.md) | [bad](bounded-contexts-and-context-mapping-bad.md) | fizzy carves explicit namespaced contexts (`Search`, `Push`) with genuine Anti-Corruption Layers guarding foreign domain vocabularies (WebAuthn passkeys, Slack/Basecamp payloads) plus adapter seams over infrastructure; smile-core has a 50+-association `Account` god model and lets vendor SDKs (`Stripe::Customer`) leak into the core with no ACL. | 7 |
| Entities | [good](entities-good.md) | [bad](entities-bad.md) | fizzy entities own their lifecycle transitions and invariants as named methods (`Card#move_to`, `MagicLink#consume`); smile-core entities are anemic, with locks, transitions, and idempotency decisions hand-assembled in jobs and controllers. | 8 |
| Value Objects | [good](value-objects-good.md) | [bad](value-objects-bad.md) | fizzy models small attribute-defined values as immutable POROs (`Color`, frozen constant pools); smile-core leaves them as bare primitives and hashes, with palette constants and formatting logic duplicated across 4+ models. | 6 |
| Aggregates | [good](aggregates-good.md) | [bad](aggregates-bad.md) | fizzy's `Card` root owns its cluster — every mutation flows through one transactional root method that keeps invariants true; smile-core lets outsiders mutate cluster members directly (`set_points_balance!`), drops the root's coordination in sibling operations (`Order::Update`), and assembles multi-record changes piecemeal in controllers. (Batched, root-triggered teardown at tenant scale is idiomatic, not a violation.) | 5 |
| Domain Events | [good](domain-events-good.md) | [bad](domain-events-bad.md) | fizzy records one immutable past-tense `Event` fact and fans out to decoupled consumers; smile-core mutates `state` with no fact row, hard-codes named consumers (Kafka, metrics) inside AASM callbacks, and names "events" as imperative commands. | 5 |
| Repositories | [good](repositories-good.md) | [bad](repositories-bad.md) | fizzy hides query mechanics behind ubiquitous-language scopes that compose (`open`, `closed_by`, `awaiting_triage`); smile-core hand-assembles raw `where`/`joins`/`.or()` and magic-string predicates in callers instead of naming them once on the owning model. | 8 |
| Factories | [good](factories-good.md) | [bad](factories-bad.md) | fizzy assembles whole aggregates so they are never observable half-built (`Account.create_with_owner`, `Notifier.for`); smile-core leaks assembly knowledge — required children, tenancy, born-valid secrets — as opt-in steps re-stated at each call site. | 5 |
| Strategic Design & Distillation | [good](strategic-design-and-distillation-good.md) | [bad](strategic-design-and-distillation-bad.md) | fizzy pours modeling depth into its Core Domain (the Card lifecycle, ~28 files) and keeps generic subdomains thin; smile-core inverts this — bespoke depth on a presentation `Panel` config while core loyalty rules leak into controllers and 150-line inbound jobs. | 5 |

**Total verified BAD examples: 58.**

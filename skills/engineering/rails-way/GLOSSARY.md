# Rails-Way Glossary — the master tracker

This is the **checklist and router** for the skill. Every analysis (review or create) walks
this table **top-down** — DDD first, then Clean Architecture, then Clean Code — because the
layers form a precedence hierarchy:

> **DDD governs Clean Architecture governs Clean Code.**
> A lower-layer choice must never violate a higher-layer principle. When two layers conflict,
> the **higher layer wins** — DDD is the final authority. The 37signals patterns are a source
> of concrete *idioms*, never an override: borrow one only when it satisfies the layer above it.

For each topic, load **only** its `good`/`bad` reference on demand (keeps context lean). The
GOOD reference is the fizzy-derived target; the BAD reference is the smile-core-derived
anti-pattern to recognize and avoid (and to cite when scoring).

The **litmus** column is the one-line question to ask of the code. The **applies to** column
tells you when a topic is in scope vs. `N/A` (don't score a topic the code doesn't exercise).

---

## Layer 1 — DDD (governs everything below) — `references/ddd/`

Naming, seams, boundaries, the language. *What the domain is.* Weighted heaviest in the overall
roll-up.

| # | Topic | Good / Bad ref | Litmus question | Applies to |
|---|---|---|---|---|
| 1 | Ubiquitous Language | `ddd/ubiquitous-language-{good,bad}.md` | Does the code use the domain's own verbs/nouns (`close`, `gild`, `Closure`, `Goldness`) end-to-end (table→model→scope→controller→route), or technical roles/mechanisms (`*Data` bags, `Manager`, `process`, raw SQL predicates)? **Outside-in (step 1.5):** does the *fully-qualified* name read true at every call site, or lie there (a feature-namespaced type used from an unrelated context)? | any code that names things |
| 2 | Bounded Contexts & Context Mapping | `ddd/bounded-contexts-and-context-mapping-{good,bad}.md` | Are contexts carved explicitly (namespaced, adapters as Anti-Corruption Layers), or is there a god model and vendor SDKs (`Stripe::Customer`) leaking into the core with no ACL? **Outside-in (step 1.5):** is the boundary *drawn in the right place* — do all callers belong to this unit's named context, or does the namespace over-/under-claim (a shared concept squatting inside one consumer)? A well-built ACL in the wrong namespace is `drifting`, not `good`. | models, integrations, namespacing |
| 3 | Entities | `ddd/entities-{good,bad}.md` | Do entities own their lifecycle transitions and invariants as named methods (`Card#move_to`, `MagicLink#consume`), or are they anemic with locks/transitions/idempotency hand-assembled in jobs and controllers? | models, lifecycle logic |
| 4 | Value Objects | `ddd/value-objects-{good,bad}.md` | Are small attribute-defined values modeled as immutable POROs (`Color`, frozen pools), or left as bare primitives/hashes with logic duplicated across models? | attribute clusters, formatting, money/color/etc |
| 5 | Aggregates | `ddd/aggregates-{good,bad}.md` | Do all changes to the cluster flow through root methods that keep its invariants true in one transaction (`Card#close`, `Card#move_to` cascading their side effects atomically), or can outsiders mutate members directly (a public `set_points_balance!` escape hatch), do sibling operations drop the root's coordination (`Order::Update` vs `Create`), and are multi-record changes assembled piecemeal at call sites with no root method or transaction? (Teardown is judged only by whether the root owns the trigger — batched, externally-executed deletion of a tenant-scale root is idiomatic, not a violation.) | models with child records, cluster mutations, lifecycle |
| 6 | Domain Events | `ddd/domain-events-{good,bad}.md` | Is one immutable past-tense `Event` fact recorded and fanned out to decoupled consumers, or is `state` mutated with no fact row and named consumers hard-coded inside callbacks, with "events" named as imperative commands? | state changes, webhooks, audit, pub/sub |
| 7 | Repositories | `ddd/repositories-{good,bad}.md` | Are query mechanics hidden behind ubiquitous-language scopes that compose (`open`, `closed_by`, `awaiting_triage`), or hand-assembled raw `where`/`joins`/`.or()` and magic-string predicates at call sites? | queries, scopes, finders |
| 8 | Factories | `ddd/factories-{good,bad}.md` | Are whole aggregates assembled so they're never observable half-built (`Account.create_with_owner`), or is assembly knowledge (required children, tenancy, secrets) leaked as opt-in steps restated at each call site? | object/aggregate construction |
| 9 | Strategic Design & Distillation | `ddd/strategic-design-and-distillation-{good,bad}.md` | Is modeling depth poured into the Core Domain while generic subdomains stay thin, or inverted — bespoke depth on presentation config while core rules leak into controllers and huge jobs? **Outside-in (step 1.5):** is the concept defined *once by its owner*, or by a context that's merely its first consumer (depth landing in the wrong place because the seam is misdrawn)? | architecture-level placement of depth |

## Layer 2 — Clean Architecture (must not break DDD) — `references/clean-architecture/`

Components, ports/adapters, dependency direction. *How it's structured.*

| # | Topic | Good / Bad ref | Litmus question | Applies to |
|---|---|---|---|---|
| 10 | Dependency Rule & Concentric Circles | `clean-architecture/dependency-rule-{good,bad}.md` | Do dependencies point inward with inner code owning the port, or do entities reach outward to call use-case classes / the asset pipeline, with rules leaking into controllers/jobs? | any layered dependency |
| 11 | Entities & Use Cases | `clean-architecture/entities-and-use-cases-{good,bad}.md` | Do business rules live on the entity or in one cohesive use case reached by a single call, or leak into god/anemic models, inline controller logic, and jobs that *are* the use case? | business logic placement |
| 12 | Interface Adapters & Frameworks | `clean-architecture/interface-adapters-and-frameworks-{good,bad}.md` | Are adapters thin translators (map params↔status, delegate inward), or do controllers/jobs/models own domain logic, transactions, and raw third-party clients — framework as the structuring principle? | controllers, jobs, serializers, clients |
| 13 | Component Principles | `clean-architecture/component-principles-{good,bad}.md` | Is code that changes together packaged together with the dependency arrow pointing toward stability, or do god models / grab-bag namespaces mix unrelated axes of change and twin jobs scatter one capability? | module/file/namespace organization |
| 14 | SOLID Principles | `clean-architecture/solid-principles-{good,bad}.md` | Single-reason classes and polymorphic seams that absorb new variants — or god classes, `case`-on-type switches, lying subtypes, hard-referenced vendor SDKs, or a **type-dispatched operation/service tree that shadows a model's type taxonomy** — a non-AR base raising `NotImplementedError`, subclasses owning logic that is the model's, resolved by `safe_constantize`/a `build` factory — which satisfies OCP yet is the anti-pattern, not the `Notifier` win (SRP/OCP/LSP/DIP)? | class design, polymorphism, extension points |
| 15 | Boundaries & Boundary Anatomy | `clean-architecture/boundaries-{good,bad}.md` | Is stable policy separated from volatile detail by an app-owned interface and a humble adapter, or do core models name concrete SDK types and do inline network/Redis/SMTP I/O, fusing transport + policy + vendor failure? | I/O, third-party, external systems |

## Layer 3 — Clean Code (must not break Clean Architecture) — `references/clean-code/`

Methods, names, error handling, tests. *How it's written.* Lowest precedence — clean methods
never redeem a broken domain model.

| # | Topic | Good / Bad ref | Litmus question | Applies to |
|---|---|---|---|---|
| 16 | Meaningful Names | `clean-code/meaningful-names-{good,bad}.md` | Do names state intent — booleans as `?` predicates, methods as verb+noun, one word per concept — or Java-style `is_*` without `?`, type-encoded/time-relative names, stuttered/lying names needing a comment? | any naming |
| 17 | Functions / Methods | `clean-code/functions-{good,bad}.md` | Short methods orchestrating named helpers at one level of abstraction, guard clauses, CQS — or 40–70-line bodies mixing policy/string-munging/persistence with deep `if/elsif` ladders and flag args? | method bodies |
| 18 | Comments & Formatting | `clean-code/comments-and-formatting-{good,bad}.md` | Strategic comments explaining *why* (hazards, races) with consistent Omakase layout — or what-comments restating code, rotted journal notes, commented-out dead code, decorative noise? | comments, formatting |
| 19 | Error Handling | `clean-code/error-handling-{good,bad}.md` | Specific exception classes carrying context with clean transaction boundaries and no casual `nil` — or bare classless `rescue` swallowing every `StandardError` and relabeling defects as user-facing validation? | rescue, raise, transactions, nil |
| 20 | Unit Testing | `clean-code/unit-testing-{good,bad}.md` | F.I.R.S.T. tests, one concept per test, Arrange-Act-Assert, deterministic data — or `before(:all)` global-state leaks, `rand`-driven assertions, asserting on stubbed doubles, tautological/wall-clock specs? | specs of in-scope classes |
| 21 | Code Smells & Heuristics | `clean-code/code-smells-{good,bad}.md` | Named constants, narrow responsibilities, behavior near its data, duplication removed via concerns — or God classes, magic literals, feature envy, shotgun surgery, dead "removed in PR N" code? | catch-all quality smells |

## Inspiration layer — 37signals backend patterns — `references/37signals-backend-patterns.md`

Concrete idioms that satisfy all three layers. **Not scored** — used as recipes in create mode
and as "is there a more idiomatic shape?" prompts in review mode. Reach for one only when it
honors the layer above it.

| § | Pattern | Mechanism / cue |
|---|---|---|
| 1 | The four qualities — *Fractal journeys* | domain-driven + encapsulation + cohesiveness + symmetry; every method at one level of abstraction; model→concern→job→PORO self-similar |
| 2 | Bold domain naming — *Domain driven boldness* | vivid domain verbs (`decease`/`Tombstonable` over `soft_delete`); roles as concerns + a domain join model; lifecycle guarded by predicate states |
| 3 | Concerns as domain traits — *Good concerns* | `module Model::Trait` namespaced under the model; thin public surface delegating to POROs; many cohesive concerns are fine |
| 4 | Blend persistence + behavior — *AR nice and blended* | no separate repository/data tier; manage growth via concerns; scopes as call-site language; heavy querying → PORO composing scopes |
| 5 | Delegated types — *Rails Delegated Type Pattern* | one shared parent table delegates type-specific data to recordables; capability predicates; cross-type querying |
| 6 | Pragmatic sacrileges — *Globals, callbacks…* | `CurrentAttributes` for request context consumed as `default:`; callbacks for orthogonal side effects; `Model.suppress { }` for bulk opt-out |
| 7 | Vanilla Rails is the architecture — *Vanilla Rails is plenty* | the domain model **is** the facade; `model.action` over `ActionClass.execute(model)`; CRUD straight through; non-AR domain objects use `ActiveModel` |
| 8 | Delegated-type nesting/ordering — *Project stacks* | `delegated_type` container; ordering/nesting on the join record via `Positioned`/`Tree` concerns; repositioning under `with_lock` |
| — | Cross-cutting mindset | *Pending tests* (test the real thing, write tests after); *Compared to what?* (judge a design only against a concrete named alternative) |

---

## How to use this tracker

- **Review mode:** walk every row whose **applies to** matches the code. Score each 0–10
  against its good/bad refs, mark the rest `N/A`. Roll up per layer, then overall, precedence-
  weighted (DDD heaviest); present the three per-layer scores as the primary signal. See
  `SKILL.md` → *Mode 1*.
- **Create / refactor mode:** descend the layers in order — settle DDD rows (names, seams,
  which rows even apply) before CA rows, and CA before CC rows. Pull 37signals idioms as
  recipes. **Load only the `*-good.md` references** (plus 37signals) — never the `-bad.md` files;
  the litmus cues already name the traps. Self-check against the good targets before finishing.
  See `SKILL.md` → *Mode 2*.

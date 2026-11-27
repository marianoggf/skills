# Clean Architecture — Good vs. Bad Reference

A topic-by-topic reference contrasting Clean Architecture done well against verified anti-patterns, drawn from two real Rails codebases.

## Scope

- **What's in scope:** `app/models`, `db/schema.rb`, `app/controllers`, and `app/jobs`. Views are intentionally ignored — the focus is the domain core, its adapters, and the boundaries between them.
- **GOOD examples** come from **fizzy**, used here as the idiomatic-Rails baseline: inner code owning interfaces (ports), controllers and jobs as thin delegators, and boundary data shaped for the caller.
- **BAD examples** come from **smile-core**. Every BAD example was **adversarially verified against fizzy** — each one is a confirmed violation with real `file:line` refs, not a style nitpick and not a "fat-by-design" Active Record model that idiomatic Rails would excuse. The fizzy baseline is what each violation is measured against.

Each topic ships two files: a `-good.md` (fizzy) and a `-bad.md` (smile-core). The BAD docs are anti-pattern references — recognize the shapes, don't imitate them.

## Topics

| Topic | Good (fizzy) | Bad (smile-core) | Verified BAD examples | Good vs. Bad in one line |
|---|---|---|---|---|
| Dependency Rule & Concentric Circles | [good](./dependency-rule-good.md) | [bad](./dependency-rule-bad.md) | 6 | Good: dependencies point inward and inner code owns the port. Bad: entities reach outward to call use-case classes, the asset pipeline becomes a domain dependency, and rules leak into controllers/jobs. |
| Entities & Use Cases | [good](./entities-and-use-cases-good.md) | [bad](./entities-and-use-cases-bad.md) | 9 | Good: business rules live on the entity or in one cohesive use case, reached by a single call. Bad: rules leak out into god-object/anemic models, inline controller logic, and jobs that *are* the use case. |
| Interface Adapters & Frameworks | [good](./interface-adapters-and-frameworks-good.md) | [bad](./interface-adapters-and-frameworks-bad.md) | 10 | Good: adapters are thin translators that map params↔status and delegate the decision inward. Bad: controllers/jobs/models own domain logic, transactions, and raw third-party clients — the framework is the structuring principle. |
| Component Principles | [good](./component-principles-good.md) | [bad](./component-principles-bad.md) | 9 | Good: code that changes together is packaged together, with the dependency arrow pointing toward stability. Bad: god models and grab-bag namespaces mix unrelated axes of change, twin job classes scatter one capability, and stable records reach back into volatile concretes. |
| SOLID Principles | [good](./solid-principles-good.md) | [bad](./solid-principles-bad.md) | 11 | Good: single-reason classes and polymorphic seams that absorb new variants. Bad: god classes, `case`-on-type switches, subtypes that lie about (or narrow) the base contract, type-dispatched operation trees that shadow the model's own type taxonomy, and hard-referenced vendor SDKs (SRP/OCP/LSP/DIP). |
| Boundaries & Boundary Anatomy | [good](./boundaries-good.md) | [bad](./boundaries-bad.md) | 7 | Good: stable policy is separated from volatile detail by an app-owned interface and a humble adapter. Bad: core models name concrete SDK types, perform inline network/Redis/SMTP I/O, and fuse transport, policy, and vendor failure semantics in one place. |

**Total verified BAD examples: 52** (Dependency Rule 6, Entities & Use Cases 9, Interface Adapters & Frameworks 10, Component Principles 9, SOLID 11, Boundaries 7).

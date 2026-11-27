# Clean Code: Good vs. Bad Reference

A side-by-side reference for six Clean Code topics, pairing **idiomatic-Rails GOOD examples** (drawn from the `fizzy` codebase) against **verified anti-patterns** (drawn from `smile-core`).

## Scope

- Examples are taken only from `app/models` (+ concerns), `db/schema.rb`, `app/controllers` (+ concerns), and `app/jobs`. **Views are ignored.** The **Unit Testing** topic additionally reads the tests *of* those in-scope models, controllers, and jobs.
- Every `-good.md` collects real, copied snippets from `fizzy` (37signals' Kanban tool), used as the **idiomatic-Rails baseline** of what good looks like.
- Every `-bad.md` is an **anti-pattern reference**: each violation was **adversarially verified against `fizzy`** before being kept — confirmed to be a real defect at an exact `file:line` and not excused by any idiomatic counterpart in the baseline. Nothing is fabricated or padded to hit a count.

## Topics

| Topic | Good (fizzy) | Bad (smile-core) | Good vs. bad contrast | Verified BAD examples |
|---|---|---|---|---|
| Meaningful Names | [meaningful-names-good.md](./meaningful-names-good.md) | [meaningful-names-bad.md](./meaningful-names-bad.md) | Names state intent — booleans read as `?` predicates, methods as verb+noun, one word per concept — vs. Java-style `is_*` booleans without `?`, type-encoded and time-relative names, and stuttered/lying names that need a comment. | 12 |
| Functions / Methods | [functions-good.md](./functions-good.md) | [functions-bad.md](./functions-bad.md) | Short methods that orchestrate named helpers at one level of abstraction with guard clauses and CQS, vs. 40–70-line bodies mixing policy, string-munging, and persistence with deep `if`/`elsif` ladders and flag arguments. | 9 |
| Comments & Formatting | [comments-and-formatting-good.md](./comments-and-formatting-good.md) | [comments-and-formatting-bad.md](./comments-and-formatting-bad.md) | Strategic comments that explain *why* (hazards, race conditions) with consistent RuboCop Omakase layout, vs. what-comments restating the code, rotted journal/PR-history notes, commented-out dead code, and decorative noise. | 10 |
| Error Handling | [error-handling-good.md](./error-handling-good.md) | [error-handling-bad.md](./error-handling-bad.md) | Specific exception classes carrying full context with clean transaction boundaries and no casual `nil`, vs. bare classless `rescue` swallowing every `StandardError` and re-labeling genuine defects as user-facing validation messages. | 3 |
| Unit Testing | [unit-testing-good.md](./unit-testing-good.md) | [unit-testing-bad.md](./unit-testing-bad.md) | F.I.R.S.T. tests with one concept per test, Arrange-Act-Assert, and deterministic data that double as documentation, vs. `before(:all)` global-state leaks, `rand`-driven assertions, non-verifying bare doubles, and tautological/wall-clock-dependent specs. | 6 |
| Code Smells & Heuristics | [code-smells-good.md](./code-smells-good.md) | [code-smells-bad.md](./code-smells-bad.md) | Named constants, narrow responsibilities, behavior near its data, and duplication removed via concerns, vs. God classes, inline magic literals, feature envy, shotgun surgery, and dead "Removed in PR N" / "# DEPRECATED" code carried in-tree. | 11 |

**Total verified BAD examples: 51** across the six topics.

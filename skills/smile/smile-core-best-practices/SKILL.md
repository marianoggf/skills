---
name: smile-core-best-practices
description: >
  Best practices for developing new features in smile-core: where business
  logic should live (domain model vs Smile::Operation), how controllers and
  routes should be shaped (REST resources vs custom-verb actions, base
  controller, `Current`, authorization, params and rendering), the known
  non-findings a review should not raise, and how to
  check the engineering repo before proposing an architecture choice. Use this
  whenever writing new business logic, adding a controller/endpoint, or
  deciding between an operation and model behavior in smile-core, and when
  reviewing a smile-core PR against those practices. Typed as
  "/smile-core-best-practices" with someone else's PR, it hands the review
  over to stage-pr-review, which stages the findings as a pending review. Not
  a substitute for an actual adopted decision in `engineering/decisions` when
  one exists.
---

# Smile-core best practices

This skill is about how to *build* things in smile-core.

## Where business logic goes: model behavior vs `Smile::Operation`

There is no single written rule that settles this. Two real, sometimes
pulling-in-different-directions sources exist:

- `engineering/systems/smile-core/references/operations.md` calls operations
  "the cornerstone of how we organize our business logic," and the codebase
  still creates them constantly (`app/operations/**`), including inside newer
  `app/components/<feature>/` folders (e.g.
  `app/components/referrals/operations/ensure_shopify_receiver_customer.rb`).
- Real precedent argues the other way for logic that's intrinsic to one
  entity. [smile-core PR #13562](https://github.com/smile-io/smile-core/pull/13562)
  (COR-1336, Julio Protzek) deleted a contract layer and a signup-operation
  layer and moved that behavior onto `User` and `Account` directly, citing
  `smile-io/fizzy`'s `STYLE.md` philosophy: **"behavior lives on the entity
  that owns the invariant; operations exist when the work genuinely doesn't
  have a natural home on any entity."**

**Practical rule to apply, absent a project-specific decision saying
otherwise:**

- If the logic is a rule about what a valid instance of *one* model looks
  like, or its lifecycle (a validation, a state transition, an invariant) →
  put it on that model.
- If the logic doesn't have one natural owning model (it coordinates several
  models, calls an external service, or is triggered from unrelated code
  paths) → an operation is the right tool.

An operation earns its place by holding behaviour: several writes in a
transaction, a job enqueue, an external call, a state transition. One whose
`run` is a validation and a `save!` is ceremony: `assign_attributes` then
`save!` in the controller is the pattern, as in
`Admin::ReferralLandingPromptsController#update`. Validations default to the
model. A contract's `Errors::InvalidRecordError` and the model's
`ActiveRecord::RecordInvalid` both map to 422, so moving them changes nothing
the caller sees.

**Don't treat a spec author's stated rule as settled policy just because they
said it confidently.** A doc can *propose* an architecture (e.g. "no new
operations for this feature"); that's different from an *adopted* decision.
Before accepting a claim like that, check whether it's backed by an actual
decision in `engineering/decisions` or `engineering/*/decisions/`, or by real
precedent in the codebase, and say so explicitly if it isn't (see
[[citing-the-spec-doc-is-a-valid-answer]] in memory: citing a doc as the
source of a suggestion is fine, just don't call a suggestion a decision).

## Component placement doesn't decide the operations question

`engineering/teams/points-squad/decisions/260402-feature-modular-component-architecture.md`
(adopted 2026-04-02) only says new feature code lives under
`app/components/<feature-name>/`. It explicitly leaves the internal layout
open and says nothing about retiring `Smile::Operation`. Components and
operations coexist today (see the referrals example above) — moving a
feature into `app/components/` is not, by itself, a reason to stop using
operations inside it.

## Controllers and routes: REST resources over custom verbs

Prefer standard resource actions (`index`/`show`/`create`/`update`/`destroy`)
over a custom verb bolted onto an existing resource
(`put :update_stripe_payment_source` inside `resources :accounts`). The
custom-verb shape is exactly what admin's REST migration is trying to retire.

- `app/controllers/admin/account_exports_controller.rb` is a clean example:
  only `index`/`create` on the `AccountExport` resource, no custom verb.
- When an action is a genuinely distinct concern that doesn't fit CRUD on the
  parent resource, split it into its own purpose-built sub-resource
  controller nested under `scope module:`, rather than adding a verb. See
  `engineering/references/controller-patterns-examples.md`, section 8
  ("Includes/Nesting"), its "Split into purpose-built sub-resource
  controllers" example, for the routes/model/
  controller shape, and the other sections of that same file (scoped reads,
  authorization order, strong params, response rendering, error handling)
  whenever touching a controller.

When `references/code-organization.md` (contracts, `ST::Operation`, Roar
representers, `app/policies` as the structure) disagrees with
`controller-patterns-examples.md`, the controller standards win for anything
in the request path. A pattern being common in `admin/` is not evidence it is
current.

What a new or changed controller should look like:

- It inherits the namespace's `SimpleBaseController`, not the plain
  `BaseController` (the legacy global-auth stack).
- New code reads `Current.user` and `Current.account`, never `auth_context`.
  Only the authentication concern writes `Current`. `Current.account` is the
  tenant, not proof of authentication, so nothing gates auth on it.
- The tenant-scoped query is the authorization when the question is "does
  this record belong to my account". Pundit is for a real role or business
  rule, and then `authorize` runs in the controller before any write, never
  inside the operation. A policy that is only `is_admin? || is_owner?` adds
  nothing.
- `params.expect(thing: [...])`, never `consume!`. An explicit `render`, never
  `respond_with`.
- Moving a controller off `Admin::BaseController` changes the 401: it raises
  `Errors::UnauthorizedError` with a JSON body, while
  `Admin::UserAuthentication#reject_request` sends `head :unauthorized` with
  the App Bridge retry header. Ask whether the client relies on the old body.

Already enforced, so not worth a comment: standardrb runs the
`ControllerPatterns/*` cops (`.smile_controller_patterns.yml`: unscoped
tenant reads, tenant from params, unscoped collections, hand-rendered
blueprints, so `render blueprint:` is the rule), and CI runs
`rails zeitwerk:check`. Flag one only when the diff disables the cop inline.

## Smaller rules

- A hard-coded limit names its source in a comment (Shopify's real cap and
  the headroom, or "ours" when it is a choice).
- Shared behaviour is a concern. `self.abstract_class = true` is only for
  configuring a database connection for all children
  (`CsvImports::ApplicationRecord`).
- Jobs and migrations follow smile-core's own skills in `.agents/skills/`
  (`background-jobs`, `db-migrations`). Read them at the PR head when the
  diff touches either. For example, a job that could run twice is made
  idempotent in the model method it calls, never with `unique_for`.

## Always check `engineering` fresh before proposing an architecture choice

`engineering/` is where adopted decisions and reference docs live, and it
moves. Before relying on it to back (or refute) a proposal:

- Prefer reading straight from `https://github.com/smile-io/engineering`
  (default branch) — via `gh` or a web fetch — so you're never looking at a
  stale local checkout.
- If you do use the local clone instead (`~/Projects/engineering`), run
  `git -C ~/Projects/engineering pull origin main` first.

Then actually look for the relevant doc — `engineering/decisions/`,
`engineering/*/decisions/`, and `engineering/references/` — instead of
assuming a claim is backed just because it sounds plausible or because the
person making it is senior. Cite the specific file and section if it shapes
what you build.

## Reviewing a smile-core PR

Read the diff at the PR head (`git show <headRefOid>:<path>` when the working
tree is elsewhere) and ask the questions above of each hunk: does the logic
live on the entity that owns the invariant, or in an operation because it has
no single owner; is a new endpoint a REST action or a sub-resource rather than
a custom verb; does a decision in `engineering` say otherwise. Every point
names its precedent: a decision doc and section, a PR, or a `path:line` of
existing code. A preference with no precedent is not a finding.

Before keeping a point, check it against these known non-findings. Each was
raised in a past review and shown not to happen:

- A nil `connected_account.new_integration` in Shopify session code. Account
  and integration are created together, and teardown runs the session before
  the integration is soft-deleted. Don't suggest `&.` there.
- A nil `customer.identity` in the `EmailMarketing` subscribe and unsubscribe
  consumers. Every publisher saves the platform customer first, and every
  destroy path takes both.
- A `return if index_exists?(...)` guard in a migration. smile-core's
  override counts an invalid index as absent.
- An explicit index `name:` whose Rails default would be 63 bytes or more.
  Rails keeps its default name only up to 62 bytes.
- A failure that needs Shopify to revoke the app's email approval.

Tag each one as `smile-admin-practices-review` does: `behaviour` when the
difference changes what a merchant sees or what gets recorded, `practice`
when the code works but not the way smile-core does it.

Where the findings go:

- Typed as `/smile-core-best-practices` with someone else's PR: invoke
  `stage-pr-review` with that PR. It reuses these findings at this
  `headRefOid`, runs `/code-review` next to them, keeps the `practice` points
  as `_nit_` comments and stages everything as one pending review, never
  submitted.
- Run inside another skill (`stage-pr-review`, `batch-pr-review`): hand the
  findings to that skill and never hand over again.
- On my own PR, a branch or a local diff: findings go in the chat.

## Keeping this skill up to date

When asked to bring this skill up to date, don't limit the refresh to
`engineering/`. Precedent for how the team wants smile-core built also shows
up as a design-decision writeup in a PR description before it ever becomes a
written decision doc — that's exactly how [PR #13562](https://github.com/smile-io/smile-core/pull/13562)
surfaced the "fat models over operations" precedent cited above.

- Search recent PRs across `smile-io` (`gh search prs --owner smile-io
  <keywords>`, e.g. "rich model", "domain model", "operation", "fat model",
  controller/route naming) and read the body of anything that reads like a
  design-decision writeup (a "Design decisions" section, an explicit
  rationale, a link to a style guide), not just the diff.
- Also check `smile-io/rfcs` and fizzy's `STYLE.md` the same way, since both
  have been cited as sources for these patterns. The `smile-io/fizzy` link
  in PR #13562 no longer resolves; read `basecamp/fizzy` instead.
- When a new PR meaningfully adds to or contradicts what's written here,
  fold it into the relevant section with a link and a one-line summary of
  its rationale, the same way the existing PR #13562 reference is written.
  Don't just append a running log, keep each section's guidance current and
  let old superseded precedent drop out.
- Still apply the same skepticism as elsewhere in this skill: one PR's
  rationale is precedent, not an adopted decision. Say which one it is when
  you cite it.

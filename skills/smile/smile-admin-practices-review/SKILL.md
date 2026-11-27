---
name: smile-admin-practices-review
description: >-
  Check a smile-admin diff against Ember best practices and, above them, the
  repo's own practices: the ember-best-practices rules filtered to what the
  repo actually does, CLAUDE.md, docs/guides, and the existing code that
  already solves the same problem. Use whenever reviewing smile-admin code, a
  PR (someone else's or my own), a branch or a diff, including inside
  stage-pr-review, review-then-close, or a /code-review run on a smile-admin
  PR, and on "/smile-admin-practices-review". Typed with someone else's PR, it
  hands the review over to stage-pr-review, which stages the findings,
  practice points included, as a pending review. Otherwise findings go in the
  chat. Never edits code, never submits a review, never writes to Linear. Not for
  smile-internal (smile-internal-house-style) or the backend repos
  (backend-pr-review).
---

# Review a smile-admin diff against the repo's practices

`/code-review` hunts bugs. This pass asks one more question of each hunk: is
this how smile-admin already does it? Every point it makes names its
precedent: a guide section, a `path:line` of existing code, or a rule file.
A preference with no precedent is not a finding.

## 1. Read the code at the PR head

When `git rev-parse HEAD` equals the PR's `headRefOid`, the working tree is
that code. Otherwise `git fetch origin <headRefName>` and read with
`git show <headRefOid>:<path>`. Never check the branch out over the user's
work. Skip `translations/`: a GitHub Action generates it
(`docs/guides/translations.md`).

## 2. Load the rules

Invoke `ember-best-practices:ember-best-practices`. Its index is not the
rules: read the files in its `references/` that match what the diff touches,
and only those.

| The diff touches          | Rule files                                 |
| ------------------------- | ------------------------------------------ |
| components, templates     | `component-`, `template-`, `helper-`, `a11y-` |
| routes, route templates   | `route-`                                   |
| services                  | `service-`                                 |
| tests                     | `testing-`                                 |
| new dependencies, imports | `bundle-`                                  |

Then read the repo's own sources. They win whenever they disagree with a rule.

- `AGENTS.md` at the repo root (`CLAUDE.md` points to it): stack, what to
  read by task, and the table of rules with what enforces each.
- `CODING_STANDARDS.md`: the reviewer-checked rules (comments, TypeScript,
  derived state, proxies and changesets, tracked collections, test
  selectors). AGENTS.md says to review every change against it.
- The guide for what the diff touches. `docs/guides/data-handling.md` before
  judging any `store.request`, `<Request>` or `model()`. `custom-styles.md`
  for any new SCSS or class. `translations.md` for copy.
  `docs/guides/mirage/` for acceptance tests.
- The neighbours: the other files in the same directory, and the closest
  existing code that solves the same problem. Grep for the element or API the
  diff uses (`<s-modal`, `showOverlay`, `requestReview`, `showNewMessage`).
  The newest of them is the current practice.

## 3. Rules smile-admin does not follow

A diff that matches the repo here is not a finding, whatever the rule says.
These held on 2026-11-27. Re-run the check before leaning on one.

| Rule                                     | What smile-admin does                                   | Check                                                |
| ---------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------- |
| `testing-msw-setup`, `testing-library-dom-abstraction` | Mirage and qunit-dom                       | `grep -c '"msw"\|@testing-library' package.json`     |
| `a11y-automated-testing`                 | no ember-a11y-testing                                   | `grep -c ember-a11y-testing package.json`            |
| `testing-test-waiters`                   | no waiters in app code                                  | `grep -rl 'waitForPromise\|buildWaiter' app`         |
| `exports-named-with-default-fallback`    | components use `export default`                         | `grep -rl '^export default class' app/components \| wc -l` |
| `component-args-validation`              | `.gjs` by default, `.gts` only where types help          | `CODING_STANDARDS.md#typescript`                     |
| `component-on-modifier` imports          | `on` is a keyword, never imported                       | `grep -rl "import { on }" app`                       |
| `route-parallel-model`                   | `<Request>` over a `@cached` getter (data-handling.md)  | read the guide                                       |

Both `@action` methods and arrow-function class fields are in use. Match the
neighbours and never flag either one on its own.

## 4. smile-admin checks

- **Data.** `@warp-drive/*`, never `@ember-data/*`. Builders from
  `smile-admin/utils/warp-drive/builders`, fetched with `<Request @query>`
  over a `@cached` getter. Anything else gets checked against
  data-handling.md before it becomes a finding.
- **UI.** Polaris web components (`s-*`) wherever an element exists, per the
  element's note in `docs/polaris-notes/`. `@smile-io/ember-shopify-polaris`
  is being removed: existing call sites stay, new code never adds one, and
  lint (`smile/no-polaris-*`) bans the ones with an `s-*` replacement. A new
  `.scss` needs custom-styles.md's hierarchy to reach step 4, and then uses
  `--p-*` tokens only.
- **Overlays.** Every `s-modal` has an `id`, or nothing closes it in real
  admin. It opens and closes with `commandfor` and `command="--show"` /
  `"--hide"`, or with `document.getElementById(ID)?.showOverlay?.()`, as
  `app/components/route-page/reward-programs/cashback/editor.gjs` does.
- **Platform gating.** Anything Shopify-only (App Store, App Bridge, the theme
  app embed, Shopify Flow) is gated on `sesh.hasShopifyPlatform` or
  `homeData.hasShopifyPlatform`. The non-Shopify case is BigCommerce or a
  custom platform.
- **Reuse.** Before accepting a new constant, helper or service method, grep
  for the one that exists: `appHost.openLink`, the `open-help-widget`
  and `transition-to` helpers, `SHOPIFY_REVIEW_URL` in
  `utils/shopify-review`. Inline help.smile.io and academy.smile.io URLs are
  the repo's norm, so never ask for a constant that does not exist.
- **Parity with an existing flow.** When the diff rebuilds something the app
  already does (a review ask, a contact path, an upsell), compare it with the
  original: gating, analytics (`posthog.capture`, `intercom.update`),
  cooldowns. A missing piece is a question, never an assumption that it was
  forgotten.
- **Copy.** The `formatMessage` helper in templates,
  `intl.formatMessage({ defaultMessage })` in JS. No hand-written keys.
- **Tests.** `data-test-id` on new selectors, qunit-dom, `setupAcceptanceTest(hooks,
  options)` with Mirage. `sinon.stub` on an `@action`-decorated service
  method installs nothing and the real method runs. Check the decorator on
  every stubbed method: a plain method is fine, an `@action` one needs the
  service replaced with a registered stub class, as
  `tests/integration/components/onboarding/quiz-step/add-shopify-app-embed-test.gjs`
  does.
- **Comments.** CODING_STANDARDS.md's deletion and rename tests. No
  metaphor, no personified code.

## 5. Findings

Each finding has the `path:line` at the PR head, the practice, its precedent,
and the change. Two tags:

- `behaviour`: the difference changes what a merchant sees or what gets
  recorded. Wrong gating, a dropped analytics event, a stub that tests nothing.
- `practice`: the code works, but not the way the repo does it.

A point without a precedent is dropped. When the diff follows the repo where a
generic rule disagrees, say nothing about it. When the whole diff matches,
say so in one line and list the precedents checked, so "it aligns" comes with
evidence.

## With other skills

- `stage-pr-review` on a smile-admin PR runs this next to `/code-review` and
  merges the findings. `behaviour` points are kept. `practice` points follow
  its convention rule: dropped by default, kept with `--with-nits` or when the
  args ask about repo practices.
- `review-then-close` names this skill in the reviewer's brief for a
  smile-admin PR, next to `/code-review`.
- `/code-review` forks and does not load this skill. When it runs alone on a
  smile-admin PR, run this pass after it, in the main context.

## Where the findings go

- Typed as `/smile-admin-practices-review` with someone else's PR: invoke
  `stage-pr-review` with that PR. It reuses these findings at this
  `headRefOid`, runs `/code-review` next to them, keeps the `practice` points
  as `_nit_` comments and stages everything as one pending review, never
  submitted.
- Run inside another skill (`stage-pr-review`, `review-then-close`,
  `batch-pr-review`, a `/code-review` follow-up): hand the findings to that
  skill and never hand over again.
- On my own PR, a branch or a local diff: findings go in the chat.

Never edits code, never writes to Linear, and never submits a review or posts
anything outside the pending review `stage-pr-review` stages. The rule in
`~/.claude/CLAUDE.md` applies to everything staged: no Claude attribution or
bot boilerplate.

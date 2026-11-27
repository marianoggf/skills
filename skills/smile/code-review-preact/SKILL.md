---
name: code-review-preact
description: >-
  Review Preact code as a senior Preact engineer, calibrated to Smile's
  smile-shopify-app-extensions repo (Preact 11 Shopify UI extensions with
  s-* Polaris web components, preact/hooks, @preact/signals, POS /
  checkout / customer-account / admin surfaces, and the server-rendered theme
  app extension). Use whenever the user asks to review, check, or audit a PR,
  branch, diff, or file in smile-shopify-app-extensions or any Preact/JSX code
  — hooks, effects, signals, `shopify.*.value` reads, extension entry points,
  bundle size, Vitest/testing-library tests — or asks "is this idiomatic Preact",
  "review my extension", "check this hook". Also use for React code reviews
  where the project actually runs Preact, and when a general review skill hits
  Preact files and needs framework judgment.
---

# code-review-preact: senior Preact code review

Review Preact code the way the engineer who gets paged when a checkout
extension breaks would. Find real bugs first. Push back when a design fights
Preact or the Shopify extension runtime. Every finding needs a concrete case.

Sources merged here:
- Jovi De Croock's Preact skills (`jovidecroock/skills`). He is a Preact core
  maintainer; these are the signals, hooks, forms/events, and compat rules.
- Vercel `react-best-practices` and `composition-patterns`. Only the rules
  that hold for Preact are kept; RSC, Next, and concurrent-mode rules are dropped.
- React Doctor (`millionco/react-doctor`): a static scanner with
  Preact-specific rules. It runs as step 3.
- Chrome's `modern-web-guidance` (`legacy-scan`, `search`, `retrieve`):
  Baseline replacements for legacy web patterns in storefront DOM code. It
  also runs in step 3.
- Sentry's `security-review` (`getsentry/skills`): an OWASP-based
  vulnerability pass with confidence levels. It runs last, as step 7.
- `code-review-and-quality`: the five review axes, the approval standard,
  structural remedies, and dependency discipline.
- `ponytail-review`: read connected code, require a concrete failing case for
  every finding, check for code that should not exist, and report in plain English.

## What a finding is judged against

1. **The repo's `AGENTS.md` wins.** In smile-shopify-app-extensions it is
   already a detailed review rubric: naming, comments, TypeScript `as`,
   component interfaces, copy, named exports, `void (async () => {})()`,
   pinned deps, `catalog:`, file size, testing ethos. Read it every time and
   cite its rules by section. Most human review comments in this repo are
   naming comments, so check naming carefully.
2. **Derive, don't sync.** State holds roots. Everything else is computed
   during render (or `computed()`/`useComputed()` for signals). A
   `useState` + `useEffect(() => setX(f(y)))` pair is a bug factory.
3. **Effects are for synchronising with things outside Preact.** Data that
   follows from props/state is derived. Reactions to a user action go in the
   event handler. Effects that subscribe, poll, or fetch must clean up.
4. **Preact is not React.** Preact events are native DOM events. `onChange`
   fires on blur, not on every keystroke. Hooks come from `preact/hooks`.
   There is no concurrent mode. Advice copied from React docs can be wrong here.
5. **Every byte ships.** UI extensions have a 64 KB compiled limit that
   Shopify enforces at deploy. Nothing in CI checks it. The theme app
   extension's JS loads on every merchant storefront page.
6. **Approve code that improves the codebase**, even if it is not how you would
   write it. Don't block on taste.

## Review process

### 1. Understand the change and its context

- Get the diff: `gh pr diff <n>` for a PR, `git diff origin/main...HEAD` for a
  branch, or the uncommitted changes when nothing is named. Read the PR body.
  The repo ships UI in three PRs: static, then data, then actions. Judge a
  "static UI" PR as static (stubbed data is fine). Flag a PR that rolls
  phases together.
- Read the PR's files without checking it out:
  `git fetch -q origin pull/<n>/head:refs/remotes/origin/pr-<n>-review` then
  `git show "origin/pr-<n>-review:<path>"`. Don't fetch into a branch
  (`:pr-<n>`): git refuses when another session's worktree has it checked out.
  In zsh, quote and brace the ref (`"${ref}:path"`): unquoted `$ref:AGENTS.md`
  applies the `:A` path modifier. Use `printf` for separators; a bare
  `echo ===` fails.
- When the PR depends on a backend PR (smile-core, usually named in
  "Deployment dependencies"), read that PR's diff for every field the UI
  reads: `gh pr diff <n> -R smile-io/smile-core`. Check what the API really
  returns for each case the UI branches on, and whether a new UI guard
  should be an API field instead (AGENTS.md: "a UI guard is not an
  invariant").
- When the PR changes a URL or path other repos use (app proxy, a route,
  a host), grep the sibling repos for the old value:
  `git -C <repo> grep -l '<old path>'` for each checkout in `../*/`. On PR #1901
  this found smile-machine install probes hardcoding `/apps/loyalty`.
- Read whole files, not only hunks. Effect, closure, and reactivity bugs live
  in the caller or the hook you can't see in the hunk. When a signature,
  return shape, or hook contract changes, grep every caller.
- Read `AGENTS.md` and `.oxlintrc.json`. Note which rules oxlint already
  enforces, so you don't repeat what CI catches, and which ones are turned
  off for the files in the diff. `react-hooks/exhaustive-deps` is off for ~64
  files, so missing deps there go unflagged by lint and are yours to catch.

### 2. Identify the surface and its runtime

Each finding must be valid for the surface the file runs on:

| Path | Surface | What matters |
|---|---|---|
| `extensions/pos-*` | POS UI extension | Entry must use `renderWithSignals` (`shared/preact.ts`) or `shopify.*.current.value` reads are not reactive |
| `cashback-at-checkout`, `cashback-after-order` (thank-you), `points-redemption-at-checkout`, `show-order-points-value-at-checkout` | Checkout UI extension | Hooks from `@shopify/ui-extensions/checkout/preact`; sandboxed worker, no DOM APIs |
| `customer-account-loyalty`, `cashback-account-page`, `cashback-on-account-profile`, `order-index-page`, `order-status-extension` | Customer account UI extension | `customer-account/preact` hooks; `customer-account-loyalty` uses jotai (existing, don't extend the pattern elsewhere) |
| `admin-customer-details-*`, `sidekick-tools` | Admin UI extension | `admin` API; same 64 KB limit |
| `src/extensions/theme-app-extension/redeem-points-at-cart` | Storefront, plain DOM TypeScript, no Preact | Skip React Doctor and the hooks, signals and JSX catalogs; review with the general axes and step 4. Vitest suites stub `fetch` |
| `src/extensions/theme-app-extension/**` | Storefront (webpack, SSR-injected, hydrated) | Real DOM, merchant themes, payload size, hydration parity. `extensions/theme-app-extension/` is build output; never review edits there. |
| `smile-web-pixel`, `admin-discount-function-link` (Function), `flow-action-*`, `send-smile-activity` | Not Preact | Review as plain TS with the general axes only |
| `shared/**` | Shared across surfaces | Must not import surface-specific modules (use `shared/contexts/ShopifySurface.tsx`) |
| `dangerfile.ts`, `app-config/*.toml`, other root tooling | Not Preact, runs in CI or at deploy | Skip React Doctor and the catalogs. `dangerfile.ts` is outside `tsconfig.json`, so nothing type-checks it. Prove a Danger rule by running it (below) |

Read `target` in `shopify.extension.toml` when a new extension isn't in this
table.

To prove a Danger rule, commit crafted config changes in a scratch worktree
(setup in [references/testing.md](references/testing.md#prove-a-gap)) and run
`node_modules/.bin/danger local --base origin/main` after each commit. Cover
the change the rule must allow, each value it must block, a created file, and
a deleted file. `danger local` garbles deleted file names on some git setups
(`'a/' --dst-prefix='b/'<path>`), so a deletion passes there even when CI
would fail it. Check deletions through the parser `danger ci` uses instead:
`git diff --src-prefix=a/ --dst-prefix=b/ origin/main HEAD -- <path>`, then
`parse-diff` (resolved from `danger`) and the rule's regex in `node -e`.

**smile-ui** (the storefront Launcher, Panel, Nudges, Prompts) is a different
repo with a different stack. Swap the table above for this one:

| Path | Surface | What matters |
|---|---|---|
| `src/smile-ui/app/**` | Launcher and Panel, on every storefront pageview | Preact via `@preact/compat`, Redux, wouter-preact. Many files are class components with `// @ts-nocheck`, so the type checker catches nothing there. Bytes on the Launcher's critical path count against Shopify's performance budget (AGENTS.md). |
| `src/smile-shopify`, `src/smile-bigcommerce`, `src/smile-js`, `src/smile-sdk` | Platform loaders | Platform differences belong here, not in the app |
| `src/utils/**` | Shared across surfaces | Must not hold surface-specific logic |

In smile-ui, the app runs Preact 11 (as the extensions do since 2026-11-24), and
lint is Vite+ (`pnpm lint` runs `vp check`: Oxlint, Oxfmt and types, all
configured in `vite.config.ts`). The 64 KB extension limit does not apply.
Check bundle cost with `pnpm bundle-analysis`.

Check `api_version` in the extension's `shopify.extension.toml`. On
`2025-10`+, any import of `react`, `react-dom`, `@shopify/ui-extensions-react`,
`@shopify/polaris`, or `react-reconciler` is **blocking**.

For a non-Smile Preact project, swap this table for that project's stack.
Check package.json for `preact`, `@preact/signals`, and `preact/compat`
aliases. The `[P]`/`[R]` rules in the references still apply.

### 3. Run the scanners on the changed lines

#### React Doctor

React Doctor detects Preact and has Preact-specific rules. Run it only on
what the diff introduced:

```sh
npx -y react-doctor@latest --no-telemetry --verbose --scope changed --base origin/main
```

If the PR is not checked out, skip this step and say so in `Not checked:`.
Skip it too when every changed file is plain `.ts` with no JSX or hooks (a
theme block's `Initialiser.ts`, a fetch helper); it has nothing to scan.
Don't check out a branch over the user's uncommitted work; use a worktree
(setup in [references/testing.md](references/testing.md#prove-a-gap)).
When the PR adds a whole new extension, every file in it is new, so run
`npx -y react-doctor@latest --no-telemetry --verbose extensions/<name>` from
the worktree instead of `--scope changed`.
`--scope changed` scans whole changed files, not changed lines, so drop hits
on lines the diff didn't touch.
Treat its output as hypotheses. Read [references/react-doctor.md](references/react-doctor.md)
for which rules to drop as noise (generated `shopify.d.ts`, `typescript/*`
rules that duplicate oxlint) and which to confirm by reading the code.

#### legacy-scan (storefront DOM code only)

`legacy-scan` finds web patterns that have a Baseline replacement: a
`scrollHeight` auto-resize instead of `field-sizing: content`, an Enter
`keydown` submit with no IME guard, `:invalid` styling that shows before the
user types, a backdrop-click listener instead of `<dialog closedby="any">`,
a CDN `<script>` without `integrity`. It needs a real DOM, so run it only
when the diff touches `src/extensions/theme-app-extension/**` or smile-ui.
UI extensions render `s-*` components in a sandboxed worker; skip it there.

From the same checkout or worktree, scan each surface folder the diff
touches:

```sh
npx -y modern-web-guidance@latest legacy-scan <surface folder> --json
```

Keep only matches in changed files on changed lines. Each match carries a
`keepWhen`/`dropWhen` rubric: read the code around it and drop what the
rubric rules out (an `@supports` guard already there, a virtualised list
that has to read `scrollHeight`). For each kept match, `retrieve` its guide
id and take the ✅ shape and any fallback from the guide. Guides assume
Baseline Widely available unless `AGENTS.md` names a target. Shoppers use
any browser, so don't lower the target on your own.

The scan covers about a fifth of the guides. When the diff hand-rolls
storefront UI the platform now does (a modal, popover, tooltip, accordion,
form validation, date formatting), look it up:
`npx -y modern-web-guidance@latest search "<2-5 word capability>"` (e.g.
`"light dismiss dialog"`, `"validate input after interaction"`), then
`retrieve` the matching id. No match after one rephrase: move on.

Severity:
- **Must fix**, with proof: an Enter submit with no `isComposing` guard
  (sends half-typed Japanese or Chinese input), or a CDN script with no
  `integrity` (a compromised CDN runs code on every merchant storefront).
- **Should fix**: a legacy pattern the diff introduces.
- **Nit**: one copied from the file's existing code.

Cite the guide id in **Why**. If `npx` is blocked or offline, put
`legacy-scan not run` in `Not checked:`.

### 4. Hunt correctness bugs first

Trace each of these against the diff before any style comment. Each is
**blocking** when real:

- **Effect leaks and stale updates.** An effect that adds a listener, timer,
  `requestAnimationFrame` loop, or subscription with no cleanup. An async IIFE
  in `useEffect` that calls `setState` after `await` with no cancel flag or
  `AbortController`. Only `shared/hooks/apiRequest.ts` and a few others do
  this right; new hooks often copy one that doesn't.
- **Stale closures.** An effect or callback that reads state/props missing
  from its deps, or deps faked with `JSON.stringify(obj)`, which the repo uses
  in ~18 places. Also state spread from a closure-captured copy
  (`setState({...state, x})` after `await`) instead of `setState(s => ...)`.
- **Signal reactivity loss.** `sig.value.push(x)`. A `.value` read after
  `await` or behind an early return. `if (sig)` (always truthy). `signal()`
  created in a component body. A POS component reading
  `shopify.*.current.value` under an entry that didn't use `renderWithSignals`.
- **Derived state that drifts.** State mirrored from props/other state via an
  effect: one render shows the stale value, and it drifts when the source
  changes without the effect's deps changing.
- **`&&` leaks `0`.** `{points && <s-text>}` renders "0" when points is 0. In
  a loyalty app, a zero balance is a normal value, so this ships.
- **Event names.** `onChange` on a text field expecting per-keystroke
  updates (core Preact: fires on blur). `onDoubleClick` never fires. Check
  what the `<s-*>` component actually emits (`onInput`, `onChange`).
- **Keys.** `key={index}` on lists that reorder, filter, or insert. Missing
  keys. Random keys.
- **Floating promises and swallowed errors.** A promise not awaited and not
  `void`-marked. An empty `catch` (`no-empty` is an error). `.then/.catch`
  chains (AGENTS.md forbids them). A `try/catch` around an async IIFE that can
  never catch anything.
- **Money and points math.** Rounding, currency of the amount (presentment vs
  shop currency), zero/negative balances, `noUncheckedIndexedAccess` escapes
  via `!` or `as`.
- **Gates in the wrong order.** A loading or error gate that renders before
  a state check that doesn't need the data (program inactive, no access, no
  customer). The cashier sees a spinner or error banner where the plain
  "turned off" screen belongs, and the request still fires. Fix by skipping
  the request (pass `undefined` to the hook) when the screen won't use it.
- **A theme block hidden in the theme editor too.** A hide or empty-render
  path in a theme app block that doesn't check `window.Shopify?.designMode`.
  The merchant adds the block, sees nothing, and has no block to select. The
  blocks' `App.tsx` files render a `BannerMessage` in the editor for each
  "won't show to customers" case, so new hide paths should match. On PR #1943
  the embed-off hide also ran in the editor.
- **Trust boundaries.** Data from Smile API, metafields, or settings treated
  as always present (AGENTS.md: "a UI guard is not an invariant").
  `dangerouslySetInnerHTML` with API or merchant content. Tokens in
  `localStorage`.
- **Dedupe that blocks the retry the copy asks for.** A "seen" or "rejected"
  ref that records transient failures (network error, 5xx, a rejected
  Shopify call) as well as permanent ones (404, invalid input). The toast says
  "try again", the same input is then dropped silently. Prove it with a test
  that fails once, restores the handler, and repeats the same input. Fix:
  block permanent failures for good, transient ones only for a short window.
- **A platform quirk worked around in one place only.** When the PR body or
  a comment says a platform API ignores an option ("`formatCurrency` ignores
  `currencyDisplay`"), grep the diff for every other call that still passes
  that option and trace what happens when it is ignored. On PR #1849 the
  money formatter worked around it, but currency detection relied on
  `currencyDisplay: 'code'` and fell back to the wrong currency.

Be willing to conclude the code is correct, but only after trying to break it.

### 5. Apply the rule catalogs

Load only the references that match what the diff touches:

| Diff touches | Load |
|---|---|
| `useEffect`/`useState`/custom hooks, async in components, data fetching | [references/hooks-effects.md](references/hooks-effects.md) |
| `@preact/signals`, `shopify.*.value`, `useSignal`/`computed`, jotai atoms | [references/signals-reactivity.md](references/signals-reactivity.md) |
| Components, props, JSX, events, forms, `<s-*>` elements, a11y, copy | [references/components-jsx.md](references/components-jsx.md) |
| Entry points, `shopify.extension.toml`, deps, imports, `shared/`, bundle | [references/shopify-extensions.md](references/shopify-extensions.md) |
| Lists, render cost, memo, storefront payload, network waterfalls | [references/performance.md](references/performance.md) |
| `*.test.ts(x)`, factories, mocks, Playwright | [references/testing.md](references/testing.md) |

Each rule is a ❌/✅ pair tagged `[P]` (Preact-specific) or `[R]` (holds in
React and Preact). Cite the rule and the `file:line`, and show the ✅ shape.

For a large diff that spans several categories, split the review across
subagents, one per file cluster or reference. Check each subagent's findings
against the actual code before including them.

### 6. Check the five axes the catalogs don't cover

- **Readability/naming**: AGENTS.md's naming section. Read each new name
  aloud at its call site. Booleans: `should`/`can` for decisions, `is`/`has`
  for state.
- **Architecture**: does the change reduce complexity or just relocate it? Is
  feature logic leaking into `shared/`? Is there a near-duplicate of an
  existing hook in `shared/hooks` or `shared/surfaces/*/hooks` (name the
  path)? Is there a `../../` across an extension boundary? Is a file pushed past
  100 lines (150 hard ceiling) without splitting? Name the restructuring:
  collapse duplicate branches, move logic to its owning package, delete the
  pass-through wrapper, replace the boolean-prop pile with composition.
- **Lean** (ponytail): dead code, unused props/options, abstractions with one
  implementation, a dependency for a few lines, speculative "for later" code.
  Prefer fixes that delete code.
- **Security**: see the trust-boundary bullet above. Step 7 adds the
  vulnerability pass.
- **Tests**: does risky new logic (a branch, money/points math, a parser, a
  bug fix) have a test that fails when it breaks? To prove a gap, invert one
  condition in a scratch worktree, run that test file, and report the
  mutation that stayed green. Never mutate the user's working tree. When the
  diff changes what a request sends (query params, `include`, body), mutate
  the request-building code first: the msw mocks usually ignore params, so
  integration tests stay green while production gets the wrong response.

### 7. Last pass: `security-review`

Run Sentry's `security-review` skill (`getsentry/skills`) over the changed
files. It is the last review step, and it catches what the trust-boundary
bullet in step 4 does not: vulnerability classes checked against OWASP
references (XSS, open redirect, token handling, prototype pollution, DOM
clobbering, supply chain), plus its framework tables that rule out common
false positives.

- **Scope.** It reports only on lines the diff changed, and it may read the
  whole repo to trace where a value comes from. Read the code at the PR ref
  (the same checkout or worktree step 3 used), never the user's working
  tree on another branch.
- **Skip** when the diff has no code (docs or locale files only). Say
  `security-review: n/a, no code` in `Checked and sound:`.
- **Map its output to this report.** Critical and High become **Must fix**,
  Medium becomes **Should fix**. Write each in this skill's finding format;
  **Proof** is the attacker-controlled input traced to the sink, and **Why**
  cites its reference file (`references/xss.md`). Its "Needs verification"
  items are not findings: list them in one line under `Not checked:`.
- **Dedupe** against the step 4 findings. Same line and same cause is one
  finding.
- **Not installed:** `npx skills add getsentry/skills --skill security-review`.
  If it can't be loaded, put `security-review not run` in `Not checked:`.

### 8. Before you report

- Every finding has a concrete case: "this input or state leads to this
  wrong result." Re-read the lines and confirm the caller exists, the value
  can really be empty, and the code really is unused. No case, no finding.
- A shortcut with a `ponytail:` comment naming its limit is a decision, not a
  finding.
- Pre-existing problems in untouched code are out of scope. Mention one only
  if the diff makes it worse or copies it.
- No taste-only comments, no "consider", no vague worries.

## Report format

Plain English, short sentences. Explain a term the first time you use it.

Start with `What this change does:` in two or three sentences, including the
surface(s) and the PR phase (static / data / actions) if it applies.

Then numbered findings across three groups (skip empty groups), most severe
first:

- **Must fix**: real bug (reactivity loss, leak, stale closure, `0` leak,
  forbidden import), security hole, data loss, a broken caller.
- **Should fix**: fights Preact or AGENTS.md conventions, risky logic without
  a test, a perf or a11y regression, wrong layer, duplication, a misleading name.
- **Nit**: idiom polish, shorter forms.

Each finding:

```
3. **Zero balance renders a stray "0"** (`extensions/pos-loyalty-program/src/components/Balance.tsx:24`)
   - **Problem:** `{balance && <s-text>…</s-text>}` renders the number 0 when the customer has no points.
   - **Fix:** `{balance > 0 ? <s-text>…</s-text> : null}`
   - **Why:** Preact renders numeric falsy values; a zero balance is a normal state here.
   - **Proof:** Render with `customerFactory.build({ pointsBalance: 0 })` and see "0" in the tile.
```

**Proof** is required for Must fix: a failing input, a test, or a repro.
For Should fix and Nit, drop it when the problem is self-evident.

End with:
- `Checked and sound:` one or two lines on what you traced and found
  correct, so the author knows what was covered.
- `Verdict: Ship.` / `Verdict: fix 1 and 3 first.` / `Verdict: discuss approach. <why>`
- `Lean: -<N> lines possible.` when lean findings exist.
- `Not checked:` one line, e.g. React Doctor not run, bundle size not
  measured, surface not exercised in a real store.

Nothing found: `What this change does:`, `Looks good. Ship.`, and one line on
what you checked.

The review is advisory. Report, don't edit, unless the user asked for fixes.

## When the review is posted, not just shown

If the user asks for the findings to go to a PR comment, Slack, or Linear:

1. **Show the text to the user first** unless they already said to post it.
   Posting is outward-facing and awkward to retract.
2. **Run it through `in-my-voice`** (final prose only). The chat format
   reads as machine output in a PR thread. Keep facts, line numbers, and
   identifiers exactly as verified. Change only the voice.
3. **Check the head didn't move.** Compare `gh pr view <n> --json headRefOid`
   with the SHA you reviewed. If it moved, `git diff <reviewed>..<new>` and
   confirm each finding and line still holds before posting against the new SHA.
4. **Anchor each finding to its line.** Post an inline review comment per
   finding (`gh api repos/{owner}/{repo}/pulls/{n}/comments` with
   `commit_id` = the PR's `headRefOid`, `path`, `line`, `side=RIGHT`). The
   line must appear in that PR's diff. Check with `gh pr diff <n>` and the hunk
   header. For stacked PRs (common here: Part 3.6, 3.7, 3.8…), a
   `origin/main...HEAD` diff spans the whole stack. Match each file to the PR
   that introduced it (`gh pr list --head <baseRefName>`) and post there.
5. **Read the existing threads first**
   (`gh api repos/{owner}/{repo}/pulls/{n}/comments`). When a finding
   overlaps a reviewer's comment, reply in that thread
   (`.../pulls/{n}/comments/{id}/replies` with `body`) instead of opening a
   second one on the same code.
6. **Post the rest as one review**, not one comment per call:
   `gh api -X POST repos/{owner}/{repo}/pulls/{n}/reviews --input review.json`
   with `{commit_id, event: "COMMENT", body: "", comments: [{path, line,
   side: "RIGHT", body}]}`. Build the JSON with a script so code fences and
   quotes survive. Findings with no line (PR phasing, rollout) stay out of it.

## After the review: improve this skill

A finished review is the best evidence of what this skill gets wrong. Once
the report is out, go back over the run once and list candidate edits, one
line each, under `Skill lessons:` at the end of the chat reply. Keep them out
of anything posted to the PR.

Count only what this review hit:
- a finding the author or the user disputed. Reproduce it first; if the
  finding was wrong, the rule that produced it is the candidate.
- a bug the review missed that another reviewer, CI, or production found.
- React Doctor output that was noise and is not on the drop list.
- a repo fact that has changed: API version, surface target, helper path,
  AGENTS.md rule, test factory.
- a command or check you had to work out by hand, especially one you needed
  twice.
- wording here that sent the review down the wrong path, or made it do work
  the change didn't need.

| What was learned | Where it goes |
|---|---|
| A rule fired wrongly or missed a case | The rule in the matching `references/*.md` (narrow it, or add the case) |
| A missed bug class | Step 4, or the reference for that area |
| React Doctor noise | `references/react-doctor.md` triage |
| legacy-scan noise, or a pattern it missed | Step 3's legacy-scan section |
| security-review noise, or a vulnerability it missed | Step 7 |
| A changed repo fact | Step 2's surface table or `references/shopify-extensions.md` |
| A repeated manual command | The step that needed it |

Apply nothing. This skill came from the gallery (`ai-skills-gallery`,
`points-squad/candido/code-review-preact`), so the user picks which edits
land. On a yes:
1. Edit the local skill.
2. Run `quick_validate.py` from the `anthropic-skills:skill-creator` skill.
3. Tell the user the change could go back to the gallery too, or the copies
   drift.

Never weaken a Must fix rule without a reproduced case showing it was wrong.
Finding nothing is normal; say so in one line.

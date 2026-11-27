# React Doctor

`millionco/react-doctor` (MIT, npm `react-doctor`) is an oxlint-based static
scanner. It detects Preact and enables its `preact-*` rules for pure Preact
(not compat-aliased) projects. Tested on `smile-shopify-app-extensions`: it
scans `extensions/pos-loyalty-program` (171 files) in well under a second.

## Run

```sh
# Only issues the diff introduced (needs the PR branch checked out)
npx -y react-doctor@latest --no-telemetry --verbose --scope changed --base origin/main

# One extension, full scan (for context, not for the review findings)
npx -y react-doctor@latest --no-telemetry --verbose extensions/<name>

# Machine-readable
npx -y react-doctor@latest --no-telemetry --scope changed --base origin/main --json --json-out <scratchpad>/rd.json
```

- Pass one directory, or only file paths. Mixing a directory with file paths
  errors out.
- `--no-telemetry` because this is a private repo.
- It prints a closing "React Doctor is not installed in this project" hint.
  Don't run `react-doctor install`; that adds a dev dependency and skill
  files to the repo, and is out of scope for a review.
- If the PR isn't checked out and you can't use a worktree, skip it and say
  so under `Not checked:`.

## Triage (its own guidance agrees: diagnostics are hypotheses)

**Drop as noise:**
- Anything in `shopify.d.ts` (generated, not committed). Its 99
  `ban-ts-comment` hits come from Shopify's generator.
- `typescript/*` rules (`no-explicit-any`, `ban-ts-comment`, …): oxlint and the
  per-file overrides in `.oxlintrc.json` already decide these. Repeating them
  is noise.
- `jsx-a11y`-style rules on `<s-*>` custom elements. They don't know Polaris
  web components. Check those by hand (components-jsx.md).
- Pre-existing issues in lines the diff didn't touch. `--scope changed`
  scans every changed file in full, so it still reports them. Compare each
  hit's line with the hunk headers in `gh pr diff`. On PR #1746 all 7 hits
  (`no-explicit-any` and `exhaustive-deps` in `hooks/customer.ts` and
  `stateForExtension.ts`) were on untouched lines.
- `no-set-state-after-await-in-effect` on a hook that requests once and
  lives in a POS tile or modal root. Those never unmount mid-request, and
  `setState` after unmount does nothing in Preact. Keep it when the effect
  re-runs on changing deps (stale response can overwrite a newer one).
- `js-hoist-intl` on a money or date formatter called a few times per
  render. Building an `Intl` object that often costs nothing measurable.
  Keep it only for a formatter inside a loop over a long list.
- Framework-gated rules that don't apply: `nextjs`, `server`, `react-native`,
  `react-compiler`, `react-19` APIs.

**Confirm by reading the code, then report under the matching severity:**

| React Doctor rule | Usually | See |
|---|---|---|
| `preact-no-react-hooks-import`, `preact-prefer-oninput`, `preact-prefer-ondblclick`, `preact-no-children-length`, `preact-no-render-arguments` | must fix (the oninput rule only for plain DOM inputs) | components-jsx.md |
| `effect-needs-cleanup`, `no-fetch-in-effect`, `no-async-effect-callback` | must fix when the race or leak is real | hooks-effects.md |
| `no-derived-state-effect`, `no-mirror-prop-effect`, `no-adjust-state-on-prop-change`, `no-event-trigger-state`, `no-cascading-set-state` | should fix | hooks-effects.md |
| `jsx-numeric-and-leaked-render` | must fix when the value can be 0 | components-jsx.md |
| `no-array-index-as-key`, `no-random-key` | must fix if the list reorders, else nit | components-jsx.md |
| `no-direct-state-mutation`, `no-mutating-array-method-on-prop-or-hook-result` | must fix | hooks-effects.md |
| `rerender-lazy-state-init`, `rerender-functional-setstate`, `rerender-dependencies` | should fix / nit by cost | hooks-effects.md |
| `no-nested-component-definition`, `no-giant-component`, `no-many-boolean-props`, `no-render-in-render` | should fix | components-jsx.md |
| `async-parallel`, `async-await-in-loop` | should fix with the request count | performance.md |
| `no-full-lodash-import`, `no-moment`, `no-barrel-import` | should fix with the KB cost | shopify-extensions.md |
| `no-secrets-in-client-code`, `no-eval`, `auth-token-in-web-storage`, `no-unsafe-json-parse`, `no-fetch-response-used-without-status-check` | must fix if reachable | SKILL.md trust boundaries |

Rule docs: `npx react-doctor@latest rules explain <rule>` or
`https://www.react.doctor/prompts/rules/<plugin>/<rule>.md`.

## What it doesn't cover

- Signals. It has no `@preact/signals` rules, so signals-reactivity.md covers those by hand.
- `<s-*>` component semantics.
- Shopify sandbox constraints.
- Bundle size against the 64 KB limit.
- AGENTS.md naming and comment rules.
- Whether a test proves anything.

A clean React Doctor run is not a clean review.

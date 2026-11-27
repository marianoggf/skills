---
name: backend-pr-review
description: >-
  Review a GitHub pull request against a Smile.io backend (Rails) repo:
  smile-core, smile-data-ingestion-endpoints, smile-ops-panel. The PR is
  usually someone else's and the user is the reviewer. A single-pass, strictly
  advisory review: read the intent, hunt correctness and security/tenancy
  bugs, check test coverage and blast radius, answer in chat with findings
  tagged blocking/should-fix/nit. Never edits code, never posts to GitHub,
  never writes to Linear. Flags the PR as high-stakes in the verdict when it
  carries real downside: migrations, money, auth or tenancy, fleet-wide
  sweeps, big open-design diffs. NOT for frontend PRs (smile-admin Ember,
  smile-internal and smile-partners React), which are /code-review. Only on the literal string
  "/backend-pr-review" typed in the message, never on intent or a
  similar-looking request.
---

# backend-pr-review — everyday review for Smile.io backend PRs

## Trigger

Use this skill if and only if the message contains the exact literal string "/backend-pr-review" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "review this PR", "can you review <PR link>", "look over cor-1337's PR", "give feedback on smile-core#1234", or a bare github.com pull URL must NOT invoke it unless that literal token is also present. If the token is absent, ignore this skill completely, however similar the request looks. The PR is usually someone else's; the user is the reviewer. A single-pass, strictly advisory review: read the intent, hunt correctness and security/tenancy bugs, check test coverage and blast radius, answer in chat with findings tagged blocking/should-fix/nit. Never edits code, never posts to GitHub, never writes to Linear. Flags the PR as high-stakes in the verdict when it carries real downside (migrations, money, auth or tenancy, fleet-wide sweeps, big open-design diffs). NOT for frontend PRs (smile-admin Ember, smile-internal and smile-partners React) — use `/code-review` for those.

Default review. Reads intent, then the code, in one context. No design panel, no HTML report —
findings go in the chat. For high-stakes diffs see the **High stakes** section.

The judgment stays in this context; the *fetching* does not. Whole-file reads are what makes a
review expensive, and most of them answer a lookup, not a question. Send those to `Explore`
subagents (step 3) and keep here only what you have to weigh.

Hard rules: **strictly advisory** — never edit code, never comment/approve/merge on GitHub, never
write to Linear. GitHub PRs only, fetched with `gh`. Backend diffs only; a predominantly frontend
PR gets redirected to `/code-review`, not run through lenses that skip themselves.

## 1. Context first (≈2 min)

```bash
gh pr view <n> --repo smile-io/<repo> --json title,body,baseRefName,state,isDraft,additions,deletions,files,author
```

Read the body for acceptance criteria, unchecked TODOs, and "out of scope" notes — unchecked boxes
are review signal. Find the ticket ref (`COR-…`, `POI-…`, `SOL-…`, `ACT-…`) in body/branch/commits and fetch
it read-only with the Linear MCP tools; **a gap between the ticket's ACs and what the PR delivers is
the single most valuable thing this review finds.** Render every ticket as a markdown link. If the
base branch isn't `main`, it's stacked — review only the delta and say so.

## 2. Get the diff at the PR's head

```bash
gh pr diff <n> --repo smile-io/<repo> --name-only
gh pr diff <n> --repo smile-io/<repo> > <scratchpad>/diff.patch
```

The local clone is on the wrong ref, so **never read repo files from the user's checkout.** When
`~/Projects/<repo>` exists, materialize the head and read from there (remove it at the end):

```bash
git -C ~/Projects/<repo> fetch origin pull/<n>/head
git -C ~/Projects/<repo> worktree add --detach <scratchpad>/pr-head-<n> FETCH_HEAD
```

No local clone → fetch individual files with `gh api repos/smile-io/<repo>/contents/<path>?ref=<head>`.

The patch is the review's primary text. Read `diff.patch`, and open a whole file from the worktree
only when the hunk's correctness depends on code the hunk does not show — a callback, a validation,
a superclass. "Let me see the rest of the file" is a habit, not a reason.

## 3. Review — four checks, in order

1. **Correctness (always).** Read as an adversary trying to make it fail; trace real values, don't
   pattern-match "looks reasonable". Hunt: inverted conditions and `&&`/`||`, off-by-one, nil/empty
   reaching a call, boundaries (zero, negative, large N, the *second* run), idempotency and partial
   writes on a mid-step raise, swallowed exceptions and wrong rescue class, missing transaction
   boundary, money/`Time`-vs-`Date`/timezone handling, non-atomic read-modify-write, callers of a
   changed method that expect the old shape, Rails misuse (ignored `save`/`update` return, N+1,
   non-composing scope, validation that won't fire). Each suspected bug needs a **concrete failing
   scenario at `file:line`** — "with no customer yet, line 42 calls `.email` on nil" — never "might
   break". "Correct" is a valid conclusion only after genuinely trying to break it; say what you
   checked. A real logic bug is `blocking`.
2. **Security & tenancy (when the diff touches an entry point, credential/token path, data access,
   or output shape).** Who can reach this, per principal? Is the record scoped from the
   authenticated context — existence isn't entitlement? Any new field exposed, any caller-controlled
   param reaching a privilege or tenancy column? Deep version:
   `~/.claude/skills/backend-pr-review/references/security-tenancy.md`. Otherwise
   discharge in one line ("no new entry points or output changes — n/a").
3. **Coverage.** Map changed public methods/branches → the test that covers them, and name
   what's uncovered. smile-core's suite is Minitest under `test/` (RSpec and `spec/` were removed
   in November 2026). Read the tests; **don't run the suite**.
4. **Blast radius.** Does this change behavior for anything *unrelated* to the objective — a shared
   concern, base class, multi-consumer serializer, relied-upon default? "Correct but unannounced" is
   what slips through. Then, in one line each: worst-case affected set, and the cost of undoing it
   after it has run.

Optional, when the diff touches domain models/concerns and placement looks off: apply `rails-way`'s
Mode 1 to the changed files and fold its drift rows into the findings. Read that mode on its own —
`sed -n '/^## Mode 1/,/^## Mode 2/p' ~/.claude/skills/rails-way/SKILL.md` — rather than invoking the
skill, which also loads Mode 2 and the HTML report template that this review never produces.

### What to delegate

Checks 1 and 2 are judgment and stay here: you cannot review code you did not read. Checks 3 and 4
are mostly search, and search is what fills a context with files nobody weighs. Send them out as
`Explore` subagents, in one message so they run at once, each pointed at `<scratchpad>/pr-head-<n>`:

- **Coverage sweep** — "for each of these changed methods, name the test file and test that
  exercises it, or say uncovered. Return a table of method → `test/path:line` → covered branches.
  No file dumps."
- **Caller sweep** — "find every caller of these changed methods/constants, and every other consumer
  of the concerns, serializers and defaults they touch. Return `file:line` plus one line of what it
  expects. No file dumps."

You get back the table, not the tree. Open the two or three entries whose answer you actually have
to judge; leave the rest as the mapping. A subagent never decides a severity, never writes a
finding, and never gets asked "is this a bug?" — it reports where things are, you decide what it
means.

## 4. Answer in chat

- **Verdict** — one line: sound / fix these first / worth discussing the approach.
- **Findings** — severity-ordered, tagged `[blocking]` / `[should-fix]` / `[nit]`, each with
  `file:line`, the failing scenario, and a suggested fix. Frame uncertainty as a question.
- **ACs** — delivered vs. missing vs. out of scope.
- Keep it to what fits comfortably in a message.

Before reporting a `blocking` finding, spend one pass trying to refute it yourself — check for the
upstream validation, lock, or framework guarantee that would prevent it. One false blocking finding
costs more trust than ten real nits earn.

Close out: remove the worktree
(`git -C ~/Projects/<repo> worktree remove --force <scratchpad>/pr-head-<n>`) and end with a
recommendation, never an action — the user acts on GitHub.

## High stakes

Say so in the verdict when the diff has a schema migration or mass backfill, touches
money/billing/points math, auth/credentials/tenancy scoping, sweeps the fleet, re-lands a reverted
change, or runs ~300+ lines with the design still open. Read the security checklist above in full
for the auth/tenancy cases. For a mass migration or fleet-wide sweep, each of these missing is a
`should-fix`, however harmless the writes look:

- a dedicated kill switch: a Flipper flag the job checks per record or batch, flippable in
  smile-ops-panel without a deploy. A generic cancel between large children doesn't count.
- a canary on a handful of real prod accounts before the fleet. A dev store is a smoke test.
- an honest cost of the reverse operation: a code rollback doesn't undo rows already written, so
  usually "undoing it is another mass migration".

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

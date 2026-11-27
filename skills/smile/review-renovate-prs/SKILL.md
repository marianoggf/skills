---
name: review-renovate-prs
description: >-
  Triage the open Renovate PRs across smile-io that are waiting on my review,
  assign every one of them to me, split them into "safe enough to merge" and
  "needs my attention", and merge the safe ones. A bump held back only by
  failing CI gets a repair attempt: diagnose the failure, retry a flake once,
  push a trivial fix when the changelog names one; what cannot be fixed is
  handed back with a Markdown report published to a browser link in the table.
  After a merge in smile-admin, smile-ui or smile-shopify-app-extensions,
  which ships to production on its own, it follows deploy_main.yaml and DMs me
  the outcome either way. --no-merge stops before approving or merging
  anything and just reports the split. Use when asked to handle, triage or clear the Renovate
  review requests, the Renovate queue, or dependency-update PRs waiting on me.
---
# Triage the Renovate review queue

Two buckets: **Safe** (approve and merge now) and **Attention** (leave alone,
hand back with a reason). Classification is conservative on purpose — the
strictness of the Safe bucket is the only thing standing between an automatic
merge and a broken main, so anything you cannot prove is safe goes to Attention.

Assignment is not part of that split. **Every Renovate PR routed to me gets
assigned to me**, whichever bucket it lands in and whether or not it ends up
merged — see step 3.

## `--no-merge`

When the invocation carries `--no-merge` (or `--dry-run`), run steps 1 to 6,
**skip step 7 entirely**, and report. Nothing is approved and nothing is merged;
assignment in step 3 still happens, since that is not a merge and it is what
routes the queue back to me.

Every row that would have been merged reports as `safe to merge, not merged`
instead of `merged`. Say `--no-merge` was in effect in one line under the table,
so a run that merged nothing is never mistaken for a queue that had nothing safe
in it. Everything else about the classification and the report is unchanged.

Step 5 still runs: diagnosing a red check and retrying a flaky run change no
code, and the report file is the whole point of that step. What `--no-merge`
forbids in step 5 is the fix commit — never push to a branch on a briefing run.
A PR the retry turns green reports `safe to merge, not merged` like any other.

## 1. Find the PRs

```sh
gh search prs --owner smile-io --state open --author app/renovate \
  --review-requested marianoggf --limit 100 \
  --json number,title,repository,createdAt,url
```

Renovate can also request a team instead of the person, so check my team
(`gh search prs` has no team flag — use the search API):

```sh
gh api -X GET search/issues \
  -f q="org:smile-io is:open is:pr author:app/renovate team-review-requested:smile-io/points-squad" \
  --jq '.items[] | "\(.html_url)  \(.title)"'
```

If both come back empty, say so and stop — do not go looking for Renovate PRs
that were never routed to me.

## 2. Gather the facts

Per PR, one call:

```sh
gh pr view <number> --repo smile-io/<repo> --json \
  number,title,body,url,author,isDraft,labels,assignees,files,additions,deletions,\
mergeable,mergeStateStatus,reviewDecision,statusCheckRollup
```

The version change lives in the body's table, as
`` | [pkg](…) | [`1.8.14` → `1.10.0`](…) | ``. That table is the source of truth
for major-vs-minor — not the title, which abbreviates (`to v8`) and carries the
vulnerability range (`pkg@<=7.5.5`).

## 3. Assign every PR to me

Before classifying anything, assign **all** of them — the whole list from step 1,
not just the ones that will need a look:

```sh
gh pr edit <number> --repo smile-io/<repo> --add-assignee @me
```

Renovate asked for my review, so I want the PR in my own queue rather than in a
search I have to remember to run. That holds even for a PR you are about to
merge: an assignment on a merged PR costs nothing, and doing this first means a
merge that fails partway still leaves the PR where I can find it.

- Skip a PR that already lists me in `assignees`. Re-adding is a no-op, but
  reporting it as newly assigned is misleading.
- Assigning does not touch the code, so it is safe on a red or conflicted PR,
  and it carries no opinion about whether the PR is good — it is not an approval
  and never a substitute for merging something that qualified as Safe.
- The assign can fail on a repo where I am not a collaborator — GitHub silently
  drops unassignable logins rather than erroring. Read the assignees back and
  report any PR where I did not stick, rather than assuming it worked.

## 4. Classify

**Safe — every one of these must hold:**

- Author is `app/renovate` / `renovate[bot]`, and not a draft.
- **Same major version** on both sides of the `→` in the body table (patch or
  minor), or a pure digest bump (docker/git SHA, no semver).
- **One package.** A single row in the body table.
- Every entry in `statusCheckRollup` is green. The rollup mixes two shapes:
  `CheckRun` entries carry `status` + `conclusion`, and must be `COMPLETED` with
  a `conclusion` of `SUCCESS`, `SKIPPED`, or `NEUTRAL`; `StatusContext` entries
  (legacy commit statuses, e.g. `renovate/stability-days`) have **no `status`
  field at all** and carry only `state`, which must be `SUCCESS`. Read each with
  `(.conclusion // .state)` so a null `status` on a StatusContext does not read
  as "still running". No failures, nothing genuinely pending.
- `renovate/stability-days` is `SUCCESS` when present — that is Renovate's
  minimum-release-age gate, and a pending one means the release is too fresh.
- `mergeable: MERGEABLE`, and `mergeStateStatus` is `CLEAN`, `UNSTABLE`, or
  `BLOCKED` *only* because `reviewDecision` is `REVIEW_REQUIRED`.
  `mergeable: UNKNOWN` / `mergeStateStatus: UNKNOWN` means GitHub has not
  computed the merge yet, not that the PR is bad — re-read those two fields once
  and classify on the answer.
- The diff touches **only** dependency manifests and lockfiles — `package.json`,
  `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `Gemfile`/`Gemfile.lock`,
  `Chart.yaml`, `*.tf`, `.github/workflows/*` for action bumps. One hand-written
  source file in the diff moves it to Attention.

**Attention — any one of these is enough:**

| Signal | Why it needs you | CI fix (step 5)? |
| --- | --- | --- |
| Major bump (`7.5.5 → 8.7.2`, `to v5`, `(major)` in the title) | Breaking changes; needs a human read of the release notes | No — majors always stop |
| Grouped / multi-row update (`Update Shopify packages`, `Update linters`, `update non-major dependencies`) | Many deps at once, so a failure is hard to attribute | No — not a single package |
| `Lock file maintenance` | Wholesale lockfile regen — wide blast radius for a no-op-looking diff | No |
| Any check `FAILURE`, `CANCELLED`, or `TIMED_OUT` | Not proven green | Yes — for a same-major single-package bump |
| A check still `IN_PROGRESS` / `QUEUED` | Not proven green | No — nothing to fix, CI just has to finish |
| `mergeStateStatus: DIRTY` | Conflicts; Renovate needs to rebase | No — merge is impossible |
| `mergeStateStatus: BEHIND` | Stale base; leave it, Renovate rebases on its own schedule | No — wait for Renovate |
| `mergeStateStatus: BLOCKED` for anything other than a missing review | Something structural is failing; do not fight it | No — merge is impossible |
| Security PR (`[SECURITY]` suffix, or a `pkg@<=x` / `pkg@>=x <y` range) **that is also a major** | Urgent *and* breaking — the combination that most wants eyes | No — major |
| Source code in the diff, or a non-Renovate author | Not a mechanical dependency bump | No — not mechanical |

A same-major security bump with everything green is Safe — those are routine and
get merged as a matter of course. It is the major ones that stop.

## 5. Fix failing CI

A single-package, same-major bump held out of Safe **only by a red check** gets
a repair attempt before being handed back. A major stays a major, a grouped
update stays grouped, and a mechanical blocker — `DIRTY`, `BEHIND`, structural
`BLOCKED` — ends the attempt before it starts: GitHub will not merge those
whatever CI says.

1. **Diagnose first.** The failing entry's `detailsUrl` names the run; read it
   with `gh run view <run-id> --repo smile-io/<repo> --log-failed` and name the
   failure: which job, which test, what error. Read the release notes in the PR
   body — and the upstream changelog for exactly that version when they are
   thin — so the diagnosis says whether the bump itself plausibly caused it.
2. **A flake gets one retry.** A timeout, a runner that died, a network error,
   or a failure in something unrelated to the bumped package reads as flaky —
   especially when a sibling run of the same suite on the same head is green.
   `gh run rerun <run-id> --repo smile-io/<repo> --failed`, then wait for it
   with `gh run watch` (the suites here take about ten minutes). **One retry
   only**: the same failure twice is a signal, not noise.
3. **A real failure gets a fix only when it is trivial.** When the changelog
   names the cause and the fix is a couple of obviously-right lines — a renamed
   config option, a refreshed snapshot, an import path — push it to the PR
   branch and let CI re-run. Anything larger is not this skill's job: stop and
   write the report instead. Pushing to a Renovate branch stops Renovate from
   rebasing it, so never push speculatively, and never under
   [`--no-merge`](#--no-merge).
4. **Green after the attempt**, with every other Safe condition holding, means
   the PR is Safe: merge it via step 7, with the basis in the approval body —
   `Renovate patch bump, CI green after retry (flaky Test job).` or
   `Renovate minor bump, CI green after fixing <thing> per the <pkg> changelog.`
5. **Still red, or unfixable**, means the PR goes back as
   `needs you: CI failing`, with the `Status` cell linking to the report below.

### The report file

One Markdown file per PR the attempt could not clear, at
`~/.claude/skills/review-renovate-prs/reports/<yyyy-mm-dd>-<repo>-<pr-number>.md`.
Short, factual sections: what failed (job, test, the error line), the
diagnosis, what was tried (retry outcome; the fix attempted, or why none was),
the changelog entries that matter, and the suggested next step. It is a
hand-back note, not an essay — everything I need to pick the PR up, nothing I
can read on the PR itself.

Then give it a link that opens in a browser: load the `artifact-design` skill
(the Artifact tool requires it before any publish, a Markdown one included),
then publish the file with the Artifact tool — this skill explicitly instructs
the `.md` publish. Icon `package`, description one line naming the repo and
package. The artifact URL is what the `Status` cell links, and it is https, so
it survives Slack, which strips `file://`.

If the Artifact tool is missing or the publish fails, do not lose the report:
put the backticked local path on its own line below the table and link nothing
in the cell. That path is clickable in the terminal, dead in Slack, and better
than silence.

## 6. Show the split before merging anything

Print the one table from [step 8](#8-report) with every PR in it, Safe rows
first, their `Status` reading `safe to merge` until step 7 says otherwise. This
is the same table, shown early so nothing gets merged unseen.

Give the reason that actually blocks a PR; if one is both a major bump and red,
say major, because that is the decision you are asking for.

## 7. Merge the Safe bucket

Skipped entirely under [`--no-merge`](#--no-merge).

**Arm the merge hook first**: `touch ~/.claude/hooks/.renovate-merge-armed`.
The PreToolUse hook (`~/.claude/hooks/allow-renovate-merge.sh`) only
auto-approves this skill's approvals and merges while that sentinel exists
and is under 4 hours old; without it, every one of those commands stops at a permission prompt. **Disarm**
(`rm -f ~/.claude/hooks/.renovate-merge-armed`) right after this step, since
nothing later in the run needs it. Never leave it armed for other work — the
sentinel is the only thing standing between "this skill is running" and
"any Renovate merge goes through silently".

`smile-io` repos run a ruleset requiring **one approving review** with no bypass
actors, so a Renovate PR sits at `mergeStateStatus: BLOCKED` /
`reviewDecision: REVIEW_REQUIRED` until someone approves. Merging therefore
means approving first — **you are posting an approval under my name.** Only ever
do that for a PR that cleared every Safe condition in step 4, or one that the
step 5 CI fix turned green. Never approve anything else in the Attention
bucket, and never approve to "unblock" a PR you are not about to merge.

Per Safe PR, in order:

1. `gh pr review <number> --repo smile-io/<repo> --approve --body "Renovate <patch|minor|digest> bump, CI green."`
2. Re-read `mergeStateStatus` — approving changes it, and a check can go red
   between step 1 and here.
3. Merge only if it is now `CLEAN` or `UNSTABLE`:
   `gh pr merge <number> --repo smile-io/<repo> --merge`
   Renovate PRs in these repos are merged with a **merge commit**, not squashed —
   match that.
4. If it is still `BLOCKED`, stop on that PR and report it under Attention with
   the reason. Do not reach for `--admin`, and do not retry. It is already
   assigned to me from step 3, so nothing more to do on it.

## 8. Report

**One table, and nothing else above it.** No buckets, no per-PR prose, no recap
of the steps.

| ⏳ | PR | Change | Status | CI |
| --- | --- | --- | --- | --- |
| 🌿 | [admin#10021 Update ember-source](https://github.com/smile-io/smile-admin/pull/10021) | `6.1.2` -> `6.1.4` | merged | 🟢 |
| 🌱 | [core#14330 Update rubocop](https://github.com/smile-io/smile-core/pull/14330) | `1.79.0` -> `1.79.1` | merged | 🟢 |
| 🥀 | [admin#10018 Update vite to v8](https://github.com/smile-io/smile-admin/pull/10018) | `7.4.1` -> `8.0.0` | needs you: major bump | 🟢 |
| 🌱 | [core#14328 Update pg](https://github.com/smile-io/smile-core/pull/14328) | `1.5.9` -> `1.6.0` | needs you: [CI failing](https://claude.ai/artifacts/…) | 🔴 |

- **⏳** is how long the PR has been open, from `createdAt`, on a plant
  scale: 🌱 under a day, 🌿 2 days,
  🍂 4 days, 🥀 a week, 💀 two weeks or more. Emoji only, and the header is the
  hourglass itself, so the column stays narrow.
- **PR** is `<short-repo>#<number> <title>` as one markdown link to the PR,
  with the `smile-` prefix dropped (`smile-admin` → `admin`). The repo lives here — there is no separate `Repo` column.
- **Change** is the version pair from the PR body's table, in backticks. Several
  packages in one PR get the package name against each pair.
- **Status** is `merged` for one that went through, `safe to merge, not merged`
  under `--no-merge`, or `needs you: <reason>` in three or four words. A PR the
  step 5 CI fix cleared says so in the cell (`merged, after CI retry`), and one
  it could not clear links the reason phrase to its report:
  `needs you: [CI failing](<artifact URL>)`. Merged or mergeable rows first,
  then the ones needing a look; oldest first within each group.
- **CI** is the `statusCheckRollup` already fetched in step 2, as one emoji:
  🟢 all green, 🔴 any failure, 🟡 something pending, ⚪ no checks. For a merged
  row it is the state that cleared the Safe bar, so 🟢; a 🔴 next to
  `needs you: CI failing` is the same fact twice, and that is fine — the column
  reads at a glance, the reason reads in words.

Rows are the whole report, so the `Status` cell has to carry the truth: a failed
merge says so, never `merged`; a bump that went through the step 5 CI fix and
still did not merge gives the reason there. Below the table, and only when there
is something to say: any PR where the step 3 assignment did not stick, and the
backticked local path of a report whose artifact publish failed. Assignment
working is not news, and neither is a report that published fine — its link is
already in the cell.

## 9. Follow the deploy, then say so in Slack

Only on a run that merged at least one PR in smile-admin, smile-ui or
smile-shopify-app-extensions, and never under [`--no-merge`](#--no-merge).

**A merge in these three repos is a production deploy.** `deploy_main.yaml` in
each goes to production on its own. Its gated path (the `Production-approval`
environment) only runs when the merged PR carries `deploy_staging_first`, which
Renovate's don't. So there is nothing to approve, only a result to report.

### The loop

Start **15 minutes after the last merge**, then check **every 15 minutes**, for
at most two hours, from a background shell so the chat report is not held up:

1. Find the run: `gh run list --repo smile-io/<repo> --workflow
   deploy_main.yaml --branch main --json databaseId,headSha,status,conclusion`
   and match `headSha` to the merge commit (`gh pr view <n> --json
   mergeCommit`). Each workflow has a `concurrency` group, so a later push can
   supersede a queued run — when no run carries the SHA, take the newest run
   whose head has the merge commit as an ancestor
   (`gh api repos/smile-io/<repo>/compare/<merge-sha>...<run-head>` answering
   `ahead` or `identical`).
2. Wait for its production job (`deploy_production` in smile-admin and
   smile-ui, `deploy_prod` in smile-shopify-app-extensions) to finish. A failed
   job stops the loop. Never re-run a failed job.

A run parked on `Production-approval` means the PR had the label after all.
Never approve that gate from here: report it as waiting on me with the run
link.

### Say so in Slack, and always in chat

One DM per run — `mcp__claude_ai_Slack__slack_send_message`,
`channel_id: "U04J1AJ8HH8"` — whatever the outcome:

- **shipped on merge**: which PRs reached production, and the run link.
- **merged but not shipped**: the reason — a red job, the two-hour cap, a run
  parked on `Production-approval`.
- **nothing merged**: the one-line reasons the table gave, so the queue's state
  reaches me even away from the terminal.

And print the same outcome in the agent chat, under the report table — or as a
follow-up message when the loop resolves later, since the table never waits for
the deploy. Merges in any other repo are reported in the DM with no deploy
follow-up: this step knows only these three repos' workflows.

## Notes

- Never delete branches. Renovate reaps its own.
- Never comment on, close, or retitle a Renovate PR. Do not tick Renovate's
  rebase checkbox to force a rebase — that mutates the PR on my behalf for no
  gain, since Renovate rebases on schedule anyway. The only mutations this
  skill makes: assigning me (step 3), rerunning a failed CI job and, rarely, a
  trivial fix commit on a branch being repaired (step 5), publishing a report
  artifact (step 5), approving a PR being merged (steps 5 and 7), and the Slack
  DM about the deploy (step 9).
- One pass only. Waiting out a rerun or a fix commit's CI that step 5 itself
  started, and step 9's fifteen-minute deploy loop, are part of the pass;
  beyond that, do not sit and poll for the Attention PRs to turn green — that
  is what assigning them to me is for.
- `--author app/renovate` is the search form; the login reads back as
  `renovate[bot]` and the GraphQL author login as `renovate`. All three are the
  same bot — do not treat a mismatch as a red flag.
- If the queue is empty of Safe PRs, say that plainly rather than loosening the
  criteria to produce a merge. Zero merges is a valid outcome — the PRs still
  get assigned.
- This skill merges; it does not review code. For a real review of a
  non-dependency backend PR, that is `backend-pr-review`.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

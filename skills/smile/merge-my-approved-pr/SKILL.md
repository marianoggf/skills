---
name: merge-my-approved-pr
description: >-
  Merge one approved pull request of mine, either the one I name or the one
  the session makes obvious (taken as is when there is exactly one, picked
  from a short list when there are several), then follow
  its release: watch the deploy workflow, tell me when staging and production
  are out, ask before approving the production gate when the PR carries
  deploy_staging_first (without it smile-core ships to production with the
  merge, by design), never re-run a failed deploy, and verify any schema or data
  migration in Datadog for staging and in Datadog plus Metabase for
  production. Only on the literal string "/merge-my-approved-pr" typed in the
  message, or when /daily-run invokes it, never on intent or a
  similar-looking request: "merge it" or "ship it and check it worked" does
  not run this skill. Never searches for a PR, never works through a batch, and
  never touches a PR I did not author and am not assigned to. **Mutates:** it
  merges that one PR, moves its Linear ticket to Ready to Ship first when the
  PR is the last one the ticket waits on, resolves the PR's merge conflict
  through resolve-pr-conflicts when it has one, adds the
  deploy_staging_first label only when I or the PR asked for it, can approve
  its production deployment, and
  closes the worktree through close-worktree-safe when every run in the
  session merged cleanly with nothing to highlight. Running it is my yes to
  the merge, so it merges without asking, except for a stacked PR (one whose
  base is not the default branch), which it asks about first; the production
  gate still needs its own explicit yes from me. Linear's GitHub integration moves the ticket to
  Done on the merge. Has nothing to watch after
  the merge in repos that do not deploy, such as libraries and ai-gallery.
---

# Merge one PR of mine and follow its release

## Trigger

Run this skill only when the message contains the literal string
`/merge-my-approved-pr`, or when `/daily-run` invokes it by name. Never on
intent: a plain "merge it", "ship it", or "merge it and check that it worked"
does not start it, even when the PR is obvious from the session. For those,
do what was asked in that message and nothing more.

Merge the one PR I name, then stay with its release until there is nothing left
to watch. The value of the skill is the second half: a merge is easy, knowing
that the change actually reached staging, reached production, and that its
migration ran is the part worth automating.

## 1. One PR, named by me or by the session

**The PR comes from me or the session, never from a search.** I say which one,
by number or URL, or the session already names it. A skill that searches for
something to merge is a skill that merges the wrong thing.

**When I did not name one, take it from the session.** A candidate is a PR the
session already points at: the PR this session opened, reviewed, pushed to or
otherwise worked on, or the open PR whose head is the current branch.

- **Exactly one candidate and nothing in the session points elsewhere: take it.**
  Say in one line which PR it is (`Merging #<n> <title>`, linked) and carry on
  with the process. Do not ask to confirm it.
- **Several candidates: ask** with `AskUserQuestion`, one option per candidate
  labelled `Merge #<n>?` with the PR title as its description, the most
  recently touched first, and a last option `None of these`. The pick names
  the PR for this run. `None of these`, or a typed answer naming a different
  PR, means ask which PR and stop there.
- **No candidate at all: ask which PR and stop there.**

In every case, do not list or rank the rest of my open PRs, and do not pick the
only one that happens to qualify: a candidate comes from the session, never from
a search.

The PR taken or picked here is the one the run merges. Step 2 does not ask
again.

One run, one PR. If I name a second one, that is a second run of this skill from
the top, with its own gate and its own dependency questions. Never carry an
answer from one PR over to another.

Read the PR:

```sh
gh pr view <n> --repo smile-io/<repo> \
  --json number,title,author,assignees,isDraft,state,reviewDecision,mergeable,mergeStateStatus,statusCheckRollup,files,url,baseRefName
gh repo view smile-io/<repo> --json defaultBranchRef --jq .defaultBranchRef.name
```

A `baseRefName` other than the default branch makes it a **stacked PR**: step 2
asks before merging it.

It qualifies only when all of these hold:

- `author` is me and `assignees` includes me and nobody else. A PR of mine that
  somebody else is assigned to is not mine for this purpose. **Never** merge a
  PR I did not author, whatever state it is in.
- `reviewDecision` is `APPROVED`
- `isDraft` is false
- `mergeable` is `MERGEABLE` (not `CONFLICTING`)
- every required check in `statusCheckRollup` concluded `SUCCESS`
- its Linear ticket, found as step 3 finds it, has no `blockedBy` ticket that
  is still open. A blocker is usually work the deploy needs, such as a Vault
  secret, and merging past it is how ACT-2114 broke every environment.

If the PR for this run fails any of those, stop and report which one, with the
detail. Do not wait for it and do not offer to merge something else instead. A
red check is my call to make.

**A conflict is the one failure worth fixing in place.** When `mergeable` is
`CONFLICTING` and nothing else on the list is wrong, do not hand the PR back
with instructions: run `resolve-pr-conflicts` on it, then start this step over
from the `gh pr view` above. That skill merges `origin/main` into the PR branch,
resolves the conflicts and pushes, never rebasing and never force-pushing, and
invoking it is the authorization to do that to a branch of mine.

Four things about running it from here rather than on its own:

- **Scope it to the PR for this run.** Its step 1 searches every open PR of mine for
  conflicts; skip that search, because the PR is already chosen. Another PR of
  mine turning up conflicting is not this run's business, and a skill that
  merges main into a branch I did not name is the same mistake as a skill that
  picks its own PR.
- **It works in `~/Projects/<repo>`**, so this session's own uncommitted work
  is left alone. When the PR's branch is checked out in a worktree, usually
  this session's, git refuses it there, so that skill merges in the worktree
  instead, but only when its tree is clean and its `HEAD` is the PR head.
- **It resolves every conflict where both sides can stand.** It regenerates
  `pnpm-lock.yaml` and `db/structure.sql`, and resolves any other file by
  keeping both changes in full. It aborts only on a contradiction: both sides
  changed the same thing in different ways. That abort ends this run too:
  report the file and what each side did, and stop, the same as for a red
  check.
- **The push restarts CI, so the rollup I just read is stale.** Re-read the
  whole gate against the new head, and wait for the fresh checks to conclude
  before step 2 — a background `until` loop, the way step 6 waits on a deploy,
  not a fixed sleep. `PENDING` is a reason to keep waiting, not a failure.
  Never merge on the green from before the push.

One pass only. If the PR still says `CONFLICTING` after `resolve-pr-conflicts`
has run, report it and stop; do not loop.

## 2. No question before the merge

**Running this skill is my yes to the merge.** Typing `/merge-my-approved-pr`,
with or without a PR, or `/daily-run` invoking it, authorizes merging the one
PR step 1 settled on. Do not ask me to confirm it, with
`AskUserQuestion` or in prose. A stacked PR, below, is the one exception. That is the explicit ask
`git-commit-authorization` requires, and it goes no further: a "do it" that
answers a list of proposed steps is still not an ask to merge. When the skill
was reached that way, stop before the merge and ask for it by name.

**A stacked PR is the exception: ask first.** When step 1 found a
`baseRefName` other than the default branch, the merge does not reach main: it
lands on another branch, usually the PR below it in the stack. Before anything
else in this step, ask with `AskUserQuestion`, even when my message already says
the PR is stacked (a prompt Herdr's link menu prefills carries that warning, and
it is not an answer). Name the base branch and, when one exists, the open PR
whose head it is (`gh pr list --repo smile-io/<repo> --head <baseRefName>
--json number,title,url,isDraft`), with its draft or review state, and say that
nothing deploys from this merge. Options: `Merge into <baseRefName>` and
`Stop`. `Stop`, or anything other than the first option, ends the run with
nothing done. On `Merge into <baseRefName>`, the rest of the run changes:

- **Step 3 writes nothing.** The ticket is not ready to ship while the change
  sits on a branch that is not main; say so in one line.
- **Step 4 merges directly** with `gh pr merge <n> --repo smile-io/<repo>
  --merge`. Main's merge queue does not apply; check the base branch for its
  own queue with the same query, `mergeQueue(branch:"<baseRefName>")`.
- **Steps 5 to 9 are skipped.** `Deploy main` does not run for a merge into
  another branch, so there is no release to watch. The report says the change
  reaches main, and deploys, only when the PR below it merges.

**Say in one line what is about to happen, then merge.** The PR number and
title, linked, who approved it, whether the diff carries migrations, and, when
the repo deploys, which environments the merge deploys to. In smile-core, say
that the merge also ships to production: staging and production deploy in
parallel from the same build, and production has no approval by design
(`README.md:435`).

**Deployment dependencies: verify first, then ask.** Read the PR body's
`Deployment dependencies` section. When it says anything other than `None`,
check every item you can check yourself before asking anything.

An item that waits on another PR ("merge after #16139 is deployed and its task
has finished") is done only when all of these hold, each one checked, never
taken from a PR body:

1. That PR is merged and its production deploy succeeded (step 5's rules: for
   smile-core, merged is live; elsewhere, the production job of the deploy
   that includes its merge commit is green).
2. Every migration it carries ran in production: each `db/migrate`,
   `db/post_migrate` and `db/data` version is recorded (Metabase database
   1001, `data.schema_migrations` and `data.data_migrations`, as step 9 says),
   and its Datadog logs show no error line for it.
3. Every trackable task it starts finished well: in Metabase, the task's rows
   in `data.trackable_tasks` (by its `type`) have `finished_at` set and
   `finished_status` `succeeded`, none is left unfinished, and
   `progress_value` reaches `progress_max`. In Datadog, its log prefix shows no
   error. A task that failed, stopped short, or is still running means the
   item is not done.
4. Whatever else the item promises (rows backfilled, a column filled) is
   true in the data, checked the way step 9 checks a data migration.

Say in the line before the merge which items you verified this way and what
proved each one (the version rows, the task id and its status, the Datadog
query). Only the items you could not verify become questions: ask about each
as its own question in one `AskUserQuestion` call, with
`Done` and `Not done` as the options. Say in the question whether you checked
the item yourself, for example by reading a Vault path back, or could not check
it. One `Not done` stops the run: no merge, and nothing else done. Never take
an item as done because the PR body says so: on #14939 the merge question said
"secrets are in place", that was picked, and the secrets did not exist.

**`deploy_staging_first` only when someone asked for it.** Never add the label
on your own judgment, however risky the diff looks. It goes on only when it was
asked for: by me in this session, or on the PR itself (the label already on it,
its description, a review or a comment asking for staging first), or somewhere
comparable that a person wrote for this PR.

- When it was asked for: add the label with
  `gh pr edit <n> --add-label deploy_staging_first` before enqueueing, unless it
  is already on, and name in the line before the merge where it was asked for.
  Production then waits for a green staging deploy and for an approval, which
  step 8 asks about.
- Otherwise: merge without it, so staging and production both deploy as soon
  as the build is done. Do not offer or recommend staging first.

## 3. Ready to Ship on Linear

Step 2 clearing is what unlocks this. The ticket moves before the merge, so
the board is right the moment main carries the change, and nothing in this step
runs when step 2 stopped the run.

**Find the ticket.** First hit wins:

1. the `LINEAR Ticket:` line in the PR body, which is what the repo's template
   asks for
2. the first `[A-Z]+-\d+` in the PR's `headRefName`
3. the Orca worktree's `linkedLinearIssue`, from the entry in
   `orca worktree list --json` whose `path` is the current directory

No ticket from any of those is a normal outcome, not a problem: plenty of my PRs
are chores with nothing on the board. Say so in one line and go straight to the
merge. Do not search Linear for a ticket that looks related, and never invent
the link.

**Then read the ticket whole** with the Linear MCP's `get_issue`,
relations included, because whether it may move depends on what else hangs off
it.

**Is this PR the last thing the ticket waits on?** A ticket delivered by one PR
moves as soon as that PR merges. A ticket delivered by several only moves on the
last of them, so find the others before writing anything:

- every GitHub pull URL in `attachments`, minus this one, read with
  `gh pr view <url> --json state,url`. A `MERGED` or `CLOSED` one is spent; an
  `OPEN` one is still outstanding.
- the ticket's sub-issues. An open child is work of its own, so the parent is
  not shipping whatever its own attachments say.

Then:

- Nothing outstanding: move it.
- Something outstanding: leave the state alone, name what is still open with its
  link, and merge anyway. A ticket that is not ready to ship is not a reason to
  hold the PR back. An open ticket that blocks this one is different: step 1
  has already stopped on it.

**The move.** One `save_issue` call, `state` only, to the team's state named
exactly `Ready to Ship`. Do not touch the assignee, the description, the scope
checkboxes or the cycle, and do not comment on the ticket. If the ticket is
already sitting there, which Linear's own GitHub automation may have done on
approval, there is nothing to write: say so and merge.

**Do not infer that state from its type.** In the Activation Squad team
`Ready to Ship` is typed `started`, not `completed`, so "the first completed
state" resolves to `Done` or `Canceled`, which is the one write this step
forbids. If `list_issue_statuses` shows no state named `Ready to Ship`, leave
the state alone, say the team has no such state, and merge. The Points Squad
team (`POI-`) is that case: it has no `Ready to Ship` state, so this step writes
nothing on its tickets.

**`Done` is never mine to set.** Linear's GitHub integration moves the ticket
there itself, and on ACT-2098 it did so **on the merge**, not after production:
`Done` was stamped 1.9 seconds after the merge commit landed, while production
finished 23 minutes later. So do not wait for production to write it, do not
write it at all, and do not report a `Done` I did not read back from Linear.

**Expect this step to be a no-op most runs.** The same integration moves the
ticket to `Ready to Ship` when the PR is approved: on ACT-2098 that landed 3
seconds after the approval, hours before this skill ran. The step earns its
place as the safety net for the runs where the automation does not fire, not as
the normal path, so finding the ticket already in the right state is the
expected outcome and not worth a remark beyond one line.

If `save_issue` fails, report the exact error and continue to the merge. Linear
is not a gate for the code, and I can fix the ticket by hand. If the merge then
fails, the ticket is already at `Ready to Ship`: say so plainly in the report
rather than quietly putting it back.

Link the ticket as a markdown link everywhere you mention it, never a bare
identifier.

## 4. Merge

Find out first whether the base branch has a merge queue, because that decides
the whole mechanism:

```sh
gh api graphql -f query='query { repository(owner:"smile-io", name:"<repo>"){ autoMergeAllowed mergeCommitAllowed squashMergeAllowed mergeQueue(branch:"main"){ id entries(first:5){ totalCount } } } }'
```

**Queue present.** smile-core's main has one, and `autoMergeAllowed` is false
there. `gh pr merge` cannot do it: with or without a strategy flag it falls back
to auto-merge and dies on `Auto merge is not allowed for this repository
(enablePullRequestAutoMerge)`. Enqueue instead, which is what merges the PR:

```sh
gh api graphql -f query='mutation($pr:ID!) { enqueuePullRequest(input:{pullRequestId:$pr}) { mergeQueueEntry { id state position } } }' -f pr="$(gh api graphql -f query='query { repository(owner:"smile-io", name:"<repo>"){ pullRequest(number:<n>){ id } } }' --jq '.data.repository.pullRequest.id')"
```

The queue then runs its own checks against main and merges when they pass, so
the merge is not instant. Wait for `state` on the PR to become `MERGED` before
looking for a deploy run, and treat a PR thrown out of the queue
(`isInMergeQueue` false while still open) as a failure to report, not to retry.
Never reach for `--admin`: bypassing the queue is not mine to do.

When the mutation fails with "This pull request is part of a stack and must be
enqueued using the asynchronous merge REST API", GitHub has grouped the PR into
a stack even with base `main` (REST `pulls/<n>` shows a `stack` object). Check
the stack's members first: that call also merges every open PR below it, so an
open one there is a stop and report. Otherwise enqueue it with
`gh api --method PUT repos/smile-io/<repo>/pulls/<n>/merge-async -f merge_action=merge_queue -f sha=<head sha>`
and poll `.../merge-async/<uuid>` until `enqueued`.

**No queue.** Merge directly, matching the repo's habit. smile-core's history is
merge commits, so do not squash unless I ask:

```sh
gh pr merge <n> --repo smile-io/<repo> --merge
```

Either way, capture the merge commit for the next stage:

```sh
gh pr view <n> --repo smile-io/<repo> --json state,mergeCommit,mergedAt
```

A `mergeStateStatus` of `UNSTABLE` is not a blocker on its own: it only means a
non-required check is not green, such as smile-core's `Validate Migrations`
skipping on a PR with no schema migration. Read the rollup, name what is not
green, and judge it. It does mean `gh pr merge` will pick the auto-merge path,
which is another reason the queue mutation above is the reliable call.

## 5. Does this repo deploy?

Ask GitHub instead of guessing from the repo's name:

```sh
gh api repos/smile-io/<repo>/environments --jq '[.environments[].name]'
```

- `Staging` and `Production` present: there is a release to follow, continue.
- Neither present: a library, a gem, ai-gallery, anything that only publishes or
  has no runtime. Say the merge is done and that there is no deployment to
  watch, then go to step 11. Do not invent a release stage that does not
  exist.

Also confirm the workflow that runs on the merge, normally
`.github/workflows/deploy_main.yaml` (named `Deploy main`), and find its run by
the merge commit:

```sh
gh run list --repo smile-io/<repo> --commit <merge-sha> \
  --json databaseId,workflowName,status,conclusion --jq '.[]|select(.workflowName=="Deploy main")'
```

Do not filter with `--workflow deploy_main.yaml`: in smile-core that file name
resolves to an older workflow, and the list stops at September 2026. Use the
name, `--workflow "Deploy main"`, when you need the recent runs.

When no run carries the merge commit, a later push
superseded it under the workflow's concurrency group: take the newest run whose
head has the merge commit as an ancestor, checking with
`gh api repos/smile-io/<repo>/compare/<merge-sha>...<run-head>` and accepting
`ahead` or `identical`.

**Re-resolve the run on every check, and never hardcode its id in a watch.** A
queued run gets `cancelled` the moment a newer push arrives, so the run carrying
my commit changes identity while I wait. A `cancelled` conclusion with a newer
qualifying run behind it is a supersede, not a failure: switch to the newer run,
say so in one line, and carry on. Calling that a failed deploy is wrong, and
watching a dead run id forever is worse.

One consequence to name when step 8 asks about a production gate: on a busy
main, the surviving run carries other people's merges on top of mine, and the
production deploy ships all of them. List whose commits ride along
(`gh api repos/smile-io/<repo>/compare/<merge-sha>...<run-head> --jq '[.commits[]|{author:.author.login, msg:...}]'`)
in that question. In smile-core that is the normal shape of a continuously
merged main, not a reason to hold, so without a gate the report leaves it out.

## 6. Watch it with a background loop, not a cron

Put 🔄 on the Orca card while the watch is live, and 🏁 the moment it has its
answer. `change-workspace-name` owns that vocabulary; the mechanism is
`orca worktree set --worktree active --display-name "<emoji> <name>"`.

**Wait on the event, not on the clock.** Each checkpoint is one notification, so
use `Bash` with `run_in_background` and an `until` loop that exits when that
checkpoint lands. The harness re-invokes me on exit, so I report at the moment
it happens instead of up to a tick late, and one process replaces a tick every
five minutes. One loop per checkpoint, armed when the previous one reports:

```sh
# the merge queue merging the PR
until [ "$(gh pr view <n> --repo smile-io/<repo> --json state --jq .state)" = MERGED ]; do sleep 30; done
```

```sh
# the staging job reaching any conclusion, success or not
until gh run view <run-id> --repo smile-io/<repo> --json jobs \
  --jq '.jobs[]|select(.name=="Deploy to staging")|.conclusion' | grep -q .; do sleep 30; done
```

```sh
# the production job that runs reaching any conclusion: `Deploy to production`
# without the label, `Deploy to production - After staging` with it
until [ "$(gh run view <run-id> --repo smile-io/<repo> --json jobs \
  --jq '[.jobs[]|select(.name|startswith("Deploy to production"))|select(.conclusion != "" and .conclusion != "skipped")]|length')" != 0 ]; do sleep 30; done
```

Without the label, arm the staging and production loops together: both jobs
start with the build.

Three things to get right:

- **Exit on every terminal state, not just the happy one.** The loops above
  match any non-empty conclusion, so a `failure` or `cancelled` wakes me too.
  A loop that waits for `success` stays silent through a failed deploy, and
  silence reads exactly like still running.
- **`gh run watch` is the wrong tool for the staging checkpoint.** It exits only
  when the whole run finishes, and the run parks at the production gate, so it
  would sit there and never mark staging.
- **Poll no faster than 30 seconds** against the GitHub API, and `|| true` any
  call whose transient failure should not kill the loop.

A cron (`CronCreate`, `*/5 * * * *`) is the fallback, for a wait the loop cannot
express: the `data-migrate` CronJob in step 9, where the thing being waited for
is itself a five-minute tick and there is no single command to block on. Give it
a self-contained prompt carrying the run URL, the repo, the migration and what
to check, report a still-pending tick in one line, and `CronDelete` it as soon
as the release is finished, or after two hours.

Either way, a failed or cancelled job ends the watch: report which job failed
with its link, and do not touch the production gate.

**Never re-run a failed deploy**, not the run and not its failed jobs, and do
not suggest it. A failed deploy has already rolled back, so the environment is
on the last good release. Read why it failed: the `::error::` lines of the
failed job, and the error the pods logged in Datadog. When the change itself is
the cause, such as a missing secret, a re-run deploys the same broken release
again. On 2026-10-02 that caused a second rollout and rollback of every
production deployment. The fix is the missing piece or a revert, and choosing
between them is mine.

**The repo may notify me first.** smile-core's `deploy_main.yaml` DMs the PR's
`merged_by` login on Slack when staging and when production finish. Mention that
the DM should also arrive, but never treat it as the check: a queue-merged PR can
resolve `merged_by` to the merge-queue bot, and then no DM reaches me.

## 7. Staging is out: report, then check the migration there

Tell me as soon as the staging job concludes `success`, with the run link and
how long it took. That is the checkpoint I asked for, so it arrives before
anything about production.

If the merged diff touched no migration folder, say so and skip to step 8.
Otherwise read the diff to see which folders it touched, because they behave
differently:

| Folder | When it runs | Where its version lands |
|---|---|---|
| `db/migrate` | pre-deploy, blocks the Helm rollout, inside a transaction | `public.schema_migrations` |
| `db/post_migrate` | after the deploy, on a CronJob that retries every 5 minutes, transaction off | `public.schema_migrations` |
| `db/data` | after the deploy, on the `data-migrate` CronJob every 5 minutes (`k8s/cronjobs.yaml`), transaction off | `public.data_migrations` |
| `db/observability_migrate`, `db/smile_data_pond_migrate`, `db/csv_imports_migrate` | the non-primary databases | their own database |

`db/MIGRATIONS.md` is the authority on all of this; re-read it when a case does
not fit the table.

**Staging is Datadog only.** Metabase has no staging connection, so there is no
database-level check to make. Say that plainly rather than implying one happened.
Follow `datadog-api` for the keys, then search the migration class name:

```sh
curl -s -X POST "https://api.datadoghq.com/api/v2/logs/events/search" \
  -H "Content-Type: application/json" -H "DD-API-KEY: ${DD_API_KEY}" -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  -d '{"filter":{"from":"<merge-ms>","to":"<now-ms>","query":"\"<MigrationClassName>\""},"page":{"limit":30},"sort":"timestamp"}'
```

The three lines that mean it ran are `Migrating to <Class> (<version>)`,
`<version> <Class>: migrating`, and `<version> <Class>: migrated (<n>s)`. The
service is `smile-core.db-migrate` and the staging hosts end in `-eks-stage`
(the same commit also migrates dev, on `smile-core.shared` and `-eks-dev`; do
not mistake a dev line for a staging one). Then check for real failures with
`service:smile-core.db-migrate status:error`, a strict query: a free-text search
for `PG::` or `ActiveRecord::` matches ordinary info lines and will look like
errors that are not there.

## 8. Ask before production, when there is a gate

**Without `deploy_staging_first` there is no gate.** smile-core's `Production`
environment has no required reviewers, by design (#14674, `README.md:435`).
`Deploy to production` starts with the build and runs alongside staging. There
is nothing to ask, and the line before the merge in step 2 already said so. Report
the production job when its loop exits, and never describe the run as waiting
at a gate.

**With the label, the run parks.** `Deploy to production - After staging` waits
for a green staging deploy, then for an approval on the `Production-approval`
environment, which the `engineering` team can give. That pause is the point:
report staging, then ask with `AskUserQuestion` whether to deploy to production,
with the run link and the migration status so far in the question.

**Unless I pre-authorized it.** When I have said up front to go to production on
my own if staging comes out clean, that is the yes: honour it, approve the gate
without asking again, and say in the report that the approval used the standing
go-ahead. It covers this run and this PR only, never the next one. Two things it
never covers: a staging job that is not green, and a gate on a run that is not
mine. When I pre-authorize on a change whose staging result cannot actually
exercise it, such as a data migration guarded to `reporting_environment ==
"production"`, say so once when taking the go-ahead, then proceed. The weak
precondition is mine to accept; hiding it is not.

On a yes, find the gate and approve it:

```sh
gh api repos/smile-io/<repo>/actions/runs/<run-id>/pending_deployments
```

```sh
gh api --method POST repos/smile-io/<repo>/actions/runs/<run-id>/pending_deployments -F "environment_ids[]=<id>" -f state=approved -f comment="Deploying PR <n>"
```

One line, exactly that shape: the attribution hook only recognises the whole
command on a single line, and the comment must not contain `"`, `` ` ``, `$` or
a backslash. Then confirm the production job actually started before calling it
deployed.

On a no, leave the gate alone, say the run stays parked, and stop the watch.
If the API rejects the approval, report that instead of retrying: I may not be
an eligible reviewer on that environment.

## 9. Production: Datadog and Metabase

Once the production job concludes `success`, do both halves.

**Datadog**, same queries as step 7 with the hosts ending in `-eks-prod`.

**Metabase**, production database id 1001 (`smile_core`), through
`mcp__claude_ai_Metabase__execute_sql`:

```sql
SELECT
  (SELECT count(*) FROM public.schema_migrations WHERE version = '<version>') AS recorded,
  (SELECT a.attnotnull FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE n.nspname = 'public' AND c.relname = '<table>' AND a.attname = '<column>') AS notnull_flag
```

Two traps, both of which have already produced a wrong answer once:

- **Two different reads, two different sources, and neither one does both jobs.**
  The `data.*` names are masked views over the real tables in `public`, and the
  Metabase role (`metabase`) has SELECT on the views and on **none** of the
  `public` tables: `SELECT count(*) FROM public.billing_organizations` comes back
  `permission denied`. So row data, counts and version rows have to come from
  `data.*`. But a view column always reports `attnotnull = false` and
  `is_nullable = YES` whatever the table underneath says, so nullability and
  other DDL state must come from `pg_catalog` against the `public` relation,
  which the role can read even though it cannot select the table's rows. Check
  what you are pointing at with
  `SELECT relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = '<schema>' AND relname = '<table>'`
  (`r` is the table, `v` the view), and confirm access with
  `has_table_privilege('<schema>.<table>','SELECT')` before trusting an empty
  result.
- **A `db/post_migrate` version missing for a few ticks is not a failure.** Its
  CronJob retries every 5 minutes and a hot-table lock-retry can span several
  ticks, so report it as pending, keep the watch, and only call it stuck after
  it has been hours (`db/MIGRATIONS.md` troubleshooting says most land within a
  day). A `db/migrate` version, by contrast, is recorded before the rollout
  completes: if the deploy is green and the row is absent, that is worth a look.

Pick the assertion from what the migration actually did: a version row plus the
column, index, constraint or table it claimed to change. For a data migration
the version lives in `data_migrations` (read it through `data.data_migrations`),
and the check is the rows it was supposed to touch.

**Check the numbers against what the PR promised.** A data migration usually
states its own scope, in the PR body and in a constant in the file: how many
groups, rows or accounts it will touch. Count that from the merged source, then
reconcile three numbers: what the PR claimed, what the migration's own finish
log reports, and what the table shows. They rarely match exactly, and the
difference is the interesting part: the skip lines say why (a missing or closed
record, a row that already belonged elsewhere), so `created + skipped` should
account for the whole promised set. A shortfall with no skip line behind it is
the one thing worth escalating.

**Read the migration before deciding what proves it worked.** A data migration
is code, and two shapes in this repo make the version row worthless on its own:

- **A rescued error still records the version.** A body wrapped in
  `rescue => error` / `Rails.logger.error(...)` completes as far as the
  data-migrate job is concerned, so the version lands whether the work
  succeeded, half-succeeded or blew up on the first row. Search Datadog for the
  migration's own log prefix, including its error line, and count the rows it
  claimed to write. The count is the evidence; the version row only says the
  file was executed.
- **An environment guard makes it a deliberate no-op.** A leading
  `return unless SmileConfig.reporting_environment == "production"` means the
  staging run is supposed to do nothing. Report that as the expected outcome,
  not as a miss, and take the real check to production.

**Only smile-core is in Metabase.** Its four connections are Snowflake analytics
(3, 18), the data pond (1002) and production smile_core (1001). For smile-auth,
smile-webhooks, smile-partners or anything else, the production check is Datadog
only: say that, rather than reporting a database check that did not happen.

## 10. Report

One short report, in chat, for the one PR this run merged: one bullet per
stage with a mark, and a note only when something is not the default.
A clean run is just the marks:

```
- Merged: ✅ [#16124](<pr url>)
- Staging: ✅ [run](<run url>)
- Production: ✅ [run](<run url>)
- Migration: ✅
```

- **Merged**, linked to the PR. A note only for what is not the default: a
  stacked PR merged into `<baseRefName>` (it deploys when the PR below merges),
  or the `deploy_staging_first` label and who asked for it.
- **Staging** and **Production**, linked to the run. ❌ is only for a deploy
  that failed: a failed job, which rolled back. An environment that is not out
  yet for an expected reason, such as a run cancelled before it started, a
  gate left parked or declined, or a deploy waiting on the next push, gets ❕
  and a note. Leave the bullet out when it adds nothing, for example when the
  Staging note already says the same for both. A note when production went
  through the gate on my standing go-ahead.
- **Migration**, only when the diff carries a migration of any kind (any `db/`
  migration folder, data migrations included). ✅ when it ran and its numbers
  reconcile, ⚠️ when it has not run yet (a `db/post_migrate` version still
  pending, or nothing deployed), ❌ for an error line or a shortfall. No
  migration in the diff, no bullet.
- **Linear** gets a bullet only when the write failed: ❌ and the error.
- Leave out a stage that does not exist: a repo with nothing to deploy, or the
  stages after a stacked merge.

A note is one sentence: what went wrong, and what is left for me to decide,
if anything. No timings, no merge commit SHA, no investigation story, and
nothing about routine steps: a conflict resolved, a superseded run, other
people's merges riding along, no ticket, the ticket's state. When I want the
detail, I ask.

Set 🏁 on the card, delete the cron job, and go to step 11. Do not open, close,
approve or comment on any other PR, ticket or deploy on the way past.

## 11. Close the worktree after a clean run

When the release left nothing for me to read or decide, the worktree has nothing
left to do either. Invoke `close-worktree-safe` as the very last step, after the
report and the 🏁, without asking first. A clean run is the go-ahead.

Invoke it only when all of these hold:

- **Every run in this session merged its PR.** A `Not done` dependency at
  step 2, a PR that failed the step 1 gate, or a conflict that
  `resolve-pr-conflicts` aborted keeps the worktree.
- **The last PR I named has had its run.** When I named several, each still
  gets its own run from the top. The close waits for the last report and needs
  every run to qualify.
- **No report has a highlight.** The list is below.
- **Nothing of this skill is still running.** Every watch loop has exited and
  the cron job is deleted.
- **The shell is in an Orca worktree, not the main checkout.** When
  `orca worktree current` shows `isMainWorktree: true`, or the shell is in
  `~/Projects/<repo>`, skip this step. `close-worktree-safe` does not guard
  against removing a main checkout, so this step has to.

A highlight is anything I would need to read or act on:

- a job that failed, or was cancelled with no newer run taking over
- a production gate left parked, or declined
- a migration still pending, a check that exists but could not be made, an
  error line in Datadog, or numbers that do not reconcile
- a Linear write that failed
- anything else the report had to flag as unexpected

Routine outcomes are not highlights, and the report leaves them out: a
conflict resolved and pushed, a superseded run, other people's merges riding
along, no ticket, a ticket already at `Ready to Ship` or held for another open
PR or sub-issue, no migration, and a repo with nothing to deploy. When unsure
whether something is a highlight, treat it as one and keep the worktree.

**Its checks still decide.** This step only chooses whether to call
`close-worktree-safe`. That skill runs all of its own checks and its verdict
stands. When it refuses, it puts the 🏁 card back and says why, and the run
ends there.

---
name: address-then-codex-review
description: >-
  Apply an existing list of code improvements to my own open PR, read from a
  handoff file written by a review session or, when there is none, from this
  session's own chat, commit and push them, then run a Codex review loop on
  GitHub: ask Codex for a review, wait for it, act on each inline comment (fix
  what holds up, reply to every thread, resolve the ones I reject), re-request
  a review after every round that changed code, and stop when Codex confirms
  the PR is clean. With the flag "--mark-as-ready" it also takes the PR out of
  draft at the end. Only on the literal string "/address-then-codex-review"
  typed in the message, never on intent or a similar-looking request.
---
# Address the findings, then loop with Codex

## Trigger

Use this skill if and only if the message contains the exact literal string "/address-then-codex-review" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "fix those and ask codex", "address the findings and push", "get a codex review", or a PR URL on its own must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

The session already produced a list of things to improve on my PR: a review's
findings, a discussion of a design problem, a "what should we improve?" answer.
This skill turns that list into commits on the PR branch, pushes them, and then
hands the PR to Codex on GitHub for as many rounds as it takes for Codex to run
out of findings. Every Codex comment gets an answer from me, in my voice: what
changed, or why it will not.

## Authorization

Typing `/address-then-codex-review` **is** the authorization for, on this PR
only:

- editing the code, `git commit`, and `git push` to the PR's head branch
- posting the `@codex review` trigger comment, as many times as the loop needs
- replying to every review thread Codex opened, and resolving the ones I reject
- with `--mark-as-ready`: taking the PR out of draft, once, at the end

Nothing else. `git-commit-authorization` treats this skill as a documented
exception for exactly that list, like `start-ticket`. It is **not** a go-ahead
to merge, approve, close, or re-base the PR, to change its base branch, to write
anything on Linear, to reply to or resolve a thread a person opened, or to touch
any other PR. The standing rule that a merge needs my own words applies in full.

`block-claude-attribution.sh` stays in force as a PreToolUse hook. When it
denies a command, it is right: report, do not route around it.
(`block-pr-state-changes.sh` was unregistered on 2026-10-30, so nothing guards
`gh pr ready` but the flag itself.)

`Bash(gh api -X POST:*)` is on the allow list in `~/.claude/settings.json`, so
the thread replies post without prompting, and the resolve mutation goes through
`gh api graphql`, which no rule matches. The loop therefore runs unattended.
One thing still stops it on purpose: a finding that cannot be settled by
reading the code, which is the stop-and-ask in step 6. Do not batch unrelated
writes into one call, and do not reshape a command to dodge a rule that does
fire.

## Arguments

Everything after the token is either the flag or instructions.

- `--mark-as-ready` (also accepted bare, `mark-as-ready`): run step 7 at the
  end. Without it the PR stays in whatever draft state it has.
- `findings:<path>` and `ledger:<path>`: the two handoff files, for a session
  that did not carry the review. Without them, step 0 falls back to
  `<scratchpad>/review-findings.md` and `<scratchpad>/codex-ledger.md`, and
  step 1 falls back to this session's chat when neither file exists.
- Anything else narrows or steers step 1: which findings to take, which to
  skip, a constraint on the fix ("keep the drop policy", "no new dependency").
  Instructions in my words beat the skill's own judgement about what "makes
  sense".

## 0. Resolve the PR and check the checkout

```sh
gh pr view --json number,url,state,isDraft,author,headRefName,baseRefName,headRepository
gh api user -q .login
git status --porcelain
git rev-parse --abbrev-ref HEAD
```

All of these must hold, otherwise **stop and report** which one failed:

- a PR exists for the current branch, it is `OPEN`, and its `author` is me
- the current branch is the PR's `headRefName`
- the working tree holds nothing unrelated to the improvements under
  discussion. Uncommitted edits that *are* those improvements are fine: they
  get committed in step 3.

**The review-worktree case, which is the normal one.** A worktree made by
`review-then-close` sits on a branch named for the review
(`marianoggf/review-pr-<n>`) that is at the PR's head commit and tracks the
PR's head branch. `gh pr view` with no argument then finds no PR, and a plain
`git push` refuses with "The upstream branch of your current branch does not
match the name of your current branch". Do not push with an explicit refspec to
get around that, and do not rename the branch.

Instead check out the head branch itself, which makes the precondition true
rather than bypassing it. Only when the tree is clean, the local branch does
not exist yet, and `git rev-parse HEAD` already equals the PR's `headRefOid`:

```sh
git fetch origin <headRefName>
git checkout -b <headRefName> origin/<headRefName>
git push --dry-run   # must say "Everything up-to-date"
```

Any other shape is a **stop and report**: a different commit, a dirty tree, a
local branch of that name already existing, or the branch checked out in
another worktree (`git worktree list`). Say in the final report that the run
switched branches.

Stacked PRs are normal here: `baseRefName` may be another feature branch. Leave
the base alone, never rebase, and push only to the head branch. The PR's diff on
GitHub is against its base, and that is what Codex reviews.

**Install before the first edit.** A review worktree can start with no
dependencies: the Herdr one is made with a bare `git worktree add`. Once the
branch is checked out, when they are missing (no `node_modules` in a pnpm repo),
install them the way the repo's `CLAUDE.md` says, `pnpm install` in smile-admin
and smile-internal, and let it finish before step 2. Without them the repo's
format-on-write hook skips every edit without a word, and its stop hook has no
linter to run, in this session and in the review session that shares the
worktree.

Write down `OWNER/REPO`, the PR number, and my login; every command below uses
them.

### The two handoff files

This skill is normally started by a session that did not do the review, so its
whole input is two files in the scratchpad directory. Read both at the start,
keep the ledger current as the loop runs, and treat them as the record a third
session could resume from.

**`review-findings.md`** — what step 1 acts on. One entry per finding:

- a severity tag, `file:line`, the failing scenario, and the suggested fix
- for a finding the reviewer already rejected, the reason it was rejected. The
  reasoning does not travel on its own, and a finding with no reason recorded
  gets re-litigated from scratch here

**`codex-ledger.md`** — the run's state. Written by the reviewer with the header
and updated by this skill on every round:

- `OWNER/REPO`, the PR number, my login, and the head SHA the review was done at
- one line per round: number, trigger time, reviewed SHA, outcome
- one line per thread: id, `databaseId`, the decision, the commit for an
  accepted one, and the URL
- what is still open: findings not yet applied, threads not yet answered

**Reference, never copy.** The diff, the PR body, the ticket and the spec files
are all readable from where they already are. Name the path, the PR number or
the ticket id. A handoff file that pastes its evidence is a second copy of the
session it was meant to replace, and costs what the split was meant to save.

## 1. Collect what to address

The list comes from a review that already happened, never from a fresh review of
the PR. It arrives one of two ways:

- **The findings file** from step 0, which is the normal case: a handoff from
  `review-then-close`, where the loop runs in a session that never carried the
  review. The diff, the spec files and the caller sweeps were paid for once, and
  four Codex rounds do not have to carry them. A finding the reviewer already
  rejected, with its reason, is settled: do not re-open it.
- **This session's chat**, when there is no file: findings from a `/code-review`
  or `/backend-pr-review` result posted here, a subagent's report, points I
  raised or agreed with while discussing the code, the answer to a "what should
  we improve?" question.

Never both, and never re-derive the list by reviewing the PR yourself.

Then decide, per item:

- **My words decide first.** An item I asked for is in. An item I said to skip,
  or that the discussion refuted, is out, however good it looks.
- **Verify before changing.** Open the code the finding points at and confirm
  the claim. A finding that turns out wrong is skipped and named in the report
  with the reason. Reviews are sometimes wrong about a library version or a
  code path, and a fix for a non-problem is a regression waiting to happen.
- **Stay inside the PR's scope.** Something the PR's ticket hands to another
  ticket, or that touches code the PR did not change for a reason unrelated to
  the PR, is out. Say so, with the ticket when one is named.
- **Test claims need tests.** When the finding says a test does not prove what
  it claims, the fix is a test that would fail without the code under test.

Nothing on the table: say so and ask once with `AskUserQuestion` whether to go
straight to the Codex round (step 4). Never invent findings to have something
to commit. The exception is `full-ticket-run`'s light route, where an empty list
is the expected state and Codex is the only reviewer by design: it says so when
it invokes this skill, and then step 4 follows without asking.

## 2. Implement

Follow the skill that owns the repo: `ember-best-practices` for smile-admin,
`smile-core-best-practices` and `rails-way` for smile-core,
`smile-internal-house-style` for smile-internal, and the repo's own `CLAUDE.md`
everywhere. Its comment rules apply: default to none.

Prove the change before committing, with the checks the repo's `CLAUDE.md`
prescribes for the touched files. In smile-admin that is `pnpm test:build`,
then testem with `filter=` on the touched tests, then `pnpm lint:fix` and
`pnpm lint`, as its `AGENTS.md` says; in smile-core it is the repo's `minitest` skill on the touched specs plus
`standardrb`. Everything green, or the item is not done. Never mark a test
pending, delete an assertion, or loosen a check to get there.

## 3. Commit and push

Commit through `creating-commits`. Its dead-code check still stops the run, its
comment check still applies, and the token satisfies its "push only when asked"
rule. One commit per coherent change is ideal; one commit for the whole round is
acceptable when the items are small and related. The message says what changed
in the code, not "address review comments".

```sh
git push
```

Never `--force`, never `--no-verify` outside the one case `creating-commits`
allows. Record the short SHA of every commit pushed, for the ledger and the
report; the replies in step 6 never name a commit
(`no-commit-shas-in-review-replies`).

## 4. Ask Codex

Capture the time first, then post the trigger. Codex's documented trigger is a
comment carrying `@codex review`; free-form variants such as
`@codex code review this` have also worked here, but stick to the documented
prefix.

```sh
SINCE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
gh pr comment <n> --repo OWNER/REPO --body "@codex review this PR"
```

Confirm Codex picked it up within about three minutes. Either of these means
it did:

```sh
# 👀 while it runs, 👍 when it finishes with nothing to say
gh api repos/OWNER/REPO/issues/<n>/reactions --jq '.[] | select(.user.login=="chatgpt-codex-connector[bot]") | .content'
# the summary comment it creates or edits on every run
gh api repos/OWNER/REPO/issues/<n>/comments --jq '.[] | select(.user.login=="chatgpt-codex-connector[bot]" and (.body|contains("codex-pull-request-review-summary"))) | {created_at, updated_at}'
```

Nothing after five minutes: post the trigger once more. Still nothing after
another five: **stop and report**. Codex may be down or not installed on the
repo, and neither is mine to fix from here.

## 5. Wait for the review

Reviews observed on smile-admin and smile-core took between one and a half and
five minutes, but the user said this may take a while, so the ceiling is 45
minutes. Wait on the event, not on the clock: one `Bash` call with
`run_in_background`, an `until` loop that exits when the review for the current
head lands, polling no faster than every 60 seconds.

A foreground `sleep` is blocked by the harness, and chaining short sleeps to
work around that is blocked too. The background `until` loop below is the only
way to wait; the harness re-invokes on its exit.

```sh
export HEAD=$(git rev-parse HEAD) SINCE=<the value captured in step 4>
deadline=$(( $(date +%s) + 45*60 ))
until [ "$(date +%s)" -ge "$deadline" ] || gh api graphql -f query='query { repository(owner:"OWNER", name:"REPO") { pullRequest(number: <n>) { reviews(last: 20) { nodes { author { login } commit { oid } } } comments(last: 20) { nodes { author { login } createdAt body } } } } }' --jq '.data.repository.pullRequest | (([.reviews.nodes[] | select(.author.login=="chatgpt-codex-connector" and .commit.oid==env.HEAD)] | length) + ([.comments.nodes[] | select(.author.login=="chatgpt-codex-connector" and .createdAt > env.SINCE and (.body|contains("major issues")) and (.body|contains(env.HEAD[0:7])))] | length)) > 0' 2>/dev/null | grep -qx true; do sleep 60; done
```

The two exits are Codex's two outcomes:

- **Findings.** A review by `chatgpt-codex-connector` in state `COMMENTED`
  whose commit is `HEAD`. Its body starts with `### 💡 Codex Review` and names
  the reviewed commit; the substance is in the inline threads it opened.
- **Clean.** An issue comment `Codex Review: Didn't find any major issues.`
  with `**Reviewed commit:**` matching `HEAD`, usually with a 👍 reaction on the
  PR, and `reviewThreads` empty. This is the confirmation the loop is looking
  for. Observed once on a manual trigger: comment at 19:56:24Z for a trigger at
  19:51:45Z, so about four and a half minutes.

A clean first round is a complete run, not a run that did nothing. Report it
as the verdict and go to step 7; do not re-trigger to look for findings, and do
not go hunting for something to fix.

A review whose commit is not `HEAD` is stale (a push landed after the trigger):
ignore it and go back to step 4.

While the loop runs, when this is an Orca worktree, put 🔄 on the card the way
`change-workspace-name` says, and 🏁 when the whole run has its answer. Restore
the exact previous name text; only the prefix changes.

If the deadline passes with nothing: report the trigger time, the head SHA and
what the summary comment shows, and stop. Do not fix anything else meanwhile.

## 6. Act on the review

Fetch every thread on the PR:

Fetch only what this round has to act on. `--jq` runs before the output reaches
the context, so the filter belongs in the command, not in your head: one comment
per thread instead of ten, `totalCount` instead of the replies themselves, and
the three states that disqualify a thread applied up front.

```sh
gh api graphql -f query='query { repository(owner:"OWNER", name:"REPO") { pullRequest(number: <n>) { reviewThreads(first: 100) { nodes { id isResolved comments(first: 1) { totalCount nodes { databaseId author { login } body path line url createdAt } } } } } } }' \
  --jq '[.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved == false and .comments.totalCount == 1 and .comments.nodes[0].author.login == "chatgpt-codex-connector" and .comments.nodes[0].createdAt >= "<this round'"'"'s SINCE>")] | .[] | {id, databaseId: .comments.nodes[0].databaseId, path: .comments.nodes[0].path, line: .comments.nodes[0].line, url: .comments.nodes[0].url, body: .comments.nodes[0].body}'
```

`totalCount == 1` is the "no reply from me yet" test, and it is why the second
comment of each thread never has to be fetched at all. Run the same query
without the `--jq` filter only if a round comes back empty and you need to see
why.

Threads a person opened are not mine to touch through this skill: no reply, no
resolve, but name them in the report — `select(.comments.nodes[0].author.login
!= "chatgpt-codex-connector") | .comments.nodes[0].url` lists them in one line.

Each Codex comment carries a `P1`/`P2`/`P3` badge, a bold title, one paragraph
of reasoning, and a `Useful? React with 👍 / 👎.` footer. The badge is Codex's
guess at severity, not a verdict. Judge each one on the code:

- **Verify the claim.** Read the lines it points at and whatever it relies on:
  the installed version of a library (`node_modules/<pkg>/package.json`,
  `bundle show <gem>`, then its source), the actual call path, the existing
  tests. On smile-admin#10119 Codex claimed a retry gap that the installed
  `@stripe/stripe-js` already handled; the second comment on the same PR was a
  real stalled-request bug. Both arrive with the same confidence.

  **Gather that evidence in subagents, one message, one per thread.** This is
  the step that makes a four-round loop expensive: the same gem sources, call
  paths and spec files get read into this context round after round and stay
  there. An `Explore` agent per thread, given the comment body, the `path:line`
  and "report the installed version, the real call path, and the spec that
  covers this, as `file:line` excerpts — no file dumps, no verdict", returns the
  few lines the decision turns on. You read the lines the finding points at
  yourself; everything the claim *relies on* comes back as an excerpt. The
  subagent never decides accept or reject — it has not read the PR, the ticket,
  or this session, and the judgement below is the part that needs all three.
Every thread ends in one of three decisions, and every decision ends in a reply.

- **Accept** when it is a real defect or a clear improvement inside the PR's
  scope and the fix is contained. Fix it the way step 2 says, with a test when
  the comment describes a behaviour. Then reply, commit and push.
- **Reject** on any of four grounds, and say which one in the reply:
  - **Wrong**: the claim is false for this code, this version, or this call
    path. Cite the evidence.
  - **Overkill**: the risk is real but remote, and the fix costs more than it
    saves — a new abstraction, a dependency, a rewrite of working code for a
    case that cannot arise here.
  - **Noise**: technically true and worth almost nothing. A rename with no
    reader, a defensive branch nothing can reach, a style preference the repo
    does not hold.
  - **Out of scope**: it belongs to another ticket (name it), or it is a
    trade-off this PR made on purpose and the PR description or this session
    already says why.
- **Partly accept** when only part holds. Fix that part, say which part does
  not and on which of the four grounds, still in one paragraph.

A rejected thread is never left silent. The reply is the whole point of
rejecting: it tells the next reader the point was read and judged, not missed.
Then resolve it.

Never accept a point just to make the loop converge, and never reject one just
to end it. Weigh the fix against what it buys before deciding: an accept that
churns working code for a case that cannot happen is as wrong as a missed bug.
A point I cannot settle by reading the code is a **stop and ask**, with the
thread link and the two readings.

Order inside the round: all fixes, then the checks, then commit and push
(step 3), then the replies, then the re-trigger. The push comes first, so a
reply describes code that is already on the PR. A round where every thread was rejected still posts its
replies and resolves those threads; there is just nothing to commit.

### Replies

One reply per Codex thread, no exceptions. Write the body to a file in the
scratchpad directory and post it with the REST reply endpoint, using the first
comment's `databaseId`:

```sh
gh api -X POST repos/OWNER/REPO/pulls/<n>/comments/<databaseId>/replies -F body=@<scratchpad>/reply-<databaseId>.md
```

Voice: the `draft-reply` rules, minus the greeting, since the reader is a bot
and the audience is whoever opens the PR later. Plain, technical, code names in
backticks.

**One paragraph, and no more.** Two to four sentences, no blank line anywhere in
the body, no bullet list, no heading, no fenced code block. A reply that needs a
second paragraph is a reply saying too much: cut it to the decision and the one
fact that settles it. The thread is a record of a judgement, not a write-up, and
the code and the commit carry the detail.

An accepted point says what changed and where, never which commit
(`no-commit-shas-in-review-replies`). A rejected point gives the concrete reason with its
evidence: the version, the line, the ticket, the test that already covers it. A
partly accepted point does both, still in one paragraph. An acknowledgement
("Good catch, this one was real") only when the point was real, and only as the
opening clause.

Never paste Codex's own text back into a reply or a command: the badge markup
and the reaction footer are noise, and the footer trips
`block-claude-attribution.sh`, which scans the whole command line. Never quote
the finding's title as a heading. No AI attribution of any kind.

### Resolving

Resolve the threads I rejected, and only those:

```sh
gh api graphql -f query='mutation { resolveReviewThread(input:{threadId:"PRRT_..."}) { thread { isResolved } } }'
```

Accepted and partly accepted threads stay open: the next Codex round is what
confirms the fix, and a human reviewer can still see the exchange.

### Next round

- Code changed in this round: back to step 4 with the new head.
- Nothing changed (every thread rejected): the loop ends here. Codex does not
  re-confirm on its own, so the report says the PR stands with every thread
  answered and no clean verdict for `HEAD`.
- Codex came back clean for `HEAD`: done.

Cap the run at four Codex reviews. If the fourth still brings new threads,
answer them as above but do not re-trigger; report what stays open. When Codex
re-raises a point already rejected in an earlier round, reply once more pointing
at the earlier reply's reasoning, resolve it, and do not re-argue it in code.

## 7. `--mark-as-ready`

Only when the flag was given, and only when the loop ended cleanly: every Codex
thread answered, and either a clean verdict for `HEAD` or a final round with no
code change. A run that stopped at the cap, on a stop-and-ask, or on a timeout
leaves the PR as it was. A PR already out of draft needs nothing here.

Marking ready summons human reviewers, so check CI first:

```sh
gh pr checks <n> --repo OWNER/REPO --json name,state,bucket,link
```

Any check in the `fail` bucket: leave the PR in draft and report which one. Do
not fix CI in this step.

Then:

```sh
gh pr ready <n> --repo OWNER/REPO
```

The flag is the authorization for it. If a permission prompt comes up and I
decline it, do not try the GraphQL mutation, a PATCH on the pulls API, or any
other route. Report that the loop is finished and the PR is ready to be marked,
and hand over the command to run in this session:

```text
! gh pr ready <n> --repo OWNER/REPO
```

Either way, marking a draft ready triggers one more Codex review ("Draft marked
ready" in the summary table). When the PR leaves draft during this run, whether
by this skill or by me running the command, treat that review as one more round
of steps 5 and 6, without a new trigger comment.

## 8. Report

Short, for a reader who did not watch:

- the improvements applied in step 3, with commit SHAs, and the ones skipped
  with the one-line reason each
- one line per Codex round: trigger time, reviewed SHA, outcome
- one line per Codex thread: accepted / partly / rejected, the commit for the
  accepted ones, and the link
  `https://github.com/OWNER/REPO/pull/<n>#discussion_r<databaseId>`
- Codex's final verdict for `HEAD`, or why there is none
- the PR's draft state, and, when the `gh pr ready` prompt was declined, the
  command to run
- any thread opened by a person, untouched

## Codex on GitHub, as observed on smile-io

- Bot login: `chatgpt-codex-connector` in GraphQL, `chatgpt-codex-connector[bot]`
  in REST.
- Triggers: opening a PR for review, marking a draft ready, a comment with
  `@codex review` or `@codex security review`. Pushes do not re-trigger.
- Running: 👀 reaction on the PR. Clean: 👍 reaction plus the
  `Didn't find any major issues` comment. Findings: a `COMMENTED` review with
  inline threads.
- One summary comment per PR, marked `<!-- codex-pull-request-review-summary -->`,
  edited on every run with a table of status, short commit and trigger.
- `@codex address that feedback` makes Codex push to the branch. Never use it:
  the fixes here are mine.

## Safety

- One PR, mine, current branch. Never a PR I did not author.
- Never merge, approve, close, rebase, force-push, or change the base branch.
- Never write to Linear.
- Never touch a thread a person opened.
- Never skip, pend or weaken a test to make a round converge.
- When a hook denies a command, report and stop that step. The hook is right.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

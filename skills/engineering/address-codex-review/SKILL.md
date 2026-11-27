---
name: address-codex-review
description: >-
  Act on a Codex review that is already sitting on my own open PR: read every
  inline thread, verify each claim against the code and, when the claim is
  about existing data, against production, fix the ones that hold up, reply to
  every thread in my voice, resolve the ones I reject, and commit and push
  only when code actually changed. Does not trigger a new Codex review and
  does not loop. Only on the literal string "/address-codex-review" typed in
  the message, never on intent or a similar-looking request.
---
# Address a Codex review

## Trigger

Use this skill if and only if the message contains the exact literal string "/address-codex-review" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "check the codex review", "address the codex findings", "is codex right about this?", or a PR URL on its own must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

Codex has already reviewed one of my PRs and left inline comments. This skill
reads them, decides each one on the evidence, and leaves the PR with every
Codex thread answered: the ones that hold up fixed, committed and pushed, the
ones that do not rejected with the reason and resolved.

It is the single-pass sibling of `address-then-codex-review`. That skill starts
from findings in the session, pushes them, and then loops with Codex until
Codex runs out. This one starts from a review that already exists and stops
after answering it. It never posts `@codex review`.

## Authorization

Typing `/address-codex-review` **is** the authorization for, on the PR under
review only:

- editing the code, `git commit`, and `git push` to the PR's head branch, when
  and only when a finding was accepted
- replying to every review thread Codex opened, and resolving the ones I reject

Nothing else. `git-commit-authorization` treats this skill as a documented
exception for exactly that list. It is **not** a go-ahead to merge, approve,
close, rebase, mark ready, change the base branch, write to Linear, trigger a
new Codex review, or touch a thread a person opened. `block-claude-attribution.sh`
stays in force; when a hook denies a command it is right, so report and stop
that step rather than routing around it.

`Bash(gh api -X POST:*)` is on the allow list in `~/.claude/settings.json`, so
the replies post without prompting, and the resolve mutation goes through
`gh api graphql`, which no rule matches. Do not reshape a command to dodge a
rule that does fire, and do not batch unrelated writes into one call.

## Arguments

- A PR number or URL: that PR. Nothing: the PR for the current branch.
- `--dry-run`: do steps 1 to 3, report the decision per thread with its
  evidence, and post nothing, change nothing, commit nothing.
- Anything else steers step 3: a finding to take, a finding to skip, a
  constraint on the fix. My words beat the skill's own judgement.

## 1. Resolve the PR and check the checkout

```sh
gh pr view <n or nothing> --json number,url,state,isDraft,author,headRefName,baseRefName
gh api user -q .login
git status --porcelain
git rev-parse --abbrev-ref HEAD
```

All of these must hold, otherwise **stop and report** which one failed:

- the PR is `OPEN` and its `author` is me
- the current branch is the PR's `headRefName`
- the working tree holds nothing unrelated

Stacked PRs are normal here: `baseRefName` is often another feature branch.
Leave the base alone, never rebase, push only to the head branch.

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

Keep a small ledger in the scratchpad directory (thread id, path, decision,
evidence, commit) so the final report is exact even after a context summary.

## 2. Read the whole review, and check it is not actually stale

```sh
gh pr view <n> --repo OWNER/REPO --json reviews
gh api graphql -f query='query { repository(owner:"OWNER", name:"REPO") { pullRequest(number: <n>) { reviewThreads(first: 100) { nodes { id isResolved isOutdated comments(first: 10) { nodes { databaseId author { login } body path line originalLine url } } } } } } }'
```

The findings live in the inline threads, not in the review body: the body is
just a heading plus the reviewed commit. Read the summary comment as well, the
one marked `codex-pull-request-review-summary`, for the review's trigger and
reviewed SHA. Mine to act on: threads whose first comment is by
`chatgpt-codex-connector`, not resolved, with no reply from me. Threads a person
opened are not mine to touch through this skill; name them in the report and
leave them alone.

**A reviewed SHA that is not `HEAD` does not mean the review is stale.** A
rebase of the stack rewrites every SHA while leaving the trees identical, which
is exactly what happened on smile-core#14524: Codex reviewed `4d01e03`, `HEAD`
was `6d62198` two minutes later, and the two agreed byte for byte on every file
the threads touched. Check the trees, not the ids:

```sh
git diff <reviewed sha> HEAD -- <each path the threads point at>
```

Empty diff on those paths: the review is current, carry on. Real changes there:
say so in the report, and judge each finding against the current code, since it
may already be fixed.

## 3. Judge each finding

Every Codex comment carries a `P1`/`P2`/`P3` badge, a bold title, one paragraph
of reasoning and a reaction-request footer. The badge is Codex's guess, not a
verdict, and a P1 is as likely to be a hypothetical as a real bug. Read the
lines it points at and settle the claim before deciding.

**Verify, in this order, and stop at the first thing that settles it:**

- **Read the code it names**, and the code it depends on: the call path, the
  installed version of the library (`bundle show <gem>` then its source,
  `node_modules/<pkg>/package.json`), the tests already covering it.
- **Ask whether the code path has a caller at all.** `grep -rn` for the writer,
  and `git log origin/main --oneline -S "<method>"` for whether it ever had one.
  A finding about a path nothing invokes is a finding about a hypothetical, and
  that is usually the whole answer. On smile-core#14524 the P1 assumed a
  population of accounts written by a flow whose only writer,
  `Gateway#set_default_payment_method`, has never had a caller on `main`.
- **When the claim is about data that already exists, count it.** Reasoning
  cannot settle "some accounts are in this state"; a query can. Use the
  Metabase MCP against the production database, and put the number in the
  reply. That P1 rested on accounts holding a `pm_` card row; production holds
  9,169 Stripe card rows and every one of them is a `card_`, so the population
  was empty and there was nothing to backfill.
- **Check whether the code that could create the state is even merged.**
  `git branch -a --contains <sha>` and `git log --all --oneline -S "<class>"`
  separate "on `main`" from "on a prototype branch". A migration hazard that
  needs a flow shipping later is not this PR's hazard, and when this PR's own
  fix ships ahead of that flow, the window never opens.
- **Re-read the PR description.** A trade-off the description already argues
  for, with its cost, is a decision, not an oversight. The finding then has to
  beat the stated reason, not merely restate the cost.

**Then land on one of four decisions, and name the ground in the reply:**

- **Accept**: a real defect or a clear improvement inside the PR's scope, with
  a contained fix. Implement it (step 4), commit, push, then reply saying what
  changed.
- **Partly accept**: only part holds. Fix that part, say which part does not
  and why, still in one paragraph.
- **Reject**, on one of:
  - **Wrong**: the claim is false for this code, this version, this call path,
    or this data. Cite the evidence, with the number when it is a count.
  - **Overkill**: the risk is real but remote and the fix costs more than it
    saves. The clearest case is a fix that undoes the PR's stated reason for
    existing, such as adding the per-request Stripe reads a guard was written
    to avoid.
  - **Noise**: technically true and worth almost nothing.
  - **Out of scope**: it belongs to another ticket (name it), or it is a
    deliberate trade-off already argued in the PR description.

Never accept a point to look agreeable and never reject one to save work. A
point I cannot settle by reading the code and querying the data is a **stop and
ask**, with the thread link and both readings.

## 4. Implement the accepted ones

Follow the skill that owns the repo: `smile-core-best-practices` and `rails-way`
for smile-core, `ember-best-practices` for smile-admin,
`smile-internal-house-style` for smile-internal, plus the repo's own
`CLAUDE.md`. Its comment rules apply: default to none.

Prove it before committing, with the checks that repo prescribes: in smile-core
the repo's `minitest` skill on the touched specs plus `standardrb`, in smile-admin
`pnpm test:build`, then testem with `filter=` on the touched tests, then
`pnpm lint:fix` and `pnpm lint`, as its `AGENTS.md` says. A finding that
describes a behaviour needs a test that fails without the fix. Never pend a
test, delete an assertion, or loosen a check to get to green.

Commit through `creating-commits` and push:

```sh
git push
```

Never `--force`, never `--no-verify`. Record every short SHA for the report
(`no-commit-shas-in-review-replies`: the replies themselves never name a
commit). Fixes and the push come before the replies, so a reply describes code
that is already on the PR.

**A round where every finding was rejected commits nothing, and that is a
finished run, not a failed one.** Say "nothing to commit" in the report rather
than inventing a commit or widening the diff to have something to show.

## 5. Reply to every thread

One reply per Codex thread, no exceptions, including every rejection. The reply
is the point of rejecting: it tells the next reader the comment was read and
judged, not missed.

Write the body to a file and post it with the reply endpoint, using the first
comment's `databaseId`:

```sh
gh api -X POST repos/OWNER/REPO/pulls/<n>/comments/<databaseId>/replies -F body=@<scratchpad>/reply-<databaseId>.md
```

Voice: `draft-reply` minus the greeting, since the reader is a bot and the real
audience is whoever opens the PR later. Plain, technical, code and class names
in backticks, no em dashes (`no-em-dashes-in-drafted-text`), nothing in my voice
that I did not verify (`no-invented-claims-in-his-voice`).

**One paragraph, and no more.** Two to five sentences, no blank line anywhere in
the body, no bullets, no heading, no fenced block. Lead with the decision, then
the evidence that settles it: the count, the missing caller, the version, the
line, the ticket, the test that already covers it. Concrete numbers and symbol
names do the work; adjectives do not. An acknowledgement ("Good catch, this one
was real") only when the point was real, and only as the opening clause.

Never paste Codex's own text back into a reply or a command. The badge markup is
noise, and its reaction-request footer trips `block-claude-attribution.sh`,
which scans the whole command line, so a reply that quotes the comment gets the
whole call denied. Write the body with `Write` when it has to contain any
phrase the hook watches for; the hook reads Bash commands, not files. No AI
attribution of any kind, anywhere.

## 6. Resolve the rejected threads only

```sh
gh api graphql -f query='mutation { resolveReviewThread(input:{threadId:"PRRT_..."}) { thread { isResolved } } }'
```

Accepted and partly accepted threads stay open: a human reviewer can still see
the exchange, and a later Codex round is what confirms the fix.

## 7. Report

Short, for a reader who did not watch:

- one line per thread: accepted / partly / rejected with its ground, the
  evidence in a clause, the commit for the accepted ones, and the link
  `https://github.com/OWNER/REPO/pull/<n>#discussion_r<databaseId>`
- what was committed and pushed, or "nothing to commit" when every finding was
  rejected
- the reviewed SHA, and whether it matched `HEAD` or only matched by tree after
  a rebase
- any thread opened by a person, untouched
- when a finding was accepted: one line offering `/address-then-codex-review`
  for a fresh Codex round on the new head, since this skill does not trigger one

## Codex on GitHub, as observed on smile-io

- Bot login: `chatgpt-codex-connector` in GraphQL,
  `chatgpt-codex-connector[bot]` in REST.
- Triggers: opening a PR for review, marking a draft ready, a comment with
  `@codex review` or `@codex security review`. Pushes do not re-trigger, so a
  review can outlive several commits.
- Findings arrive as a `COMMENTED` review plus inline threads. Clean is a 👍
  reaction and a `Didn't find any major issues` comment. 👀 means it is running.
- One summary comment per PR, marked `codex-pull-request-review-summary`,
  edited on every run with a table of status, short commit and trigger.
- `@codex address that feedback` makes Codex push to the branch. Never use it:
  the fixes here are mine.
- Codex is confident in the same voice whether it is right or wrong, and it
  reasons about the code in front of it without checking whether the state it
  assumes exists. Its strongest findings are logic on the diff; its weakest are
  claims about production data and about code paths nobody calls yet.

## Safety

- One PR, mine. Never a PR I did not author.
- Never merge, approve, close, rebase, force-push, mark ready, or change the
  base branch.
- Never write to Linear.
- Never touch a thread a person opened, and never resolve an accepted one.
- Never trigger a new Codex review from this skill.
- Never skip, pend or weaken a test to make a finding go away.
- When a hook denies a command, report and stop that step. The hook is right.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

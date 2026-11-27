---
name: batch-pr-review
description: >-
  Review several GitHub pull requests in one go: follow each stacked PR down
  to main and add every base PR nobody has approved, pick a review effort per
  PR from its risk, run stage-pr-review on all of them in parallel, then show
  one table with a link to each PR, a one-line main comment in my voice (or
  "LGTM"), and links to the staged inline comments. Renovate PRs go to the
  Renovate review skills instead, and never get merged. Release-please and
  Dependabot version bumps are never reviewed: I'm removed as their reviewer
  and they leave the batch. A PR I already reviewed, submitted or still
  pending, is skipped. --queue reviews every
  open PR requested from me or my team, or assigned to me, and so does a run
  with no PR named in the message or the session. Prunes comments and submits the reviews only
  when I ask. Only on the literal string
  "/batch-pr-review" typed in the message, never on intent or a
  similar-looking request.
---

# Review a batch of PRs

The single-PR work belongs to `stage-pr-review`. This skill decides which PRs
are in the batch, runs that skill on each one in parallel, and turns the
results into one table I can act on.

## Authorization

Typing `/batch-pr-review` is the go-ahead to run `stage-pr-review` on every
PR in the batch, including base PRs that this skill adds. That allows
pending reviews only. Deleting, editing or submitting anything later needs
its own ask in a later message (see steps 5 and 6). A second opinion (step
7) is read-only.

Renovate PRs follow their own skill's rules (step 3):
`review-major-renovate-pr` approves on a clean review, and
`review-renovate-prs` runs with `--no-merge`. Nothing in the batch is ever
merged.

It is also the go-ahead to remove me as a requested reviewer from the
version-bump PRs that step 1 drops, and nothing more on them.

## Models

Every agent this skill starts is a `general-purpose` agent with
`model: opus`, whatever model this session is on: the reviews, the Renovate
runs and the spaced approvals. Never a fork, since a fork ignores the model
and runs on the session's. The one exception is the second opinion in step
7, which runs on Fable on purpose.

## 1. Build the batch

With `--queue`, the PRs given are every open PR requested from me or from a team
I'm on, plus every open PR assigned to me
that I didn't author. With no PR named in the message or anywhere earlier in the
session, run as if `--queue` was typed, without asking first:

```bash
gh search prs --review-requested=@me --state=open --archived=false --owner smile-io --limit 100 --json number,url,repository,author
gh search prs --assignee=@me --state=open --archived=false --owner smile-io --limit 100 --json number,url,repository,author -- -author:@me
```

Merge the two lists by URL. `--review-requested=@me` already covers requests to
`points-squad`, so the team needs no search of its own. `-author:@me` is there
because `create-draft-pr` assigns my own PRs to me.

An empty result ends the run with one line saying so.

For each PR given:

```bash
gh pr view <n> --repo <owner/repo> --json number,title,author,baseRefName,headRefName,state,isDraft,additions,deletions,reviewRequests
```

- Closed or merged: drop it and say so.
- Draft (`isDraft: true`): drop it and say so. A draft isn't ready for a
  review, so it gets no review, no comment and no approval, Renovate's
  included, and I stay on it as reviewer. It comes back in a later run once
  it's marked ready.
- Already reviewed by me: drop it and list it under the table. That is any
  review of mine on the PR, submitted (`APPROVED`, `COMMENTED`,
  `CHANGES_REQUESTED`, `DISMISSED`) or still `PENDING` from an earlier run,
  and a re-requested review counts too. It gets reviewed again only when I
  name the PR and ask for it.

  ```bash
  gh api repos/<owner>/<repo>/pulls/<n>/reviews --jq '[.[] | select(.user.login=="marianoggf") | .state]'
  ```

  A non-empty list drops it. The list includes my own pending review, which
  only I can see.
- A version bump that isn't Renovate's: drop it, never review, approve or
  comment on it, and remove me as its reviewer so it leaves my queue. That
  is a release-please PR (head branch starts with `release-please--`, title
  like `chore(main): release 1.6.2`, e.g. smile-babelfish#214) or a
  Dependabot PR (author `app/dependabot`).

  ```bash
  gh api -X DELETE repos/<owner>/<repo>/pulls/<n>/requested_reviewers -f 'reviewers[]=marianoggf'
  ```

  When my login isn't in `reviewRequests`, the request came through a team.
  Leave the team on it and only drop the PR.
- Base is not `main`: find the PR whose head is that branch
  (`gh pr list --head <baseRefName> --state open`). Keep following the chain
  until it reaches `main`.
- A base PR joins the batch when it has no `APPROVED` review, isn't a draft
  and I haven't reviewed it, even when I'm not a requested reviewer on it. A `COMMENTED` or `CHANGES_REQUESTED` review
  doesn't count as reviewed. Check it with
  `gh api repos/<owner>/<repo>/pulls/<n>/reviews`.
- Each PR is reviewed against its own base, so a child PR never gets flagged
  again for its parent's changes.
- Note threads other reviewers already left (`pulls/<n>/comments`), so their
  points aren't repeated.

A batch left empty after these drops ends the run with one line saying so.

## 2. Pick an effort per PR

Choose by risk, not size, and show the plan before running it:

- `xhigh`: runtime behaviour a merchant hits (navigation, reloads, auth,
  embedded App Bridge, billing, data writes).
- `high`: large changes in internal tooling or a migration factory.
- `medium`: config-only changes such as a lint rule or CI.

When the user typed levels, use those. Ask before running only when the
batch itself is unclear. A risk call is mine to make.

## 3. Run in parallel

Launch one `general-purpose` agent per PR in a single message, with
`model: opus`, in the background. Never a fork: a fork runs on this session's
model whatever the skill asks for, and it starts from this whole session's
context. On 2026-11-06 a Fable session fanned out ten Fable agents for five
PRs, each fork starting 48k tokens heavier than a fresh agent, and the
five-hour usage window ran out. The agent's own `/code-review` fork inherits
the agent's model, so pinning the agent pins both.

The coordinator doesn't load `stage-pr-review` or its drafting skills. Each
agent loads them itself with the Skill tool, so the brief carries everything
else it needs:

- the PR URL, owner, repo and number, the author's login and first name
- the base and head branches and the `headRefOid` from step 1
- the local checkout path and its state, and the rule never to check out
  over it (`git show <headRefOid>:<path>`, or a temp worktree it removes)
- its level and its practices skills (the ones `stage-pr-review` names for
  its repo in step 2)
- the gaps the PR description already accepts, the threads other reviewers
  already left (step 1), and the sibling PRs when one change spans repos,
  for read-only contract checks
- the fact about production the PR rests on, when it rests on one ("the flag
  is on for everyone", "no account uses X"), with the rule to check it with
  data when the agent can reach it (Metabase, Datadog, Flipper gates) and to
  report what it found

Each agent is told to:

- load `stage-pr-review` with the Skill tool and follow it end to end for its
  one PR, at its level, without
  `--with-nits`, and stage only the points that clear the importance bar
  below. Everything else goes to the dropped list, one line each with its
  reason, so I can ask for any of it back
- run the practices skills `stage-pr-review` names for the repo in its
  step 2 (that list lives there only) while `/code-review` works

  Their behaviour points go through the importance bar like correctness
  points. Convention points are dropped and listed.
- leave the greeting off every inline comment, because the greeting goes in
  the main comments (step 4)
- write every comment in plain language, per the "Plain language" section of
  `in-my-voice`, as short paragraphs with a blank line between them and each
  paragraph on one line:
  1. what the merchant or shopper sees, so the author gets it without
     opening the code
  2. the cause in the code, in one to three sentences

  No closing question, per step 5 of `stage-pr-review`: what to do about it
  is the author's call. Only a point still unclear after reading the code is
  a question, and then the comment is that `**Question:**` alone. A code
  snippet goes in a fenced block after the cause. For example:

  ```markdown
  One failed poll leaves the row stuck on Waiting, with nothing polling any more. Finishing the pick in the store tab changes nothing on this page after that. Only Cancel or a reload gets the merchant out.

  This GET has no `catch`. A network blip or a 5xx during the 30 minutes a pick stays open ends the task with the error, and `pick` keeps its last open value, so the spinner stays and no toast shows.
  ```
- apply the importance bar before staging anything
- write scratch files to `<scratchpad>/<number>/`
- reply with the staged comment links (`files#r<databaseId>`), a short
  label for each comment, the main-comment question when there is one, the
  dropped findings with the closest call marked, the level that actually
  ran, the practices skill that ran, what the production check found, and
  the `headRefOid` it reviewed

**The importance bar.** A point is staged only when it's very important:

- it says what breaks and who it hurts, a merchant, a shopper, the data, or
  the team through CI, and that happens with the code as it is today, not
  after a future change
- or an autofix or the change itself breaks code that exists today
- a lint or CI point counts only when the workflow would actually report it
  (check how it runs: changed files only, reviewdog reporting only on changed
  lines)

Dropped by the bar: nits and convention points, missing tests on their own,
design or placement suggestions where nothing breaks, edge cases that need an
unlikely input, gaps the PR description already accepts, "nothing breaks yet"
points, problems that were there before the PR, and anything whose only effect
is a log label or a metric tag.

**Worth a line.** Three kinds of point skip the bar. They are cheap for the
author and easy to miss, so they're staged even when nothing breaks today:

- The PR's own text says something the code doesn't do: the description, its
  deploy or rollback steps, or a claim like "the docs no longer mention X".
  Staged as a `_nit_` inline comment, on the nearest diff line when the
  wrong line is outside the diff.
- Steps the PR prescribes would hurt if followed as written: a rollback
  after the flag delete it asks for, a deploy order that breaks the other
  repo. That sequence isn't "unlikely input", the PR asks for it. Staged as a
  normal inline comment.
- A bug fix leaves the same merchant with the same symptom on a nearby
  surface (the drawer is fixed, the `/cart` page still shows nothing). Not
  inline: one question for the main comment, in the agent's reply.

A PR with only these is still `Approve`. A PR whose points all drop and
that has none of these is `LGTM`.

On 2026-11-10 three PRs came back `LGTM` while their agents held a rollback
step that would hide a feature on every store, a doc line the description
said was gone, and a cart page the fix didn't reach. All three were in the
dropped lists and nobody read them.

`/code-review` misread a level written after the URL (2026-10-16) and reused
the last level instead. Put the level first, and report the level each
review actually ran.

Renovate PRs (author `renovate[bot]`) skip `stage-pr-review` and the effort
plan:

- A major bump gets its own agent, briefed and pinned the same way, running
  `review-major-renovate-pr`.
- Every other Renovate PR goes to one agent running
  `review-renovate-prs --no-merge`. That skill works on my whole Renovate
  queue, so when the batch isn't the queue keep only the rows for the PRs
  given.

When an agent dies on an API or network error, check its PR for my pending
review, then resume it with `SendMessage`. Its transcript keeps the
`/code-review` findings, so it picks up where it stopped. A new agent pays
for the whole review again.

When every agent is done, check that the bodies arrived intact:

```bash
gh api graphql -F n=<n> -f query='query($n:Int!){repository(owner:"<owner>",name:"<repo>"){pullRequest(number:$n){reviews(states:PENDING,first:5){nodes{author{login} comments(first:30){nodes{databaseId body}}}}}}}'
```

No body should still contain `&lt;`, `&gt;` or `&amp;`.

## 4. The table

| # | PR | Verdict | Main comment | Code comments |
|---|---|---|---|---|

- **#:** the row number, `1`, `2`, `3`, counting every row including the
  Renovate ones, so I can name a row by its number when I ask to prune or
  submit.
- **PR:** `[#<n>](<url>)`, in stack order (base first), one stack after the other.
- **Verdict:** my call on how the review should go out, and the event step 6
  submits with:
  - `Approve`: nothing staged would hurt if it merged as-is. The comments,
    when there are any, are things the author can take or leave. A `LGTM`
    PR and a nit-only PR are always `Approve`.
  - `Comment`: at least one point should be settled before merging, and the
    PR is going the right way.
  - `Request changes`: merging as-is breaks something real (data loss, a
    merchant-facing bug, a migration that diverges between environments), or
    the PR shouldn't merge at all (already fixed on main, wrong approach).
  - Renovate rows get `-`.
- **Main comment:** one line in my voice (`in-my-voice`) that points at
  the inline comments, such as "Left one comment on the reload URL." A
  PR with no inline comments gets `LGTM`. A PR whose only comments are
  nits gets `LGTM` and a pointer at them, such as "LGTM, left two nits."
  - Greet each author once, in their first row only ("Hey Vlad!"), never in
    every row. With several authors, each one gets their own greeting on
    their first row.
  - A main-comment question from the agent (a nearby surface still broken)
    follows the pointer, such as "LGTM. One question: ...".
  - No "thanks!" and no list of the comments.
  - When I give the main comment text myself, it goes in word for word: no
    rewording, and no greeting added unless my text has one.
- **Code comments:** one markdown link per staged comment, labelled with
  three to six words. A `_nit_` comment's label starts with "nit:". A PR
  with no comments gets `-`.
- **Renovate rows** come after every stack. Their main comment is the status
  their skill reported (`safe to merge, not merged`, `approved`,
  `needs you: <reason>`), and their code comments are `-`.

Under the table, one line naming any base PRs that were added and why, one
line naming the version bumps that were dropped (and the ones still on a
team's request), one line naming the drafts that were dropped, one line
linking the PRs dropped because I already reviewed them (marking the ones
whose review is still pending), one line for any level or practices skill that
didn't run as planned, one line for the Fable second opinion (ran at N%, or
skipped at N%), one line for each `Approve` that still carries comments
and each `Request changes`, saying why, and one line per row whose agent
dropped findings, with the count and the closest call ("Dropped on 1: 6,
closest: rollback after the flag delete"). Nothing else.

Before rendering, read every dropped list against the "Worth a line" kinds
in step 3. A point that fits one and was dropped anyway goes back in the
same way step 5 restores one, and the row's line says so.

**Re-rendering.** Every later render shows only the rows still open: a row
submitted or approved in this session leaves the table, Renovate's included,
and the rest are renumbered from `1`.

## 5. Pruning and restoring, on ask

The first round already applies the importance bar (step 3). When I ask to
cut more, judge each staged comment against the bar again, stricter, and
delete what no longer clears it with `deletePullRequestReviewComment`.
Re-render the table and list each cut in one line with its reason.

When I ask for a dropped finding back ("add the nits on 2", "bring back the
test ask"), verify it at the PR's current head, draft it per
`stage-pr-review`, and add it to my pending review with
`addPullRequestReviewThread`.

Deletions are slow, one mutation each, so run them all as a single
background command. When it finishes, query each PR's pending comments again
and render the table from what is actually left, never from the plan.

When a PR's last pending comment is deleted, GitHub also deletes the whole
pending review. That PR then has nothing to submit, and step 6 approves it
with a fresh review.

**Rewording, on ask.** When I ask for a different tone or wording, rewrite the
pending bodies in place with `updatePullRequestReviewComment` (body from a
file, as in `stage-pr-review`), keep them pending, and re-check them for
`&lt;`, `&gt;` and `&amp;`.

## 6. Submitting, on ask

Go in table order, one PR at a time, and check each result before the next.

Before each submit, compare the PR's current `headRefOid`
(`gh pr view <n> --json headRefOid`) with the one its agent reviewed. When it
moved, don't submit that PR: report it as `NEW COMMITS` and go on to the next.

The **Verdict** column picks the event, so a verdict I want changed gets
changed in the table before I ask to submit.

**Row commands.** "3. Approve", "1. Comment" or "2. Request changes" submits
that one row with that event, overriding the table's verdict. Whatever is
pending on the row goes out with it: "Approve" on a row with staged comments
approves and publishes those comments, with no "with comments" needed. The
`body` is the row's main comment, or `LGTM` when the row has no comments.

**Spaced approvals.** "Approve the OK ones, 2m apart" (or any gap) goes to one
background agent on Opus that approves the `Approve` rows in table order,
waits the gap between them, runs the `headRefOid` check before each, and
reports the time each approval landed.

- `Approve` with comments: `submitPullRequestReview` on my pending review,
  with `event: APPROVE` and the main comment as `body`.
- `Approve` with no comments (`LGTM`): `submitPullRequestReview` with
  `event: APPROVE` and body `LGTM` when a pending review exists, otherwise
  `gh pr review <n> --approve --body "LGTM"`.
- `Comment`: `submitPullRequestReview` on my pending review, with
  `event: COMMENT` and the main comment as `body`.
- `Request changes`: `submitPullRequestReview` on my pending review, with
  `event: REQUEST_CHANGES` and the main comment as `body`. Only when the row
  showed that verdict in the table I asked to submit.
- Renovate rows: skip them. Merging them is a separate `/review-renovate-prs`
  run.
- Never merge.

When a step fails, fix it before moving on, so the order holds. Then report
each PR as `COMMENTED`, `APPROVED`, `CHANGES REQUESTED` or `NEW COMMITS`.

## 7. Second opinion, automatic under 20% Fable usage, or on ask

When every agent is done and the bodies check out, read my weekly Fable usage:

```bash
tok=$(security find-generic-password -s "Claude Code-credentials" -w | python3 -c "import json,sys;print(json.load(sys.stdin)['claudeAiOauth']['accessToken'])")
curl -s https://api.anthropic.com/api/oauth/usage -H "Authorization: Bearer $tok" -H "anthropic-beta: oauth-2025-04-20" \
  | python3 -c "import json,sys;print(next((l['percent'] for l in json.load(sys.stdin).get('limits',[]) if ((l.get('scope') or {}).get('model') or {}).get('display_name')=='Fable'),'unknown'))"
```

- Below `20`: run the second opinion below on every non-Renovate PR that
  has staged comments, and on every `xhigh` PR that came back `LGTM`, one
  agent per PR, all in one message. An `LGTM` PR is the one most likely to
  be approved too easily, so its brief carries the agent's dropped list in
  place of pending comments. Show the table when they're done, with each
  PR's Fable take folded in as a proposal (see below), not applied.
- `20` or more, or `unknown`: skip it, and say so in the line under the
  table, with the percentage.
- Never print or store the token.

"Make Fable review N" (or a PR number) starts a read-only `general-purpose`
agent with `model: fable`, in the background, the one agent not on Opus. Its
brief has the PR, its `headRefOid`, the local checkout path, the bodies of my
pending comments on it, and what the PR description already accepts. It is
told:

- never post, edit, delete or submit on GitHub, and never touch my checkout
  (temp worktree or `gh pr diff` only)
- verify each comment itself, running the code on the examples when it can:
  holds, partly holds or wrong, worth sending, sending as a nit or dropping,
  and how to change it
- name what the issue actually costs (a merchant, a member, data, CI, or only
  a label), and how often it could happen
- on an `LGTM` PR, judge each dropped finding against the importance bar
  and the "Worth a line" kinds (step 3): drop stays, or send, with a draft
- list anything important the comments miss, then give a verdict

I report where it differs from what's staged, with a proposal, and change
nothing until I say yes. In the automatic run, that's one line per PR under
the table ("Fable on 2: drop the test ask, Request changes instead of
Comment"), and nothing when Fable agrees. This session stays on its own model.

## Attribution

Everything goes out under my account. The rule in `~/.claude/CLAUDE.md`
applies: no AI self-identification, no trailers, no templated review blocks.

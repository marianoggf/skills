---
name: mark-pr-ready
description: >-
  Take one of my draft pull requests out of draft, after first checking that
  its description still tells the truth about the code and rewriting it through
  `refresh-pr-description` when it does not. Use whenever I ask to mark a PR as
  ready for review, take it out of draft, publish the draft, or "make it ready",
  and on the literal "/mark-pr-ready". One PR, mine, the current branch unless
  I name another. Never approves, merges, closes, or touches a PR I did not
  author.
---

# Mark a PR ready for review

Marking a draft ready summons human reviewers, and the first thing they read is
the description. So before the state flips, the body gets checked against the
code as it stands, and rewritten when it has drifted. Then the PR leaves draft.

## Trigger

Any ask from me to mark a pull request ready for review, take it out of draft,
publish the draft, or make it ready, in whatever words, plus the literal
`/mark-pr-ready`. The ask itself is the per-action authorization that
`git-commit-authorization` requires for leaving draft: it names the action, in
my own message. A bundled "do it" answering a
list of proposed steps is not that ask, and neither is authorization given
earlier for committing, pushing, or opening the draft.

## Authorization

The ask covers, on this one PR:

- editing the PR body (and the title, only when it lies), through
  `refresh-pr-description`
- `gh pr ready`

Nothing else. No approve, no merge, no close, no label or reviewer changes, no
push, no Linear write. A PR I did not author is off limits.

## Workflow

### 1. Resolve the PR

```sh
gh pr view [<number>] --json number,url,title,body,state,isDraft,author,headRefName,headRefOid
gh api user -q .login
```

All of these must hold, otherwise stop and report which one failed:

- the PR is `OPEN` and its `author` is me
- when no number was given, the current branch is its `headRefName` and the
  local `HEAD` equals `headRefOid`. Unpushed work means the description would
  describe code the reviewer cannot see: say so and stop; pushing is a separate
  ask
- it is a draft. A PR already out of draft still gets step 2, then the reply
  says there was nothing to flip

### 2. Check the description against the code

Read the body and the diff the reviewer will read:

```sh
git fetch -q origin main
git diff main...HEAD --stat
git diff main...HEAD
```

The body is stale, and gets rewritten, when any of these is true:

- it describes a mechanism, a flow, a file, a constant, or a limit that the
  diff no longer has, or leaves out one the diff now has and a reviewer would
  ask about
- a test filter, count, or manual check it reports is from an older state of
  the branch than `HEAD`
- it carries history: "previously", "now also", "updated to", a commit
  reference, a round of review, a reviewer's name
- a GitHub template line survived, such as a `Reverts #<n>` for a PR that was
  not reverted, or an HTML comment
- a `**TODO:**` line is left under Manual testing. That one is not fixed by a
  rewrite: it means the check has not been run. Stop and say the PR is not
  ready until it is
- the title no longer says what the PR does

When it is stale, run `refresh-pr-description` in full. It regenerates the body
from the whole `main...HEAD` diff through `pr-description`, keeps the captures
that are still true, and posts with `gh pr edit --body-file`. Do not patch
single lines by hand: a body that is partly new reads as a changelog.

When it is accurate, leave it alone. Do not rewrite a body to make it sound
different; the only reason to touch it is that it says something untrue or
missing.

### 3. Check CI

```sh
gh pr checks <n> --repo OWNER/REPO --json name,state,bucket,link
```

- Any check in the `fail` bucket: leave the PR in draft, report which one, and
  stop. Fixing CI is a separate ask.
- Checks still `pending`: go on, and say so in the reply.

### 4. Leave draft

```sh
gh pr ready <n> --repo OWNER/REPO
```

Run it on its own, with no `cd`, `&&` or `;`. No hook guards it any more
(`block-pr-state-changes.sh` was unregistered on 2026-10-30), so the ask above is
the only gate. If a permission prompt does come up and I decline it, that is my
answer: do not try `gh pr edit --ready`, the `markPullRequestReadyForReview`
mutation, a PATCH on the pulls API, or any other route. Report that the
description is current and CI is green, and leave the flip to me.

### 5. What follows

Leaving draft triggers a Codex review on the smile-io repos ("Draft marked
ready" in its summary comment). Say so in the reply. Do not start a review loop
on it: answering those threads is `address-codex-review` or
`address-then-codex-review`, on their own ask.

## Reply

Short, for a reader who did not watch:

- the PR URL
- whether the body was rewritten, and what was dropped from the old one that I
  may want to keep (a capture, a note), or that it was accurate and left alone
- CI state at the moment of the flip
- that the PR is out of draft, or that I declined the prompt

## Safety

- One PR, mine. Never a PR I did not author.
- Never approve, merge, close, rebase, force-push, or change the base branch.
- Never push from here. Unpushed work is a stop, not a step.
- Never write to Linear.
- When a hook denies a command, report and stop that step. The hook is right.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

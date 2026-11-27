---
name: "refresh-pr-description"
description: "Rewrite an open pull request's description after pushing to its branch, so the body says what the pull request is about as it now stands. Runs as the last step of a commit-and-push in any Smile repo, and on an ask to update or refresh a PR description. The body is always rewritten from scratch from the full diff against main: it never records what changed since the last push, never narrates a review round, and never names a commit."
---

# Refresh PR description

A pull request description describes one thing: the change a reviewer is about
to read, as it stands right now. It is not a log of how the branch got there.

Every push makes the old body a little less true — a bullet about behaviour that
has since changed, a test count from two runs ago, a screenshot of a modal that
no longer looks like that. This skill rewrites the body so it matches `HEAD`.

## When to run

- Right after pushing to a branch that already has an open pull request. This is
  step 10 of [`creating-commits`](../creating-commits/SKILL.md), and it runs
  whether the push is one commit or twenty.
- Whenever the user asks to update, refresh, or fix up a PR description.

If the branch has no open pull request, stop and say so. This skill never opens
one — that is [`create-draft-pr`](../../smile/create-draft-pr/SKILL.md), on an explicit ask.

## The rule

**Write the body as if the pull request were being opened for the first time,
today, with the code exactly as it is now.** A reader must not be able to tell
from the description that anything was ever pushed to it twice.

Never in the body:

- A commit SHA, a commit message, a commit count, or a link to a commit. The
  current state is the only state a reviewer cares about; how many steps it took
  is noise.
- "Previously", "now also", "updated to", "changed from", "this round", "after
  the last push", "follow-up", "as discussed above" — anything that positions
  the text against an earlier version of itself.
- A before/after framing of the branch's own history. (Before/after screenshots
  of *existing product behaviour the PR changes* are a different thing and stay —
  see below.)
- "Addressed review feedback", a reviewer's name, or a summary of a comment
  thread. Review conversation lives in the threads; answer it there with
  [`draft-reply`](../../productivity/draft-reply/SKILL.md).

A change a reviewer asked for is simply part of what the PR does now, described
the same way as everything else, with no sign it arrived late.

## Workflow

1. **Find the pull request.** `gh pr view --json number,url,body,isDraft,title`
   for the current branch. No open PR: stop.
2. **Regenerate the body with [`pr-description`](../../smile/pr-description/SKILL.md).**
   That skill owns the repo's template, the house style, and the length budget;
   follow it in full. Two things it says are worth repeating here: the evidence
   is the whole `main...HEAD` diff, never the commits added since last time, and
   the whole body stays under 300 words.
3. **Keep the screenshots that are still true.** Re-use a capture from the
   existing body when it still shows what the code does. Recapture it when the UI
   moved, and drop it when the behaviour it showed is gone. Never keep a stale
   capture beside a fresh one to show how the branch evolved.
4. **Report the checks as they stand.** Test counts, filters, lint — the numbers
   from the run that covers the code being pushed. A count that has changed is
   just the new count: no "was 84, now 83".
5. **Post it.** Write the file the way `pr-description` says, then
   `gh pr edit <number> --body-file <path>`.
6. **The title, only if it lies.** Leave it alone unless it no longer says what
   the PR does; then rewrite it to the current state, with no ticket prefix.
7. **Reply in one line**: the PR URL, and anything you dropped from the old body
   that the user may want to keep.

## Draft state, labels, reviewers

Untouched. This skill edits the body (and, when it lies, the title) and nothing
else. Marking ready for review, approving, and merging each need the user's own
explicit ask — see [`git-commit-authorization`](../git-commit-authorization/SKILL.md).

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

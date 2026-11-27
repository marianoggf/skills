---
name: review-then-close
description: >-
  Hand my own open PR to a fresh Orca worktree where a separate Claude, on the
  most capable model at an effort chosen from the PR's risk, reviews it
  without posting anything and hands its findings to a second terminal there
  through two files, then close the worktree this was typed in. Makes CI green
  first: a red PR is not ready for a review. Only on the literal string
  "/review-then-close" typed in the message, never on intent or a
  similar-looking request.
---
# Review elsewhere, then close here

## Trigger

Use this skill if and only if the message contains the exact literal string "/review-then-close" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "review my PR and close this", "spin off a review", "we're done, get a second opinion", or a PR URL on its own must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

The work on this worktree is done and its PR is open. Make sure CI agrees, send
the PR to a second pair of eyes in a worktree of its own, marked 🔍 so it
stands out in the card list, and then close this one. The review never runs in
a tab of this worktree: `close-worktree-safe` would either kill it or refuse to
close because of it.

## Authorization

Typing `/review-then-close` is the go-ahead for: fixing failing specs on this
branch and committing and pushing that fix, creating one Orca worktree, opening
one terminal in it, and running `close-worktree-safe` here. It is not a
go-ahead to post anything on GitHub or Linear, in either worktree.

## 0. Resolve the PR and its repo

Whatever follows the token is a PR URL or number, or extra instructions for the
reviewer. Without a URL, use `linkedPR` from `orca worktree current --json`
(resolve the executable the way `orca-cli` says; below it is written `ORCA`).
Orca links the PR with some delay, so when `linkedPR` is null fall back to the
current branch's PR: `gh pr list --head <branch> --state all --json number,url`.

**Stop and ask** if no PR resolves, or if the argument and `linkedPR` name
different PRs.

Check the PR with
`gh pr view <url> --json state,isDraft,author,headRepository,additions,deletions,files`:

- Closed or merged → stop and report; there is nothing to review.
- The repo decides the reviewer skill: smile-core, smile-auth, smile-webhooks,
  smile-shared-rails, smile-partners → `/backend-pr-review`; smile-admin →
  `/code-review` followed by `smile-admin-practices-review`; smile-internal →
  `/code-review` followed by `smile-internal-house-style`; smile-ui →
  `/code-review` followed by `code-review-preact`;
  smile-shopify-app-extensions → `/code-review` followed by
  `code-review-preact`, plus `shopify-design-critique` when the diff changes UI.
- The new worktree belongs in the PR's repo. If it is not the current
  worktree's repo, find it in `ORCA repo list --json`; if Orca does not know
  it, stop and report.
- The size and the file list decide the reviewer's effort in step 4. Record
  them; do not fetch the diff here, the reviewer does that in its own context.

## 1. CI must be green before anyone reviews

A reviewer's time on a red PR is wasted, so this gate comes before the worktree
is created.

```text
gh pr checks <n> --repo <owner/repo> --json name,state,bucket,link
```

- **All passing** → continue.
- **Still running** → mark this card 🔄 through `change-workspace-name`, then
  `gh pr checks <n> --watch --fail-fast` until it settles, and judge the result
  as below. Remove the 🔄 when done (restore the exact previous name).
- **Failing** → read the failing job, not just the job name:
  `gh run view --job <id> --log-failed`. Separate two cases:
  - **Infrastructure**, a hung install or container init that never reached
    the tests: `gh run rerun --failed` on that run and wait like above. Say so
    in the report; the diff was not exercised yet.
  - **Real failures**, a spec that ran and failed: reproduce it here through
    the repo's `minitest` skill, fix the code or the spec, prove it locally, commit through
    `creating-commits`, push, and wait for the new CI run. Some risk in the
    fix is fine. Two fix rounds at most.

**Stop and report** instead of fixing, with the failing spec and what it says,
when the fix is not obviously part of this PR: the failure points at a design
problem, it needs changes outside the PR's scope, or two approaches look equally
plausible. Never mark a spec pending or skip it to turn CI green, and never
`--no-verify` the commit.

## 2. Create the review worktree

```text
ORCA worktree create --repo id:<repoId> --name review-pr-<number> --no-parent --json
```

Keep the full `id` from the response. Default base, no `--agent`: the agent is
opened by hand in step 4 because `--agent claude` cannot carry the model and
effort flags. If Orca opened a default shell alongside, leave it alone.

If a worktree named `review-pr-<number>` already exists, read its terminals.
A reviewer still working there → stop and report; an exited reviewer or an
idle shell → `ORCA worktree rm --worktree <id> --force --json` and continue,
saying so in the report.

## 3. Name the card with the 🔍 prefix

```text
ORCA worktree set --worktree id:<repoId>::<path> --display-name "🔍 Review <subject>" --json
```

`<subject>` follows the naming rules in `change-workspace-name`: what the PR
does, in three or four plain words, no ticket id, no PR number. The 🔍 is the
status emoji that skill reserves for a review worktree; never stack another
emoji in front of it.

## 4. Start the reviewer

```text
ORCA terminal create --worktree id:<repoId>::<path> --title "Review" --command "claude --settings /Users/mariano/.claude/auto-prompt.json --model fable --effort <effort>" --json
ORCA terminal wait --terminal <handle> --for tui-idle --timeout-ms 120000 --json
ORCA terminal send --terminal <handle> --text "<brief>" --enter --json
```

`--settings /Users/mariano/.claude/auto-prompt.json` marks the session as launched by an agent, so the Fable guard hook (`~/.claude/hooks/fable-guard.sh`) does not stop its first prompt to ask whether to stay on Fable. Keep it on every launch that sends the session a prompt.

**Pick `<effort>` from the PR, not by default.** Effort multiplies the thinking
tokens of every turn in that session, so spending `xhigh` on a config tweak
costs real money for judgment the PR does not need. Use `xhigh` when the PR
carries downside — the same list `backend-pr-review` escalates on: a schema
migration or mass backfill, money/billing/points math, auth, credentials or
tenancy scoping, a fleet-wide sweep, a re-landed revert, or roughly 300+ changed
lines with the design still open. Everything else gets `high`. When it is a
close call, `xhigh`: a missed bug costs more than the thinking did. Say in the
report which level ran and what decided it.

`fable` is the alias for the newest Fable model. If `claude` rejects the model,
retry the terminal with `--model opus`; if it rejects the effort, drop one
level. Say in the report which one actually ran.

The brief is written fresh each time, in plain English, and carries these
points; the wording below is the shape, not a script:

- The reviewer skill and the PR URL, for example `/backend-pr-review <url>`.
- The PR is mine, so nothing gets posted: no GitHub comment, review, or
  approval, and nothing written to Linear. Findings go in the chat.
- **Write two files in the scratchpad directory as well as the chat.**
  `review-findings.md`: one entry per finding, with a severity tag, `file:line`,
  the failing scenario, the suggested fix, and for anything the review itself
  rejected, the reason. `codex-ledger.md`: `OWNER/REPO`, the PR number, my
  login, and the head SHA reviewed. Those two files are the handoff, so whatever
  acts on the review does not have to be the session that did the reading.
- **Reference, never copy.** The diff, the PR body and the ticket stay where
  they are; the files name a path, a PR number or a ticket id instead of pasting
  them. A file that carries its own evidence costs what the handoff was meant to
  save.
- The review session stays read-only and ends when those files are written. It
  does not check the branch out and does not run any loop; whatever comes next
  runs in its own terminal.
- Any extra instructions the user typed after the token.
- `/tldr` at the end, so the findings come back short.

Then confirm it started: `ORCA terminal read --terminal <handle> --json` a few
seconds after the send. The brief must be accepted and the agent working, not
an error about the model, the flags, or a missing login. If it did not start,
report exactly what the terminal shows and **stop**: do not close this
worktree while the review has not begun.

## 5. Report, then close

One or two lines: what CI needed (nothing, a rerun, or a fix and its SHA), the
new card's name, the model and effort that ran, and that the review is under
way there. Print this **before** the close, because the close ends this
terminal.

Then invoke `close-worktree-safe`. Its checks are the checks: unpushed commits,
uncommitted changes, or a busy tab here keep this worktree open, and the review
keeps running in the other one regardless. Do not add a second round of the same
checks here, and do not pass any override.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

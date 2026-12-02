---
name: review-then-close-herdr
description: >-
  The Herdr version of review-then-close, for sessions running in a Herdr
  space instead of an Orca worktree. Hand my own open PR to a new tab of this
  same space, where a separate Claude, on the most capable model at an effort
  chosen from the PR's risk, reviews it without posting anything and hands its
  findings to a further tab there through two files, then close only the tab
  this was typed in. The worktree and its space stay. Makes CI green
  first: a red PR is not ready for a review. Only on the literal string
  "/review-then-close-herdr" typed in the message, or when
  full-ticket-run invokes it, never on intent or a similar-looking
  request.
---
# Review in a new tab, then close this one

## Trigger

Use this skill if and only if the message contains the exact literal string "/review-then-close-herdr" (case-insensitive, anywhere in the message), or `full-ticket-run` invokes it. Do NOT trigger it on meaning or intent — "review my PR and close this", "spin off a review", "we're done, get a second opinion", or a PR URL on its own must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

The work on this worktree is done and its PR is open. Make sure CI agrees, send
the PR to a second pair of eyes in a new tab of this same space, mark the space
🔍 so it stands out, and then close only this tab.

Unlike the Orca `review-then-close`, there is no second worktree. The PR branch
is already checked out here with its dependencies installed, so the reviewer
and the later Codex loop run in this worktree as they are, and no checkout is
needed. The reviewer's independence comes from being a fresh session, not from
another folder. What this tab has to do before it goes is leave the worktree
clean and quiet for them (step 2).

## Authorization

Typing `/review-then-close-herdr` is the go-ahead for: fixing failing specs on
this branch and committing and pushing that fix, stopping background processes
this session started, renaming this space, opening one tab in it, and closing
this session's own tab in step 5. It is not a
go-ahead to post anything on GitHub or Linear, in either worktree.

## 0. Resolve the PR and its repo

Whatever follows the token is a PR URL or number, or extra instructions for the
reviewer. Without a URL, use the current branch's PR:
`gh pr list --head <branch> --state all --json number,url`.

**Stop and ask** if no PR resolves, or if the argument and the branch's PR name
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
- The current branch must be the PR's `headRefName`. If it is not, stop and
  report: the review and the loop rely on this worktree being on the PR branch.
- The size and the file list decide the reviewer's effort in step 4. Record
  them; do not fetch the diff here, the reviewer does that in its own context.

## 1. CI must be green before anyone reviews

A reviewer's time on a red PR is wasted, so this gate comes before the reviewer
starts.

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

## 2. Leave the worktree clean and quiet

The reviewer and the loop inherit this folder, so hand it over in the state the
PR is in on GitHub, with nothing of this session still running in it.

- `git status --porcelain` is empty (ignored files such as copied config and
  `node_modules` do not count). Anything left → stop and report what it is; do
  not commit, stash or discard it to get past this step.
- `git rev-list @{u}..HEAD` is empty: every commit is pushed. Otherwise stop
  and report.
- Stop the background work this session started: dev servers, watchers,
  `run_in_background` commands, Monitors. Check with
  `pgrep -fl -- "<worktree path>"` and the `lsof -a -d cwd` of each candidate,
  and kill the ones that belong to this session. A leftover dev server keeps
  writing caches into the tree and holds its port for the loop. A process this
  session did not start → leave it and name it in the report.

## 3. Rename the space with the 🔍 prefix

`herdr-app do space.rename --id <this space's id> --name "🔍 Review <subject>"`,
where the space is the one in `herdr-app ls` whose tabs hold `$HC_TERMINAL_ID`.

`<subject>` follows the naming rules in `change-workspace-name`: what the PR
does, in three or four plain words, no ticket id, no PR number. The 🔍 is the
status emoji that skill reserves for a review worktree; never stack another
emoji in front of it.

## 4. Start the reviewer

```text
herdr-app do tab.new --space <this space's id> --name Review --folder <this worktree> --focus false --argv '["claude","--settings","/Users/mariano/.claude/auto-prompt.json","--model","fable","--effort","<effort>"]' --task "<brief>"
```

It prints the new tab and terminal; keep both. `--task` is the agent's first
message, so there is no separate wait and send.

`--settings /Users/mariano/.claude/auto-prompt.json` sets `CLAUDE_AUTO_PROMPT=1`, marking the session as launched by an agent. Keep it on every launch that sends the session a prompt.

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

Then confirm it started: `hc read <terminal> --lines 40` a few
seconds after the send. The brief must be accepted and the agent working, not
an error about the model, the flags, or a missing login. If it did not start,
report exactly what the terminal shows and **stop**: do not close this tab
while the review has not begun.

## 5. Report, then close this tab

One or two lines: what CI needed (nothing, a rerun, or a fix and its SHA), what
step 2 stopped, the space's new name, the model and effort that ran, and that
the review is under way in its tab. Print this **before** the close, because
the close ends this terminal.

Then close this session's own tab, and nothing else. Step 2 already did the
checks that matter here, and the worktree and its space stay, so this is not
`close-worktree-safe`, and not `close-tab-safe` either: that one would weigh the
reviewer's tab as work at risk, when it is the reason this tab can go.

1. Find this tab: the one in `herdr-app ls` whose terminals include
   `$HC_TERMINAL_ID`. If it holds another terminal besides this one that is not
   an idle shell, stop and report it instead of closing.
2. Pinned check:
   `python3 -c "import json;print(json.load(open('$HOME/.config/herdr-app/shared.json')).get('tabs.pinned',{}).get('<tab id>',False))"`.
   Pinned → leave it open and say so; never remove a pin from here.
3. `herdr-app do tab.close --id <tab id> --confirmed true`.

The space then holds the Review tab and, later, the Codex loop tab. Closing the
space and the worktree when the PR is done is left to me, through
`close-worktree-safe`.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

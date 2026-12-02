---
name: full-ticket-run
description: >-
  Take one Linear ticket from Todo to a reviewed PR, in an Orca worktree or a
  Herdr space (detected from the session). Called outside a ticket worktree,
  it first creates the worktree and branch from origin/main and starts the run
  there. Implements it and
  opens the draft with `start-ticket`, then a gate measures the PR: a small,
  low-risk one takes the light route, staying in this session with Codex
  reviewing it and the `Status: Review Needed` label on the PR; anything else
  takes the full route, handed to a review worktree by `review-then-close`,
  which reviews it and writes its findings to a file that a second terminal
  there picks up to run `address-then-codex-review`. Never merges, approves,
  or takes the PR out of draft unless "--mark-as-ready" is typed. Only on the
  literal string "/full-ticket-run" typed in the message, never on intent or a
  similar-looking request.
---
# One ticket, end to end

## Trigger

Use this skill if and only if the message contains the exact literal string "/full-ticket-run" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "start this ticket and get it reviewed", "run the whole chain", "do everything", a linear.app URL, or a bare identifier like ACT-2095 must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

Stages already owned by skills. This skill adds the order, the handoff, and the
one thing no stage does on its own: putting the review worktree on the PR branch
so the Codex loop can run there.

There are two routes through it, and a gate after stage 1 picks one.

**The full route**, three sessions, for a PR whose design a second reader has to
judge:

| Stage | Where it runs | Owned by |
| --- | --- | --- |
| 1. Implement, push, open the draft | this worktree | `start-ticket` |
| 2. CI green, hand the PR over, close | this worktree, ends this terminal | `review-then-close` |
| 3. Review, then the Codex loop | the review worktree | `backend-pr-review` or `code-review`, then `address-then-codex-review` |

**The light route**, one session, for a small and low-risk PR: no review
worktree, no second Claude reading the diff, Codex reviewing the final push from
this session, and the PR labelled `Status: Review Needed` so it is obvious a
person still has to look.

Invoke each skill and follow it exactly. Do not reimplement a step because you
already know what it does, and do not skip one because this skill read the
ticket or the PR first. Card status emoji belong to the invoked skills; this one
sets none of its own.

On the full route stage 3 does not run in this session. That terminal is gone
before the review finishes, so the brief `review-then-close` sends is the only
channel to it, and everything stage 3 needs has to be in that brief.

## Host: Orca or Herdr

Check once, before anything else: when `HC_TERMINAL_ID` is set, this session
runs in Herdr; otherwise it runs in Orca. The routes, the gate and the handoff
are the same on both. Only these change on Herdr:

- **Step 0**: the new worktree is a git worktree with its own Herdr space.
- **Stage 1**: `start-ticket` gets one extra line, given in step 1.
- **The review skill**: every `review-then-close` in this skill means
  `review-then-close-herdr`. It makes no second worktree: it opens the reviewer
  in a new tab of this same space, renames the space 🔍, and closes only this
  session's tab. So on Herdr "the review worktree" below is this worktree,
  still on the PR branch.
- **The loop terminal**: point 4 of the handoff block opens it as a Herdr tab,
  and point 5 skips the checkout, since the branch is already there.

## Authorization

Typing `/full-ticket-run` **is** the authorization for exactly what the stages
list, and nothing more:

- step 0, only when it runs: creating one worktree on a new branch from
  `origin/main` (an Orca worktree, or on Herdr a git worktree and its Herdr
  space), copying the repo's local config files into it, and starting `claude`
  there with this same command
- stage 1: `git commit`, `git push -u origin HEAD`, the draft PR, and the two
  Linear writes (assignee → me, state → In Progress)
- stage 2, full route: fixing failing specs on this branch and pushing that fix,
  on Orca creating one review worktree, opening one terminal in it and closing
  this worktree; on Herdr stopping this session's background processes,
  renaming this space, opening one tab in it and closing this session's tab
- stage 3, full route, in the review worktree: opening one further terminal
  there for the Codex loop, and in that terminal `gh pr checkout <n>` (Orca only) plus
  everything `address-then-codex-review` authorizes on this one PR — editing
  code, committing and pushing to its head branch, posting the Codex trigger
  comment, replying to every Codex thread, resolving the ones it rejects. The
  review terminal itself stays read-only
- light route, in this session: adding the existing `Status: Review Needed`
  label to this one PR, plus the same `address-then-codex-review` list above

`git-commit-authorization` treats this skill as a documented exception for that
list, the way it does `start-ticket`. Nothing else: no merge, no approve, no
close, no rebase, no base change, no Linear write beyond the two in stage 1, no
GitHub label other than the one named above, and the PR stays a draft unless
`--mark-as-ready` was typed. A single token covers the whole run, so do not
widen it anywhere along the chain.

## Arguments

Everything after the token, in any order:

- **The ticket**: an identifier (`ACT-2095`) or a linear.app URL. Without one,
  `start-ticket` resolves it from the worktree link or the branch name; let it,
  and do not guess one here. Step 0 needs one.
- `--mark-as-ready`: forwarded to stage 3's token, nowhere else. Without it the
  PR stays in whatever draft state it has.
- `review:` followed by text: instructions for the reviewer and the Codex loop.
  They go into the brief, not into the implementation.
- Anything else: instructions for stage 1, forwarded to `start-ticket` verbatim
  ("skip the data migration", "use the shape from ACT-2091").

## 0. No ticket worktree yet: create one and start there

Run this step when the session is not on a fresh ticket branch: the current
folder is not a git checkout of a `smile-io/` repo, or it is a repo's main
checkout, or its branch is `main`. Otherwise skip to stage 1.

1. **The ticket is required here.** Without an identifier or a linear.app URL
   in the arguments there is nothing to name the branch after: stop and ask.
2. **Pick the repo** from the ticket: `get_issue` and `list_comments`, then its
   description, labels, linked PRs, and the screen or endpoint it names. A UI
   change is `smile-admin`, an API or model change `smile-core`. The main
   checkout is `~/Projects/<repo>`. When the ticket points at more than one
   repo, or at none clearly, ask with `AskUserQuestion`, naming what pointed
   where. One worktree per run: a change spanning two repos needs two runs.
3. **The branch** is Linear's `gitBranchName` for the ticket. If it already
   exists on the remote (`git ls-remote --heads origin <branch>`) or an open PR
   names it, stop and report: that work has started somewhere, and
   `start-ticket` only runs from a fresh branch.
4. **Create the worktree** from `origin/main` after
   `git -C ~/Projects/<repo> fetch --quiet origin main`, never switching or
   pulling the main checkout.
   - **Orca**:
     `ORCA worktree create --repo path:$HOME/Projects/<repo> --name <folder> --branch <branch> --base-branch origin/main --linear-issue <ticket> --no-parent --agent claude --prompt "<command>" --json`,
     resolving `ORCA` the way `orca-cli` says.
   - **Herdr**: the folder is `~/.herdr/worktrees/<repo>/<folder>`, then
     `git -C ~/Projects/<repo> worktree add --no-track -b <branch> <path> origin/main`,
     copy the local config files `points-workspace`'s Repos table lists for the
     repo when the worktree lacks them (never overwrite one), and
     `herdr-app do space.new --folder <path> --argv '["claude","--settings","/Users/mariano/.claude/auto-prompt.json"]' --task "<command>"`.

   `<folder>` follows the `new-workspace` Herdr mod: the branch's last `/`
   segment, lowercase, anything outside `[a-z0-9._-]` turned into `-`, at most
   60 characters, with `-2`, `-3` on a clash. `<command>` is the exact
   `/full-ticket-run` line typed here, flags and instructions included, so the
   new session runs the whole chain from stage 1 with the same authorization.
5. **Confirm it started** (`ORCA terminal read` or `hc read <terminal>`), report
   the worktree path, the branch and where the run continues, and **stop**.
   This session does nothing more: stage 1 onward belong to the new one.

If the worktree cannot be created or its agent does not start, report the exact
error and stop. Do not fall back to implementing from here.

## 1. Implement and open the draft

Invoke `start-ticket` with the ticket and the stage 1 instructions. On Herdr,
add this line: "This is a Herdr worktree created from `origin/main`, not an
Orca worktree: the base is `main`, and the card is the Herdr space, which
`change-workspace-name` renames." It owns the
card rename, the two Linear writes, the repo's implementation skill, the commit,
the push and the draft PR.

Its stops are this skill's stops. A ticket it refuses to start, an
implementation that stops on a wrong ticket claim or a missing spec seam, a
precondition that fails on the checkout: report that outcome and **stop here**.
No worktree is created, nothing is handed over, and this worktree stays open
with the work in it.

Record `OWNER/REPO`, the PR number, the PR URL and the PR's head branch. Every
later step needs them.

## 2. The gate: does this PR need its own reviewer?

The separate reviewer exists to catch what writing the code blinds you to. On a
design change that risk is real; on a renamed constant it is close to zero, and
a whole session spent re-reading a six-line diff buys nothing. So measure the PR
before spending one.

```sh
gh pr view <n> --repo OWNER/REPO --json additions,deletions,files,title
```

**The light route needs every one of these to hold.** Any doubt about any of
them, or any answer you cannot establish from what stage 1 already knows, is the
full route:

- `additions + deletions` under 100, and at most 5 files
- no schema migration and no data backfill
- nothing touching money, billing, or points math
- nothing touching auth, credentials, or tenancy scoping
- not a fleet-wide sweep, and not a re-land of a reverted change
- stage 1 introduced no new pattern, and reported no open design question,
  corrected ticket claim, or `**TODO:**` left in the PR body

Everything else takes the full route. `review-then-close` then picks the
reviewer's effort from the same PR, so the three tiers line up: under the bar
here is no reviewer at all, the middle is a reviewer at `high`, and a PR with
real downside is a reviewer at `xhigh`.

State the verdict and the reason in one line before going on, so the choice is
in the report and not only in your head.

## 3. Report stage 1 before going further

On the full route stage 2 ends this terminal, so print `start-ticket`'s report
first, in the shape its step 6 describes: card, Linear, PR, and anything the
implementation left outstanding. A report printed after the close is a report
nobody reads. On the light route nothing closes, but print it here anyway, with
the gate's verdict.

## 4. Light route: label the PR, then run Codex here

Only when step 2 chose it. Nothing is handed over and this worktree stays open.

**Label the PR first**, before the Codex loop and before anything can go wrong
in it, so the mark is there whatever happens next:

```sh
gh pr edit <n> --repo OWNER/REPO --add-label "Status: Review Needed"
```

The label says a person still has to read this PR, because no second Claude did.
It exists in `smile-core` and `smile-admin`; `smile-internal` and
`smile-partners` have no `Status:` labels at all. **Never create it.** Applying
a name the repo does not have creates a stray grey label. Check for the exact
name first, not a fuzzy `--search`, which matches every `Status:` label:

```sh
gh label list --repo OWNER/REPO --limit 200 --json name --jq 'any(.name == "Status: Review Needed")'
```

`false` means say so plainly in the report instead of applying anything: the
route was still the light one, and that has to reach me even when the label
cannot carry it.

Then wait for CI the way `review-then-close`'s step 1 does, because a red PR is
not worth a Codex round either, and fix real failures under the same two-round
cap. Once it is green, invoke `/address-then-codex-review` in this session, with
`--mark-as-ready` only when it was typed, and say in the invocation that this is
`full-ticket-run`'s light route. There is no findings file and no prior review,
so its step 1 has nothing on the table; that phrase is what tells it the empty
list is by design and to go straight to the Codex round without asking.

The run ends when that loop ends. This worktree stays open, and
`close-worktree-safe` is not invoked: the light route never created a second
worktree, so there is nothing to close but the work itself, and that is my call.

## 5. Full route: hand the PR over and close this worktree

Invoke `review-then-close` with the PR URL followed by the handoff block below
as its extra instructions. It gates on CI first, creates the review worktree,
starts the reviewer, and forwards those instructions into the brief.

Two things not to do to it: do not ask it to drop the "nothing gets posted" line
from its brief, and do not skip or pre-empt its CI gate. If it stops — CI it
cannot fix, a reviewer terminal that did not start — that is the end of the run:
this worktree stays open and stage 3 never begins.

### The handoff block

Your words, every point kept, as an ordered sequence the reviewer session reads
after its review brief. It splits the review from the Codex loop on purpose:
the review is the biggest read in the chain and the loop has the most turns, and
one session holding both pays for the first on every turn of the second.

1. Do the review first, and post nothing anywhere. Findings go in the chat, and
   into two files in the scratchpad directory: `review-findings.md` and
   `codex-ledger.md`, in the shapes `address-then-codex-review` step 0
   describes. Those two files are the whole handoff, so anything decided during
   the review that is not in them is lost.
2. Reference, never copy. The diff, the PR body and the ticket are already
   somewhere a later session can read; name the path, the PR number or the
   ticket id instead of pasting them. The files carry the findings and the
   reasoning, not the evidence they were drawn from.
3. Then stop reviewing, and do not check anything out. The review session ends
   read-only: no `gh pr checkout`, no commit, no push, nothing on GitHub or
   Linear.
4. Open a second terminal in this same worktree with the same `claude` command
   this session was started with (`--settings /Users/mariano/.claude/auto-prompt.json`
   included), wait for it to be idle, and send it the line
   in point 5. On Herdr, open it as a new tab of this space with that line as
   its first message:
   `herdr-app do tab.new --space <this space's id> --name "Codex loop" --folder <this worktree> --argv '["claude","--settings","/Users/mariano/.claude/auto-prompt.json"]' --task "<line>"`,
   where the space is the one in `herdr-app ls` whose tabs hold
   `$HC_TERMINAL_ID`. The loop needs the findings, not the reading that produced them,
   and a fresh context does not carry four Codex rounds on top of a whole
   review. Report that it started, and stop.
5. The line for that terminal. On Herdr the worktree is already on the PR
   branch: check that `git branch --show-current` is the PR's head branch and
   `git status --porcelain` is empty, stop and report if not, and skip the
   checkout. On Orca: `gh pr checkout <n>` first, without asking, since
   this chain's token authorizes it and no hook blocks it; the worktree the PR
   was written in is closed by then, so the branch is free. If git refuses
   because the branch is checked out elsewhere, `git worktree prune` and one
   retry, nothing beyond that: no `--ignore-other-worktrees`, and never remove
   another worktree to free a branch. `git status --porcelain` must be empty
   after it. Then
   `/address-then-codex-review findings:<scratchpad>/review-findings.md ledger:<scratchpad>/codex-ledger.md`,
   plus `--mark-as-ready` only when it was typed.
6. That token is that session's own authorization for what
   `address-then-codex-review`'s authorization section lists: pushing to the
   PR's head branch, the Codex trigger comment, the thread replies, the
   resolves. It covers the loop session only; the review session in points 1 to
   4 stays read-only throughout. Everything else is off limits either way: do
   not merge, approve or close the PR, do not take it out of draft unless the
   flag was given, and write nothing on Linear.
7. Both sessions finish with `/tldr`, so each comes back short.

If the second terminal does not start, that is a complete outcome: the review is
delivered in the chat and in the two files, and the Codex loop never runs. Say
so and stop; do not fall back to running the loop in the review session, which
is the cost this split exists to avoid.

### Setup note: the checkout prompt

`Bash(gh pr checkout:*)` and `Bash(git worktree prune:*)` are both on the allow
list in `~/.claude/settings.json`, so the loop session runs the checkout and its
one retry in point 5 without prompting.

## 6. What stage 3 does, for the record

Full route only, and not run from here. The review worktree reviews the PR with
the skill `review-then-close` chose and stops; a second terminal there checks
the branch out and runs the Codex loop:
apply the findings that hold up, push, post `@codex review`, wait for the
review, judge each thread, reply to every one, resolve the rejected ones,
re-trigger after any round that changed code, at most four rounds. It reads the
findings from `review-findings.md` and its state from `codex-ledger.md`, so it
always runs in a terminal of its own beside the review. The two share the
worktree, not the context: the review is the chain's biggest read and the loop
has its most turns, and keeping them apart is what stops one paying for the
other on every turn.

Why the checkout and not a cleverer worktree: `orca worktree create` does take
`--base-branch`, but it still puts the new worktree on a branch of its own, so
`address-then-codex-review`'s step 0 ("a PR exists for the current branch, and
that branch is its head") would still fail. And the review itself does not need
it: `backend-pr-review` materializes the PR head in a detached worktree of its
own and never reads the session's checkout.

## Where the chain can end

Each of these is a complete, reportable outcome, not a failure to work around:

- stage 1 refuses the ticket or stops mid-implementation → nothing else runs
- CI cannot be made green in two rounds → `review-then-close` stops before
  creating anything, and the light route stops before its Codex round
- the reviewer terminal does not start → it stops before closing this worktree
- the loop terminal does not start → the review stands, delivered in the chat
  and in the two handoff files, and the Codex loop never runs
- the checkout in the loop terminal fails → that session reports and stops, with
  the review already delivered
- Codex times out or hits the four-round cap → that session reports what stays
  open
- the light route's repo has no `Status: Review Needed` label → the route still
  ran, the report says so, and no label is created

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

---
name: start-ticket
description: >-
  Take a Linear ticket from Todo to a pushed draft PR in one run: rename the
  Orca card, assign the ticket to me and move it to In Progress, then
  implement it with the skill that owns the current repo
  (`working-smile-core-tickets` for smile-core, `ember-best-practices` for
  smile-admin, `smile-internal-house-style` for smile-internal, the repo's own
  instructions and examples elsewhere) and open the draft. Only on the literal
  string "/start-ticket" typed in the message, never on intent or a
  similar-looking request.
---
# Start a ticket

## Trigger

Use this skill if and only if the message contains the exact literal string "/start-ticket" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "start ACT-1234", "pick up this ticket", "kick this off", a linear.app URL, or a bare identifier must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.


One ticket, one worktree, one run: card renamed, Linear pointing at me, code
written, committed, pushed, draft PR open. The token is the go-ahead for all of
it. Each step below says what it does and what makes it stop.

## Authorization

Typing `/start-ticket` **is** the authorization for:

- `git commit`, `git push -u origin HEAD`, and opening the draft PR
- exactly two Linear writes: assignee → me, state → In Progress

Nothing else. Do not ask again mid-run for any of those, and do not apply
`git-commit-authorization` to them — this skill is a documented exception, like
`working-smile-core-tickets`. Everything else on Linear stays read-only: no
checkbox ticking, no description edits, no comments, no cycle, no parent, no
related ticket.

## 0. Resolve the ticket

Strip the token. Whatever follows is the ticket or instructions for it:

1. An identifier (`ACT-2098`) or a linear.app URL in the arguments wins.
2. Otherwise the Orca worktree's `linkedLinearIssue`, from the entry in
   `ORCA worktree list --json` whose `path` is the current directory (resolve
   `ORCA` the way `orca-cli` says).
3. Otherwise the first `[A-Z]+-\d+` in the current branch name.

Text after the identifier is forwarded verbatim to the implementation step as
instructions ("skip the data migration", "use the shape from ACT-2091").

**Stop and ask** if:

- nothing resolves a ticket
- more than one ticket is named — one ticket per worktree
- the argument names a different ticket than the worktree link or the branch
  name; say which is which and let me pick

## 1. Preconditions on the checkout

Check all of these before touching anything remote. Any failure is **stop and
report**, not stop and ask — a fresh branch is the only state this skill runs
from, and anything already there is mine to sort out by hand. The one exception
is the base question at the end of the list, which is stop and ask.

- `git remote get-url origin` names a `smile-io/` repo. Record which one; step
  5 dispatches on it. Any other origin: stop and report.
- Not on `main`, and not the main worktree.
- `git status --porcelain` is empty. Uncommitted or untracked changes count.
- The branch does not exist on the remote (`git ls-remote --heads origin
  <branch>` prints nothing) and no open PR names it.
- **Resolve the base** from the Orca worktree's `baseRef` (the same
  `ORCA worktree list --json` entry as step 0). `refs/remotes/origin/main`
  means base `main`. Anything else, or a `parentWorktreeId`, is a stacked
  worktree: strip `refs/remotes/origin/` to get the branch, then find the open
  PR whose head is that branch (`gh pr list --head <branch> --state open
  --json number,url,author`).
  - The PR is open and its author is me (`gh api user --jq .login`): that branch is the
    base. Whether the PR is approved does not matter; an unreviewed PR of mine
    is still a base. Record the branch; steps 5 and 6 use it, and no question
    is asked.
  - Anything else — the PR is someone else's, there is no open PR for that
    branch, or the branch is not on the remote — is **stop and ask** which base,
    naming the branch, the PR and its author. Do not pre-select one.
- `git rev-list --count origin/<base>..HEAD` is 0 after `git fetch origin
  <base>`, with `<base>` the branch resolved above.

## 2. Rename the Orca card

Invoke `change-workspace-name` with no arguments so it picks the name from the
ticket. If the card currently carries a status emoji (read `displayName` from
the worktree JSON first), keep that emoji in front of the new name; a rename is
not a status change.

If `ORCA` cannot run — usually because this is not an Orca terminal — report its
exact error and continue. The card is a convenience, not a gate.

## 3. Read the ticket whole, then decide whether it is startable

`get_issue` with relations, plus `list_comments`. This read is shared with the
implementation step, so nothing here is wasted.

**Stop and ask** before any Linear write if:

- the assignee is someone other than me
- the state type is `started`, `completed`, or `canceled`, unless it is
  `started` **and** the assignee is already me — then there is nothing to
  write; note it in the report and continue
- the ticket has sub-issues. A parent is several changes, not one; ask which
  child I mean
- `blockedBy` contains an issue that is not completed or canceled. Name it,
  link it, and ask whether to proceed anyway
- the description has no scope checkboxes and no clear deliverable. The
  ticket is the spec; without a spec there is nothing to implement

Ask with `AskUserQuestion`. Do not pre-select a default that writes to Linear.
Nothing after this point runs until the answer arrives.

Link every ticket you mention in chat as a markdown link, never a bare
identifier.

## 4. Two Linear writes

`save_issue` with `assignee: "me"` and the state:

- the team's state named exactly `In Progress` if it has one
- otherwise its first state of type `started` (`list_issue_statuses`), and say
  which one you used in the report

One call for both fields. If it fails, report the exact error and continue to
step 5 — Linear is not a gate for the code, and I can fix the ticket by hand.
Do not retry with different fields, and do not fall back to editing anything
else on the ticket.

## 5. Implement, commit, push, open the draft

Which skill owns the implementation depends on the repo recorded in step 1:

| Repo | Implementation skill |
| --- | --- |
| smile-core | `working-smile-core-tickets` |
| smile-admin | `ember-best-practices:ember-best-practices` |
| smile-internal | `smile-internal-house-style` |
| any other | none; the sources below are the whole method |

### smile-core

Invoke `working-smile-core-tickets` with the ticket identifier, any forwarded
instructions, and, when step 1 resolved a stacked base, the instruction "open
the PR against `<base>`" so its `create-draft-pr` step is told the base instead
of assuming `main`. It owns everything from here: verifying the ticket's claims,
matching the codebase's patterns, proving the change, `creating-commits`, the
push, `pr-description`, and `create-draft-pr`. Follow it exactly; do not
shortcut steps because this skill already read the ticket.

### Every other repo

Load the repo's skill from the table, then read, in this order, before writing
a line:

1. **The repo's own agent instructions**: `CLAUDE.md`, `AGENTS.md`,
   `.agents/skills/`, `.claude/`, and the docs they link (`docs/guides/` in
   smile-admin). A repo instruction outranks your judgment about how a task is
   done there.
2. **The engineering repo**, read at `~/Projects/engineering`: an adopted
   decision in `engineering/decisions` is binding, a guide is the default.
3. **Plugins and other skills that cover the layer** you are touching:
   `code-review`, `security-review`, a plugin skill for the framework, and the
   code of any repo the change has to line up with, read at `~/Projects/<repo>`
   (a smile-admin change consuming a smile-core endpoint reads
   `~/Projects/smile-core` first).
4. **The repo's own code.** Find the two or three nearest existing examples of
   what you are about to add, in the same layer, and copy their shape: naming,
   file location, argument order, error handling, how the test is structured.
   Count idioms before adopting one; a handful of hits across the repo means the
   repo does not write it that way.

Then apply the discipline `working-smile-core-tickets` describes, translated
to the repo: the ticket is the spec and its checkboxes are the deliverable;
every factual claim in it is a hypothesis to confirm or correct with a command;
a no-op checkbox gets a proof and a sentence, never silence; a pinned shape
ships as pinned with the gap measured in the PR body; comments default to none.

**One of a kind means revisit.** If the change has no neighbour in the repo, no
existing example of the same layer that it can copy, stop and re-examine before
building it: re-read the ticket for a shape it names, look again for an example
under a different name or in a sibling repo under `~/Projects`, and
check whether the ticket is asking for the wrong layer. Only when all of that
comes back empty is a new pattern allowed, and then it is announced while you
are writing it, with what you looked at and why none of it fit, and it gets its
own short section in the PR description so the reviewer meets the decision
instead of discovering it. A one-of-a-kind implementation shipped without that
section is a defect of this skill.

Prove it with the repo's own test runner and lint, the way its `CLAUDE.md` or
`AGENTS.md` says to run them (smile-admin: `pnpm test:build`, then `testem ci
--file testem.agent.cjs` with a `filter=`, then `pnpm lint:fix`). Cover the negative cases, and
if the change is one a person can see, look at it in the running app through
`browser-access`.

Ship it the same way smile-core does, no gate: `creating-commits`, `git push -u
origin HEAD`, `pr-description`, `create-draft-pr` (draft, base the branch step 1
resolved, assigned to Mariano, `Category:` label from the ticket's Linear
label). The PR body
carries any new pattern and any deferred gap, two sentences each; corrected
ticket claims and no-op checkboxes go in the chat report instead.

### Either path

Its authorization section and this one agree: no re-asking before commit, push,
or PR.

If the implementation stops on its own terms — a ticket claim that turns out
wrong, a checkbox that is a no-op, a spec seam that does not exist, a one of a
kind change whose revisit found the ticket pointing at the wrong layer — that
stop is the outcome. Report it as such, with what was already done in steps 2
and 4, and do not force the commit through.

## 6. Report

One message, in this order:

- Card: old name → new name, or the rename error
- Linear: what changed (assignee, state) or why nothing changed
- PR: URL, short SHA, assignee, `Category:` label, and the base with a link
  to its PR when it is not `main`
- Anything the implementation step left outstanding: corrected ticket claims,
  no-op checkboxes, a new pattern it had to introduce and why, a `**TODO:**`
  line in the body, a check it could not run

Do not restate the diff; the PR description already carries it.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

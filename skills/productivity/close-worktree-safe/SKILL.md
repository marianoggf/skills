---
name: close-worktree-safe
description: >-
  Close the current worktree, an Orca worktree or a Herdr space's worktree,
  after judging that nothing ongoing or important would be lost, in this chat,
  in the git state, or in the worktree's other terminal tabs. Use on the
  literal string "/close-worktree-safe", and also on plain-language asks to
  close, remove or delete the current workspace, worktree or space. Only for
  the worktree the shell is in, never a different one. Marks the card or space
  with 🧹 while it checks and restores the exact previous name when it decides
  not to close. Destructive: it removes the worktree from git (and from Orca,
  or closes its Herdr space) and ends this session's terminal. When the
  session isn't in a worktree, or only in a repo's main checkout, it hands
  over to close-tab-safe instead.
---

# Close worktree, safely

Close the worktree the shell is in, but only after checking that nothing
unfinished would be lost. The check is the point of the skill: use judgment,
not a checklist tick. A worktree is done when its work has been delivered and
nothing local or running remains that anyone would miss.

**Pushed and waiting on a reviewer counts as delivered.** An open PR whose
commits are all pushed and whose CI is green is finished work, even with nobody
having approved it yet. Mariano addresses review comments from a fresh worktree
and a fresh chat on purpose, so that the second pass starts on clean, unbiased
context. Keeping the worktree alive to wait for an approval buys him nothing and
costs him a stale card. Waiting on someone else's turn is never a reason to
refuse the close.

## Host

The checks and the verdict are the same everywhere; only the commands differ.
Pick the host once, at the start:

- **Herdr** when `$HC_TERMINAL_ID` is set. The card is the Herdr space whose
  tabs in `herdr-app ls` list a `terminal` equal to `$HC_TERMINAL_ID`. The
  worktree is plain git, usually under `~/.herdr/worktrees/<repo>/`.
- **Orca** otherwise, through the `orca` CLI.

Each check below gives the Orca command first and the Herdr one after it.

## Scope

Only the current worktree. If the user names a different worktree, do not use
this skill's close step for it: the checks below depend on being inside the
worktree and on this chat's own history.

"Current" means the directory this session started in, not wherever an
earlier `cd` left the shell. Changing into another repo's checkout does not
make that checkout this session's worktree.

**No worktree to close → close the tab instead.** This skill has nothing to
close when, run from that starting directory:

- Orca: `orca worktree current` answers "No Orca-managed worktree contains the
  current directory", or returns `isMainWorktree: true`.
- Herdr: the directory is not in a git repo, or it is a repo's main checkout
  (`git rev-parse --path-format=absolute --git-common-dir` is
  `$(git rev-parse --show-toplevel)/.git`), or no space in `herdr-app ls` holds
  `$HC_TERMINAL_ID`.

A main checkout is never removed. Don't mark any card and don't remove
anything. Say so in one line, then run `close-tab-safe` for this session's tab.
It runs its own checks and reaches its own verdict.

## Checks, in order

Run all of them before deciding. Reading is cheap; closing is not.

1. **Identify the worktree.** From the session's starting directory. No
   worktree, or a main checkout, ends this skill here and hands over to
   `close-tab-safe` (see Scope).
   - Orca: `orca worktree current`. Note `displayName`, `linkedPR` / linked
     work item, and `workspaceStatus`. Keep the exact `displayName`.
   - Herdr: `herdr-app ls` for the space: keep its `id` and its exact `name`.
     From git: the worktree path (`git rev-parse --show-toplevel`), the main
     checkout (the `--git-common-dir` above without its trailing `/.git`), and
     the branch (`git symbolic-ref --short -q HEAD`). Herdr links no PR, so
     find it with `gh pr list --head <branch> --state all --json
     number,url,state`.
     Then list the space's pinned tabs. `herdr-app ls` doesn't show pins. The
     `my-tabs` mod keeps them in `~/.config/herdr-app/shared.json` under
     `tabs.pinned`, a map of tab id to `true`, or to an object saying who and
     why when an agent pinned it with `herdr-pin`:
     `python3 -c "import json;p=json.load(open('$HOME/.config/herdr-app/shared.json')).get('tabs.pinned',{});print([t for t in '<space tab ids, space-separated>'.split() if p.get(t)])"`.
     A pinned tab is the user's guard against closing it. Herdr's own trash
     can refuses to delete a worktree with one, but `space.close` does not
     check, so this skill must. See § Pinned tabs.

   The name kept here is what restores the card if the close is refused.
2. **Mark the card.** Invoke the `change-workspace-name` skill to set the 🧹
   status (prepend 🧹 to the name, replacing any status emoji already there —
   never stack). It renames the Orca card or the Herdr space, whichever this
   is. Judge check 3 from the name captured in step 1, not from the card as it
   now reads. If the rename fails, note it and continue; the marking is
   cosmetic.
3. **Card status emoji**, as captured in step 1 (the vocabulary from
   `change-workspace-name`):
   - 🚧 (don't close) or 🚨 (dangerous to close) → not safe, full stop.
   - ✅🔒 (finished but can't close) → re-check the blocker instead of stopping.
     In Orca, read the `Blocked by:` line in the card's comment (the `comment`
     field of `orca worktree current --json`) and check that exact thing now:
     whether the other worktree still exists in `orca worktree list`, whether
     its terminal is still working, whether the process or container is still
     in use. A Herdr space has no comment, so there is never a recorded line
     there. With no line recorded, look for the blocker yourself: containers
     that mount this worktree's path (`docker ps`, then `docker inspect` for
     the mounts) and other worktrees' terminals whose output names this path.
     - Still there → not safe. Name the blocker and where it lives.
     - Done → unblock. Drop ✅🔒 from the name captured in step 1, remove the
       `Blocked by:` line from the Orca comment, and judge the remaining
       checks as if the card said 🏁. If the close is then refused for another
       reason, restore that unlocked name, not the old one. A server or
       container the blocker left running from this worktree does not keep
       the lock once nothing uses it, but name it in the verdict, because it
       outlives the close.
     - Cannot tell → not safe. Say which part could not be settled.
   - 🔄 (a recurring check is polling here) → not safe while it still runs.
   - 🏁 or 🧟 → an explicit signal the worktree is finished.
   - 🔍 or 👮 → a review worktree; decide from the remaining checks, above all
     whether the review chat (check 6) is still working.
   - No emoji → decide from the remaining checks.
4. **This chat.** Anything still in flight: a background agent, workflow, or
   task not yet finished; a promise not yet delivered ("I'll…"); an open
   question the user has not answered; a deliverable drafted but never posted
   when posting was the ask. A terminal state like "approved the PR",
   "merged", "sent the reply", "answer given" means the chat is done.
5. **Git state.** `git status --porcelain` for uncommitted or untracked work,
   and unpushed commits against the push target (`git log @{push}..HEAD`, or
   against `origin/<branch>` when `@{push}` is unset). Any of these → not
   safe. Note that `orca worktree rm` also tries to delete the local branch;
   Orca keeps branches it cannot prove merged, but do not lean on that.
6. **Other terminals of this worktree.** Read each one that is not this
   shell, and judge what it shows: another agent mid-task, a dev server, a
   long-running command still printing → not safe. An idle shell, a finished
   command, a dead pane → fine.
   - Orca: `orca terminal list --json`, keep only terminals of this worktree,
     and `orca terminal read` each one.
   - Herdr: every terminal in this space's tabs in `herdr-app ls`, read with
     `hc read <terminal> --lines 40` alongside its `status` there. Closing the
     space ends only the terminals it shows, while removing the folder
     strands everything else that runs from it, so also go through
     `hc ls --json`: a terminal whose `parent` is `$HC_TERMINAL_ID` dies with
     this session, and one in another space, or one no tab shows, that runs
     inside this worktree's path loses its folder. `cwd` there is the launch
     folder; `hc get <t>` gives the live one in `foreground.cwd`.
7. **Linked work.** Judge what is still owed *by this branch*, not what is
   owed to it. Local commits missing from the linked PR, CI red or still
   running, or a linked ticket that plainly expects more code from here → not
   safe. An open PR that is pushed, green, and merely unapproved, or one
   carrying review comments nobody has addressed yet → safe: both are the next
   chat's work, not this one's.

## Verdict

- **Not safe:** do not close. Restore the card to the exact name captured in
  step 1 (the same call the `change-workspace-name` skill uses: `orca worktree
  set` in Orca, `herdr-app do space.rename` in Herdr), so the 🧹 does not
  linger. A Herdr space whose captured name is just the worktree folder's
  name was never named: restore it with `--name ""` so it keeps following
  the folder. Then report, briefly, exactly what is unfinished and where (which
  check, which tab, which file), and stop. Do not ask "close anyway?"; the user
  will say so if they mean it.
- **User overrides** ("close anyway", "I don't care, close it"): skip the
  verdict but still state in one line what is being abandoned, then close. No
  restore needed; the card disappears with the worktree.
- **Safe:** close without asking. That is the point of having checked.

When genuinely unsure, treat it as not safe. A wrong "not safe" costs a
re-run; a wrong "safe" costs work.

### Pinned tabs

Herdr only. When check 1 found pinned tabs in the space, still run every check
and give the verdict.

- **Not safe:** the normal not-safe report. Name the pinned tabs in one line
  at the end. Do not ask about them, since the worktree stays anyway.
- **Safe:** do not close yet. Give the verdict first, so it is on screen
  whatever the answer is. Then ask with `AskUserQuestion`: "<tab names> <is or
  are> pinned in this space. Remove the pins and close the worktree?" Offer
  two options: **Unpin and close** / **Keep it**.
  - **Unpin and close:** run `herdr-app do "my-tabs.unpin-sure:<tab id>"` for
    each pinned tab. It removes the pin whoever set it, by hand or an agent
    with `herdr-pin`; `my-tabs.pin` would only toggle a hand-set pin, and on
    an agent's pin it opens a confirm dialog instead. Run the pin check from
    check 1 again, and go ahead only when it prints `[]`. Then close as
    § Closing says. If any tab is still pinned, restore the name captured in
    step 1, report which tab is still pinned, and stop.
  - **Keep it:** restore the space name captured in step 1, the same way as
    for not safe, and stop.

A "close anyway" override skips the verdict, not this question. Never remove a
pin without that yes, and never close the space over a pin.

## Closing

Print the verdict first — one or two lines saying what was checked and why it
is safe — **before** running the command, because the command ends this
terminal and nothing written after it will be read.

### Orca

```text
orca worktree rm --worktree current --json
```

If it refuses because other terminals are live and check 6 judged them idle,
`orca terminal stop` for this worktree and retry once. On any other error,
report the exact error and stop; do not fall back to `git worktree remove` or
to editing Orca state by hand.

### Herdr

One command, with the paths and ids from check 1:

```text
git -C <main checkout> worktree remove <worktree path> && herdr-app do space.close --id <space id> --confirmed true
```

It is one command because the folder this shell sits in is gone after the
first half, and because the second half ends this terminal. The worktree goes
first so that a git refusal leaves the session alive to report it. Never
`--force` the removal: git refusing a dirty worktree is the last safety net.
The local branch stays, the way Herdr's own "Remove worktree" leaves it.

If `git worktree remove` fails, the space has not closed: restore the space
name captured in step 1, report the exact error, and stop. Do not retry with
`--force`, do not `rm -rf` the folder, and do not close the space without the
worktree.

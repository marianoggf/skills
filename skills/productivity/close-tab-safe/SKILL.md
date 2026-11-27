---
name: close-tab-safe
description: >-
  Close one terminal tab, in Orca or in Herdr, this session's own by default,
  after judging that nothing ongoing or important would be lost: work still in
  flight in this chat, a process running in the tab's other panes, something
  another tab of the same worktree or space depends on, or output the user
  still has to read. Use on the literal string "/close-tab-safe", and also on
  plain-language asks to close this tab, pane, terminal or session. The
  worktree, the card or space, the branch and the working tree all survive;
  only the tab and its processes die. An ask about the workspace, worktree,
  card or space is close-worktree-safe, not this skill.
---

# Close tab, safely

Close the tab this session runs in, but only after checking that nothing
unfinished dies with it. The check is the point of the skill: use judgment, not
a checklist tick.

A tab close is much cheaper than a worktree close, and the checks follow that.
What survives: the worktree, the card, the branch, every committed and
uncommitted change, every other tab. What dies: the processes in this tab's
panes, this agent session as a live thing, whatever it was still going to do,
and the scrollback as anyone would actually read it. Nothing here is recovered
by `claude --resume` in a way the user would call recovery, so do not lean on
it.

**Uncommitted work is not a reason to refuse.** The files stay on disk in the
worktree, and Mariano reads the local diff before committing on purpose. Say
what is uncommitted in the report; do not hold the tab open for it.

## Host

The checks and the verdict are the same everywhere; only the commands differ.
Pick the host once, at the start:

- **Herdr** when `$HC_TERMINAL_ID` is set. The tab is the one in `herdr-app ls`
  whose `terminals[]` list a `terminal` equal to `$HC_TERMINAL_ID`, and its
  space is the "card". A terminal no tab lists is a hidden hc terminal (a
  background child), which has no tab to close: report that and stop.
- **Orca** when `$ORCA_TERMINAL_HANDLE` and `$ORCA_TAB_ID` are set. The tab is
  the one whose handle is `$ORCA_TERMINAL_HANDLE` and whose tab is
  `$ORCA_TAB_ID`.
- **Neither** → this is not a tab either host manages. Report that and stop.

Each check below gives the Orca command first and the Herdr one after it.

## Scope

The current tab by default.

A different tab only when the user names it, and then check 4 alone decides,
since there is no chat of yours to read: its panes must look idle, and if any of
them shows an agent mid-task, refuse and name it.

Never close a whole worktree or space from here: not
`orca terminal close --worktree ... --all`, not `orca worktree rm`, not
`herdr-app do space.close`, not `git worktree remove`. If the ask turns out to
be about the workspace rather than the tab, hand over to `close-worktree-safe`
and let it run its own checks, unless that skill is what handed over here
because there was no worktree to close. Then the tab is the whole job.

## Checks, in order

1. **Identify the tab.**
   - Orca: `orca terminal list --worktree current --json
     --include-visual-layouts`. Every terminal carrying `$ORCA_TAB_ID` in
     `tabId` is a pane of this tab; the others are the worktree's other tabs.
     Keep the tab's exact title from `visualLayouts[].root.tabs[]`. The `✳`/`◐`
     glyphs on a pane title are Orca's own agent-status marks, not part of the
     title.
   - Herdr: `herdr-app ls`. The tab holding `$HC_TERMINAL_ID` is this tab:
     keep its `id`, its exact `name`, and its space's `id`. Every other entry
     in its `terminals[]` is a pane of this tab (each has a `pane` id); the
     space's other `tabs[]` are the other tabs.
     Then check whether the tab is pinned:
     `python3 -c "import json;print(json.load(open('$HOME/.config/herdr-app/shared.json')).get('tabs.pinned',{}).get('<tab id>',False))"`.
     `herdr-app ls` does not show pins. The `my-tabs` mod keeps them in
     `shared.json` under `tabs.pinned`, and it refuses to close a pinned tab:
     `my-tabs.close` still answers `{"ok": true}`, shows an "is pinned" toast,
     and leaves the tab open. So a pinned tab is never closed without first
     asking whether to remove the pin. See § Pinned tab.

   The title captured here is what gets restored if the close is refused.
2. **Mark the tab, never the card.**
   - Orca: `orca terminal rename --terminal $ORCA_TERMINAL_HANDLE --title
     "🧹 <title>"`.
   - Herdr: `herdr-app do tab.rename --id <tab id> --name "🧹 <name>"`. The
     `my-tabs` mod names tabs after their agent's conversation, but it leaves
     a name it did not give alone, so the mark sticks.

   The card (Orca) or space (Herdr) belongs to the whole worktree and other
   tabs share it: do not touch it, and do not invoke `change-workspace-name`. A
   rename that fails is noted and ignored; the mark is cosmetic.
3. **This chat.** Anything still in flight: a background agent, workflow, task
   or `run_in_background` command not yet finished; a `/loop`, scheduled
   wakeup, cron or artifact watch armed from here, which dies unannounced with
   the tab; a promise not yet delivered ("I'll…"); an open question the user
   has not answered; a deliverable drafted but never posted when posting was
   the ask. A terminal state — answer given, PR pushed, reply sent — means the
   chat is done. In Herdr, also every terminal in `hc ls --json` whose
   `parent` is `$HC_TERMINAL_ID`: hc ends a session's children with it, so one
   still working is work in flight here even though no tab shows it.
4. **This tab's other panes.** A split pane is part of the tab and dies with
   it. Read each pane other than this one:
   - Orca: `orca terminal read --terminal <handle> --screen`.
   - Herdr: `hc read <terminal> --lines 40`, alongside its `status` in
     `herdr-app ls` (`idle`, `working`, `done`, `blocked`). A working agent's
     read returns only its screen, which is enough to judge.

   Another agent mid-task, a dev server, a long command still printing → not
   safe. An idle shell, a finished command, a dead pane → fine.
5. **The other tabs of the worktree or space.** They survive, so the question
   is not whether they are busy but whether they need *this* tab. Read them the
   same way and look for: an agent that is waiting on a handoff from here, a
   command that talks to a server this tab is running, a relay this session
   was one leg of. Any of those → not safe, and name the tab. Otherwise a busy
   neighbour is no reason to keep this tab open.
6. **What only lives here.** Whatever the user still has to read and cannot get
   anywhere else: findings, a decision and its reasoning, a diff nobody has
   explained yet, a command handed back for them to run. It does not block the
   close; it goes in the report, in full, because the report is the handoff and
   the scrollback is not.
7. **Is this the last tab?** When no other tab of the worktree or space
   survives this close, say so. In Herdr the space then stays on an empty tab
   (the `my-tabs` mod keeps it), and the worktree stays on disk. If the
   worktree's work is finished too, the right skill is `close-worktree-safe`:
   offer it in one line and let the user choose. Never run it on your own;
   closing a tab is not authorization to remove a worktree.
8. **Git mid-operation.** Only this one: a rebase, merge, bisect or cherry-pick
   in progress in this worktree, or an `index.lock` left by a command running
   in a pane. Killing the tab there leaves the repo in a state the next session
   has to clean up. Not safe until it finishes or is reported. Uncommitted
   changes, untracked files and unpushed commits do not block anything — check
   6 covers them.

## Verdict

- **Not safe:** do not close. Restore the tab title captured in check 1 with
  the same rename call as check 2, so the 🧹 does not linger. Report exactly
  what is unfinished and where — which check, which pane, which tab — and
  stop. Do not ask "close anyway?"; the user will say so if they mean it.
- **User overrides** ("close it anyway", "I don't care"): skip the verdict, but
  still state in one line what is being abandoned, then close.
- **Safe:** close without asking. That is the point of having checked.

When genuinely unsure, treat it as not safe. A wrong "not safe" costs a re-run;
a wrong "safe" kills work.

### Pinned tab

Herdr only. When check 1 found the tab pinned, still run every check and give
the verdict. Do not run the close command as is, because it would do nothing.

- **Not safe:** the normal not-safe report. Mention the pin in one line at the
  end. Do not ask about it, since the tab stays open anyway.
- **Safe:** give the report first, including check 6's handoff, so it is on
  screen whatever the answer is. Then ask with `AskUserQuestion`: "This tab is
  pinned, so Herdr won't close it. Remove the pin and close it?" Offer two
  options: **Unpin and close** / **Keep it open**.
  - **Unpin and close:** run `herdr-app do "my-tabs.unpin-sure:<tab id>"`. It
    removes the pin whoever set it, by hand or an agent with `herdr-pin`;
    `my-tabs.pin` would only toggle a hand-set pin, and on an agent's pin it
    opens a confirm dialog instead. Run the pin check from check 1 again, and
    go ahead only when it prints `False`. Then close it as § Closing says. If
    the tab is still pinned, report that and stop.
  - **Keep it open:** restore the title captured in check 1 and stop.

Never remove the pin without that yes. The pin is the user's own guard against
closing this tab.

## Closing

Print everything first — the verdict, and check 6's handoff in full — **before**
running the command, because the command ends this session and nothing written
after it will be read.

Orca:

```text
orca terminal close --terminal $ORCA_TERMINAL_HANDLE --tab
```

`--tab` closes the whole tab, panes included. Drop it to close only this pane
and leave the tab's other panes running.

Herdr:

```text
herdr-app do "my-tabs.close:<tab id>"
```

This is the same close as cmd-w: a tab with an agent in it is put away at once
and ends about 8 seconds later, with an Undo in the snackbar meanwhile, and a
last tab leaves its space on an empty tab instead of closing it. To close only
this pane and leave the tab's other panes running, use
`herdr-app do "my-tabs.pane-close:<pane id>"` with this terminal's `pane` from
check 1. Never fall back to a bare `tab.close`: on the last tab it closes the
whole space.

Closing only the pane is the right call when the user asked to close a split
rather than the tab, or when check 4 found a pane worth keeping and the user
said to go ahead anyway.

For a tab the user named instead of this one, close that tab's id or handle
instead; that does not end this session, so report after it and confirm the
tab is gone. In Orca, `orca terminal list --worktree current --json`. In Herdr,
use `herdr-app do "my-tabs.close-now:<tab id>"`, which skips the undo wait, and
then `herdr-app ls`.

In Herdr, `{"ok": true}` means only that the command ran, not that the tab
closed. A pinned tab answers the same way and stays open. That is why check 1
looks at the pin before anything gets closed.

On any error, report it exactly and stop. In Herdr, an `unknown command` error
means the `my-tabs` mod is not loaded. Do not kill the pty or the hc terminal
by hand, do not `orca terminal close --all` or `herdr-app do space.close`, and
do not retry with a wider command than the one that failed.

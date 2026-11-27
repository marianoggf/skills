---
name: hand-over
description: >
  One step to pass this session's work to a fresh agent: write a handoff
  document the way the `handoff` skill does, then open a new terminal tab in
  this same worktree (Herdr or Orca) running Claude with `/take-over <path>`,
  so the new agent reads it and carries on, and once it is running close this
  session's tab with `close-tab-safe`. Only on the literal string
  "/hand-over" typed in the message, never on intent or a similar-looking
  request.
argument-hint: "[what the next session should focus on]"
disable-model-invocation: true
---

# Hand over

Typing `/hand-over` is the whole ask, including closing this tab at the end through `close-tab-safe`. Do every step without asking.

## 1. Write the handoff

Read `~/.claude/skills/handoff/SKILL.md` and follow it exactly, with whatever
follows the token as the focus of the next session. Name the file
`handoff-<ticket or topic>-<short slug>.md` in `$TMPDIR`. In the document:

- Say who the next agent is ("You take over as the agent for X in
  `<worktree>`") and list the open items in the order to do them, marking any
  that need the user's yes before acting.
- Say what is uncommitted right now, exactly as `git status` and `git diff
  --stat` show it.
- Keep the "Suggested skills" section; `take-over` reads it.

## 2. Start the next agent

Open a new tab in this worktree whose first message is
`/take-over <absolute path of the document>`.

Name the tab so the user knows what it is doing from the tab bar alone, days
later, without opening it. At most about 40 characters, plain words, no ticket
numbers and no PR ids.

- Name the specific thing being worked on: the feature, screen or artifact,
  by the words the user uses for it. "Redeem at cart placement explainer
  page", "Cart widget before/after rename", "Cashback holdout end dialog".
- Throw away any name a stranger couldn't place: a generic verb plus a generic
  noun ("Update changes page", "Fix bug", "Address feedback"), a stage of the
  process ("Take over", "Handoff", "Continue", "Next steps", "Follow-ups"), or
  a word that only makes sense inside this conversation ("v2", "the HTML",
  "the page").
- Before using it, check: would this name still tell the user which tab is
  which if five other tabs in the same space were open? If not, make it more
  specific.

Below, `<name>` is that name.

- **Herdr** (`$HC_TERMINAL_ID` is set): find this space's id in `herdr-app ls`,
  the space whose tabs hold `$HC_TERMINAL_ID`, then
  `herdr-app do tab.new --space <id> --name "<name>" --folder <this worktree> --argv '["claude","--settings","/Users/mariano/.claude/auto-prompt.json"]' --task "/take-over <path>"`.
- **Orca** (`orca terminal list --worktree current` answers): `orca terminal
  create --worktree current --title "<name>" --command "claude --settings
  /Users/mariano/.claude/auto-prompt.json '/take-over <path>'" --focus`.
- Neither: print the command for the user to run
  (`claude "/take-over <path>"` in this worktree) and say why.

## 3. Make sure it started

Wait until the new agent is actually working on the document, checking every
few seconds for up to two minutes:

- Herdr: `hc ls --json`. The new terminal (the `terminal` id `tab.new` printed)
  shows `agent: claude-code` and `status: working`, or `done` with `turn` 1 or
  more. It must have no `parent` equal to `$HC_TERMINAL_ID`: Herdr ends a
  session's children with it, so a child would die with this tab. If it is a
  child, don't close this tab; say so instead.
- Orca: `orca terminal read --terminal <handle> --screen` shows Claude
  reading the handoff or working on it.

If it never starts, or stops on an error or a permission prompt, leave this tab
open and tell the user what the screen shows.

## 4. Reply, then close this tab

Reply in two lines: the document's path, and the name of the tab now
running the next agent. Then, with nothing else left to do here, invoke the `close-tab-safe`
skill for this session's own tab. It makes its own check and may decide not to
close (a dev server or another agent depending on this tab, for example); when
it declines, leave the tab open and add one line saying why.

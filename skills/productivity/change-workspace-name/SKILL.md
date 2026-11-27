---
name: change-workspace-name
description: >-
  Rename the current Orca workspace (worktree) card. Only on the literal
  string "/change-workspace-name" typed in the message, never on intent or a
  similar-looking request.
---

# Change workspace name

## Trigger

Use this skill if and only if the message contains the exact literal string "/change-workspace-name" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "rename this workspace", "change the card name", "cambiá el nombre del workspace", or a screenshot of the card must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

Standing exceptions: other skills (`close-worktree-safe`, `review-then-close`, `start-ticket` and others) invoke this one for their own status marks. Those count as the trigger.


Renames the Orca card for the worktree the shell is in. Nothing else: no branch
rename, no Linear title, no PR title.

## Arguments

Everything after the token is the new name, or an instruction about how to pick
it. Quotes are optional and are stripped.

If nothing follows the token, pick the name yourself. Do not ask and do not
offer options.

The name has to say what the worktree does, so that someone reading the card
list cold knows what is going on here without opening it. Do not lift the nouns
out of the branch or ticket title: "stripe card properties" or "checkout
webhook" is a topic, not a description, and tells the reader nothing. Look at
the ticket, the diff, and the git log, and write a short verb phrase for the
change itself: what gets added, fixed, moved, or removed, and to what. The name
always starts with the verb, so it reads as an action or a goal; a noun phrase
like "Card shape on StripeCard" is still a topic and is not acceptable.
Examples:

- "Give StripeCard the card shape"
- "Retry failed checkout webhooks"
- "Drop Postmark tables"
- "Expose billing address on customer API"

Three or four plain words, five at most, sentence case, no trailing period.
Cut articles and helper words first ("Drop Postmark tables", not "Drop the
unused Postmark tables"). No prefixes: no
ticket id, no phase number, no branch-style slug. If the worktree holds more
than one thing, name the main one; if it is a review or an investigation rather
than a change, say so ("Review Stripe checkout PR", "Find duplicate points
source").

## Status prefix

The name can carry one status emoji prepended to it. Nothing special means no
emoji at all:

- (no emoji) — nothing special, including a worktree that was just created
- 🚧 — don't close (DC)
- ✅🔒 — finished but can't close: the work here is done, and something else still depends on this worktree. The two characters are one status, never split
- 🚨 — dangerous to close
- 🧟 — ready to be deleted
- ⏸️ — paused: parked on purpose, to be picked up again later
- 🔄 — a recurring check is running here
- 🏁 — that recurring check is done
- 🧹 — close-worktree-safe is checking whether this worktree can close
- 🔍 — a review of my own PR runs here (set by review-then-close)
- 👮 — a review of someone else's PR runs here

When the arguments ask for a status instead of (or besides) a name — "DC",
"don't close", "dangerous", "clear status" — change only the prefix and keep the
rest of the name as it is: "DC"/"don't close" → 🚧,
"finished but can't close"/"done but locked"/"in use elsewhere" → ✅🔒,
"dangerous" → 🚨,
"ready to delete"/"zombie" → 🧟, "paused"/"parked"/"on hold" → ⏸️,
"resume"/"unpause" → remove the emoji, "looping"/"watching"/"waiting on a check" → 🔄,
"loop done"/"loop finished"/"it answered" → 🏁, "closing"/"close checks" → 🧹,
"review"/"reviewing" → 🔍 for my own PR and 👮 for someone else's,
"clear"/"normal" → remove the emoji. Never stack more than one status emoji;
✅🔒 is a single status, so it replaces any other prefix like one emoji does.

New worktrees get no emoji. Older cards may still carry 🌱, from when new
worktrees were marked with it: it is retired, so drop it whenever you rename one.

🔍 and 👮 are both reviews and differ only in whose PR it is: 🔍 for one of
mine, 👮 for one written by someone else, where I am the reviewer. Read the PR
author before choosing, do not guess from the worktree name.

✅🔒 differs from 🚧: 🚧 reads as work still going on here, while ✅🔒 says nothing
is left to do in this worktree and only something outside it keeps it open,
such as another worktree's session using a server that runs from here.

Setting ✅🔒 also records the blocker in the card's Orca comment, as one line
that starts with `Blocked by:` and names what depends on the worktree and how to
tell it is done. `close-worktree-safe` re-checks that line to decide whether
the lock still holds. Keep any other text already in the comment, and remove
only that line when the card leaves ✅🔒:

```text
ORCA worktree set --worktree active --comment "Blocked by: worktree review-pr-256 uses the Rails server that runs from here (container review-pr-14837-web-1); done when that worktree is gone." --json
```

If the arguments do not say what blocks the worktree, find it the way
`close-worktree-safe` does before writing the line; a lock with no recorded
blocker cannot be released safely.

⏸️ differs from 🚧 and 🧟: the worktree is safe to leave alone, is not being
worked on right now, and is not ready to be deleted.

🔄 and 🏁 are a pair: 🔄 goes on while a `/loop` or a cron check is polling for
something, and 🏁 replaces it the moment that check finds what it was waiting
for. Setting 🏁 says the answer arrived, not that the branch is finished.

🧹 is transient and normally set by the `close-worktree-safe` skill, which puts
it on before its safety checks and restores the previous name exactly when it
decides not to close. When the close goes through, the card disappears with the
worktree.

## What to run

### Inside Herdr

When `HC_TERMINAL_ID` is set, the shell is a Herdr terminal and the "card" is
the Herdr space that holds it, not an Orca card. Find that space in
`herdr-app ls` (the space whose tabs list a terminal equal to
`$HC_TERMINAL_ID`), note its current `name` as the old name, then:

```text
herdr-app do space.rename --id <space id> --name "<new name>"
```

To clear a status and go back to Herdr's own name (it follows the checkout
folder), rename to the name without its emoji, or to `""` when the name was
Herdr's to begin with. The `new-workspace` mod in `~/.config/herdr-app` names
the worktree spaces it creates `<folder>`.

### Inside Orca

Resolve the executable the way the `orca-cli` skill says (on macOS and inside
Orca terminals that is `orca`), then:

```text
ORCA worktree set --worktree active --display-name "<new name>" --json
```

`active` is the worktree enclosing the current shell, so run it from inside the
worktree being renamed. To rename a different one, pass its full id from
`ORCA worktree list --json` instead of `active`.

## Reply

One line: the old name and the new one. Read the old name from the command's own
response, not from memory.

If the command fails, report its exact error and stop. Do not fall back to
editing Orca state by hand.

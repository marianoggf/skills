---
name: squad-idea
description: >-
  Keep Mariano's list of ideas to improve his squad (process, rituals, tooling,
  ways of working, team health) in one local file and bring them back when it
  is time to act. "/squad-idea <idea>" adds one. "/squad-idea" alone or
  "/squad-idea list" shows the list. "/squad-idea review" picks the few that
  have waited longest, for a retro or a 1:1. "/squad-idea tried 3",
  "dropped 3 <why>", "proposed 3", "adopted 3" or "edit 3 …" change one. Also
  on plain asks like "squad idea: …", "save this as a squad idea" or "what
  squad ideas do I have". Writes only to /Users/mariano/Projects/squad-ideas.md.
  A pending task for himself is todo-list.
---

# Squad idea

A private list of ideas to improve the squad, kept in one local file:
`/Users/mariano/Projects/squad-ideas.md`. Nothing goes to Notion, snel, Slack,
Linear or any other service: Mariano chose a local file on purpose. Some ideas
are about people, so never paste the file's contents anywhere outside this
chat.

Adding must be fast: one write and one line of reply. Do not research, plan,
or improve the idea when adding it, and do not ask questions about it.

## Modes

Read what follows the command, or the plain-language ask:

- **Add.** Any text that is not one of the words below. The text is the idea.
- **List.** Nothing, `list`, or a question about what ideas there are.
  `list all` also shows adopted and dropped ones.
- **Review.** `review`, or "what should I bring to the retro / my 1:1".
- **Status.** `proposed`, `tried`, `adopted` or `dropped`, plus an entry
  number or words from its title, and an optional note ("dropped 3, nobody
  showed up").
- **Edit.** `edit` plus the entry and what changes.
- **Remove.** `remove` / `delete` plus the entry. Rare: `dropped` keeps the
  record of what was considered and why it did not stick, which is the point.

When the mode is unclear, list. When an entry reference matches more than one
entry, ask which before changing anything.

## The file

Create it on the first add if it is missing, starting with `# Squad ideas`
and a blank line. Entries are appended at the end, oldest first. Each gets the
next number, which never changes and is never reused, so "3" always means the
same idea:

```markdown
## 3. Pairing hour on Fridays

- **Added:** 2026-11-26
- **Status:** new
- **Evidence:** [#1972](https://github.com/smile-io/smile-shopify-app-extensions/pull/1972) sat 5 days without review

Why: reviews pile up on Friday afternoons and nobody pairs.

- 2026-12-03 → proposed: raised in retro, team wants to try it.
- 2026-12-17 → dropped: two sessions, nobody came.
```

- **Title.** The idea in Mariano's words, shortened to one line. Never
  grander than what he said.
- **Status.** One of `new`, `proposed` (raised with the squad or his lead),
  `tried`, `adopted`, `dropped`.
- **Evidence.** Only when the idea came from something concrete in the
  conversation or he pointed at it: a PR, a ticket, an incident, a thread.
  Link it, one line per item. Leave the line out otherwise. Link Linear ids
  and PRs as his global rules say.
- **Why.** Only what he said, or what the moment it came from makes plain.
  One or two lines. Leave it out rather than invent a reason.
- **History.** Each status change appends a dated line at the bottom of the
  entry, with his note when he gave one. For `dropped`, the reason is the most
  useful thing in the file: if he gives none, write the line without one,
  never a guessed one.

Write in the language he used for the idea.

## Add

Append the entry with status `new` and reply with one line:
`Saved #3: Pairing hour on Fridays.`

If a new idea looks like an existing entry (same problem, different words),
still save it, and add to the reply: `Similar to #1 (Review rotation).` A
problem that keeps coming back is worth knowing about.

## List

A table, in file order, of the entries that are not `adopted` or `dropped`,
then one line counting the hidden ones (`+ 2 adopted, 3 dropped`).

```markdown
| # | Idea | Status | Added |
| - | ---- | ------ | ----- |
| 1 | Pairing hour on Fridays | new | 2026-11-26 |
```

An empty list is one line saying so.

## Review

Pick at most three entries, in this order: `new` ones that have waited
longest, then `proposed` ones with no change in over three weeks, then `tried`
ones still waiting for a keep-or-drop decision. Show them as the list table,
then each one's Why and Evidence underneath. No recommendation of what to do
with them. Say "Nothing waiting." when there is none.

## Status, edit, remove

Change only that entry: the status line plus a dated history line for a status
change, the asked-for part for an edit, the whole entry for a removal (the
file is not in git, so be sure first). Leave every other entry exactly as it
was. Reply in one line saying what changed.

## What not to do

- Do not add ideas he did not state, however obvious.
- Do not attach advice, next steps or a plan to an entry or a reply.
- Do not re-sort, renumber or tidy other entries.
- Do not open a ticket, post a message, or set a reminder from here.

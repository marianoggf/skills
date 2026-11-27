---
name: todo-list
description: >-
  Keep the user's list of pending things and read it back to them, all from
  one command; what follows it picks the operation. "/todo-list" alone, or a
  question like "what do I have pending", shows the list. "/todo-list agregá
  …", "add this to my todos", "don't let me forget this", "note this down for
  later" or "put this on my list" adds an entry. "cambiá …" edits one.
  "borrá …", "sacá …" or "ya hice …" removes one. An entry is pending by being
  in the list: what is done or no longer wanted is deleted, never marked done.
  Writes to the repo's own todo file when the repo has one, otherwise to the
  personal list at /Users/mariano/Projects/personal-todo.MD. When an entry
  comes with a day to be notified ("avisame el 19"), it also sets a Google
  Calendar reminder for that day.
---

# Todo list

The list is written for agents, not for the user. Each entry has a short title
the user recognises and a description that a future agent reads to give the
user the best possible answer when they ask what is pending. The user reads
only what the agent tells them, so the description can be as long as the
context needs, and the answer to the user stays short.

## Four modes

Read what follows the command, or the plain-language ask, and pick one:

- **List.** Nothing after the command, "list", or a question about what is
  pending.
- **Add.** A verb that adds: "agregá", "anotá", "add", "remind me about this
  later", "put this on my list".
- **Edit.** A verb that changes an entry: "cambiá", "editá", "actualizá".
- **Remove.** A verb that deletes ("borrá", "sacá", "eliminá"), or a statement
  that the entry is done or no longer wanted ("ya hice el 2", "lo de Ullas ya
  no me interesa").

Edit and remove name the entry by its number in this session's table or by
words from its title. When the reference matches more than one entry, ask
which before changing anything.

When the mode is unclear, list. It changes nothing, and the user can still say
what to do.

## Where the list is

1. **A todo file in the repo you are working in wins.** Check the working
   directory's repo root for a file named `TODO.md`, `TODOS.md`, `todo.md`, or
   `NOTES.md`, in any case. If one is there, the user made it for this piece of
   work, so the entry belongs with it. It is the user's own file: match the
   format it already has and do not convert it to the one below.
2. **Otherwise use the personal list**, `/Users/mariano/Projects/personal-todo.MD`.
   This is the default, and today it is the usual answer: no repo under
   `/Users/mariano/Projects/` has its own todo file. Note the extension is
   upper-case `.MD`, which is how the user named it.
3. **Never create a todo file in a repo.** A repo with none is the signal to use
   the personal list, not to start one. Create a repo todo file only when the user
   asks for one by name.

## The entry format

Entries are appended to the end of the file, so the order is the order things
were added in. Each is a level-two heading, two or three metadata lines, and a
free description:

```markdown
## <title>

- **Agregado:** 2026-10-29
- **Revisado:** 2026-10-29
- **Aviso:** 2026-11-19 09:00, Google Calendar (event <id>)

<description>
```

There is no status line. Every entry in the file is pending; one that is done
or no longer wanted is removed.

- **Title.** One line, what the user said, naming the repo, ticket, person or PR
  it is about. "Fix the search" is useless. "smile-internal: three list pages
  need 3 characters before they search" is not. Link a Linear id as
  `[ACT-1234](https://linear.app/smile/issue/ACT-1234)`.
- **Agregado.** The day the entry was added. Leave the line out when it is not
  known, never guess it.
- **Revisado.** The last day an agent checked the facts in the description.
  Listing reads it to know how stale they are.
- **Aviso.** Only when the entry has a reminder set (see "Reminders" below):
  the date and time, and where the reminder lives, as Google Calendar with the
  event id. Removing the entry reads it.
- **Description.** Free, and owned by agents. Write whatever lets an agent with
  none of today's context answer well a month from now. What usually earns its
  place, as bold lead-ins rather than subheadings:
  - **Contexto.** What happened and why it matters, with links to the ticket,
    PR, thread or file, and what was verified and when.
  - **Al recordar, verificar.** The facts that can change and how to check them
    (a ticket's last comment, whether a PR merged, whether a metric has data).
    This is what keeps an entry from going stale unnoticed.

  No recommendation and no suggested next step: the entry says what the item
  is and where it stands, and the user decides what to do.

Check every factual claim before writing it. When one rests on an inference
(an integration setting you could not see), say so in the same sentence.

The file is in Spanish today. Write entries in the language the file already
uses.

## Adding an entry

1. **Find out enough to write the description.** Read the ticket, PR, thread
   or file the item is about, then what surrounds it: linked tickets, open PRs
   in the same area, the integrations involved. Scale it to the weight the
   user gave the item. A small item gets a short description. Do not do the
   work itself: no reply posted, no ticket opened, no code changed.
2. **Append the entry** in the format above, with today's date in `Agregado`
   and `Revisado`. A deadline the user named ("before Friday") goes in the
   title.
3. **When the user named a day to be reminded** ("avisame el 19", "en dos
   semanas"), set a reminder for that day (see "Reminders" below) with a
   one-line text: the entry's title, shortened, and the path of the list.
   Write it in the `Aviso` line. A deadline is not a reminder: "before Friday"
   alone sets none.
4. **Say which file it went to and its title, in one line**, plus where the
   reminder went when there is one. Do not print the entry back.

If the item clearly deserves a Linear ticket, say so in one sentence and let the
user decide.

## Listing

1. **Read the list.** Every entry in it is pending.
2. **Run the checks** each description lists under "Al recordar, verificar"
   when they are cheap: a Linear read, a `gh pr view`, a metric query. When a
   check changes the picture, add a dated line to the description saying what
   it found, and update `Revisado`.
3. **Answer with a table and nothing else.** Two columns, headers in the
   user's language:
   - **`#`.** 1, 2, 3, in file order. The user refers to entries by this
     number for the rest of the session ("borrá el 2"), so an entry keeps its
     number for the whole session: removing one does not renumber the others,
     and a new entry takes the next number.
   - **Pendiente.** The title, shortened, plus the current state when a check
     found it, and the reminder date when the entry has an `Aviso`. When a
     check shows the entry is already done or no longer makes sense, say so
     here. Do not remove it yourself.

   No context dump and no suggestion; the user asks when they want more.

```markdown
| # | Pendiente |
| - | --------- |
| 1 | Responderle a MX en [ACT-2149](https://linear.app/smile/issue/ACT-2149): sigue sin respuesta |
| 2 | smile-admin: qué de `smile-admin-practices-review` les sirve a los demás: parece hecho, el PR [#10695](https://github.com/smile-io/smile-admin/pull/10695) de Vlad ya lo cubre |
```

An empty list is one line saying so, not an empty table.

## Editing an entry

Change only what the user asked for: the title, a part of the description, the
reminder day. Update `Revisado`. When the reminder day changes, set the new one,
remove the old one (see "Reminders" below), and rewrite the `Aviso` line. Say
what changed in one line.

## Removing an entry

1. **Delete the whole entry**: from its heading through the line before the
   next level-two heading, or the end of the file. Leave everything else in the
   file exactly as it was.
2. **When it had an `Aviso` line**, the reminder would still fire for an entry
   that no longer exists. Remove it (see "Reminders" below). An older `Aviso`
   that says Slack `/remind` cannot be removed from here: tell the user to
   delete it in Slack with `/remind list`.
3. **Say which titles were removed, in one line**, and which reminders went with
   them.

Nothing can be recovered afterwards: the personal list is not in git. So be sure
of the entry before deleting, and ask when the reference is ambiguous.

## Reminders

A Google Calendar event on the user's calendar, made with `create_event` from
the Google Calendar MCP:

- `summary`: the one-line text. `description`: more context, when there is any.
- `startTime`: the day, local, with no offset (`2026-11-19T09:00:00`). 9am
  when only a day was given. Turn a relative day ("en dos semanas") into a
  date from today first. Leave `timeZone` unset.
- `endTime`: 15 minutes later.
- `overrideReminders`: `[{"method": "popup", "minutes": 0}]`, so the
  notification fires at the start.

Keep the event id from the result for the `Aviso` line. To remove it, call
`delete_event` with that id.

## What not to do

- Do not reword the title into something more ambitious than what they said.
- Do not add a recommendation, a suggestion or a next step to an entry or to
  the table.
- Do not add neighbouring entries they did not ask for, however obvious.
- Do not re-sort, regroup, or tidy other entries while you are in there.
  Updating an entry's description and `Revisado` after a listing check is the
  one exception.
- Do not remove an entry the user did not name, even when a check shows it is
  done. Say in the table that it looks done instead.
- Do not mark an entry done or keep a finished one around. There is no done
  state.
- Do not open a Linear ticket.

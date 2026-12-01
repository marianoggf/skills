---
name: vacations-todo-list
description: >-
  Keep the user's list of things to do before and during the vacations and
  read it back, all from one command; what follows it picks the operation.
  "/vacations-todo-list" alone, or a question like "qué me falta para las
  vacaciones", shows the list. "/vacations-todo-list agregá …", "anotá para el
  viaje …" or "add this to my vacations list" adds an entry. "cambiá …" edits
  one. "borrá …", "sacá …" or "ya hice …" removes one. An entry is pending by
  being in the list: what is done or no longer wanted is deleted, never marked
  done. Always writes to /Users/mariano/Projects/vacations-todo.MD, never to a
  repo and never to the work todo list. When an entry comes with a day to be
  notified ("avisame el 19"), it also sets a Google Calendar reminder for that
  day when a calendar connector is available.
---

# Vacations todo list

A personal list for the vacations: things to book, buy, pack, pay, renew or
sort out before leaving, and things to do while away. It has nothing to do
with work. No repo, ticket, PR, Slack channel or work tool belongs in it, and
nothing from it goes to a work tool.

The list is written for agents, not for the user. Each entry has a short title
the user recognises and a description that a future agent reads to give the
user the best possible answer when they ask what is pending. The user reads
only what the agent tells them, so the description can be as long as the
context needs, and the answer to the user stays short.

## Four modes

Read what follows the command, or the plain-language ask, and pick one:

- **List.** Nothing after the command, "list", or a question about what is
  pending for the vacations.
- **Add.** A verb that adds: "agregá", "anotá", "add", "que no me olvide de",
  "put this on my vacations list".
- **Edit.** A verb that changes an entry: "cambiá", "editá", "actualizá".
- **Remove.** A verb that deletes ("borrá", "sacá", "eliminá"), or a statement
  that the entry is done or no longer wanted ("ya hice el 2", "ya saqué el
  seguro", "lo del auto ya no va").

Edit and remove name the entry by its number in this session's table or by
words from its title. When the reference matches more than one entry, ask
which before changing anything.

When the mode is unclear, list. It changes nothing, and the user can still say
what to do.

## Where the list is

Always `/Users/mariano/Projects/vacations-todo.MD` (upper-case `.MD`), from
any directory and any Claude account. Ignore todo files in the repo you are
in, and never touch the work list (`personal-todo.MD`): an item said through
this command goes here even when the session is in a work repo.

When the file does not exist yet, create it on the first add, starting with
`# Vacaciones` and a blank line. Listing a missing file is an empty list.

## The entry format

Entries are appended to the end of the file, so the order is the order things
were added in. Each is a level-two heading, two or three metadata lines, and a
free description:

```markdown
## <title>

- **Agregado:** 2026-12-01
- **Revisado:** 2026-12-01
- **Aviso:** 2026-12-19 09:00, Google Calendar (event <id>)

<description>
```

There is no status line. Every entry in the file is pending; one that is done
or no longer wanted is removed.

- **Title.** One line, what the user said, concrete enough to act on: "Seguro
  de viaje para los dos, antes del 15" rather than "Seguro". A deadline the
  user named goes in the title.
- **Agregado.** The day the entry was added. Leave the line out when it is not
  known, never guess it.
- **Revisado.** The last day an agent checked the facts in the description.
- **Aviso.** Only when the entry has a reminder set (see "Reminders" below):
  the date and time, and where the reminder lives. Removing the entry reads it.
- **Description.** Free, and owned by agents. Write what lets an agent with
  none of today's context answer well weeks later, as bold lead-ins rather
  than subheadings:
  - **Contexto.** What it is and why: who it is for, where, the dates, a
    link to the booking, store or page the user mentioned, what was checked
    and when.
  - **Al recordar, verificar.** The facts that can change and how to check
    them (a price, an opening date, a booking confirmation email), when there
    is a cheap way to check them.

  No recommendation and no suggested next step: the entry says what the item
  is and where it stands, and the user decides what to do.

Do not make up facts. Write only what the user said or what you checked, and
when a claim rests on an inference, say so in the same sentence. The file is
in Spanish; write entries in the language the file already uses.

## Adding an entry

1. **Write the description from what the user said.** Look something up only
   when it is cheap and clearly useful (an opening date, a link the user
   named). Scale it to the weight the user gave the item: a small item gets a
   one-line description. Do not do the item itself: no booking, no purchase,
   no message sent.
2. **Append the entry** in the format above, with today's date in `Agregado`
   and `Revisado`.
3. **When the user named a day to be reminded** ("avisame el 19", "en dos
   semanas"), set a reminder for that day (see "Reminders" below) with a
   one-line text: the entry's title, shortened. Write it in the `Aviso` line.
   A deadline is not a reminder: "antes del 15" alone sets none.
4. **Say the title in one line**, plus where the reminder went when there is
   one. Do not print the entry back.

## Listing

1. **Read the list.** Every entry in it is pending.
2. **Run the checks** a description lists under "Al recordar, verificar" when
   they are cheap. When a check changes the picture, add a dated line to the
   description saying what it found, and update `Revisado`.
3. **Answer with a table and nothing else.** Two columns, headers in the
   user's language:
   - **`#`.** 1, 2, 3, in file order. The user refers to entries by this
     number for the rest of the session ("borrá el 2"), so an entry keeps its
     number for the whole session: removing one does not renumber the others,
     and a new entry takes the next number.
   - **Pendiente.** The title, shortened, plus the current state when a check
     found it, and the reminder date when the entry has an `Aviso`. When a
     check shows the entry is already done, say so here. Do not remove it
     yourself.

   No context dump and no suggestion; the user asks when they want more.

```markdown
| # | Pendiente |
| - | --------- |
| 1 | Seguro de viaje para los dos, antes del 15 |
| 2 | Comprar adaptador de enchufe: aviso el 12/12 |
```

An empty list is one line saying so, not an empty table.

## Editing an entry

Change only what the user asked for: the title, a part of the description, the
reminder day. Update `Revisado`. When the reminder day changes, set the new one,
remove the old one, and rewrite the `Aviso` line. Say what changed in one line.

## Removing an entry

1. **Delete the whole entry**: from its heading through the line before the
   next level-two heading, or the end of the file. Leave everything else in the
   file exactly as it was.
2. **When it had an `Aviso` line**, remove that reminder too, so it does not
   fire for an entry that no longer exists.
3. **Say which titles were removed, in one line**, and which reminders went with
   them.

Nothing can be recovered afterwards: the list is not in git. So be sure of the
entry before deleting, and ask when the reference is ambiguous.

## Reminders

A Google Calendar event, made with `create_event` from a Google Calendar
connector, when the session has one:

- `summary`: the one-line text, starting with "Vacaciones: ". `description`:
  more context, when there is any.
- `startTime`: the day, local, with no offset (`2026-12-19T09:00:00`). 9am
  when only a day was given. Turn a relative day ("en dos semanas") into a
  date from today first. Leave `timeZone` unset.
- `endTime`: 15 minutes later.
- `overrideReminders`: `[{"method": "popup", "minutes": 0}]`, so the
  notification fires at the start.

Write the calendar's account in the `Aviso` line along with the event id
(`Google Calendar <email> (event <id>)`), since each Claude account may reach
a different calendar. To remove it, call `delete_event` with that id from a
session connected to that same calendar; when this session reaches a
different one, tell the user to delete the event by hand and name its day.

When the session has no calendar connector, still add the entry, leave the
`Aviso` line out, and say in one line that the reminder could not be set.
Never fall back to a work tool (Slack, Linear) for a reminder.

## What not to do

- Do not reword the title into something more ambitious than what they said.
- Do not add a recommendation, a suggestion or a next step to an entry or to
  the table.
- Do not add neighbouring entries they did not ask for, however obvious (a
  packing list nobody asked for, "y también el pasaporte").
- Do not re-sort, regroup, or tidy other entries while you are in there.
  Updating an entry's description and `Revisado` after a listing check is the
  one exception.
- Do not remove an entry the user did not name, even when a check shows it is
  done. Say in the table that it looks done instead.
- Do not book, buy, pay or send anything on an entry's behalf.
- Do not write anything about work in this list, or anything from it to a
  work tool.

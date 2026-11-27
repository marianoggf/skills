---
name: save-learning
description: >-
  Save an idea, insight or lesson to Mariano's personal learning library at
  ~/learning/, one folder per topic. "/save-learning <idea>" saves one;
  "/save-learning" alone asks which topic to open, one option per folder. Also on plain asks like "save this
  idea", "add this to my learning", "guardá esto en learning", "anotá esto
  que aprendí", or "save what X said about Y". Each topic folder has notes.md
  (the dated entries, the source of truth) and index.html (a readable page
  rebuilt from them). Never publishes anything.
---

# Save learning

The library lives at `~/learning/`. Each topic is a folder named in kebab-case
English (`making-agents-smarter`, `rails-performance`), and holds:

- `notes.md`: the topic's title, a one-line description, then dated entries,
  newest last. This is the source of truth. Entries are only added or edited,
  never thrown away unless Mariano asks.
- `index.html`: a page for reading the topic, rebuilt from `notes.md` every
  time an entry is saved.

`~/learning/README.md` lists every topic with a one-line description.
Create it when it's missing and keep it current.

## Saving an idea

1. **Pick the topic.** List `~/learning/*/` and read the top of each
   `notes.md`. Use an existing topic when the idea plainly belongs there. Make
   a new one only when nothing fits, and say in one line that you did.
   Judge the fit by what the idea is about, the way Mariano would name it,
   not by some lesson you can draw from it. Almost any story about using AI
   teaches something about prompting or context, and that general lesson
   doesn't make it fit an agents topic: redesigning a room from photos and
   measurements is its own idea, not an entry in "making agents smarter".
   Use an existing topic only when he would look for the idea there and it
   sits naturally next to the entries already in it. When it's a stretch,
   make a new topic.
2. **Work out the idea and fill it in.** Mariano writes quickly and in
   fragments. Write the entry as he would want to read it in six months:
   - a heading `## YYYY-MM-DD · <short title>` (today's date, absolute)
   - `Source:` who or where it came from: a person, a call (with the Blixel
     transcript id and time when it came from a call), a link, a PR, or "my own
     idea"
   - the idea as short bullets, with the *why* behind it, and the speaker's
     own words quoted when they make the point best
   - `**To try:**`, concrete next steps for his own setup, when there are any
   When the idea comes from a call or a chat, read the source (for Blixel,
   `blixel transcript export`) rather than working from memory. Mark anything
   you heard but couldn't make out ("name hard to hear").
3. **Check for duplicates.** When an earlier entry already says the same thing,
   add to it instead of writing a new one.
4. **Rebuild `index.html`** from the whole `notes.md`, in the style of the
   existing pages (see `~/learning/making-agents-smarter/index.html` for the
   reference: a single file with inline CSS, light and dark mode, readable on a
   phone, no external scripts). Group by theme rather than by date when the
   topic has grown, and keep a "To try" section at the end.
5. **Update `README.md`** when a topic is new or its description changed.
6. Reply in one or two lines with what was saved and the path to the page.

## Opening a topic

When the skill is called without an idea to add or update (`/save-learning`
alone, "what have I saved", "show me my learning"), ask which one to open with
`AskUserQuestion`: one option per folder in `~/learning/`, labelled with the
topic's title, with its one-line description and entry count as the option's
description. Most recently changed first. `AskUserQuestion` takes at most four
options, so when there are more than four, show the four most recent and say in
the question that the rest can be typed as "Other" (list their names there).
Then open the chosen topic's `index.html` with `open` and reply with its path.
When `~/learning/` has no topics yet, say so instead of asking.

## Rules

- Everything stays local. Don't publish to snel, Artifacts or anywhere else
  unless Mariano asks, and then publish it restricted, since these are his own
  notes.
- Don't put secrets, customer data or anything private about other people in
  the notes.
- Write in English unless Mariano writes the idea in Spanish and wants it kept
  that way.

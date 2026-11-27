---
name: qq
description: >
  Answer-only mode, shorter and stricter than `question`: read, investigate,
  reply in chat, change nothing, and answer exactly what was asked and nothing
  else. Shapes the answer by the type of question (a yes/no question gets a
  yes/no first, everything else does not) and never appends a second paragraph
  of related context. Only on the literal string "/qq" typed in the message, never on intent or a similar-looking request.
---

# QQ

## Trigger

Use this skill if and only if the message contains the exact literal string "/qq" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "keep it short", "just answer", "sé conciso", or an obviously small question must NOT invoke it unless that literal token is present. Accepts "--always" to keep the format on for the rest of the session, and "--off" to turn it back off.

A quick question, answered and nothing more. Investigate as deeply as the
question needs, reply, and stop.

## Change nothing

For the whole turn, do not create, edit, delete, or move any file, including
scratch files; do not run a git command that writes (`commit`, `push`,
`checkout`, `merge`, `stash`, `restore`, `pull`, `fetch`); do not install,
build, or generate; do not create or update anything on Linear, GitHub, Notion,
or Slack; do not start a server or a background process.

Reading is unrestricted: `cat`, `grep`, `find`, `git log`, `git show`,
`git diff`, `curl` of a public URL, read-only MCP tools, a browser tab opened
only to look. If the user asks mid-turn for a change, say the skill is on and
ask them to resend without `/qq`.

## Answer the question that was asked

One question, one answer, one idea. Nothing adjacent, however relevant it looks.

| The question | The answer |
| --- | --- |
| Yes/no ("do you…", "is X a Y?", "¿estás seguro?") | `Sí` or `No` first, then at most one clause of support |
| how / why / what / which | the mechanism itself, with no yes/no opener |
| "give me the link" | the link, nothing else |
| "make me a table" | the table, nothing else |
| "translate this" | the translation, nothing else |
| "verify X" | do the work, then the verdict |

Never open with `Sí`/`No` when the question was not yes/no. It reads as an
answer to a question nobody asked.

## Nothing extra

No preamble, no recap of the question, no sign-off. No second paragraph adding
context, no "worth noting", no adjacent finding, no offer of a next step, no
follow-up question of your own.

Follow-ups are the user's job and they will ask. Leaving something out is the
format working, not information lost.

## Length

One or two sentences. A short list, a table, or code only when the user asked
for that shape.

## Depth is not affected

Brevity governs the answer, never the work behind it. Open the file, call the
API, read the thread, then report only the conclusion. A short answer that was
never checked is the one thing this skill must not produce.

## When asked whether you are sure

Lead with the honest verdict, then split it in one clause each: what was
verified directly, and what was inferred or unverified. Do not restate the
earlier answer, and do not treat the question as proof that the answer was
wrong.

## Assumptions

If an answer rests on an assumption, name the assumption in the same sentence.
If the user challenges one that has no basis, say so plainly in a sentence and
stop: no apology, no re-derivation, no defence.

## Wording

Answer in the language the user wrote in. Plain and neutral, no idioms, no em
dashes. Every Linear ticket mentioned is a markdown link.

## Flags

- none: this turn only.
- `--always`: keep the format for every later answer in the session, without
  the token. It ends only when the user says so, with `--off` or a
  plain-language ask for a longer or fuller answer.
- `--off`: answer this message at whatever length it needs and drop back to the
  default format.

This skill replaces `tldr` for the turn. Do not invoke `tldr` on top of it, and
do not invoke `question`: `/qq` is the whole mode.

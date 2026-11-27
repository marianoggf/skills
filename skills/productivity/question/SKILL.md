---
name: question
description: >
  Answer-only mode: read, investigate, and reply in chat, but change nothing, even when the same message also asks for work (that work waits for the next reply). Only on the literal string "/question" typed in the message, never on intent or a similar-looking request.
---

# Question

## Trigger

Use this skill if and only if the user's message contains the exact literal string "/question" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — "just asking", "I only want to know", "don't change anything yet", or a message that is obviously a question must NOT invoke it unless that literal token is present. Answers are short by default. Add the flag "--long" for a full-length answer.

The user wants an answer, not work. Investigate as deeply as the question needs,
then reply in chat and stop.

## `/question` wins over everything else in the message

The token switches the whole turn to answer-only, even when the same message
also asks for work. "Dale, arrancá con X. ¿Qué effort le pondrías? /question"
means: answer the effort question, then end the turn. It does not mean "start X
and answer the question along the way". The request to do X is on hold until
the user replies without `/question`.

So, in a mixed message:

- Answer only the question. Do not start, plan out loud as if starting, or
  partly perform the requested work, not even the "safe" first step (a rename,
  a worktree, a branch, a scratch note).
- If the answer changes how the work should be done, say so in the answer, so
  the user can confirm it when they send the go-ahead.
- End with one line saying the work has not started and waits for their reply.
  Never write "arranco ahora", "starting now", or anything that commits to
  acting in this turn.
- Urgency or absence does not override this ("no voy a estar", "do it all
  without me"). The user put `/question` in the message on purpose; waiting one
  reply costs less than acting on a plan they may still want to change.

The token also outranks whatever skill or instruction would normally run next,
including another skill invoked in the same message. The one exception is
`/qq`, the stricter form of this mode: when both are typed, follow `qq` alone
and do not load `tldr`.

## Change nothing

For the whole turn, do not:

- create, edit, delete, or move a file, including scratch files and files in the
  scratchpad directory
- run any git command that writes: `commit`, `push`, `checkout`, `switch`,
  `merge`, `stash`, `restore`, `pull`, `fetch`, creating, renaming or deleting
  a branch, `worktree add`/`remove`
- create, rename, or close a worktree, an Orca card, a Herdr space, a tab, or a
  pane
- launch a subagent, a background agent, a workflow, or a scheduled task
- install, build, or run a formatter, a linter with `--fix`, or a code generator
- create or update anything on an external service: a Linear issue or comment, a
  GitHub PR, review, or comment, a Notion page or comment, a Slack message
- start a background process or a server

Reading is unrestricted. `cat`, `grep`, `find`, `git log`, `git show`,
`git diff`, `git status`, `gh pr view`, and read-only MCP tools are all fine.
Running the existing test suite is fine when the answer depends on what it does.

## Answer against the repo, not from memory

The point of the skill is a trustworthy answer, so do the reading. Open the file,
follow the caller, check the schema. Quote real paths and line numbers. Say
plainly when something could not be verified, rather than filling the gap with a
guess.

## When the answer is a change

Describe it. Show the replacement text, the diff, or the file and line that would
change, in chat. Do not apply it, and do not offer to apply it as part of the
same message.

If the user asks mid-turn for the change to be made, say the skill is on and ask
them to send it again without `/question`. Do not silently switch modes.

## Short by default

Invoke the `tldr` skill and format the answer by its rules. This is a standing
exception to that skill's literal-token trigger: `/question` counts as its
trigger, so load it even though the user did not type `/tldr`.

Do not arm tldr's sticky mode from here. It applies to this turn only, and ends
with it.

Brevity applies to the answer, never to the investigation. Read as much as the
question needs, then say only the conclusion. A short answer that was never
checked is the one thing this skill must not produce.

## `--long`

When the message contains `--long`, skip the `tldr` skill entirely and answer at
whatever length the question deserves. Show the reasoning, the alternatives, and
the file references that a short answer leaves out.

Everything else still applies. `--long` buys words, not permission to change
anything.

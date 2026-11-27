---
name: tldr-my-required-actions
description: >
  Answer with only the actions I am REQUIRED to take right now, in the fewest
  plain words, or "Nothing needs you." when there are none. Optional steps,
  offers, FYIs and status updates are left out. Only on the literal string
  "/tldr-my-required-actions" typed in the message, never on intent or a similar-looking request.
---

# TL;DR: my required actions

## Trigger

Use this skill if and only if the message contains the exact literal string
"/tldr-my-required-actions" (case-insensitive, anywhere in the message). Do NOT trigger it on
meaning or intent: "what do I need to do?", "anything for me?" or "/tldr" must
NOT invoke it unless the literal token is present.

## What it answers

Only the actions that are **required of me**: things that block the work, or
that will go wrong, unless I do them, and that only I can do. For example:

- a decision that is mine to make and that the work is waiting on
- **a question Claude asked me that I haven't answered yet**, in this session's
  replies or from an agent it launched. "¿Agrego X, o lo dejamos para después?"
  at the end of a reply counts, even when the work could go on without it: the
  next step waits on my answer. Phrase it as the question to answer, with its
  options when it has them ("Decidí: guardar en el navegador o esperar a Rails").
  A question I already answered, or one Claude asked only as an offer it would
  not act on either way, stays out.
- an approval, a sign-in, a permission prompt, or a manual step Claude can't do
- a failure, conflict or deadline that will hurt if I ignore it

Everything else stays out, even when it is useful: optional next steps, offers
("I can also…") that aren't a question waiting on me, things Claude already
handled, FYIs, open threads that can wait, and recaps of the work.

Text after the token narrows the scope (a PR, a ticket, "for today"). With
nothing after it, the scope is the whole session.

## Before answering

Check the current state, not the conversation's memory of it, when a check is
cheap: `git status`, whether the branch is pushed, a PR's checks and review
state, a pending prompt. An action already done is not required.

Then go back over Claude's own replies in the session, and over what any agent
it launched is asking (its last screen or report), for questions to me that
are still open: a question my later messages didn't answer is still required.

## Format

- None required: reply with exactly `Nothing needs you.` and nothing else.
- Otherwise: a numbered list, one short imperative line each, at most three
  items, most urgent first. Plain words, no jargon, no reasons unless the action
  makes no sense without one, in which case add a few words.
- No preamble, no recap, no sign-off, no "optional" section, no follow-up
  question.

Assume I am tired and reading on a phone: if a line can lose a word, it does.

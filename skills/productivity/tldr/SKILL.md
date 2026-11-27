---
name: tldr
description: >
  Answer format for ultra-brief, plain-language responses, either for one
  message or for the rest of the session. Only on the literal string "/tldr" typed in the message, never on intent or a similar-looking request.
---

# TL;DR

## Trigger

Use this skill if and only if the user's message contains the exact literal string "/tldr" (case-insensitive, anywhere in the message). Do NOT trigger this skill based on meaning, intent, or natural-language requests for brevity or conciseness — phrases like "give me a short answer", "keep it brief", "tl;dr", "in one sentence", or "be concise" must NOT trigger this skill unless the literal token "/tldr" is also present. If the literal string is absent, ignore this skill completely, even if the request looks similar in spirit. A token that continues past "/tldr" with a hyphen, such as "/tldr-my-required-actions", is a different skill and does not trigger this one. Accepts "--always" to keep the format on for every later answer in the session (no token needed after that) and "--off" to turn it back off.

Invoked only by the literal command `/tldr` typed in the user's message.
If that exact string is not present, this skill does not apply — do not use these
rules for other "be brief" requests. Two exceptions: sticky mode below, where an
earlier `/tldr --always` keeps the format on without the token, and the
`question` skill, which invokes this one for its own short answers. In a turn
with `/qq` in the message, `qq` replaces this skill, sticky mode included.

## Arguments

At most one flag, right after the token:

- (none) — apply the format to this one answer only.
- `--always` — arm sticky mode: apply the format to this answer and to every
  answer for the rest of the session, without the user retyping `/tldr`.
- `--off` — disarm sticky mode. Answer this message normally, at whatever length
  it needs, and drop back to the default format for the rest of the session.

Ignore any other flag: treat it as part of the question and answer as if no flag
were given.

## What to do when triggered

1. Strip the `/tldr` token and its flag, and treat the rest of the message as the
   actual question/request.
2. If nothing remains after stripping (message is empty or whitespace only),
   treat it as a request to summarize the assistant's immediately preceding
   message only, not the whole conversation — do not ask a clarifying question.
   With `--always`, an empty message arms sticky mode and needs no summary:
   confirm in one line instead.
3. Answer that question (or produce the summary) following the rules below.

## Sticky mode

While sticky mode is armed, every answer follows the rules below, whether or not
the user types the token. It holds for the rest of the session, across topics.
It ends only when the user says so — `/tldr --off`, or a plain-language ask for
a longer or fuller answer, which turns it off for good, not just for that one
message.

A later bare `/tldr` while already armed is harmless: keep the mode on and answer
in the format.

Sticky mode governs the length of the answer, never the depth of the work behind
it. Do the reading, the tool calls, and the checking the task needs, then report
only the conclusion.

## Rules

- Keep the answer as brief as possible — ideally 1–3 sentences.
- Use plain language. Avoid jargon, hedging, and unnecessary qualifiers.
- No preamble ("Great question!", "Sure, here's…"), no recap of the question, no sign-off.
- Short bullet points or numbered lists are fine, and often better than prose.
  One line each, no nesting, no more than a handful. Number them when the user
  will refer back to items or the order matters. No tables or headings unless the
  user asks for them.
- If there are edge cases, mention them very briefly at the end.
- Don't include code unless the user explicitly asks for it. If you must, keep it minimal.
- Don't ask follow-up questions — give the best direct answer with what you have.

---
name: draft-comment
description: >-
  Draft a new comment or message the user is about to leave somewhere, one
  that opens a thread instead of answering one: a Linear or Notion comment, a
  GitHub issue or pull request comment that is not on a line of the diff, a
  Slack message, a doc comment, an email. Short, plain and friendly, with the
  point up front and, when it is about someone else's work, stating what was
  found, with a question only when something is really unclear. Use when the user asks to write, draft or generate a comment, note
  or message to leave or post, on any platform. Only drafts the text in chat;
  never posts or sends it. For answering a comment someone left, use
  draft-reply; for a comment on a line of a GitHub pull request, use
  draft-gh-review-comment.
---
# Draft a comment

Write a comment the user can paste wherever it is going to live. You only draft
it in chat. You never post it.

This is the sibling of `draft-reply`. That skill answers something someone
already wrote. This one writes the first message: nothing came before it, so it
has to carry its own context. For a comment on a line of a GitHub pull request,
`draft-gh-review-comment` is the specialised skill.

## Never send

This is the most important rule and it is not negotiable:

- Do NOT post, comment, submit, message, or otherwise write the draft to any
  service, even if the tools are available and even if it seems helpful.
- Only ever output the draft as text in the chat for the user to copy.
- Post only if, in the same message, the user explicitly asks you to post or send
  that specific comment. Asking you to "comment on this", "leave a note", or
  "write something on the ticket" means write the draft here, not send it.

## Understand first

- If a URL, ticket, doc, thread, or code is given, read what the comment is about
  before writing (reading is fine, it is not sending). Know the fact behind the
  point.
- Verify the claim behind the comment against the source: the repo, the schema,
  the ticket, the doc, the data. A comment the user cannot back up lands as
  noise.
- If the point turns out to be wrong, say so to the user instead of drafting the
  comment. Do not soften a wrong point into a vague question.
- If the comment reports work done in this session, base it on what was actually
  done, not on what was planned.
- Know who will read it (the ticket assignee, a channel, a doc owner, a
  customer) and keep the register the platform expects.
- One topic per comment. A status note may carry several facts about that topic.
  Two unrelated points are two comments.

## Voice

- Short. A few sentences, not a report.
- Plain, friendly, human. Write like a teammate starting a thread, not a
  changelog or a bot.
- The reader has no parent message to lean on. Say what the comment is about in
  the first sentence, then make the point. No greeting, no preamble.
- When the comment is about someone else's work, state what was found and
  leave them the last word. Assume they had a reason. Ask only when something
  is really unclear after reading the source, never as a softener or a fix
  dressed up as a question, as `in-my-voice` spells out. When it is a note on
  the user's own work, state the facts.
- If the comment needs something from the reader, say so plainly. Nobody asked a
  question, so nobody is expecting to answer one.
- No em dashes.
- No semicolons. Use separate sentences instead.
- Wrap code references in backticks whenever the target renders markdown, with no
  exceptions: class, module, method, constant, variable, file, column and gem
  names, keywords, and any snippet of code, like `MissingStripeSubscriptionError`
  or `return unless`. Before handing over a draft, re-read it and wrap anything
  that is code and is not wrapped yet. On a target that does not render
  markdown, write the same names plainly and leave the backticks out.
- Only claims the user made or you verified. No framing of your own: no
  "significant", no "centerpiece", no judgement the user did not express.
- Cut anything obvious. If a point follows naturally from the context, leave it
  out.
- Do not stack hedges. One softener is friendly, three sound nervous.
- Match the language the user asks for (default to the language of their
  request).
- Never promise extra work the user did not ask for (no "I'll add a note", "I'll
  also update the docs", "I'll open a follow-up"). Include a promise like this
  only when the user explicitly tells you to.

## Platform notes

- Linear, Notion, and GitHub render markdown. Backticks, fenced blocks, and
  links work.
- Slack renders single-backtick inline code and triple-backtick blocks, but not
  headers. Paste URLs bare. Keep it to a short paragraph or two.
- Email and other plain-text targets get no backticks and no markdown.

## Output

- Output only the comment itself, nothing else, so it is trivial to copy and
  paste. No preamble, no "here's a draft", no commentary or explanation around
  it, no sign-off.
- Put the whole draft inside a fenced code block so the terminal shows the raw
  text. When the draft contains backticks, open and close the fence with four
  backticks (````) so the single backticks inside survive. Rendered markdown
  swallows them otherwise and they are lost on paste, and the draft is going into
  a box that needs them literally.
- Never hard-wrap the prose. Each paragraph is one unbroken line, however long
  it runs. Most targets render a single newline as a line break, so a wrapped
  draft arrives with ragged breaks mid-sentence. Use a blank line only to start
  a new paragraph or set off a fenced block.
- Add surrounding text only when it is strictly necessary (for example, when the
  point did not hold up and the user needs to know), and keep it to one short
  line.
- Do not send it.

## Examples

A status note on the user's own Linear ticket:

````
Moved the card lookup to read `invoice_settings.default_payment_method` before `default_source`, PR is smile-core#14468. Legacy accounts resolve the same card as before, the existing spec context still asserts it. Not checked in the app yet, there is no end-to-end path for modern cards in this repo.
````

The first sentence says what it is about, the facts follow, and nothing is
promised.

A question on someone else's rollout doc:

````
Question on step 3 of the rollout: the flag is checked per account, but the backfill there runs for every account at once. Is the flag meant to gate the backfill too, or only the new lookup? Asking so I know which accounts to watch after the deploy.
````

One topic, one verified fact, a real question, and the author keeps the
decision.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

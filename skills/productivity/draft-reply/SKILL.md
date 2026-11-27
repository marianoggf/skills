---
name: draft-reply
description: >-
  Draft a reply to someone's comment or message on any platform (a code review
  comment, a Linear or Notion comment, a Slack thread, an email, a doc
  suggestion): short, plain, and friendly, explaining what was done and why.
  Use when the user asks to write, draft, or generate a response/reply to a
  comment or message, on whatever platform. Only drafts the text in chat;
  never posts or sends it. Covers replies to GitHub review comments too.
---
# Draft a reply to a comment

Write a reply the user can paste wherever the conversation lives. You only draft
it in chat. You never post it.

## Never send

This is the most important rule and it is not negotiable:

- Do NOT post, reply, submit, comment, message, or otherwise write the draft to
  any service, even if the tools are available and even if it seems helpful.
- Only ever output the draft as text in the chat for the user to copy.
- Post only if, in the same message, the user explicitly asks you to post or send
  that specific reply. Asking you to "reply" or "respond" means write the draft
  here, not send it.

## Understand first

- If a URL, thread, or quoted text is given, read the original comment and
  whatever it is about (reading is fine, it is not sending). Know what the person
  asked and what actually happened before writing.
- If you did the work in this session, base the reply on what you actually did,
  not on what was proposed.
- Note who the audience is (a reviewer, a teammate, a customer) and keep the
  register the platform expects.

## Voice

- Short. A few sentences, not a report.
- Plain, friendly, human. Write like a teammate replying in a thread, not a
  changelog or a bot.
- Open warm. The first sentence should read as friendly before it gets to the
  substance, either a greeting with their name ("Hey Nati!") or a genuine
  acknowledgement of what they wrote ("Good idea", "Nice catch", "Good point",
  "Good job", "Fair point"). Those are examples and not a fixed list, so pick
  whatever actually fits their comment and keep it to a few words. Skip it only
  when it would be false, for example when the suggestion was wrong or when
  nothing was done about it.
- Warmth is not filler. One friendly opener is enough, and a short thanks at the
  end is welcome when they did the work of spotting something. Do not stack
  compliments, do not gush, and do not pad the middle of the reply with them.
- No em dashes.
- No semicolons. Use separate sentences instead.
- Wrap code references in backticks whenever the target renders markdown, with no
  exceptions: class, module, method, constant, variable, file, column and gem
  names, keywords, and any snippet of code, like `MissingStripeSubscriptionError`
  or `return unless`. This holds even when the other person wrote it bare in their
  own comment, and even when the same name already appeared backticked earlier in
  the reply. Before handing over a draft, re-read it and wrap anything that is
  code and is not wrapped yet. On a target that does not render markdown, write
  the same names plainly and leave the backticks out.
- Explain what was done and why, briefly.
- Cut anything obvious. If a point follows naturally from the change, leave it
  out.
- Don't re-explain something the other person already said. If you agree with
  their reasoning, acknowledge it instead of restating it.
- Match the language the user asks for (default to the language of their
  request).
- Never promise extra work the user did not ask for (no "I'll add a note", "I'll
  also update the docs", "I'll write a test"). Reply only about what was actually
  done or asked. Include a promise like this only when the user explicitly tells
  you to.

## Output

- Output only the reply itself, nothing else, so it is trivial to copy and
  paste. No preamble, no "here's a draft", no commentary or explanation around
  it, no sign-off.
- Put the whole draft inside a fenced code block so the terminal shows the raw
  text. When the draft contains backticks, open and close the fence with four
  backticks (````) so the single backticks inside survive. Rendered markdown
  swallows them otherwise and they are lost on paste, and the draft is going into
  a box that needs them literally.
- Add surrounding text only when it is strictly necessary (for example, a
  genuine blocking question you cannot resolve), and keep it to one short line.
- Do not send it.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

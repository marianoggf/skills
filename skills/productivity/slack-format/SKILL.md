---
name: slack-format
description: >
  Get a piece of text into Slack with its formatting intact (bold, lists, links,
  code, tables) by sending it through the Slack API to my own DM, so I can
  forward it from there. Never hands back text to paste: Slack's message box
  does not format pasted text. Posts anywhere else only when the message names
  the channel or person. Only on the literal string "/slack-format" typed in
  the message, never on intent or a similar-looking request.
---

# Slack format

## Trigger

Use this skill if and only if the message contains the exact literal string
"/slack-format" (case-insensitive, anywhere in the message). Do NOT trigger it
on meaning or intent: "for Slack", "format this for Slack" or a request to post
something must NOT invoke it unless that literal token is present.

The text to format is whatever the message points at: text after the token, a
pasted block, or the draft most recently shown in this chat.

## Why it sends instead of handing back text

Copying from the terminal and pasting into Slack does not work, and every
workaround was tried:

- Slack's message box only formats markup while it is being typed, never on
  paste, so `*bold*` and `**bold**` both stay as asterisks.
- It has no tables: a pasted markdown table stays as rows of pipes.
- A pasted triple-backtick block stays as backticks, and an ASCII table inside
  it falls apart in Slack's proportional font.

Text sent through the Slack API is rendered, tables included. Forwarding that
message keeps the formatting. So the skill sends, and never offers paste-ready
text as an alternative.

## Write it in standard markdown

`slack_send_message` takes standard markdown, not Slack's own `mrkdwn`:

- bold is `**text**`, not `*text*`; italic is `_text_`
- links are `[text](url)`
- tables are plain markdown tables with `|` separators and a `| --- |` row.
  Never put a table inside a code fence, and never turn it into a list or an
  ASCII drawing. Escape a literal pipe inside a cell as `\|`
- headings work, but a bold first line usually reads better in a message
- keep backticks for flag names, ids and code
- one text element holds at most 5000 characters. Split a longer message into
  two sends, each one ending on a whole section

Keep the wording exactly as approved. This skill changes the format, never the
text.

## Where it goes

- **Default: my own DM** (`U04J1AJ8HH8`). Sending there is part of invoking the
  skill and needs no further confirmation.
- **A channel, a thread or another person:** only when the message names it.
  Show the final text in chat first and send only after an explicit yes. Find
  the channel with `slack_search_channels` and the person with
  `slack_search_users`, never guess an id.
- Never use `slack_send_message_draft` for a message with a table: drafts do
  not render tables.

## Reply

One line: the message link, and that forwarding it from the DM keeps the
formatting. If the send fails, report the exact error and stop.

---
name: whatsapp-format
description: >-
  Reformat a message, a Markdown file or a chat answer so it pastes cleanly
  into WhatsApp: headings and **bold** become *bold*, links become bare URLs,
  tables and nested lists are flattened, and the wording stays exactly as it
  was. Writes a .txt copy next to the source and offers a pbcopy command. Use
  on the literal "/whatsapp-format" and on plain-language asks to format,
  convert or prepare something for WhatsApp. Only shapes the text. Never
  sends it.
---
# Format for WhatsApp

Take text that already says the right thing and change only its markup, so it
looks right once pasted into a WhatsApp chat.

## What stays the same

- Every word, in the same order and the same language. No rewording, no
  summary, no added greeting or sign-off.
- The structure: same sections, same list items, same blank lines between
  blocks.
- No emojis, decorations or em dashes that were not already in the source.

If the user also wants the content changed (shorter, another language), do that
as a separate step first, then format.

## WhatsApp syntax

WhatsApp supports only this. Anything else shows up as literal characters.

| Effect | Syntax | Notes |
| --- | --- | --- |
| Bold | `*text*` | Single asterisk on each side |
| Italic | `_text_` | |
| Strikethrough | `~text~` | |
| Monospace block | ` ```text``` ` | |
| Inline code | `` `text` `` | |
| Bulleted list | `- item` or `* item` | Line starts with the marker and a space |
| Numbered list | `1. item` | |
| Quote | `> text` | |

Every marker must touch the text it wraps (`*bold*`, not `* bold *`), and a
marked span must not cross a line break.

Reference: https://faq.whatsapp.com/539178204879377. The page renders with
JavaScript, so a fetch returns only its title. Use the table above and do not
spend a tool call on it.

## Conversion rules

- **Headings** (`#`, `##`, ...): WhatsApp has none. Write the heading text as
  its own bold line, `*Heading*`, with a blank line before and after.
- **Numbered headings** (`## 1. Enrichment`): keep the number inside the
  asterisks, `*1. Enrichment*`, so WhatsApp does not turn it into a list.
- **Bold** `**text**` or `__text__` becomes `*text*`.
- **Italic** `*text*` or `_text_` in Markdown becomes `_text_`. Convert italics
  before bold so a single-asterisk italic is not left looking like bold.
- **Strikethrough** `~~text~~` becomes `~text~`.
- **Bullets**: use `- `. A `* ` bullet followed by a `*bold*` label is hard to
  read in the raw text.
- **Bold labels in bullets** (`- **Deporte:** ...`) become `- *Deporte:* ...`.
- **Nested lists**: flatten to one level. Fold a child item into its parent's
  line, or make it its own `- ` line right after the parent.
- **Links** `[text](url)`: WhatsApp has no link syntax and makes a bare URL
  clickable. Write `text: url`. When the link text is the URL itself, keep
  just the URL.
- **Tables**: WhatsApp has none. Write one line per row,
  `*First cell:* rest of the row`. Use a monospace block only for a table of
  numbers that must stay aligned.
- **Horizontal rules** (`---`): replace with a blank line.
- **Images**: drop them, or keep the URL on its own line if it matters.
- **Code blocks**: keep as ` ``` ` monospace. Inline code stays in single
  backticks.
- **Stray markers in plain text**: a word with underscores (`snake_case`) or a
  lone asterisk can trigger formatting by accident. Wrap the word in single
  backticks.

## Output

- **Source is a file:** write the result to `<same name>-whatsapp.txt` in the
  same folder. Leave the source file unchanged.
- **Source is text in the chat:** write the result to
  `whatsapp-message.txt` in the session's scratchpad directory.
- Show the result in chat in a fenced code block. The terminal renders
  Markdown, and a fence keeps the asterisks and underscores visible.
- Give the copy command, ready to run with the `!` prefix:
  `! pbcopy < <path to the .txt file>`

## Never send

Formatting is the whole job. Do not post the text to WhatsApp, Slack, email or
any other service, even when a tool for it is available. The user pastes it
themselves.

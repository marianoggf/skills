---
name: snel-changes-page
description: >
  Build a local HTML page that shows every user-facing change made to a piece
  of work since a given date and time, one numbered card per change, each with
  a working Before/After copy of the real UI recreated from the code and a
  light-blue hint on what to click. Reads the commits on the branches or PRs
  involved, keeps only what a merchant or shopper would notice, and lists
  every card under one Changes heading, ready for /snel-changes-review
  to turn into a team review page on snel. Only on the literal string
  "/snel-changes-page" typed in the message, never on intent or a
  similar-looking request.
argument-hint: "<since: date and time> [PRs, branches or ticket] [where to save]"
disable-model-invocation: true
---

# snel changes page

A page that lets someone see, by clicking, what changed for the merchant since
a point in time. `reference/example.html` in this folder is the finished
example (the redeem-at-cart Widget Placement page): open it, read its CSS and
script, and reuse them rather than redesigning. Everything below was asked for
by the user while that page was built.

## 1. Inputs

- **Since.** A date and time. Without a time zone, it is Argentina time
  (UTC−3). Without a time, ask.
- **What work.** PRs, branches or a ticket from the message; else the current
  branch's PR and the PRs it says it works with (its description, sibling
  branches with the same name in `~/.herdr/worktrees/<repo>/`). Name the PRs
  you found in one line before building, so a wrong guess shows early.
- **Where.** A new folder in the session scratchpad,
  `<scratchpad>/<topic>-changes/index.html`. When the user asks for a new
  version of an existing page, write a new file next to it (`<topic>-changes-v2`)
  and leave the old one as it is. When they ask to change the page, edit it in
  place.

## 2. What goes on the page

- `git fetch`, then list the commits after the cutoff on every branch
  (`git log origin/<branch> --since=<ISO with offset>`). Read each commit's
  diff, not only its message.
- **One card per change a user would notice:** copy, layout, a control added
  or removed, a flow that behaves differently, a bug they could hit. Leave out
  tests, refactors, auto-translations, wire-format or API renames, and
  anything with no visible effect.
- **Net change since the cutoff.** When later commits undo or redo earlier
  ones, show the difference between the cutoff and now, not each step. Read
  "before" from the code at the cutoff (`git show <first commit>^:<path>`) and
  "after" from HEAD.
- If a change you were not told about turns up, include it. If you are unsure
  whether something is visible, leave it out and say so in the reply.

## 3. Page layout (as in the example)

- **Header:** the title only, like "Widget Placement: changes since Nov 23". No
  intro paragraph, no link list, no legend, no buttons. Keep that "Topic:
  changes since <date>" shape: /snel-changes-review splits the h1 at its colon
  into its header's title ("Widget Placement") and the grey line under it
  ("12 changes since Nov 23").
- **One section, Changes.** Every card is a change, fixes and settled
  decisions included: no Fixes, Decided or Open questions headings. A
  settled decision says what was decided and why; one that changed nothing
  since the cutoff says so.
- **New changes go at the end.** A change added after the page exists is
  appended after the last card, never inserted among the others, so the
  numbers the team has already seen don't move.
- **Cards:** numbered in order across the page, collapsible, and only one open
  at a time; the first is open on load. The card title says the change in one
  line. A small tag before it says where it shows (Admin, Picker, Store cart,
  or whatever the surfaces are called). Under the title, the description in `<div class="why">`, easy to
  skim: a `<p>` starting `<span class="was">Before</span>` and one starting
  `<span class="now">Now</span>` (red and green labels), each a sentence or
  two. Bold the one phrase that carries the change; use a short list when
  there are several effects or steps. A `<p class="note">` (muted, small)
  only when the card is wrong or misleading without it (a caveat the vote
  depends on, like "isn't strictly true until #1972 lands"), close to never:
  no side remarks, no "as before" for what didn't change, no "no change
  since <date>", no where-it-applies scope, no "the demo/check shows no …",
  no why-it-happens on some themes. Seven such notes on the placement review
  were cut to one on request. Use formatting sparingly: one or two bolds per card,
  not every noun. Then the copy, then "In <repo> #<n>" linking the PR.
- **The description says what the merchant sees, never how the code does
  it.** No mechanism (modal, popover, transform, selector, top layer), no
  list of causes, no note on how it was tested, recorded or reproduced, and
  no PR link inside it. Before and Now are a sentence or two each, and a
  `note` only under the rule above.
- **Friendly, and in bullets when there is more than one point.** Write it
  the way you'd tell a teammate: a short, warm lead after the label ("The
  warning was easy to miss.", "The warning sits where you're already
  looking."), then a `<ul>` of short points, one fact each, instead of a
  dense paragraph. Speak to the reader ("takes you straight to…", "so it's
  clear why…"), say what a person felt or suggested in plain words
  ("didn't spot it", "suggested"), and avoid stiff report phrasing ("sat
  above everything", "asked for it to"). The list goes right after its
  label's `<p>`, so the Before/Now boxes take it along. Read the two cards next to it first
  and match their length and tone: a card that reads like a bug report next
  to cards that read like release notes is wrong, however accurate.
- **Contested copy or behaviour** the team hasn't agreed on gets an extra "In
  review" tag and a short callout: the issue, what was suggested, the proposal.
  Keep the callout short; the user will ask to cut it otherwise.

## 4. The copies

- Recreate the real UI from the code, in the host's look (the Shopify admin's
  Polaris look for admin screens, the real storefront look for storefront
  ones, the real toolbar or dialog for overlays). Invented surroundings are
  fine; say so in the reply.
- **Colours come from the real UI, never a guess.** Close to the real thing
  is the aim; exact is a bonus, a different hue is a bug. For an admin
  screen, read each colour from smile-admin's
  `app/assets/styles/polaris-tokens.css` (the `:where(:root)` block, not
  `p-partial-theme-admin-next`), picked by the element's `tone`:
  `s-banner tone="warning"` is `--p-color-bg-surface-warning` `#fff1e3` with
  `--p-color-text-warning` `#5e4200` text and a triangle icon in the same
  colour; `s-badge tone="warning"` is `--p-color-bg-fill-warning` `#ffd6a4`;
  yellow `#ffeb78` is `caution`, not `warning`. An off `s-switch` is a light
  track with a grey knob on the left, not a faded on switch. Give each mock
  colour its own page token, with a comment naming the Polaris token it
  copies, and a dark twin. When the user has a screenshot of the real screen,
  put the copy beside it (or sample its pixels) and match before publishing.
- **Never a video.** No screen recording, mp4, GIF or player in a card, not
  even a recording of a real bug someone hit: rebuild the bug in the copy, so
  Before shows it and After shows the fix, both clickable. A recording you
  made while investigating stays out of the page.
- When where an overlay sits is the change (the picker's toolbar squeezed
  into a drawer, say), lay it over the store copy instead of in the strip
  under it, so its position is what the demo shows (`floatingToolbar` and
  `E.drawerPopover` in /snel-changes-review's `reference/example.html`).
- A Before/After toggle on every card where it applies, After selected.
  Every card gets a UI demo, settled decisions too: there, Before is what it
  said or did for a while and After is what was decided (e.g. the heading line in
  the interim wording, then the original). A card with only text reads as
  missing something.
- **Make it interactive only where the change is about an interaction**, and
  only that interaction: a dialog opens from the trash, Remove closes it, a
  save shows its result. Nothing beyond the change.
- **Start where the merchant starts, with controls that exist.** Every button
  in a demo is one the product really has, in the place it really has it.
  When the change happens by itself (a check on load, an automatic add, a
  redirect), start the demo on the real action that leads to it, such as the
  admin's "Choose on my store", never on a button made up to kick it off
  (an "Open the link from Smile" drawn on the storefront reads as a real
  button the merchant would see).
- **The result must be unmistakable after the click.** If the difference only
  shows after an action (a save, a background check), animate it slowly enough
  to watch (about 1.5 s per step) and label what happened. A Before and After
  that look the same until you guess the right click is a bug.
- **Click hint:** a soft, light-blue, slowly pulsing glow on the exact control
  to click next, still under reduced motion. It moves to the next control after
  each click (trash, then Remove), stops once the change has been shown, and
  Reset or Start over brings it back. The glow is the instruction: **no
  "Try it:" line and no numbered step list** ("1. Smile admin 2. Theme editor
  3. Back in Smile") under the toggle; they were removed as noise. Even "The
  Cart page spot was just removed. Click the Cart drawer's Save and watch where
  focus goes." was called redundant: the glow is enough. Not banned outright,
  but a line goes in only when the demo truly can't be followed without it,
  which is close to never; when in doubt, leave it out and make the demo or
  the description carry it.
- **No purple dashed "what changed" outlines.** Dashed boxes only when they are
  part of the real UI being copied.
- Scenario switches (what the server answers, for example) sit in their own
  labelled group, like "What Smile answers to Save:".

## 5. Look and checks

- One self-contained `index.html`: inline CSS, JS and SVG; images inline as
  data URIs.
- Colours as tokens on `:root`, with a dark set under
  `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }`
  and the same set again under `:root[data-theme="dark"]`, so a `data-theme`
  on `<html>` can force light or dark (the review page's Settings does);
  respect reduced motion; works at phone width with no horizontal scroll.
- Check it headless before showing it: Chrome at 1280 and 390 wide, light and
  dark (`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --screenshot=… --window-size=…`
  and `--dump-dom`), and click through each flow if Playwright is available.
- Long builds can go to a subagent: give it the cutoff, the branches and
  worktrees, this skill's path and the example's path, and tell it not to edit
  repos, not to publish and not to use the user's Chrome.

## 6. Keep it reviewable (/snel-changes-review builds on these)

`/snel-changes-review` adds a voting layer on top of this page with a script,
so the page must keep these hooks. Its build refuses a page that misses one.

- One `index.html` with `<meta charset="utf-8">`, a `<div class="wrap">`
  holding everything, and the title as `<header class="card"><h1>…</h1></header>`,
  the header first inside `.wrap`.
- One `<h2>Changes</h2>` directly inside `.wrap`, before the first card, and
  no other `<h2>` there. New cards are appended after the last one.
- Each card as `<section class="card entry" data-entry="<key>">`: a unique,
  stable key in camelCase (`rowRemove`, `keepPreview`), then
  `<h3><span class="tag">Area</span>Title</h3>`, then `<div class="why">`, then
  the `.bar` with the Before/After toggle when there is one, the `.stage`, and
  `<p class="pr">In <a …>repo #n</a></p>` last. Keep the PR link and the tag as
  their own elements: the review page removes them.
- The collapse script from the example, which wraps each card's body in
  `.entry-body` and turns its `<h3>` into a `.entry-toggle` button.
- A global `toast(message)` function and a `#toast` element.
- The dark tokens guarded as in section 5 (`:root:not([data-theme="light"])`
  inside the media query, repeated under `:root[data-theme="dark"]`), or the
  review page's Light / Dark setting has nothing to switch. `--cue` and
  `--cue-glow` (the light-blue glow on demo cues) are reused by the review
  layer; it falls back to its own blue without them.
- Close every tag. A stray `/div>` (missing its `<`) breaks the layout of
  everything after it.

## 7. Hand it over

- Open it with `open <path>` (file:// links in chat don't open for the user)
  and reply briefly: the path, the list of cards, and anything invented or
  unsure.
- Publish it to snel only when the message asks: `snel publish <folder> --name
  <topic>-changes --json` (follow the `snel-publish` skill's update check
  first). For a page reviewers vote on, the user runs /snel-changes-review.

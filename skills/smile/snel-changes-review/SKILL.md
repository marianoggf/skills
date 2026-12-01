---
name: snel-changes-review
description: >
  From the commits on a piece of work since a given date and time to a team
  review page on snel like https://placement-review.snel.smilehq.co: one card
  per change a merchant or shopper would notice, each with a working
  Before/After copy of the real UI, where named reviewers accept or reject
  each change one at a time, comment, and see each other's votes live. Also
  changes a review page that is already published. Builds it locally, lets the
  user try it with a stand-in for snel, and publishes it when asked. Only on
  the literal string "/snel-changes-review" typed in the message, never on
  intent or a similar-looking request.
argument-hint: "<since: date and time, or a review page to change> [PRs, branches or ticket] [reviewers] [snel name] [publish]"
disable-model-invocation: true
---

# snel changes review

One run, from commits to a review page. The finished example is
`reference/example.html`: the Widget Placement review, published as
https://placement-review.snel.smilehq.co (copied from its live version; keep it
the latest, section 10). The run has two halves: write the changes, a plain
page of cards with working demos (`reference/changes-example.html` is that
half on its own, before the review layer), then `scripts/build.py` puts the
review layer (`assets/review.css`, `assets/review.js`) on top of it. Reuse the
example's CSS, demo script and the assets rather than redesigning or
rebuilding the layer by hand. Everything below was asked for by the user while
that page was built.

## 1. Inputs

- **Since.** A date and time. Without a time zone, it is Argentina time
  (UTC−3). Without a time, ask.
- **What work.** PRs, branches or a ticket from the message; else the current
  branch's PR and the PRs it says it works with (its description, sibling
  branches with the same name in `~/.herdr/worktrees/<repo>/`). Name the PRs
  you found in one line before building, so a wrong guess shows early.
- **Reviewers.** Emails and full names, from the message. When the message
  names people without emails, look them up with `snel people search "<name>"
  --json`; when two people match, ask which. When the message names nobody,
  ask. The page's author can be a reviewer.
- **Name on snel.** From the message, else `<topic>-review` (lowercase,
  dashes).
- **Where.** The session scratchpad: the changes in
  `<scratchpad>/<topic>-changes/index.html`, the review page built from them
  in `<scratchpad>/<topic>-review/`. When the user asks for a new version of
  an existing page, write new folders next to the old ones (`-v2`) and leave
  those as they are.
- **A review page that already exists** (a snel URL or name, or "change N
  on the review"): skip to section 10. `snel pull <name>` it into the
  scratchpad first; never fetch a snel address.
- **No video.** A review page has no video, even when the user hands one over: a
  walkthrough goes stale with every change. Home has a static welcome card in its place
  (section 11). If the user asks for one anyway, say why it was removed and ask.

## 2. Which changes go in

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

## 3. Card layout (as in the example)

- **Header:** the title only, like "Widget Placement: changes since Nov 23". No
  intro paragraph, no link list, no legend, no buttons. Keep that "Topic:
  changes since <date>" shape: the review layer splits the h1 at its colon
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
  `E.drawerPopover` in `reference/example.html`).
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
  worktrees, this skill's path and the examples' paths, and tell it to write
  only the changes page (sections 2 to 6), not to edit repos, not to publish
  and not to use the user's Chrome.

## 6. Keep the hooks build.py needs

`scripts/build.py` puts the voting layer on top of the changes page, so the
page must keep these hooks. It refuses a page that misses one.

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

## 7. Build

```bash
python3 ~/.claude/skills/snel-changes-review/scripts/build.py \
  --in <changes>/index.html --out <scratchpad>/<topic>-review \
  --reviewer "email|Full Name" --reviewer "email|Full Name" [--title "Placement Changes Review"]
```

It never edits the changes page. It refuses a page that misses a hook the
layer needs (section 6) or that is already a
review page. It also adds snel's `snel.js` module and its nav and comments
scripts, removes the area pills from the card titles and the "In <repo> #<n>"
lines, and sets the `<title>` (2 to 4 words).

`window.snel` comes from the `/__snel__/snel.js` module, which can run after
the page's inline scripts; review.js waits for `snel:ready`. Any new code that
touches snel must do the same, or the live page loads signed out at random
(the first published version did).

## 8. Try it locally

```bash
python3 ~/.claude/skills/snel-changes-review/scripts/preview.py <scratchpad>/<topic>-review [--seed]
```

It serves a copy (`<dir>-preview/`) with a stand-in for `window.snel` and
prints the URL. Being a copy, it doesn't see later edits to the folder: run
it again after every edit, before reloading the tab. It
takes port 8790, replacing any server already there. When something already
listens there (`lsof -nP -iTCP:8790 -sTCP:LISTEN`), it is usually the user's
own preview of another page: pass `--port 8791` instead of replacing it, and
stop yours (`pkill -f 'http.server 8791'`) when you're done. Open it
with `open "<url>"`; `?as=<email>` votes as that reviewer; with `--seed`, adding `&voted` gives that reviewer a vote on every change, to see the reviewer view after voting (e.g. "Open card with my vote"). Votes stay in that
browser only. `--seed` gives the other reviewers a few made-up votes so the
Votes table isn't empty.
Opened as a plain file, the page
can't vote at all: voting needs snel's sign-in and database.

When testing it yourself in Chrome, the tab shares the user's localStorage:
save `mock-snel:<email>` before voting and put it back after.

## 9. Publish

Only when the message asks for it ("push it to snel", "publish"). Follow the
`snel-publish` skill's update check, then:

```bash
snel publish <scratchpad>/<topic>-review --name <name> --json
```

`visibility: "private"` means everyone signed in to Smile can open it, which
the reviewers need. Then open the live page in Chrome and check that it loads,
names the signed-in person and shows the reviewers' photos, with no console
errors. Don't vote there: that writes real data. Give the user the link.
A tab opened in the background sometimes loads with every reviewer at
"Not started" and the ring at 0 while the database is fine (reading
`snel.db.collection('reviews')` from the console shows the votes): reload
before calling it broken. A scripted click on the ⋮ can also miss on the
first try there; click again before calling the menu broken.

If the publish answers `stale`, someone (often another session of the
user's) published since: never `--force`. `snel pull <name> <tmp>`, diff it
against the folder, put your edits on top of theirs (a `diff -u` of their
change applied with `patch` works), make the folder match it (`.snel/`
included) and publish again. Before a batch of edits, check `snel pages
versions <name> --json` so you build on the newest version, and check it
again right before every publish: the user often has another session
editing the same page's content at the same time (on the Widget Placement
review, versions 30, 31, 35 and 37 came from another session in the middle
of header work). When it moved, `snel pull` it, check that its review layer
(everything from the "Team review" script on) is still the one you started
from, and put your change on the pulled page, never publish your older
copy over theirs.

## 10. Changing a published page

The user sends one small change at a time, often with a screenshot. For each:

1. Change only what was asked. Keep a backup (`index.before-<what>.html`).
2. Make the same change in `assets/review.css` / `assets/review.js` when it
   is about the review layer, and add it to section 11 below. Content changes
   (descriptions, removing a change, a new demo) go in the page only, and in
   sections 3 and 4 when they are about how pages should look.
   For a layer change, edit the assets first, then put them on the newest
   published page with `python3 ~/.claude/skills/snel-changes-review/scripts/relayer.py
   <pulled dir>/index.html`: it swaps the page's review CSS and script for
   the assets and keeps the page's reviewers and content, so you never
   hand-edit the same change twice and another session's content survives.
3. Syntax-check every inline `<script>` (extract each and `node --check`),
   rebuild the preview (section 8), check it in Chrome with JS (what is
   shown, which hash you land on, computed styles) and a screenshot, and
   close your tabs. Then publish only if asked. Copy the published page to
   `reference/example.html` so it stays the latest.
4. **A new change goes at the end**, after the last card, under the page's
   one Changes heading (no Fixes or Decided sections). Never insert it among
   the existing cards: that renumbers the changes the team has already seen.
   Give it its own `E.<key>` demo, built the way section 4 says: it starts on a control the product really has (for a
   change that happens by itself, the action that leads to it), never on a
   made-up one. **Never a video in a card**, not even a recording of the
   real bug: rebuild it as a clickable Before/After like the other cards.
   Write its description the way section 3 says (what
   the merchant sees, Before and Now a sentence or two each, no mechanism,
   no notes on how it was recorded or tested), and read the cards around it
   first so it matches them. Before publishing, open the new card next to
   its neighbour in the preview and compare: same length of text, same kind
   of demo. Reviewers who had finished drop back to
   "N of N+1" until they vote on it.
5. "Remove change N" counts by the numbers the user last saw, i.e. the live
   page or the preview they have open, not your unpublished edits. Remove the
   card's `<section>` and its `E.<key>` demo; votes already cast on it stay in
   the database and stop counting.
6. If an ask is ambiguous (which button, which steps), ask in one question;
   don't guess on something the reviewers will see.
7. **Asked for alternatives** ("generate an html with ten alternatives"): a
   local HTML file opened with `open`, never published. Light mode (the user
   reviews in light; the page's own Settings default is the system's, so set
   `data-theme="light"`). Quiet, and on the real content: for the header, a
   copy of the live page with a stand-in for snel holding its real votes and
   presence, and a picker bar on top that swaps the option in place on every
   view (Home, Votes, a change), so each option is judged on the page it will
   live on; for one control, that control in its real surroundings (the
   footer row with its neighbours), current one first for comparison. Never
   made-up content when the live page has the real thing (`snel pull` it).
   Once the user picks, build it into the assets, describe it in section 11
   as "picked from N proposals", and drop what the pick replaces.

**Copy that changes in the app** (the user drops a sentence, renames a
button): change the app code with its test and translations, then make the
page match (`COPY` in the page script and any description quoting it), then
rebuild and preview.

## 11. What the review page does (all asked for by the user; keep it)

- **Data.** One `snel.db` document per reviewer in the page's `reviews`
  collection, keyed by `createdBy`, holding `{ verdicts: { <card key>: { v:
  'y'|'n', comment, at } }, plans: { … } }` (plans: see the comment modal below; a
  watcher may have a document holding only plans). Live presence on the `review-here` channel.
  Only the listed reviewers can vote; anyone else signed in watches.
- **Header, on every view** (the "Team progress" header, picked from 10
  proposals): one card in two parts. The main part, left to right: a ring of the
  whole team's votes ("27/48" / "votes in", green arc over a grey track); the
  title, the h1 split at its colon ("Widget Placement" and, under it in grey,
  "12 changes since Nov 23", the count put in front of "changes"), with a
  small grey "‹ Home" link above it on every view, Home included; and on the
  right one row per reviewer: photo (green dot when here now, instant dark
  tooltip with name and status, shown below the photo), first name ("You" for
  the viewer), a thin bar of their progress (dark, green when done) and
  "Done" in green once they finished, else nothing (no "4/12" counts and no
  second green dot: removed on request, the bar and the photo's dot say it). The rows share one set of
  columns (a subgrid), so the bars line up, and the "Done" column takes no
  room until someone is done, so the card's right padding matches its left.
  Across the top of the card, above that, a slim grey strip (it used to be a
  footer under it; moved on top and made slim, picked from 10 proposals; its
  buttons are 32px tall, the ‹ › 30px, the dots 11px, so it is about 47px on
  every view): nothing on the left on Home and Votes (no "● 2 here now":
  removed on request, the photos' green dots say who is here), or the ‹
  "Changes 2 of 12" › arrows and the dots while reviewing, then on the right
  a square Home button, icon only (house; "Home" in its tooltip and
  aria-label), on any view but Home and only once the viewer has nothing left
  to vote on (while a reviewer has changes pending, Resume review is the way
  on and Home would only lead away from it); Resume review (or Start review /
  Review again) on Home and on Votes, so the votes lead straight back to
  voting; and the ⋮. There is no See votes button: See votes is the first
  item of the ⋮ menu. So a reviewer with votes pending sees Resume review and
  ⋮ on Home and Votes, and only ⋮ while reviewing; once done, Votes shows
  Home, Review again and ⋮. Resume review (Start review, Review again) is a
  regular button: white with a grey border, grey on hover, the label alone.
  It was dark, then filled light green as far as you'd voted with "12/14" in
  green after the label and a green refresh icon for Review again; all of
  that was removed on request ("a regular button, no green, no X/Y"). The header is the same height on every
  view. Below
  760px the reviewer rows drop under the ring and title. The square "⋮"
  (vertical dots) button opens a small menu, fixed (so no card clips it) beside
  the button to its right, top-aligned, or below it lined up with its right
  edge when the viewport has no room on the right; it closes on Esc, outside
  click and scroll, and arrow keys move. Items: "See votes" with the list
  icon (hidden on the votes themselves), Settings with a cog icon, and for a
  reviewer "Clear my votes" in red with a trash icon (greyed out with no
  votes). Settings is a modal laid out like Herdr's custom settings
  (`~/.config/herdr-app/mods/my-settings`), fixed at 760 by 500: on the left,
  always, even with one section, a grey sidebar with "Settings" on top and
  one item per section (icon and name, the open one on a grey chip with its
  icon in green; ↑ ↓ move between them); on the right the open section's
  name as the page title, an × at the top right (icon only, like the other
  modals' close; "Close (Esc)" on hover, not an "Esc" text button), and its options straight
  on the page: **no cards inside the modal** (cards with titles were tried
  and rejected), only an optional small grey group heading and rows split by
  hairlines (label and help on the left, a segmented control on the right).
  On a phone the sidebar lies across the top. Data-driven: `SETTINGS` in
  review.js is a list of sections `{ key, name, icon, groups: [{ title?,
  rows }] }`; add a section there and it gets its sidebar item. Today it is
  one section, Appearance (palette icon), with two rows. Theme:
  System default / Light / Dark, applied at once by setting or removing
  `data-theme` on `<html>`, kept per viewer in `localStorage` (`rv-theme`)
  and applied at load. Under it, **Before and Now** ("How each change shows
  what it was and what it is now"), a row of four picture cards like Herdr's
  layout and theme pickers (a small drawn preview, the name under it, a green
  border and ✓ on the one in use; a row with `kind: 'cards'` and a
  `preview(v)` in `SETTINGS`): **Split panel** (default: one box, Before in a
  grey left half, Now in a green right half, a small → on the seam), **Red &
  green** (the same with a pale red Before half and coloured labels),
  **Timeline** (stacked grey and green boxes joined by a line from a grey dot
  to a green dot) and **Labelled timeline** (the words Before and Now left of
  the line instead of dots). The four were picked over three rounds of
  html-alternatives (10, 10 and 10 proposals). Applied at once as
  `data-bn` on `<html>`, kept in `localStorage` (`rv-before-now`). review.js
  wraps each description's Before run and Now run (up to the grey `.note`)
  in `.bn-pair > .bn-was + .bn-now`, so the content page keeps writing plain
  `<span class="was">`/`<span class="now">` paragraphs; a description
  without both labels stays as written. On a phone the split panels stack. "Clear my votes" opens a small confirmation modal:
  "Clear your votes?", what it removes (your N votes and their comments), that
  the team will see you as not started and you can review again from change
  1, that prompts for an agent stay, and "You can't undo this." in red;
  Cancel / Clear my votes (critical). Clearing empties your verdicts, saves,
  toasts "Your votes are cleared" and goes Home. Dark mode has its own tokens: `--yes-fill`/`--no-fill`
  (deeper green/red for every solid fill under a white ✓/✕, so the glyphs keep
  contrast), richer `--yes-bg`/`--no-bg`, a darker `--veil` behind modals and
  a faint light `--lift` edge on them.
- **Home (on load):** the header, a static **welcome card** (white; on the
  left a calm drawing of a store page with the widget's dashed spot, drawn in
  SVG with the page's tokens; beside it "Welcome to the review" and "Read each
  change, try it in its demo, then say yes or no." No counts, dates, votes or
  activity, so it never goes out of date; no green background. Picked from 10
  proposals over six rounds; it replaced a walkthrough video that went stale
  with every change. Generated pictures were tried and rejected), then a
  "Your votes" card:
  squares 1 to N in one group with no label, green or red once voted,
  the next one outlined. No "5 of 12 · 7 left" on the right (removed on
  request: the squares say it). No other card, no counts or area pills.
- **Votes:** the table of every change by every reviewer (no Status column:
  removed as redundant; a change everyone accepted with no comment at all gets its whole row in light
  green, fading in once, with its number in green; a change everyone accepted
  where someone left a comment is the same green, with a small white pill
  after the title, "1 comment" / "2 comments" (the number of reviewers who
  commented), so the tweaks to read stand out (picked from 10 proposals over
  two rounds; it replaced a slow pulse between green and white, called too
  noisy); no lines between the rows, only one under
  the header row), "12 of 14 decided" over the progress bar, "14 of 14
  decided 🎉" once you're done (no thank-you text: removed on request), and "12 accepted · 2
  rejected" on the right, left out when every vote is in and all are
  accepts (no "team: 47 of 56 votes in": the header's ring says it), and an
  AI "Sum up the rejects" button once there is a reject. No intro text, no
  "Voting as", no teammate avatars on rows. A reviewer sees "?" for every
  other reviewer, "—" as status and no AI summary until they've voted on all
  the changes, and sees everyone's votes as soon as they have, with no
  button to show or hide them (a "See all votes" toggle was removed on
  request).
  Each "?" says why in a tooltip ("Vote on all 12 changes to see Lucas's
  vote"). The reviewer photos in the table's header have instant dark
  tooltips with the name only. A circle with a comment (a 10px amber dot
  at its top right, ringed in white with a soft shadow, made more visible on request) shows it in a tooltip on hover. A row is one click target: it
  opens the change's comment modal (a circle with a comment opens the same
  modal with that comment first), except for a reviewer who hasn't voted on
  that change, whom it takes to the change to vote (locked rows do nothing).
  The modal is a `<dialog>` styled like Polaris's `s-modal`
  (https://shopify.dev/docs/api/app-home/latest/web-components/overlays/modal),
  large size: a header with the change's number chip and its title as in
  the list, "4 comments" on the right, and an ×; a grey scrolling body; and a
  footer with Close (secondary) and "Open card with my vote" for a reviewer,
  "Open change N" for a watcher (primary, only when that change is
  reachable). With no comments to show, the Comments card holds a friendly
  empty state instead (a speech-bubble icon, "No comments on this change" /
  "3 of 4 voted, and nobody left a comment.", or "No votes on this change
  yet", or, for a reviewer who hasn't voted on everything, "No comments to
  show yet" / "You'll see the others' comments once you've voted on all 12
  changes."), and no plan box. That card has an × (tooltip "Don't show this
  again") that dismisses it on every change for that viewer, kept in
  `localStorage` (`rv-hide-empty-comments`). The body holds cards, as in the Review view: a compact Comments
  card listing every comment on that change, the clicked one first, each a
  chat bubble in light green (accepted) or light red (rejected) with its tail
  at the bottom right toward the reviewer's 40px photo on the right (the name
  only in the photo's instant dark `data-tip` tooltip, right-aligned so the
  modal doesn't clip it, and in the row's accessible label). The bubble
  holds only the comment, with the time and a green ✓ or red ✕ (icons, no
  words) at its bottom right, like WhatsApp; no name line and no
  "Accepted"/"Rejected" text (removed on request). Someone who hasn't voted
  on every change sees only their own. The time is tinted green or red to
  match. After the last bubble, one purple "✨ Draft a prompt for an agent"
  button ("Prompt for an agent" once one exists) per
  change (not one per bubble; for anyone signed in who can see the others'
  votes) opens one shared plan box. The first time anyone opens it empty,
  `snel.ai.chat` fills it with a prompt for a coding agent to address the
  comments (what the change is now, each adjustment with who asked, how to
  handle disagreements, when it's done; the review's title, the change's text
  and every comment as context; "Drafting a prompt for an agent…" while it
  waits; the button's tooltip says "AI writes a first draft of a prompt that
  tells a coding agent how to address these comments. It's only text: nothing
  changes until someone uses it, and the whole team can edit it here."). It is
  an editable textarea (grows with its text, up to 420px) with
  the same mic as the comment boxes, saved as you type into the editor's own
  document under `plans: { <card key>: { text, at, ai } }`; everyone shows the
  newest plan across all documents (`refreshPlan()` on every render, never
  while you are typing in the box). Live cursors, as in Google Docs: a
  volatile `plan-live` channel carries each person's caret (and, under 3.5 KB,
  the text as they type) as `caret` events; others draw a 2px bar in the
  person's avatar colour with their first name in a flag, placed by measuring
  a hidden copy of the textarea, and adopt the live text unless they are
  typing. No "edited by" line (removed on request). The status after the AI
  fills it: "✨ AI drafted this as a prompt for an agent. Edit it together:
  everyone sees the text and each other's cursors live, and it saves as you
  type."
  The box opens by itself when a plan exists. `commit` always writes
  `verdicts` and `plans` together, and `adoptMine` loads plans for watchers
  too. The mic code is one shared `wireMic()`. Then the change's text card and its
  Before/After card with the working demo, with no stamp and no Change vote.
  The change's own `<section>` is moved into the body while the modal is
  open (its demo's click handlers listen on it) and put back on close. Esc
  and a backdrop click close it too. On a phone it sits at the bottom, full
  width. Clicking elsewhere on an open row opens that change.
- **Review:** one change at a time. The vote buttons (no label) sit at the
  top right of the demo card, on the Before/After row, and the comment box
  opens right under that row, above the demo (picked from 10 proposals, then
  4; the separate vote card under the demo is gone). A demo or picture with
  no Before/After row gets a row of its own at the top of its card, buttons
  on the right (the text card was the wrong card for them). Only a change with
  no second card at all has them at the top right of its text card, with the
  comment box at the end of that card. There is no "Change vote" at the top
  of the text card (removed on request): it sits by the buttons, and the
  stamp has that corner to itself. Under the change, a quiet pager on the
  page itself, no card: "← Previous · 6 of 15 · Next →" (Previous hidden on
  change 1, "Back to Votes" on the last); while you haven't voted, Next is
  greyed and its instant tooltip says "Vote on this change first" (asked
  for). On a phone the buttons drop under the Before/After row. The Votes
  table's modal shows the change card without its vote. No "Team votes" list under them ("› Team votes · 3 of 4
  voted", with each reviewer's vote and comment: removed on request; the
  team's calls are on Votes). The change itself is two
  cards: its title and text, then Before/After with the demo (a change with
  no demo has only the first). review.js makes this split inside the card's
  `<section>` (the text goes into `.rv-text`, the demo stays in
  `.entry-body`), because the page's own Before/After and demo click
  handlers listen on the `<section>`: moving the demo out of it breaks them. No teammate avatars on
  the card title.
- **Voting:** a green ✓ and a red ✕, icon only, in round buttons, and
  "Accept with a comment" hidden behind ✓: while the pointer is over the
  buttons it slides down to just below ✓ (0.24 s), over the card's bottom
  edge with a soft shadow, so the card never grows (a mock that grew the
  card was rejected; picked from 10 proposals, then 4). Only hover or
  keyboard focus (`:focus-visible`) shows it, never the focus the page puts
  on a button itself, so "Change vote" after an accept with a comment
  focuses ✓ with no pressed ring (a dark ring there read as "a weird
  border"; removed on request) and the circle stays hidden. Touch
  screens (no hover) keep the three in a row. While a vote is being changed the
  comment box stays shut unless that vote already has a comment (asked for:
  "Change vote" on a plain reject used to open an empty box). Each has an instant dark tooltip
  of two lines, the name and what happens ("Accept / Good as it is. Moves on
  to the next change.", "Accept with a comment / Good to go, with a tweak to
  suggest. Stays here so you can type or dictate it.", "Reject / Needs
  another pass. Stays here so you can say what should change."), left-aligned
  to the button and never the browser's slow `title` tooltip: a white round button with a green
  ring, a ✓ and a small speech-bubble badge (picked from 10 proposals). It
  saves an accept, opens a green "What would you tweak? (optional)" box that
  saves as you type, and does not move on. The row then says "✓ Accepted ·
  with a comment"; the comment shows in the Votes table tooltip. Once voted, the row shows "✓
  Accepted" or "✕ Rejected" and one "Change vote" button (not during the
  brief wait after a plain accept: the buttons stay up with ✓ pressed until
  the next change slides in, so that row never flashes). It just reopens the
  buttons, with focus on your vote. Whatever you pick then, except Accept
  with a comment, moves on to the next change after the same 0.45 s (asked
  for), even when it leaves the vote as it was (the last change goes to
  Votes); a reject made this way keeps its comment if it had one, and the box
  doesn't open. Accept with a comment stays, so you can write it. From an
  open comment box (after a reject or Accept with a comment), the way on is
  a small black circle (26px) with a thin drawn arrow in the field's bottom
  right, and Enter does the same (Shift+Enter starts a new line); it saves a
  comment still waiting to save, then goes to the next change, or Votes from
  the last (picked from 10 proposals, then 5, then 5: always a black circle,
  never a text glyph or a label in it). Its tooltip: "Next change / Your
  comment is already saved. Enter works too; Shift+Enter starts a new
  line." The second "Change vote" that sat at the
  text card's top right, with its scroll and blue glow, is gone (removed on
  request). A vote can be
  switched, never removed. An accept moves on to the next change by itself
  after about 0.45 s. The accept that finishes the review (your last change
  without a vote) takes you to the Votes view instead, after the same 0.45 s,
  with the confetti and "That's all N"; a reject or an accept with a comment
  that finishes it stays put so you can write the comment, and the vote
  card's "Back to Votes" goes there. Re-voting once you're done never
  redirects. Moving between
  changes (auto-advance, "Next change →", ‹ ›, dots, squares) slides like a
  carousel: the card leaves to one side and the next comes in from the other,
  off under reduced motion. Switching a demo between Before and After plays a
  soft, feathered wipe (0.6 s): to After it sweeps in left to right under a
  pale green wash that fades, back to Before right to left under a grey one,
  so After reads as the new, good one (picked from 10 proposals over three
  rounds; it replaced a plain 18px slide). Only a fade under reduced motion;
  nothing when you click the side already showing. Within one switch the
  wipe and the wash run the same length: review.js clears the class on the
  first animationend. The Before/After section keeps
  its card: a cardless layout was tried and rejected. Arriving through the pager ("← Previous",
  "Next →") or an accept's auto-advance scrolls the change's
  text card to the top of the viewport; every other way in (header ‹ ›, dots,
  squares, the Votes table) starts at the top of the page. A reject is saved at once; then "What should
  change? (optional)" opens, saving as you type, with no placeholder and no
  nudge text. A comment belongs to its verdict: switching verdicts, or a plain ✓, drops it. Both comment boxes
  have a mic at the textarea's top right (picked from 10 proposals; the top,
  because Grammarly's badge takes the bottom-right corner): click to record
  with `MediaRecorder`, click again to stop, then `snel.ai.transcribe`
  (ElevenLabs Scribe v2) appends the text to the box, where it saves like
  typing. A line under the box shows the timer, "Turning it into text…" and
  "✓ Added to your comment. Edit it if you like." Recording stops at 4:50
  (the API takes 5 minutes) and when you leave the change. The mic is hidden
  when `snel.ai.transcribe` is missing; the preview's stand-in returns a
  fixed sentence. The verdict shows as a small pill at the card's top right
  (light green for accepts, light red for rejects, normal case, no border or
  tilt; picked from 10 proposals, replacing the tilted outlined stamp that was
  too noisy). It pops in gently when you vote. Its words: "Approved"
  for accepts; "This is shit", "Rethink", "Back to you" or "Nope" for rejects.
  Once every reviewer accepted a change (and you've voted on everything), its
  pill changes, popping in again, to one of "Approved by everyone
  🎉", "Everyone's in 🙌", "Unanimous yes ✅", "Approved by all 🥳" or "The whole
  team says yes 💚" (picked per change, always ending
  in an emoji). There is no green border around unanimous cards: removed on
  request.
- **Order:** a reviewer can open only the changes they already voted on and
  the first one they haven't; the › arrow, the pager's "Next →", the dots, the
  squares and the table rows are locked past it, each with a dark hover
  tooltip ("Vote on this change first" / "Vote on the earlier changes
  first"). ‹ on change 1 goes Home.
- **Removed on request, don't bring back:** keyboard shortcuts, reject reason
  pills, the vote dots on card titles, area pills, repo/PR lines, the big
  welcome hero.
- Confetti when every reviewer accepts a change and when you finish all of
  them. A reviewer who hasn't voted on everything gets no "Everyone
  accepted" confetti or toast and no all-approved stamp; finishing shows
  only "That's all 12" even if it unlocks unanimous changes.

## 12. Hand it over

Open the preview with `open` (never file:// links) and reply briefly: the
local path, the preview link, the list of changes, anything invented or
unsure in the demos, and the snel link when published.

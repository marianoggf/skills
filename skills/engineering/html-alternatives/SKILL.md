---
name: html-alternatives
description: >
  Make N design alternatives for one piece of UI (a header, a button, a stamp, a row style, a modal) as a local
  HTML page built on a copy of the real UI with real data, with a dark picker bar on top: clicking an option (or
  ← →) restyles the real page in place, so each option is judged where it will live. Use on "/html-alternatives",
  and whenever the user asks for alternatives, options or variants of some UI to choose from ("gimme 10
  alternatives", "this is too noisy, give me options"). Local file only: never published.
argument-hint: "[how many, default 10] [what to redesign, often a screenshot]"
---

# HTML alternatives on the real UI

The user picks a design by clicking through options on **the real page**, not on mockups: a copy of the UI with
its real content and real data, and a dark picker bar on top. Each option is a CSS class on `<body>`, so
clicking swaps it instantly on every view of the page. Built this way for the Widget Placement review on snel
(headers, the Resume button, the stamp, the rows everyone accepted); a page of made-up variants was called "too
hard to read".

`assets/picker.js` and `assets/picker.css` are the picker; `scripts/inject.py` puts it, your options and a
stand-in for the backend on a copy of the page. Reuse them.

## 1. Get the real UI

- **A snel page:** `snel pull <name>` into the scratchpad (never fetch a snel address).
- **A page or file the user points at:** copy it.
- **A running app** (smile-admin, smile-internal): open the screen in Chrome, save the rendered DOM
  (`document.documentElement.outerHTML` from the devtools tools) with its stylesheets inlined or linked by
  absolute URL, so it renders as a file.

Never build the surroundings by hand when the real thing exists. The option must sit in its real neighbours (a
button next to its sibling buttons, a row among the other rows), on the view where the user saw it.

## 2. Real data, no backend

The copy must show the states the user is looking at (their screenshot is the reference). Strip the live
scripts (`--strip`: the backend loader, nav and comments overlays, analytics) and give the page a stub that runs
first (`--stub`) holding the real data:

- snel: `snel db list <collection> --page <name> --limit 50 --json` gives the real documents; the stub returns
  them from `window.snel.db.collection().subscribe(...)` and answers `identity.me()/profile()` as the user and
  presence with whoever is "here now" in the screenshot. The review page's stub is in
  `~/.claude/skills/snel-changes-review/scripts/preview.py` (`MOCK`) for the full API shape.
- Anything else: the API responses the screen loads, inlined.

If a state the options must show does not exist in the real data (no reject yet, say), say so in the reply
rather than inventing data, or add the smallest made-up piece and say which.

## 3. The options

- **N genuinely different directions**, not ten tweaks of one. **N is 10 unless the user names a number**: "/html-alternatives" alone, "some options" or "alternatives" all mean 10. Quiet by default: when the user says
  "too noisy" the options are calmer, never louder. Option 0 is the current design ("Now"), for comparison.
- **Each option is CSS** scoped under `body.alt-<n>` (n = its index). Use the page's own tokens (`var(--…)`) so
  light and dark both work. For a different text, use CSS (`font-size: 0` on the element plus `::before { content:
  … }`, or `::after` with `attr(data-…)`), or set `window.ALTERNATIVES = { onPick(i) { … } }` in the stub for what
  CSS can't do. Reset what the base design animates (`animation: none`, `transform: none`) in a shared rule for
  `body[class*="alt-"]` first, then let each option add its own.
- **A layout the markup can't take** (two columns of Before and Now, when each is a run of loose siblings): the stub
  wraps the runs in new elements on `DOMContentLoaded`, with `display: contents` by default so option 0 is
  unchanged, and the options lay the wrappers out. If one of these options is picked, the real source has to
  produce that markup.
- **An option that adds real UI uses that UI's real colours.** A Polaris banner, badge or switch in an option
  takes its colours from smile-admin's `app/assets/styles/polaris-tokens.css` for its `tone` (warning banner
  `#fff1e3` with `#5e4200` text, warning badge `#ffd6a4`; yellow `#ffeb78` is `caution`), never the page's nearest
  token. Close is the aim, exact a bonus, a different hue a bug. The pick gets built for real, so a wrong colour
  here shows up again in every mock made from it.
- **No generated pictures unless the user asks for them.** Ten AI images (`snel ai image`) offered as the review
  page's Home banner were called "a bad idea": stock-looking art reads as filler. Prefer the page's own content,
  type and simple drawn shapes (inline SVG with the page's tokens). If the user does ask for pictures, generate
  them with `snel ai image --quality medium --size 1536x1024 -o <n>.png "<prompt>"` (no text, calm background, one
  accent colour), save them in `<out>/img/` and crop loosely (about 2.2:1 for a banner).
- **Put the area being redesigned in view on load.** When it sits below the fold (a demo under a header and a
  text card), hide what's above it on the options page only (`display: none !important` in the options CSS,
  outside any `alt-<n>`), including anything positioned over it, so the user never scrolls between clicks.
- **When the options are animations** (and only then: a transition, a reveal, a loading or switching motion), give
  the stub a `window.ALTERNATIVES.play(i)`. The picker calls it on every chip click, including a click on the option
  already selected, on ← →, and once on load, and adds "Click an option again to replay" to the bar. `play` puts the
  UI in its start state with animations off (a body class with `animation: none !important`), holds it there for
  about a second (so the eye settles on the start state first), then triggers the change, so the option's motion plays where it lives without the user clicking around the page.
  Options about anything static get no `play`.
- When the user builds on an earlier pick ("10 new ones based on 8"), keep that pick as option 1 for comparison.
- `options.json`: `[{ "name": "…", "desc": "one plain sentence on what it does" }, …]`, current first.

## 4. Build

```bash
python3 ~/.claude/skills/html-alternatives/scripts/inject.py \
  --in <real page>.html --out ~/general/<topic>-alternatives/index.html \
  --options options.json --css options.css --stub stub.js \
  --strip /__snel__/snel.js --strip nav.snel.smilehq.co --strip comments.snel.smilehq.co \
  --hash '#/votes' --key <topic> --title "<Topic> Options" --light
```

- The output lives in `~/general/<topic>-alternatives/`, not the scratchpad, so it survives a cleanup.
- `--light`: the user reviews in light mode. When the page keeps its own theme choice (the review page uses
  `localStorage['rv-theme']`), set that to light in the stub too, or the page switches back.
- Relative assets (images, video) are not copied: `ln -s` them next to `index.html`.
- `--hash` opens the view the option lives on. The picker keeps its own state in `?o=<n>` and localStorage, never
  in the hash, since the page may route by hash.

## 5. Check before handing it over

Headless Chrome, one screenshot per option at the view and size that matter, cropped to the area that changes
and stacked into one sheet (`magick a.png b.png -append col.png`, `+append` for columns), and read it. Fix
anything broken, overlapping or clipped. Known traps:

- An element id the page already uses (an SVG `<symbol id="list">`) makes `getElementById` return the wrong node.
- Headless runs in the machine's colour scheme: pass `--blink-settings=preferredColorScheme=1` for light.
- A page that loads its data asynchronously needs `--virtual-time-budget=3000` before the screenshot.
- Options that each add their own element (hidden by default with `.x { display: none !important }`): put every
  option's own `display` under `body.alt-<n>`, never on the bare class, or that element shows under every option.
- Something revealed on hover: show it on `:hover` and `:has(:focus-visible)`, never `:focus-within`. The page
  focuses buttons itself (the review page's "Change vote" focuses the pressed vote), and `:focus-within` then shows
  the hidden thing with no hover at all.
- `display: grid` (or flex) on a paragraph turns each inline child (`<strong>`, `<em>`) into its own cell and
  breaks the sentence. For a label in a column beside its text, pad the paragraph and position the label
  absolutely.

Then `open` the file. Never publish it (snel or elsewhere) unless the user asks.

## 6. Hand it over

One line on what the page is, then the options as a numbered list, one line each, and which ones you saw in a
screenshot. End with: tell me the number. When the user picks, build that option into the real source (the
skill's assets, the app's code), remove what it replaces, and record it where the design is documented as
"picked from N proposals".

## smile-internal

React internal admin app. Visible by default, so screenshots are expected, and a
before/after pair is required whenever existing behaviour changed — even though
this repo's existing pull requests often show only the after. **Level-2
headings**, unlike the two above.

````markdown
**LINEAR Ticket:** [ACT-XXXX](https://linear.app/smile/issue/ACT-XXXX)

## What changed

## Screenshots

## How it was verified

- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] Checked the change in the app
````

- **What changed** leads with the problem, then bold-led bullets for the
  decisions a reviewer could not infer. This repo's pull requests add their own
  extra `##` sections when a change earns one — a consistency pass, the shipping
  order against a paired smile-core pull request. Add one only when there is
  really a second thing to say.
- **Screenshots** carry a one-line caption above each image and long, literal alt
  text describing what is on screen. Use a two-column markdown table for a
  side-by-side pair, and a bare user-attachments URL on its own line for a video.
- **How it was verified** appends the result to the box: `- [x] `pnpm test` —
  1391 passing, 11 new`. Say plainly when the app was checked against a local
  backend rather than the mock. Close with a sentence on what was driven in the
  browser and anything the screenshots do not cover.


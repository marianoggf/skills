## Screenshots and recordings when the change is visible

Read the diff and ask whether a person could see the change: a view, a template,
a component, a stylesheet, an email, or any copy someone reads. If nothing they
see moved, skip this whole section and leave the heading out of the file.

If something did move, capture it yourself. Do not ask the user for it, and do
not leave a placeholder saying it is still needed.

### Which one

- **A screenshot is enough** when the change is only what renders: layout,
  spacing, a new column or badge, an empty or error state, a different plan name
  — and every copy change. A still shows all of it, and a reviewer reads a still
  in a second.
- **Record** when the change is in what *happens*: an interaction, a flow across
  several steps, a transition, an optimistic update, a loading or failure
  sequence — anything where the point is the order things occur or how it feels.
  A still cannot show that.
- When it could go either way, screenshot. A video of a static change is worse
  than a still: it costs the reviewer more and shows less.

### Before and after

Pair them whenever you change something that already existed — fixing a bug, or
modifying a feature people already use. A reviewer who never saw the old page
cannot tell what moved, and "after" alone asks them to take your word for it.
A brand-new page has no before; one image is right there.

Both halves have to be comparable, or the pair argues for nothing:

- Same viewport, same account and data, same starting state, same steps.
- Get the "before" from `main` without disturbing your branch — a second git
  worktree checked out at `main`, served on its own port.
- Label them in the caption: "Before: …" and "After: …".

For a recording, one clip per side is usually clearer than a split screen.

### Taking them

1. **Get the change running.** Use the skill that already owns it:
   `serve-smile-core-worktree` for smile-core; for smile-admin or smile-internal,
   `smile-cli run pnpm start` as the repo's README says (smile-internal mocks with
   `pnpm start:mock`; smile-admin has no `start:mock` and mocks with
   `USE_MIRAGE_IN_DEV=true smile-cli run pnpm start`). Starting a server when none is running is part
   of the job — do it rather than asking. Two things that quietly ruin a capture:
   the change sitting behind a feature flag or a rollout that is off by default
   (turn it on for the run), and a server that was started before your branch was
   checked out (restart it).
2. **Screenshots:** reach a browser with `browser-access`, open the page the
   change affects, and save a PNG to a file. Save it inside the repo you are
   working in — the screenshot tool refuses paths outside the workspace,
   including the scratchpad.
3. **Recordings are real video, never a GIF.** Do not use the Chrome
   extension's `gif_creator` for a PR: its GIFs are choppy and low-resolution,
   and Mariano rejected them. A flow that only runs inside the embedded Shopify
   admin is recorded with macOS `screencapture -v` as `embedded-shopify-test`
   says, and uploaded as `video/mp4`. Everything else: write a throwaway Playwright script that opens a context with
   `recordVideo: { dir: '<dir>', size: { width: 1280, height: 900 } }`, drives the
   flow, then closes the context — Playwright writes the `.webm` on close. Keep it
   under a minute and cut the dead time; nobody watches a reviewer's video twice.
   Two things to plan for: Playwright drives its own browser, not your Chrome or
   an Orca tab, so the flow has to complete with no human in it (smile-internal
   signs in automatically in local development; smile-admin needs credentials:
   try `mariano.gonzalez2@smile.io` / `password`, then the seeded
   `developers@smile.io` / `developersmile`),
   and the first run downloads Playwright's browsers.

   Do not add captions, narration, or a mux step. That is smile-machine's demo
   pipeline, built for stakeholders rather than reviewers, and it needs `ffmpeg`,
   which is not always installed.
4. **Show the change, not the app.** One capture per state worth reviewing, three
   at most (a before/after pair counts as one state). Prefer a real local backend
   over seeded or mock data when it has a case that fits, and say in the caption
   which one it is. Never capture production data.
5. **Upload.** Push the file straight to the same CDN that backs GitHub's
   drag-and-drop, with no browser and without committing the asset. The response
   carries the URL to embed. The asset inherits the repo's visibility, so a
   private repo's media stays private.

   ```bash
   repo_id=$(gh api repos/<owner>/<repo> --jq .id)   # numeric id, not the node id

   curl -s "https://uploads.github.com/user-attachments/assets?name=<file>&content_type=<mime>&repository_id=${repo_id}" \
     -X POST \
     -H "Authorization: Bearer $(gh auth token)" \
     -H "Accept: application/json" \
     --data-binary @<file>
   ```

   Use `image/png` for a screenshot and `video/webm` for a Playwright recording;
   both are served. Transcode to mp4 only when `ffmpeg` is on PATH and the webm is
   giving someone trouble: `ffmpeg -i in.webm -c:v libx264 -pix_fmt yuv420p out.mp4`.

   A `422` means the `content_type` is not an accepted media type; a `404` means a
   bad `repository_id`, or a token without push access to that repo. Never invent
   or guess an attachment URL, and never commit the asset to a product repo to get
   a link.
6. **Embed by kind.** An image goes in as `![what it shows](<url>)`. A video goes
   in as the bare URL **on its own line** — GitHub renders a player for that, and
   image syntax does not.
7. **Clean up.** Delete the PNGs and webms from the repo once they are uploaded,
   and confirm `git status` no longer lists them.

Give each capture one line above it saying what to look at ("After: the banner
now appears only once the trial has ended"). Those lines count toward the word
budget below; the image tags and URLs do not.

This upload recipe, and the rest of the proof-media rules, come from
`skill/github-pr-media.md` in
[smile-machine](https://github.com/smile-io-extras/smile-machine), which also
records with Playwright.


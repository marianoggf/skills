---
name: embedded-shopify-test
description: >-
  Test or record a smile-admin change inside the real embedded Shopify admin,
  using Mariano's own store and app, instead of Mirage or a standalone
  localhost page. Use whenever the behaviour only exists embedded: App Bridge
  (app windows, modals, save bar, toasts, the safe-area inset), Shopify's own
  UI over the app (the mobile web admin's Menu and Sidekick buttons, the
  Sidekick bar), session tokens, or anything the PR says is "not checked on a
  device". Never say an embedded repro is impossible.
---

# Testing smile-admin inside the real Shopify admin

## The store

- Admin app URL: https://smile-internal-shop-mariano.myshopify.com/admin/apps/smile-io-mariano
- That app loads smile-admin from the ngrok tunnel `smile-cli` injects as
  `PUBLIC_SMILE_ADMIN_HOST` (`marianogonzalez-smile-app.sa.ngrok.io`), which
  forwards to the local dev server on port 3004. The backend is the local
  smile-core behind `PUBLIC_SMILE_API_HOST`.
- The store's Smile account has to be past onboarding, and the feature under
  test entitled on it, or the embedded app stops at the onboarding or upgrade
  page. When it is mid-onboarding, `anthropic-skills:reset-account-onboarding` or a Rails
  console on local smile-core is the fix, not a different store.

## Steps

1. **Serve the branch.** `smile-cli run pnpm start` in smile-admin, real
   backend (no `USE_MIRAGE_IN_DEV`), from the checkout that has the change.
   Only one smile-admin can own port 3004, so the tunnel serves whichever
   worktree started it.
2. **Prove the tunnel.** `curl -s -o /dev/null -w "%{http_code}" https://marianogonzalez-smile-app.sa.ngrok.io/`
   must be 200. A 502 means ngrok is up but nothing listens on 3004; a timeout
   or DNS failure means the ngrok agent itself is down, which `smile-cli run`
   normally starts with docker compose.
3. **Open the admin app URL in Chrome** through the Claude in Chrome extension
   (`browser-access`). Mariano's Shopify session is in that Chrome; never try
   to log in to Shopify from Playwright or any fresh browser, and never type a
   Shopify password.
4. **Phone width when the point is Shopify's mobile UI.** Shopify draws the
   floating Menu and Sidekick buttons, and lays the admin out as mobile, below
   48em (768px). Get there with `resize_window` on the extension (a window
   around 600px wide is enough; Chrome will not go down to 390), or with the
   `playwright-extension` MCP's `browser_resize` (390x844) when the exact width
   matters; it sets the size only, not touch or a mobile user agent. A real phone on the same tunnel URL is the only
   way to see the safe-area inset itself.
5. **Reach the surface.** An app window opens on a merchant gesture only, so
   for the landing page editor press Edit on the landing page index; a URL
   typed in does not open one.
6. **Record real video, never a GIF.** The extension's `gif_creator` makes a
   choppy, low-resolution GIF from screenshots, and Mariano rejected those for
   PRs, so do not use it for anything a reviewer will watch. Record the screen
   with macOS `screencapture`, which writes a full-frame-rate H.264 `.mov`:

   - The tab has to be the visible, active tab of a window on screen, with
     nothing covering it. The extension's tab usually sits in the window
     Mariano is working in, so **ask before recording**: it switches his
     active tab and takes the screen for the length of each clip.
   - Find the window's screen rectangle with `screenX`, `screenY`,
     `outerWidth`, `outerHeight` through `javascript_tool`, and the display it
     is on with `system_profiler SPDisplaysDataType` (`-D 1` is the main
     display, `-D 2` the next).
   - Record a fixed-length clip in the background and drive the flow with the
     extension while it runs:
     `screencapture -x -v -k -V <seconds> -D <n> -R <x>,<y>,<w>,<h> <file>.mov`
     (`-k` draws click rings so a reviewer can follow the flow).
   - Trim dead time and encode for GitHub:
     `ffmpeg -i in.mov -ss <start> -to <end> -vf "scale=1440:-2,fps=30" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -an out.mp4`
   - Upload the `.mp4` with `content_type=video/mp4` the way `pr-description`
     says, and embed the bare URL on its own line.

## What may not work

- The extension screenshots the tab as the user sees it, so what is inside
  Shopify's iframes shows, but `find`/`read_page` only see the top document
  (the Shopify admin), not smile-admin inside it. Click by coordinates from a
  screenshot when the target is in the iframe.
- `resize_window` has a minimum width set by Chrome; below that, use
  `browser_resize` in the `playwright-extension` MCP. Never the chrome-devtools
  MCP: it has no Shopify session.
- A GIF from the extension carries its own click markers and progress bar by
  default; pass `options` with those turned off when a GIF is wanted at all
  (never for a PR, see step 6).

## Caveats to state in the PR

Say which parts ran in the real admin and which did not (for example "desktop
Chrome at 600px wide, not a phone, so the safe-area inset was 0"). Never
describe an emulated viewport as a device.

---
name: browser-access
description: >-
  How any agent (Claude Code, Codex, Cursor) reaches a browser to look at or
  drive a page: screenshot it, read the rendered UI, click through a flow,
  check a local dev server, or use a site with Mariano's logged-in sessions.
  Every agent uses the playwright-extension MCP, in his own Chrome, with no
  permission dialog; Claude Code falls back to the Claude in Chrome extension; the
  chrome-devtools MCP is the last resort for his Chrome, and an Orca tab is
  for a page that needs no profile. Use before the first browser call of a
  task, whenever a conclusion depends on what a page actually renders, and
  when a browser tool is missing or fails. Also on "/browser-access" or
  "$browser-access".
---

# Reaching a browser

Mariano wants every agent in **his** Chrome, with his profile and sessions, and
without being asked for permission each time. Take the first route whose tools
are in this session's tool list, and say in one line which one you took and why
the earlier ones did not apply.

| Order | Route | Who | His profile? |
| --- | --- | --- | --- |
| 1a | `playwright-extension` MCP | every agent | yes |
| 1b | Claude in Chrome extension | Claude Code only, when 1a is missing or fails | yes |
| 2 | `chrome-devtools` MCP | anyone, last resort for his Chrome | yes, after a dialog |
| 3 | Orca tab | inside an Orca worktree | no |

A local smile-admin / smile-internal task needs a server listening before there
is anything to look at → § Is the local app up.

## 1a. Every agent: the `playwright-extension` MCP

Tools are the Playwright MCP set: `browser_navigate`, `browser_snapshot`,
`browser_click`, `browser_type`, `browser_take_screenshot`, `browser_tabs`,
`browser_console_messages`, `browser_network_requests`. In Claude Code they are
`mcp__playwright-extension__*`; when deferred, load the ones you expect to need
in **one** ToolSearch call.

The server runs `@playwright/mcp --extension`, which drives his Chrome through
the Playwright Extension installed in his smile.io profile (`Profile 1`, picked
with `--profile-dir-name`). His sessions are there, localhost is reachable, and
the token in the server's env means no approval dialog. Never print that token:
it gives control of his logged-in Chrome. Each session gets its own tab, so
several can work at once.

A navigation that times out may be the site, not the route: try another URL
before you give up on it.

It is registered for Codex in `~/.codex/config.toml` and for Claude Code at user
scope, once per account folder (`CLAUDE_CONFIG_DIR`). If its tools are not in
your list, it is not registered for this agent, or the session started before it
was: say so in one line and go to § 1b (Claude Code) or § 2 (any other agent).
Do not register it yourself.

## 1b. Claude Code fallback: the Claude in Chrome extension

Tools are `mcp__claude-in-chrome__*`. They exist only inside Claude Code; any
other agent skips to § 2 without looking for them. When they are deferred, load
the whole set you expect to need in **one** ToolSearch call:

```
select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__read_page,mcp__claude-in-chrome__get_page_text,mcp__claude-in-chrome__tabs_create_mcp,mcp__claude-in-chrome__tabs_close_mcp
```

His logged-in sessions are there, localhost is reachable, and neither Chrome nor
the extension stops to ask for anything.

`tabs_context_mcp` first, always: nothing else has a tab id without it. Open
your own tab with `tabs_create_mcp` instead of steering the one he is reading,
and close what you opened with `tabs_close_mcp` before you finish.

**The tools may be absent from this session.** They load only when the session
started with `claude --chrome`, or with `/chrome` → "Enabled by default" already
on, and the tool list is fixed at startup: running `/chrome` mid-session does
not add them. If a ToolSearch for them comes back empty, say so in one line,
mention that `claude --continue --chrome` brings them back with the conversation
intact, and go to § 2 rather than waiting for an answer.

## 2. Last resort for his Chrome: the `chrome-devtools` MCP

Tools are `mcp__chrome-devtools__*` in Claude Code (`list_pages`,
`select_page`, `take_snapshot`, `take_screenshot`), `chrome-devtools` elsewhere.

It runs with `--auto-connect`, so the first call makes **Chrome** raise its
"Allow remote debugging?" dialog and blocks until he clicks Allow. Tell him
once, in one line, that the dialog is waiting. Do not narrate it again. A call
that comes back as a timeout means the dialog went unanswered: do not retry it,
do not ask him again, go to § 3.

Take this route only when § 1 is unavailable, or when the task needs something
only DevTools has (performance trace, Lighthouse, heap snapshot) and he asked
for it.

## 3. A page that needs no profile: the Orca browser

Only inside an Orca worktree session (`$ORCA_WORKTREE_ID` is set). A Herdr
session has no browser of its own: there, § 1 and § 2 are the routes.

```bash
orca tab list --worktree "$ORCA_WORKTREE_ID"
```

**Always pass the scope.** An unscoped `orca tab list` resolves the worktree
from the working directory, which is a different one whenever the session works
on a repo outside its own workspace: it reports "No browser tabs open" while his
tab sits right there. Same flag on every other command.

- A tab holds the page you need → use it (§ Orca commands).
- No tab → open your own and keep the page id it prints, § Clean up needs it:

```bash
orca tab create --url http://localhost:3009/… --worktree "$ORCA_WORKTREE_ID"
```

**This browser has its own storage.** It carries nothing from his Chrome
profile: no logged-in sessions, no SSO, no saved cookies, no extensions.

## When the task needs his profile and no route reaches it

A page behind a login he holds in Chrome, an SSO redirect, a cookie only his
profile has: when §§ 1 and 2 are gone, **stop and tell him**. Name the route
that failed and what the task needs from his profile, and let him decide.

- Never work around the dialog by launching Chrome with
  `--remote-debugging-port` or a separate `--user-data-dir`. A profile without
  his sessions defeats the point.
- Never sign in as him and never ask for credentials.
- Never report a page you could not actually see.

## Is the local app up?

**Which app?** smile-internal is the React app Smile staff use; smile-admin is
the Ember merchant dashboard. If the request doesn't say which, and the page
could plausibly live in either, ask before probing anything.

Do not ask for a URL. Look for a server already running:

```bash
curl -s -o /dev/null -w '%{http_code}\n' --max-time 4 http://localhost:3009  # smile-internal
curl -s -o /dev/null -w '%{http_code}\n' --max-time 4 http://localhost:3004  # smile-admin
```

`000` means nothing is listening. A port can also belong to something else
(`3000` is usually the smile-core API in Docker, not a UI), so trust the
response, not the open socket.

Nothing listening: don't start the server yourself. Say which ports you checked
and **ask whether to start the app**. On a yes, start it the way the repo's
README says (`smile-cli run pnpm start`; smile-internal mocks with `start:mock`,
smile-admin with `USE_MIRAGE_IN_DEV=true`), then come back here. smile-admin has
no strictPort and drifts to the next port on a clash, so read the port it
prints.

The frontends read the API on `localhost:3000`, which serves whichever
smile-core checkout started its `web` container, normally `~/Projects/smile-core`,
**not** the current worktree. If the test exercises a backend change, run the
`serve-smile-core-worktree` skill first, or the page shows the old behaviour.

## Facts before pictures

A screenshot costs a lot of context. When the question has a textual answer,
ask the page: `get_page_text` / `read_page` (Claude in Chrome),
`browser_snapshot` (Playwright), `take_snapshot` (DevTools), `orca snapshot` or
`orca eval` (Orca). Screenshot when the question is visual: layout, spacing,
does it look right.

## Orca commands

All flags are **named**. Positional arguments fail with `Unknown command`.

| Need | Command |
| --- | --- |
| See the page | `orca screenshot --json`, `orca full-screenshot --json` (saves the image and prints its path) |
| Read the structure | `orca snapshot` (a11y tree with `[ref=eN]`; ignore a stray `undefined — undefined` line) |
| Assert a fact | `orca eval --expression "<js>"` |
| Navigate | `orca goto --url <url>` |
| Interact | `orca click`, `orca fill`, `orca type`, `orca keypress` (refs from `snapshot`) |
| Diagnose | `orca console`, `orca network` |
| Other tab | `orca tab switch --page <id>` |

`orca agent-context --json` lists every command with its real usage string:
check there before guessing a flag.

## Don't hijack his tab

On every route: read his tabs freely, drive only your own. Anything that changes
what he is looking at (navigate, click, fill, keypress on his tab) belongs in a
tab you opened, unless he asked you to drive the one he is on.

## Clean up what you started

A tab you opened sits in his tab bar and a dev server you started holds a port,
long after the question is answered. When reporting the answer, say what is
still running and offer to shut it down, in the same message. Track what you
created (the tab or page id, and whether the server was already up) and only
clean up that. A tab or server that was there when you arrived stays as it was.

- Claude in Chrome: `tabs_close_mcp`. Playwright: `browser_tabs` with close.
- Orca: `orca tab close --page <id> --worktree "$ORCA_WORKTREE_ID"`.
- A server you started: `pnpm` wraps vite, so the listener's parent has to go
  too, and the port should read free afterwards.

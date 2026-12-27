---
name: browser-access
description: >-
  Which route an agent (Claude Code, Codex, Cursor) takes to reach a browser, in
  order: the Claude in Chrome extension (Claude Code only), then the
  playwright-extension MCP, both in Mariano's own Chrome, then the
  chrome-devtools MCP or an Orca tab for a page that needs no profile. Use only when the
  agent needs to access a browser: right before the first browser call of a
  task, or when a browser tool is missing or fails. Not for a page that curl, a
  fetch or an API can read, nor for talk about browsers that opens none.
---

# Reaching a browser

Mariano wants every agent in **his** Chrome, with his profile and sessions, and
without being asked for permission each time. Take the first route whose tools
are in this session's tool list, and say in one line which one you took and why
the earlier ones did not apply.

| Order | Route | Who | His profile? |
| --- | --- | --- | --- |
| 1a | Claude in Chrome extension | Claude Code only | yes |
| 1b | `playwright-extension` MCP | every agent; Claude Code when 1a is missing or fails | yes |
| 2 | `chrome-devtools` MCP | anyone | no, its own empty Chrome |
| 3 | Orca tab | inside an Orca worktree | no |

A local smile-admin / smile-internal task needs a server listening before there
is anything to look at → § Is the local app up.

## 1a. Claude Code: the Claude in Chrome extension

Tools are `mcp__claude-in-chrome__*`. They exist only inside Claude Code; any
other agent skips to § 1b without looking for them. When they are deferred, load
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
intact, and go to § 1b rather than waiting for an answer.

**The tools may be there and still fail** (extension not connected, signed in to
another account, no answer). After a second failed call, go to § 1b.

## 1b. Every other agent, and Claude Code's fallback: the `playwright-extension` MCP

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
was: say so in one line and go to § 2. Do not register it yourself.

**His personal profile** (`marianoggf@gmail.com`, Chrome's `Default`: Deel,
personal Drive) is a separate server, `playwright-personal`, with the same tools
under `mcp__playwright-personal__*`. The routes above only reach the smile.io
profile. If a task needs the personal one and that server is missing, stop and
say so.

## 2. No profile needed, or DevTools only: the `chrome-devtools` MCP

Tools are `mcp__chrome-devtools__*` in Claude Code, `chrome-devtools` elsewhere.
It runs with `--isolated`: it starts its own empty Chrome, with none of his
sessions, and never asks him for anything. Use it for a performance trace,
Lighthouse or a heap snapshot, or for a public or local page when § 1 is gone.

**Never connect it to his Chrome** (`--auto-connect`, `--browserUrl`). That
raises Chrome's "Allow remote debugging?" dialog, which he does not want to see
again, for any task. If only that would work, stop and tell him instead.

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
profile has: when § 1 is gone, **stop and tell him**. Name the route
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

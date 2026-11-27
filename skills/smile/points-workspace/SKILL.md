---
name: points-workspace
description: Set up a Herdr workspace for Points Squad work in one run. Creates one worktree and one Herdr space each for smile-core, smile-admin, smile-ui and smile-shopify-app-extensions, brings them up to date, installs dependencies, migrates the dev database and starts every app's server from those worktrees in one pinned "<repo> local" tab per space, with Claude waiting in the main space. With no argument it starts from the latest origin/main, with no branch. With a Linear ticket it finds each repo's own open PR for that ticket and checks out that PR's branch, whatever it is called. With one or more PRs, or a branch, it starts from those. Only on the literal string "/points-workspace" typed in the message, never on intent or a similar-looking request.
---

# Points Squad workspace

## Trigger

Use this skill if and only if the message contains the exact literal string
"/points-workspace" (case-insensitive). Without the token, ignore it, however
close the request looks.

## Input

Everything after the token: one ticket, one branch name or phrase, or one or
more PRs.

| Input | Branch |
| --- | --- |
| nothing | none: the worktree sits on the latest `origin/main` commit (see [Main worktrees](#main-worktrees)) |
| a word or phrase, no branch by that name | `marianoggf/<slug>`, new from `origin/main` |
| an existing branch name (local or on origin) | that branch |
| one or more PR links, or `#123` | each PR's head branch, in its repo |
| a Linear id (`POI-213`) or link | each repo's own PR for it (see [Related work](#related-work)) |

All four repos are always set up. `#123` alone is ambiguous: find it with
`gh pr view 123 --repo smile-io/<repo>` across the repos below, and ask only if
more than one matches.

Slugs follow the `new-workspace` Herdr mod: lowercase, anything outside
`[a-z0-9._-]` becomes `-`, at most 60 characters.

## Repos

| Repo | Main checkout | Copy from main checkout when missing | Dependencies | Server | Server tab | Ready when |
| --- | --- | --- | --- | --- | --- | --- |
| smile-core | `~/Projects/smile-core` | `config/settings.local.yml`, `.claude/settings.local.json`, `config/initializers/zz_*.rb` | gems, then `db:create db:migrate` | see [smile-core](#smile-core) | `smile-core local` | `curl localhost:3000/up` is 200, from this worktree's container |
| smile-admin | `~/Projects/smile-admin` | `.env.local`, `.claude/settings.local.json` | `smile-cli run pnpm install` | `smile-cli run pnpm start` | `smile-admin local` | `curl localhost:3004/` is 200 |
| smile-ui | `~/Projects/smile-ui` | `.env` | `smile-cli run pnpm install` | `smile-cli run pnpm start` | `smile-ui local` | `curl localhost:3031/v1/smile-shopify.js` is 200 |
| smile-shopify-app-extensions | `~/Projects/smile-shopify-app-extensions` | `.env`, `.shopify/`, `app-config/local.toml`, `shopify.app.local.toml`, `shopify.app.byos.toml` | `smile-cli run pnpm install -r` | `smile-cli run pnpm dev` | `extensions local` | its screen shows the dev preview menu |

Worktrees live at `~/.herdr/worktrees/<repo>/<folder>`, where the folder is the
slug of the branch's last `/` segment, with `-2`, `-3` on a clash, the same rule
as the mod. The main checkouts are never switched, pulled or installed here.

Linear stays untouched: no assignee, no status change.

## 0. Preflight

- Herdr: `herdr-app status` answers and `HC_TERMINAL_ID` is set. Otherwise stop:
  this skill only builds Herdr spaces.
- Docker: `docker info` answers, else `open -a Docker` and poll until it does.
- dev-env-services: `cd ~/Projects/dev-env-services && smile-cli dc up -d --wait`
  (Postgres, Redis, Kafka and the ngrok tunnels all live there).
- The first `smile-cli` call opens the AWS session. The MFA code comes from
  `~/bin/ykman` on its own; if it fails, show the error and stop.

## 1. Pick the branch for each repo

- **Ticket:** see [Related work](#related-work).
- **PRs:** per PR, `gh pr view <n> --repo smile-io/<repo> --json headRefName,isCrossRepository`.
  Each PR's repo gets its branch (a fork's PR gets `pr-<n>`, fetched from
  `+refs/pull/<n>/head:refs/heads/pr-<n>`). Two PRs in one repo: ask which.
  A repo with none gets a main worktree, as with no input.
- **Name:** the same branch in every repo.
- **Nothing:** a main worktree in every repo.

The **main repo**, where Claude runs: the first PR's repo; for a ticket, the
repo of the first PR linked to it when there is one; otherwise smile-core.

### Related work

The same piece of work usually has a PR in several repos, on branches with
different names (`lucaslsl/redeem-at-cart-placement-intermediate` in smile-core
beside `marianoggf/poi-268-redeem-at-cart-placement` elsewhere). Find each
repo's own:

1. Linear: load `mcp__plugin_engineering_linear__get_issue` through ToolSearch;
   keep its `gitBranchName` and every GitHub PR among its attachments.
2. GitHub, per repo: `gh pr list --repo smile-io/<repo> --state open --search "<ID>" --json number,title,headRefName,baseRefName,author,isDraft`,
   plus `gh pr list --repo smile-io/<repo> --state open --head <gitBranchName>`.
   Merge with step 1, dropping duplicates.
3. Pick one PR per repo:
   - A PR whose base is another open PR's branch is a follow-up stacked on it
     (often another ticket). Drop it unless it is the only one.
   - One left: take it.
   - Several left: ask once, one `AskUserQuestion` question per such repo, the
     PRs as options (`#<n> <title>`, author in the description).
   - None: the branch `gitBranchName` when it exists in that repo, else a main
     worktree.

Show the chosen branch per repo in the report, so a wrong pick is visible.

## 2. Get each worktree onto its branch, up to date

Per repo, from its main checkout:

```bash
git fetch --quiet origin main
git fetch --quiet origin "+refs/heads/<branch>:refs/remotes/origin/<branch>"   # fails harmlessly when origin has none
git worktree list --porcelain
```

| State | What to do |
| --- | --- |
| A worktree already has the branch | Reuse it. If it is clean and behind `origin/<branch>`, `git merge --ff-only origin/<branch>` there. Dirty or diverged: leave it and report it |
| The main checkout has the branch | Do not touch the main checkout. Report it, and skip the repo |
| Local branch exists, no worktree | `git branch -f <branch> origin/<branch>` only when `merge-base --is-ancestor <branch> origin/<branch>` holds, then `git worktree add <path> <branch>`. Diverged: add the worktree on the local branch as it is and report it |
| Only on origin | `git worktree add --track -b <branch> <path> origin/<branch>` |
| Nowhere | `git worktree add --no-track -b <branch> <path> origin/main` |

### Main worktrees

Git refuses a second checkout of the `main` branch, and the main checkouts
already hold it. So a main worktree has no branch: it sits on the commit
`origin/main` points to, right after the `git fetch` above, which makes it
exactly as current as GitHub at that moment. It does not move on its own after
that. The folder is `~/.herdr/worktrees/<repo>/main`.

| State | What to do |
| --- | --- |
| No `main` folder | `git worktree add --detach <path> origin/main` |
| `main` exists, clean, and every commit on it is in `origin/main` (`git -C <path> merge-base --is-ancestor HEAD origin/main`) | `git -C <path> checkout --quiet --detach origin/main` |
| `main` exists with local changes or its own commits | Leave it as it is and report it. Make `main-2` (then `-3`) with `--detach origin/main` instead, so this run still starts from current main |

Then check: `git -C <path> rev-parse HEAD` equals `git rev-parse origin/main`.
Report a mismatch as a failure; never report a main worktree as current without
this check.

Work started in a main worktree needs a branch before its first commit:
`git switch -c marianoggf/<slug>`. A commit made with no branch belongs to no
branch and is easy to lose.

Up to date means up to date with the branch's own origin. Never merge or rebase
`main` into an existing branch here: that changes a PR. Report how far behind
`origin/main` it is (`git rev-list --count <branch>..origin/main`), and
`resolve-pr-conflicts` is the skill that merges it.

Then copy the files from the [Repos](#repos) table that the worktree is missing.
Never overwrite one that is already there.

## 3. Dependencies

Run the four repos in parallel, in the background, and wait for them all.

### smile-core

The compose project is named after the worktree folder, so the worktree has its
own containers and its own `<folder>_bundle` volume. Seed that volume from the
main one rather than installing gems from nothing:

```bash
docker volume inspect <folder>_bundle >/dev/null 2>&1 || {
  docker volume create <folder>_bundle >/dev/null
  docker run --rm -v smile-core_bundle:/from -v <folder>_bundle:/to alpine sh -c "cp -a /from/. /to/"
}
smile-cli docker_compose run --rm runner bundle install
smile-cli run bundle exec rails db:create db:migrate 2>&1 | grep -aiE "migrating|migrated|error|abort"
```

`db:migrate` only, never `data:migrate`. The dev database is shared by every
stack, so the branch's own migrations (`git diff --name-only origin/main...HEAD
-- db/migrate db/post_migrate`) apply to it for everyone: name them in the report.

`db/structure.sql` comes back modified after the migrate, because the shared
database carries migrations from other branches. When the branch itself does not
change that file, `git checkout -- db/structure.sql` so the new worktree starts
clean. When it does, leave the file and say so.

### pnpm repos

`smile-cli run pnpm install` in smile-admin and smile-ui, and
`smile-cli run pnpm install -r` in smile-shopify-app-extensions. The `-r` matters
there: it is a pnpm workspace of many extensions.

## 4. Pick the ports, never stopping anything

What other checkouts run stays running. An app whose default port is taken
starts on the next free one instead. Find what holds each port:

| App | Default | Next free from | Check |
| --- | --- | --- | --- |
| smile-core | 3000 | 3010 | `docker ps --filter publish=<port> --format '{{.Names}}'`, then its `/app` mount source |
| smile-admin | 3004 | 3005 | `lsof -tnP -iTCP:<port> -sTCP:LISTEN`, then its folder: `lsof -a -p <pid> -d cwd -Fn` |
| smile-ui | 3031 | 3032 | same as smile-admin |

Held by this same worktree: leave it running and do not start it again. Free
ports are checked with the same command, one by one up from the "next free"
column. smile-admin has no `strictPort` and would drift on its own, so always
pass the port explicitly.

### smile-core beside another stack

When any other smile-core stack has containers running
(`docker ps --filter label=com.docker.compose.service --format '{{.Names}} {{.Label "com.docker.compose.project"}}'`),
this worktree's stack runs side by side with it, whatever port it gets. Every
stack shares the Postgres, Redis and Kafka in dev-env-services, so:

- **Redis:** the worktree gets its own Redis database index, so the other
  stack's Sidekiq never takes this branch's jobs. Pick the lowest index from 5
  up that is empty (`docker exec dev-env-services-redis-1 redis-cli -n <i> dbsize`
  is `0`) and write it to `config/settings/development.local.yml` in the
  worktree (git-ignored, and it does load), for `sidekiq`, `cache_store`, `auth`,
  `rate_limiters` and `mutex` (`redis_url: redis://redis:6379/<i>`). A worktree
  that already has the file keeps its index.
- **Kafka:** do not start `karafka-all-topics`. It would join the other stack's
  consumer group and split its messages. Say so in the report.
- **Database:** still shared. That is normal for these stacks.

### smile-admin and smile-core off their defaults

When either one is off its default port, connect them to each other over
localhost, since the ngrok tunnels keep pointing at 3000 and 3004:

- smile-admin starts with `PUBLIC_SMILE_API_HOST=localhost:<this worktree's core port>`.
- smile-core's `config/settings/development.local.yml` sets
  `smile_admin_base_url: http://localhost:<this worktree's admin port>`, the
  origin CORS allows (`config/initializers/cors.rb:20`). `settings.yml` alone
  would force `https://` on it.

### Extensions: no second dev session

`shopify app dev` has no port to move: a second session on the same app would
replace the first one's preview on the dev store. When `pgrep -fl "shopify app dev"`
shows one running from another folder, do not start the extensions server.
Make its space anyway, with a plain shell as its `extensions local` tab, and
report which folder holds the session.

## 5. Herdr spaces and servers

One space per worktree, and in it one tab, named from the [Repos](#repos)
table's "Server tab" column, running that app's server. The main repo's space
also gets a Claude tab after it.

When `herdr-app ls` already shows a space on that worktree (its folder or a
terminal's folder is inside it), use it. If one of its tabs already runs the
server, rename that tab (`herdr-app do tab.rename --id <tab id> --name "<server tab>"`)
and keep it. Otherwise add the server tab. New spaces:

```bash
# the server is the space's first tab
herdr-app do space.new --folder <path> --tab "<server tab>" --argv '["sh","-c","<server command>"]'

# main repo only: Claude after it
herdr-app do tab.new --space <space id> --folder <path> --argv '["claude"]'
```

Each `do` prints `{space, tab, terminal}`: keep the terminal ids to read the
servers. Make the main repo's space last, so it is the one left selected.

### Pin every server tab

Pin each server tab for the agent, so it cannot close by accident and an unpin
by hand shows why it is there:

```bash
reason=$(python3 -I -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "Runs <app> (<branch>) on :<port> for <ticket or PR>")
herdr-app do "my-tabs.hold:<server terminal id>:$reason"
```

The extensions reason names `shopify app dev` instead of a port. A tab that is
already pinned gets its reason replaced, which is harmless.

### smile-core

On port 3000 with no other stack running:

```bash
smile-cli docker_compose up -d web sidekiq-all-queues-worker karafka-all-topics && smile-cli docker_compose logs -f --tail 50 web sidekiq-all-queues-worker karafka-all-topics
```

Beside another stack: `web` cannot use `up`, because `docker-compose.yml:77`
publishes `3000:3000`. Run it with its own port, and leave Kafka out:

```bash
docker rm -f <folder>-web 2>/dev/null; smile-cli docker_compose run -d --name <folder>-web -p <port>:3000 web && smile-cli docker_compose up -d sidekiq-all-queues-worker && docker logs -f --tail 50 <folder>-web
```

`up -d` or `run -d`, then follow the logs: closing the tab stops the log
stream, not the stack.

### smile-admin and smile-ui

`smile-cli run env PORT=<port> pnpm start`, adding
`PUBLIC_SMILE_API_HOST=localhost:<core port>` for smile-admin when step 4 says
so. The variables go after `smile-cli run`, inside `env`, so the values
smile-cli injects do not replace them.

smile-ui ignores `PORT`: its `vite.config.ts` pins 3031 with `strictPort`, so
it fails when 3031 is taken. Pass the port as a flag instead,
`smile-cli run pnpm start --port <port>`, which pnpm appends to `vp dev`.

### smile-shopify-app-extensions

`pnpm dev` rebuilds the theme extension and runs `shopify app dev` on the
`Smile.io (mariano)` app and `smile-internal-shop-mariano`, which pushes a dev
preview of every extension to that store. It takes a few minutes. Read it with
`hc read <terminal> --lines 40`. A login link, a device code or a store-access
line is a step only the user can take: show the line and leave it there.

## 6. Verify

Poll every check from the [Repos](#repos) table on the port each app got, in
the background, and never report an app as up without its check passing. For
smile-core, also confirm the container behind its port mounts this worktree: a
green `/up` only proves some Rails is up. For smile-admin off its default port,
also load `http://localhost:<admin port>/` in the browser and check that its
API calls to the worktree's core are not blocked by CORS.

Then the tunnels, only for apps this worktree serves on their default port:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://marianogonzalez-smile-api.sa.ngrok.io/up
curl -s -o /dev/null -w '%{http_code}\n' https://marianogonzalez-smile-app.sa.ngrok.io/
```

A 502 means the tunnel is up and the app is not; a timeout means the ngrok
container is down (step 0).

## 7. Name the new spaces

Last step: name every space this run created after its worktree folder,
targeting each by its space id
(`herdr-app do space.rename --id <space id> --name "<folder>"`). No status
emoji: a new worktree carries none. Reused spaces keep their names.

## Report

One table, nothing before it:

| Repo | Branch | Worktree | Server | Status |
| --- | --- | --- | --- | --- |
| smile-core | main at c6e80ac320 (no branch) | ~/.herdr/worktrees/smile-core/main | http://localhost:3000 | ok |

`ok` means its check passed. Anything else gets a few words in the cell
(`waiting for Shopify login`, `diverged from origin`, `12 behind main`,
`dev session held by ~/Projects/smile-shopify-app-extensions`), with one line
below the table per non-ok row saying what the user has to do. Then one line
each, only when they apply: migrations this branch applied to the shared
database; apps on another port, which the tunnels, the Shopify-embedded admin
and the storefront do not reach (those still go to the checkout on the default
port); and Kafka not running in a side-by-side stack.

## Stopping

Not part of this skill's run, and this skill never stops another checkout's
servers. When asked later, first take the pin off its server tab with
`herdr-app do "my-tabs.release:<server terminal id>"`. Then smile-core with
`smile-cli docker_compose stop ...` from the worktree, plus
`docker stop <folder>-web` for a side-by-side stack; smile-admin and smile-ui by
closing their `local` tab; the extensions with `q`, then
`smile-cli run pnpm shopify app dev clean`, since the dev preview stays on the
store after `shopify app dev` stops. `close-worktree-safe` closes a worktree.

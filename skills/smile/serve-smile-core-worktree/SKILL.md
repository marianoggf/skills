---
name: serve-smile-core-worktree
description: Make localhost:3000 serve the smile-core API from the current git worktree instead of the main checkout, and put it back afterwards. Use when a backend change has to be exercised through a real client — smile-internal, smile-admin, a curl against the API — and the worktree's code is not what the running container serves, or when the browser shows old behaviour that the specs say is fixed.
---

# Serve smile-core from this worktree

`docker-compose.yml:51` mounts `.:/app` and compose names the project after the
directory it runs from, so a worktree already gets its own stack: its own
containers, its own volumes, its own `/app`. `smile-cli run` in a worktree has
always used the worktree's code — that is why tests there run what you edited.

The gap is the **web** container. `docker-compose.yml:77` publishes `3000:3000`,
and only one stack can hold a host port, so `localhost:3000` keeps serving
whichever checkout started first — normally `~/Projects/smile-core`.

This skill swaps which stack owns port 3000, then swaps it back. One backend at
a time, no config edits, and ngrok and the frontends keep pointing at 3000.

## Check first

```bash
docker inspect smile-core-web-1 --format '{{range .Mounts}}{{if eq .Destination "/app"}}{{.Source}}{{end}}{{end}}'
```

If that path is already the worktree, there is nothing to do — say so and stop.

## 1. Bring the worktree's dependencies across

Two files never come through `git worktree add`, both gitignored, and the app
boots wrong without the first:

```bash
# Real integration credentials (Shopify, BigCommerce, Klaviyo, …)
cp ~/Projects/smile-core/config/settings.local.yml config/settings.local.yml

# Dev-only initializers, e.g. zz_local_force_ipv4.rb for Shopify calls on macOS
cp ~/Projects/smile-core/config/initializers/zz_*.rb config/initializers/ 2>/dev/null
```

Gems: the worktree's `_bundle` volume is already primed if tests have run there
(`docker volume ls | grep "$(basename "$PWD")_bundle"`). If it is missing, seed it
from the main one rather than waiting on a cold install:

```bash
docker run --rm -v smile-core_bundle:/from -v "$(basename "$PWD")_bundle":/to \
  alpine sh -c "rm -rf /to/* && cp -a /from/. /to/"
```

## 2. Decide about the database

Both stacks talk to the same shared Postgres in `dev-env-services`. That is
usually what you want: the data you are testing against is the data you already
have.

Fork it only when the branch **runs migrations**, so the shared dev DB does not
end up on your branch's schema. The core-squad script does it in seconds:
`~/Projects/ai-skills-gallery/core-squad/lucas/implement/scripts/db-fork.sh`, undone with
`db-unfork.sh`. Say which of the two you chose.

## 3. Swap the stacks

```bash
cd ~/Projects/smile-core && smile-cli docker_compose stop web
cd <worktree> && smile-cli docker_compose up -d web
```

Wait for it and check the health endpoint — never report a URL you have not
fetched:

```bash
until curl -s -o /dev/null --max-time 2 http://localhost:3000/up; do sleep 2; done
curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:3000/up
```

Then confirm it is really the worktree behind the port, by the same inspect as
above against the new container (`<worktree-dir>-web-1`). A green `/up` only
proves *a* Rails is up.

Booting takes longer than a frontend dev server. Run it in the background and
poll; do not leave a tool call blocked on it.

## 4. Say what changed

Tell the user, in one line: port 3000 now serves the worktree, the main stack's
`web` is stopped, and its sidekiq and karafka containers are **still running the
main checkout's code**. That split matters for anything that round-trips through
a job or a Kafka topic — the request runs your branch, the background work does
not.

## 5. Put it back

Always offer this when the testing is done, in the same message as the result:

```bash
cd <worktree> && smile-cli docker_compose stop web
cd ~/Projects/smile-core && smile-cli docker_compose up -d web
until curl -s -o /dev/null --max-time 2 http://localhost:3000/up; do sleep 2; done
```

Use `stop`, not `down`: `down` removes the worktree's containers and network, so
the next swap pays the full startup again for nothing.

If a database was forked, run `db-unfork.sh` at the same time.

## Do not patch the main checkout instead

Copying a worktree's diff into `~/Projects/smile-core` to make the running
container serve it is not a shortcut — it puts uncommitted changes in a checkout
the user did not ask you to touch, and it silently collides with whatever work is
already sitting there. Swap the stacks.

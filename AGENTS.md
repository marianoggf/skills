# Working in this repo

This repo holds Mariano's agent skills. `README.md` says what each one does.

## Layout

Skills live in bucket folders under `skills/`, one folder per skill with a `SKILL.md`:

- `smile/`: only makes sense at Smile (its repos, Linear, Slack, Datadog, deploys, snel). If a skill names a Smile repo, channel, account or tool as part of its job, it goes here.
- `engineering/`: code work that is not tied to Smile.
- `productivity/`: writing, answer formats, lists, terminal workspaces.
- `personal/`: personal admin.

A skill's folder name is its `name` in the frontmatter, and names are unique across buckets: once linked, every bucket shares one flat skills directory.

## Rules

- Every skill is listed in its bucket's `README.md` and in the top-level `README.md`, with the name linked to its `SKILL.md` and a one-line description, under **User-invoked** (it says it runs only when its `/name` is typed) or **Model-invoked**.
- Adding, removing, renaming or moving a skill between buckets: update both READMEs, then run `scripts/link-skills.sh` so `~/.claude/skills` and `~/.agents/skills` match.
- Skills refer to each other by name (`` `draft-reply` ``), not by path. A relative link to another skill's files has to go through the bucket (`../../productivity/draft-reply/SKILL.md`), since the link resolves inside the repo.
- Skills that are not Mariano's (Matt Pocock's, a teammate's, ones a tool installs) stay out of this repo.
- `node scripts/check.mjs` checks all of the above; CI runs it on every push.
- No secrets in any file: tokens, keys, passwords other than throwaway local ones. This repo is private, but treat it as shareable.
- Never add Claude or AI attribution to commits, PRs or files.

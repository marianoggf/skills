---
name: resolve-pr-conflicts
description: >-
  Find my open pull requests that conflict with main and fix them by merging
  main into the PR branch locally and pushing, so the conflict is gone both
  locally and on GitHub. Stashes and restores local work, regenerates
  conflicting lockfiles and structure.sql rather than hand-merging them,
  resolves every other conflict by keeping both sides' changes, and aborts
  cleanly only when the two sides changed the same thing in different ways.
  Use when asked to fix
  or resolve PR conflicts, unblock conflicting PRs, or bring my PR branches up
  to date with main. Mutates: it
  commits a merge and pushes to my PR branches. Never force-pushes and never
  rebases.
---
# Resolve PR conflicts

Only my own open PRs, only merge commits, never a force-push. A conflict caught
the morning it appears costs minutes; a week later it costs an afternoon.

Invoking this skill **is** the authorization to merge and push to my PR
branches, including resolving the conflicts by hand. Do not stop to ask per
branch. It is not authorization to touch anybody else's branch, to rebase, to
force-push, or to choose between two different changes to the same thing.

## 1. Find the conflicting PRs

```sh
gh search prs --owner smile-io --author @me --state open --json url,title,repository
```

`headRefName` is not one of this command's JSON fields — asking for it exits 1
with `Unknown JSON field`, and the skill stops before it has found anything. The
per-PR query below returns the branch name anyway, so take it from there.

For each, read `mergeable`:

```sh
Q='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){mergeable headRefName baseRefName}}}'
gh api graphql -f query="$Q" -F o=smile-io -F r=<repo> -F n=<n> --jq '.data.repository.pullRequest'
```

`UNKNOWN` means GitHub is still computing it lazily — **retry once** before
concluding anything. Only `CONFLICTING` is work. Nothing to do → say so and
stop; that is the normal outcome.

Skip, without touching them:

- a PR whose base is not `main`, since a stacked PR's conflict is a decision
  about the stack, not a mechanical merge (see `sync-stacked-prs`)
- a draft PR that has no reviewer yet, if the merge would only churn it
- any repo whose local checkout is missing

## 2. Only the three local checkouts

`~/Projects/smile-core`, `~/Projects/smile-internal`, `~/Projects/smile-admin`,
and only those: **never work in a git worktree**,
even when the session's working directory is one. Compare absolute paths, since
`git rev-parse --git-dir` prints `.git` from either place:

```bash
[ "$(git rev-parse --absolute-git-dir)" = "$(git rev-parse --path-format=absolute --git-common-dir)" ] \
  && echo "main working tree" || echo "worktree"
```

A conflicting PR in a repo with no local checkout is reported, not fixed. The
one exception is a branch that a worktree already has checked out, in step 4.

## 3. Per repo: park local work first

These checkouts are shared with other sessions, so assume the tree is dirty and
the branch is not the one you want.

```bash
git -C <repo> status --porcelain          # record this, you verify against it later
git -C <repo> branch --show-current       # record it, you return to it by name
```

**Refuse to start** when the repo is mid-merge, mid-rebase or mid-cherry-pick
(`.git/MERGE_HEAD`, `rebase-merge/`, `rebase-apply/`, `CHERRY_PICK_HEAD`
present). Somebody is in the middle of something; report and move on.

Dirty tree → stash with a label, then verify the push actually cleaned it:

```bash
git stash push -u -m "resolve-pr-conflicts/<repo>"
git status --porcelain      # expect empty
```

**Never trust the exit code.** A root-owned untracked directory makes `-u` fail
its cleanup while still writing the entry, so tracked changes stay in the tree.
If anything is left, do not carry on over it: restore the stash and report the
repo as untouched.

## 4. Merge main into the branch

```bash
git fetch --quiet origin main
git switch <headRefName>
git merge origin/main
```

Not a rebase and not a pull: a merge commit keeps the PR's history and the
author's commits intact, and never needs a force-push.

If `git switch` fails because untracked files are in the way, stop for this
repo and report. Do not force it.

If it fails with `already used by worktree at '<path>'`, which is the normal
case for a PR with its own Orca worktree, do the merge in that worktree
instead, but only when `git -C <path> status --porcelain` is empty, nothing is
in progress there (the step 3 check, against `git -C <path> rev-parse
--absolute-git-dir`), and its `HEAD` equals `origin/<headRefName>`. Anything
else there is somebody's work in flight: report the PR as left alone. Step 7
still puts back the main checkout that step 3 parked; the worktree needs
nothing put back, only a check that its tree is clean again.

## 5. Resolve, or abort cleanly

Resolve every conflict you can. Only a real contradiction goes back to me.

**Generated files — regenerate, never hand-merge:**

- `pnpm-lock.yaml` → resolve `package.json` first if it also conflicted, then
  `smile-cli run pnpm install && git add pnpm-lock.yaml`
- `db/structure.sql` → `git checkout --theirs db/structure.sql`, then
  `smile-cli run bundle exec rails db:migrate && git add db/structure.sql`
  (`--theirs` during a merge means the branch being merged in, i.e. `main`)

**Everything else — keep both sides.** Code, docs, config, migrations: most
conflicts are two changes on neighbouring lines that git will not place for
you, not two changes that disagree. Take one file at a time.

1. See what each side changed against the merge base, and which commits on
   main did it:

   ```bash
   base=$(git merge-base HEAD MERGE_HEAD)
   git diff --word-diff=plain "$base" HEAD -- <file>        # the PR's change
   git diff --word-diff=plain "$base" MERGE_HEAD -- <file>  # main's change
   git log --format='%h %an %s' "$base"..MERGE_HEAD -- <file>
   ```

2. Write the file so it carries both changes in full. Add nothing that
   neither side wrote, beyond what joining them needs, such as the PR's new
   call written against a method that main renamed.

3. Check the result against each side. Against main it must show only the
   PR's change, and against the PR head only main's change. No markers may
   be left:

   ```bash
   git diff --word-diff=plain MERGE_HEAD -- <file>   # expect the PR's change only
   git diff --word-diff=plain HEAD -- <file>         # expect main's change only
   grep -nE '^(<<<<<<<|=======|>>>>>>>)( |$)' <file> # expect nothing
   ```

4. For Ruby, run `smile-cli run bundle exec standardrb <files>` on the
   resolved files before committing. CI runs the specs on the push, and
   `merge-my-approved-pr` waits for them before it merges.

Once every file is resolved, `git add` them and finish the merge with
`git commit --no-edit`.

**Abort only on a contradiction.** Both sides rewrote the same words
differently, one deleted or moved what the other edited, or each changed the
same behaviour in a different direction. Keeping both is impossible there, and
choosing one decides what the code does, which is mine to decide.

```bash
git merge --abort
```

Abort leaves the branch exactly as it was: the PR still says `CONFLICTING`,
the ⚠️ shows up in the briefing, and I decide. Name the file in the report and
say in one clause what each side did.

## 6. Push, and only then

```bash
git push origin <headRefName>
```

Plain push, no `--force`, no `--force-with-lease`. A merge commit fast-forwards
the remote branch, so if the push is rejected somebody else pushed meanwhile:
fetch, merge again, push once more. If it is rejected twice, stop and report —
do not escalate to a force.

Confirm the fix landed rather than assuming:

```sh
gh api graphql -f query="$Q" -F o=smile-io -F r=<repo> -F n=<n> --jq '.data.repository.pullRequest.mergeable'
```

Expect `MERGEABLE`, retrying once through `UNKNOWN`.

## 7. Put the checkout back

In this order, always, even when a step above failed:

```bash
git switch <recorded starting branch>     # by name, never `git switch -`
ref=$(git stash list | grep "resolve-pr-conflicts/<repo>" | head -1 | cut -d: -f1)
git stash pop "$ref"
```

Then verify against what step 3 recorded: same branch, same dirty files, no
conflict markers, nothing of ours left in `git stash list`. A pop can strand a
file the same way a push can — restore a missing one by path
(`git checkout "$ref" -- <path>`, quoting the ref) rather than leaving it lost.

**Never `git stash drop` an entry you did not create, never `git stash clear`.**
An entry of ours left behind after everything is restored is a duplicate: drop
it only after proving, file by file, that the tree already holds every byte
(untracked files live in the entry's third parent, `$ref^3`).

## 8. Report

One table, one row per conflicting PR found, and nothing above it.

| PR | Result |
| --- | --- |
| [smile-core#14324](https://github.com/smile-io/smile-core/pull/14324) | fixed, merged main and pushed |
| [smile-admin#10028](https://github.com/smile-io/smile-admin/pull/10028) | left alone: both sides rewrote the same lines of `app/routes/customers.js` |

`Result` is `fixed, merged main and pushed`, or `left alone: <one clause>` with
the reason — a contradiction in a named file, no local checkout, repo
mid-merge, dirty tree that would not park, branch in a dirty worktree, push
rejected twice.

When nothing conflicted, the whole reply is one line:
`No conflicting PRs.` Say what was regenerated (a lockfile, `structure.sql`)
or resolved by hand (the file, and what each side changed) only when it
happened, one line each below the table.

Never mark a PR ready for review, never merge the PR itself, never comment on
it. This skill unblocks a PR; it does not advance it.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

---
name: merge-and-deploy
description: >-
  Take the current branch all the way to production, in a repository owned by
  marianoggf that deploys with Kamal (cocina-3d, orgnotes): commit what is
  left, push, open the pull request, merge it into main and run
  `bin/kamal deploy` from the merged commit, then check that production
  answers with it. Every step already done is skipped without asking. Runs on
  the literal string "/merge-and-deploy" typed in the message, or when the
  user's own message asks for the whole chain in words (commit, push, PR,
  merge and deploy to prod, as in "cuando termines, commiteá, pusheá, creá el
  PR, mergealo y deployá a prod"); never on a request that names only part of
  it. Leaves the worktree open and its tabs alone (that is merge-and-close).
---

# Merge and deploy

Take the branch of the worktree this session works in from wherever it is to
running in production. Typing `/merge-and-deploy`, or asking for the whole
chain in words, is the explicit ask that the global rules require for opening
and merging a pull request and for deploying, for this branch and this run
only. It is not a standing permission for anything else.

Each step looks at the state first and **skips itself when its work is already
done, without asking and without comment beyond one line in the final report**.
Ask the user only when a step can't go on (see § Stop).

## 0. Guard

Run from the session's starting directory, not wherever an earlier `cd` left
the shell.

```bash
gh repo view --json owner,nameWithOwner,defaultBranchRef \
  --jq '[.owner.login, .nameWithOwner, .defaultBranchRef.name] | @tsv'
```

- The owner is not `marianoggf` → say in one line that this skill only runs in
  marianoggf's repositories, and stop.
- No `config/deploy.yml` → say the repo doesn't deploy with Kamal and stop
  before anything runs.
- On the default branch or in the main checkout (not a worktree) → **direct
  mode**: no pull request and no merge (steps 3 and 4); the push goes straight
  to the default branch, and that commit is what gets deployed.

Keep the branch (`git symbolic-ref --short HEAD`), the worktree path
(`git rev-parse --show-toplevel`) and the production host (`proxy.host` in
`config/deploy.yml`).

## 1. Commit

Skip when `git status --porcelain` is empty.

Otherwise follow the `creating-commits` skill: look at the changes, leave no
dead code, write the message the way the repo's history does (in cocina-3d and
orgnotes, Spanish: "Zona: lo que cambia", then a body in prose). First run
what the repo's `CLAUDE.md` says must pass before a commit (cocina-3d:
`bin/rails test`; orgnotes: `bin/ci`), and the linters the repo's CI runs that
it doesn't cover (cocina-3d: `bin/rubocop`, which CI runs as `lint`). If it fails, fix what the failure points
at when it is plainly part of this work and run it again; if it still fails,
stop. Never commit secrets (`config/master.key`, `.env*`), and nothing under
`tmp/`.

## 2. Push

Skip when the branch has an upstream and `git log @{push}..HEAD` is empty.

Otherwise `git push -u origin HEAD`. Plain push only: never force, never
rebase. A rejected push → `git pull --no-rebase` and push again, once. A
conflict in that pull → stop.

## 3. Pull request

Skip in direct mode.

```bash
gh pr list --head <branch> --state all --json number,url,state,isDraft
```

- **Merged** → skip steps 3 and 4.
- **Closed without merging** → stop: someone closed it on purpose.
- **Open** → keep it. A draft → `gh pr ready <number>`.
- **None** → open one against the default branch.
  - Title and body in the repo's style: read the last merged ones
    (`gh pr list --state merged --limit 5 --json title,body`). In cocina-3d,
    a Spanish title like the commits and a body that opens with a paragraph
    of what changed for whoever uses it, then one bullet per area with the
    files in code spans.
  - Written from the full diff against the default branch, not from the
    commits of this session only.
  - The global rules on content hold: no attribution lines, no bot
    boilerplate, tickets and PRs as links. A Linear ticket the branch resolves
    (a `MAR-<n>` in the commits or the branch name) goes in as a link:
    `[MAR-12](https://linear.app/marianoggf/issue/MAR-12)`.

## 4. Merge

Skip in direct mode.

1. **Checks.** Right after a push GitHub may not have the checks yet
   ("no checks reported"): retry for half a minute before taking it as a repo
   without checks. Then `gh pr checks <number> --watch --fail-fast`. A failing
   check that this branch caused and plainly fixes (a lint offense, a test
   the branch broke) → fix it, run step 1's checks, commit, push and watch
   again, once. Anything else failing → stop.
2. **Mergeable.** `gh pr view <number> --json mergeable,mergeStateStatus`.
   `CONFLICTING` → `git fetch origin && git merge origin/<default>`, run the
   pre-commit check from step 1, push, back to 4.1. A conflict that isn't
   plainly resolved by keeping both sides → stop.
3. **Method.** The one the repo's last merged PRs used: a merge commit when
   `gh pr view <last merged> --json mergeCommit` points at a commit with two
   parents, else squash. It must be allowed in
   `gh repo view --json squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed`.
4. **Merge.** `gh pr merge <number> --<method>`, without `--delete-branch`
   (the branch is checked out here). Then `git push origin --delete <branch>`,
   unless GitHub already deleted it.
5. Confirm `gh pr view <number> --json state,mergeCommit` says `MERGED`, and
   keep the merge commit's sha.

## 5. Deploy

Kamal builds the image from the commit checked out where it runs, so the
deploy runs from the merged commit, never from the branch.

1. **Docker.** `docker info` must answer. If it doesn't, `open -a Docker` and
   wait for `docker info` (up to two minutes, with a Monitor or a retry loop,
   not a foreground sleep). Still down → stop.
2. **Secrets.** `config/master.key` must exist in the worktree (Kamal reads it
   through `.kamal/secrets`). Missing → stop and say so; never copy or print
   it.
3. **Check out the merged commit.** `git fetch origin`, then, with a clean
   tree, `git checkout --detach origin/<default>` and check that `HEAD` is the
   merge commit from 4.5 (in direct mode, the commit pushed in step 2). Someone
   else's commit on top of it is fine: it is in main and ships too; name it
   in the report.
4. **Deploy.** `bin/kamal deploy`, in the background with a timeout that fits
   (a build can take several minutes), and wait for it to end. A failure →
   stop with the last lines of its output. Never run `kamal rollback`,
   `kamal app remove` or a second deploy on your own: report and wait.
5. **Check production.**
   - `bin/kamal app version` prints the sha of `HEAD`.
   - `curl -s -o /dev/null -w '%{http_code}' https://<host>/up` answers 200.
   Either one failing → report it as a failed check, with what it printed.
6. **Back to the branch.** `git checkout <branch>`, so the worktree is where
   the user left it. In direct mode there's nothing to go back to.

## Stop

When a step can't go on (a check failing, a conflict that isn't plain, a PR
closed by hand, the test suite failing after a fix, Docker down, the deploy
failing), don't run the steps after it. Leave the worktree on its branch (go
back to it if step 5.3 had detached it), report what was done, which step
stopped and the exact error, and wait. What already ran (a commit, a push, a
PR, a merge) stays.

## Report

One line per step: done, with the commit, PR or deploy as a link
(`[#36](https://github.com/marianoggf/<repo>/pull/36)`, the production URL), or
skipped and why ("nothing to commit", "PR already merged", "direct mode: no
PR"). Then whether production answers with the merged commit.

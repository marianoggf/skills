---
name: sync-stacked-prs
description: >-
  Propagate upstream changes down a stack of dependent pull requests. Use when
  branches are stacked (each PR based on the previous, ending at main) and you
  need to pull the latest, merge main into the base branch, and cascade the
  merges down each branch in order, pushing each. Use when asked to sync,
  restack, or update a stack of PRs after something merged.
---
# Sync a stack of dependent PRs

Propagate changes down a chain of stacked branches: main -> PR A -> PR B -> ...

## Figure out the stack

1. For each PR involved, read its head and base branch
   (`gh pr view <n> --json headRefName,baseRefName`). The base tells you the parent, so you can order
   the stack from the bottom (based on main) to the top.
2. Confirm the order with the user if the bases do not form one clear chain.

## Sync

1. `git status` first. If the tree is dirty, stop and ask.
2. `git fetch origin`.
3. Fast-forward main: `git checkout main && git pull --ff-only`.
4. From the bottom of the stack up, for each branch:
   - `git checkout <branch> && git pull --ff-only`
   - Merge its parent in: `git merge <parent> --no-edit`
   - If it conflicts, stop and report the conflicting files. Do not guess a
     resolution unless the user asked you to.
   - `git push`
5. Report each branch with its new short SHA and whether the merge was clean.

## Notes

- Use merge, not rebase: these branches are shared and pushed, and rewriting a
  pushed stack forces everyone downstream to reset.
- Never force-push.
- Run checks (lint, typecheck, test) only after a merge that had real code
  conflicts you resolved. Clean or trivial merges (lockfiles only) do not need a
  run.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

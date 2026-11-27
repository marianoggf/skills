---
name: creating-commits
description: >-
  Standard workflow for creating git commits in any project: inspect the
  changes, check that they leave no dead code and no comments that do not earn
  their place, write a message that matches the repository's own history, run
  the hooks, and push when asked. Use whenever the user asks to commit, commit
  and push, or save changes to git.
---
# Creating commits

The standard way to create a commit in any repository. Follow it every time.

## Workflow

1. **Look before you write.** In parallel, run `git status`, `git diff` (and
   `git diff --cached` for staged work), and `git log --oneline -15`. Understand
   what changed and why.

2. **Decide what to commit.**
   - Take only into account the STAGED changes unless there are none. In that
     case, stage all changes.
   - If an MD file used like a TODO list or like an obvious guide or temp file,
     staged or not, unstage it and don't commit it.
   - Never stage secrets (`.env`, credentials).

3. **Check for dead code.** Read the diff and look for code the commit leaves
   unreachable or unused:
   - Something added by the diff that nothing calls, renders, imports, or
     exports for outside use.
   - Something the diff orphaned: a function, component, hook, constant, type,
     translation key, CSS class, route, mock handler, or file whose last caller
     the diff removed or renamed.
   - Branches that can no longer be taken, conditions that are always true or
     always false, `export`s no longer imported anywhere, and dependencies no
     longer used.

   Verify each suspect by searching the whole repository for its name (including
   string and dynamic usages) before calling it dead. Test files, public API
   barrels, generated files, and entry points count as callers.

   If you find dead code, **stop — do not commit.** Report each finding with its
   file, line, and why it is now dead, propose the fix (delete it, or wire it up),
   and wait for the user to decide.

4. **Check the comments the diff adds.** A comment is a second thing to keep
   true, and everyone who opens the file pays for it. Before committing one, ask:

   - **Does this file comment like that?** Read the neighbours, not just your
     line. A key sitting in a long list of bare keys, or a function among
     uncommented functions, should not sprout a preamble. Norms differ by repo
     and by file inside a repo — `smile-internal` comments heavily and says so
     in its own guidance, so be looser there; `smile-admin` and `smile-core` are
     far sparser. Reading the surrounding 30 lines settles it.
   - **Does it explain the code, or the ticket?** A comment narrating the bug you
     just fixed is a changelog entry in the wrong place. Ask whether it still
     earns its lines for someone reading the file in a year who never saw the
     issue. The story of the fix belongs in the commit message and the pull
     request, which is where people go looking for it.
   - **Could the code say it instead?** A clearer name, a small extraction, a
     named constant, or a type beats a comment explaining an unclear one. Reach
     for a comment only when the code genuinely cannot carry the meaning.
   - **What does it cost right here?** Four lines of prose above a one-line entry
     in an otherwise uniform list is noise, however true the prose is. Weigh it
     against how quiet the surrounding code is.

   What survives all four: the *why* nobody can infer from the code — an outside
   constraint, a workaround for someone else's bug (with a link), a choice that
   looks wrong until you know the reason, or a warning that the obvious
   simplification is a trap. Everything else comes out, and its content moves to
   the commit message or the pull request.

   Unlike dead code, this is not a stop-and-ask: delete the comment, keep what it
   said for the message or the description, and mention it in your summary.

5. **smile-core only: auto-format Ruby.** If the repository is `smile-core`,
   auto-format the staged Ruby changes with `standardrb`, stage the change that
   resulted from this, and then proceed with the rest.

6. **Write the commit message.** Check other commit messages of the current
   repository and copy the structure. On top of matching that structure:
   - A main title of 50 characters long tops.
   - No ticket number in the title. `Sideload a customer's VIP tier in Mirage`,
     not `ACT-2139: sideload a customer's VIP tier in Mirage`. The branch name
     already carries the ticket, and the title's 50 characters are better spent
     saying what changed. This holds even when older commits in the repo prefix
     one.
   - Add an empty line between the title and the items.
   - Add short items for the specific but relevant code changes.
   - Each item can be as long as needed, but try to keep it short anyway (no
     more than 65 characters per item tops unless more makes a lot of sense).
   - No more than 5 items per commit message.
   - Use a new line for each item.
   - Each item must start with a dash (-) for readability.
   - Make all as simple and understandable as possible.
   - Pass the message to `git commit` via a HEREDOC so the formatting survives.

7. **Run the hooks.** Commit normally so pre-commit hooks (lint, format, tests)
   run. This is the default — do not bypass hooks.

8. **If the commit is rejected, read why:**
   - **Real problems** (lint errors, failing tests, formatting): fix them and
     commit again. Never paper over them.
   - **The hook itself cannot run** (broken tooling, wrong runtime version,
     missing workspace/deps — e.g. a git worktree, a fresh CI box, or a pnpm/Node
     mismatch): the hook's *checks* still matter. Run the equivalent check
     manually on the changed files (the linter/formatter/tests the hook would
     have run), fix anything it reports, and only then commit with
     `--no-verify`. Always say in your summary that the hook could not run and
     that you verified its checks by hand.

9. **Push only when asked, or when `git-commit-authorization` allows it.** If
   the user asked to push, or the branch is the head of my own open draft PR
   (that skill's section 1), `git push` after the commit succeeds, then report
   the branch and short SHA.

10. **Refresh the pull request description.** Only after a push, and only when
    the branch already has an open pull request: follow
    [`refresh-pr-description`](../refresh-pr-description/SKILL.md) so the body
    describes the branch as it now stands, with no trace of what this push
    changed.

## Safety

- Never touch `git config`.
- Never `push --force`, hard reset, or amend a pushed/other-author commit unless
  the user explicitly asks.
- Only `--amend` a commit you just made in this session that has not been pushed.
- Only commit when the user asked you to, or when `git-commit-authorization`
  allows it (my own open draft PR). Don't create empty commits.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

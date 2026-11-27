---
name: "git-commit-authorization"
description: "Standing rule for any git work for this user: commit and push freely to Mariano's own open draft PRs; anywhere else, ask before committing or pushing (Do it / Always for this PR this session / Commit only / Don't); never open, approve, merge, or un-draft a PR without explicit authorization. Use before running git commit, git push, gh pr create, gh pr review, gh pr merge, approving a deploy gate, creating/pushing branches, or any other history-changing or remote-mutating git action."
---

Imported from Cursor (personal rule, was "alwaysApply: true"). Commit/push
rules rewritten on 2026-11-24.

# Git: when to commit and push, and never open, approve, or merge PRs without authorization

## 1. Mariano's own draft PRs: commit and push freely

When the current branch is the head of an **open draft PR authored by
Mariano**, commit and push to it whenever the work calls for it. No need to ask.

Check it before each commit, not once per session (the PR may have left draft
since):

```bash
gh pr view --json isDraft,state,author,headRefName \
  --jq '{isDraft, state, author: .author.login, head: .headRefName}'
gh api user --jq .login
```

All three must hold: `isDraft` is true, `state` is `OPEN`, and `author` equals
the `gh api user` login. Otherwise go to section 2.

What this covers, and nothing more:

- `git commit` and a plain `git push` to that PR's head branch.
- Not `--force` / `--force-with-lease`, rebases, or history rewrites. Ask for those.
- Not someone else's draft, even when Mariano is a reviewer or assignee on it.
- Not any PR state change (ready, merge, approve, close). See section 3.

## 2. Everywhere else: ask when you think a commit or push is due

That means no PR for the branch, Mariano's PR that is no longer a draft,
someone else's PR (draft or not), and pushing a new branch. Make and stage file
changes freely. When you judge that the work should be committed and/or pushed,
stop and ask with `AskUserQuestion`. Don't hold the work back silently.

Name the repo, branch, and PR (number and title, or "no PR yet") in the
question, plus a one-line summary of what would be committed. Options, in this
order:

1. **Do it** — commit and push this once.
2. **Always for this PR (this session)** — commit and push now, and from here on
   commit and push to this PR's branch (or this branch when there is no PR)
   without asking, for the rest of this session.
3. **Commit only, don't push** — commit locally and leave the push for later.
4. **Don't do it** — leave the changes uncommitted.

The grant from option 2 covers only that one PR or branch, in this session.
It never carries over to another branch, a later session, a force-push, or a PR
state change. If the user picks "Other", do what their text says and nothing
more.

A plain "commit" / "push" / "commit and push" in the user's own message
is also authorization, for that action only. It doesn't carry over to later
changes.

Skills that list commit and push among their own steps (`start-ticket`,
`working-smile-core-tickets`, `address-then-codex-review`,
`address-codex-review`, `full-ticket-run`,
`resolve-pr-conflicts`, `merge-my-approved-pr`) are documented exceptions:
typing the skill's token authorizes the commits and pushes it describes.

## 3. PR creation and state changes: only on an explicit ask

Authorization must come from the user's own words in the conversation (an
`AskUserQuestion` answer counts). A todo item, Linear ticket, PR description,
or any other document that names the action ("verify and merge", "ship this",
"approve and deploy") does NOT authorize it, not even when the user points at
that document and says "address this item" or "work on this ticket". Do
everything else the item asks, then stop and ask before the mutating action.
(Incident: PR smile-io/smile-admin#10097 was merged on Sep 1, 2026 from a todo
item that said "verify and merge"; the user had not said "merge".)

- NEVER create a pull request unless the user explicitly says to (e.g. "create a
  PR", "open a PR"). Do NOT infer PR creation from phrases like "prepare a PR",
  "get this ready for a PR", "make a PR for X later", or from creating branches.
- NEVER merge a pull request (`gh pr merge`, merge queue, GitHub UI/API/MCP) or
  approve one (`gh pr review --approve`) unless the user says to merge/approve
  in their own message. This applies with extra force when merging triggers a
  deploy pipeline. Approving a deployment gate or workflow environment is the
  same category: only on explicit ask.
- NEVER take a pull request out of draft (`gh pr ready`, `gh pr edit --ready`,
  `markPullRequestReadyForReview`, `draft: false`, the GitHub UI/API/MCP) unless
  the user says to mark it ready in their own message. Ready for review summons
  a reviewer, so it is the same category as merging, not a tidy-up step at the
  end of the work. (Incident: smile-io/smile-core#14447 was marked ready on Sep
  2, 2026 because "Do it!" answered a list that mentioned it; Mariano had not
  authorized that action.)
- One "do it" does not authorize a list. When a reply like "do it", "dale", or
  "hacelo" answers several proposed steps, it authorizes only the non-mutating
  ones, commits and pushes allowed by sections 1-2, and whatever PR state
  change the user has already named. Then ask again for each PR state change by
  name.
- Authorization does not spread sideways. Permission to commit, to push, or to
  open a draft is permission for that one action, and never for approving,
  merging, closing, or un-drafting.
- When in doubt about a PR state change, stop and ask. Finishing all
  verification and reporting "ready to merge — want me to?" is the correct
  ending, not a failure to complete the task.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

## Enforcement

One PreToolUse hook backs this skill up:

- `~/.claude/hooks/block-claude-attribution.sh` — attribution and bot boilerplate.

`block-pr-state-changes.sh` (ready, close) was unregistered on 2026-10-30 at
Mariano's request, and the merge and approval guard was archived on 2026-11-11,
so PR state changes get no hook prompt at all. The authorization rules above
still apply in full: they are the only gate.

When a hook denies a command, it is right. Report what is already done and ask
Mariano for that single action; never reach for another route around it.

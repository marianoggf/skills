---
name: add-pending-gh-comment
description: >-
  Add an already-drafted code review comment to the user's pending review on a
  GitHub pull request, anchored to a line of the diff, without submitting the
  review. Runs ONLY on an explicit ask in that same message: the literal
  string "/add-pending-gh-comment", or a direct instruction to add, stage or
  queue the comment on GitHub. Never triggered by intent, by context, or as
  the natural next step after drafting. Never submits, approves, or requests
  changes.
---
# Add a pending GitHub review comment

Write one comment into the user's pending review on a pull request. It stays
invisible to everyone else until the user submits the review themselves.

This is the sibling of `draft-gh-review-comment`. That skill writes the text.
This one puts it on GitHub, unsubmitted.

## Only on an explicit ask

A pending comment is still a write to an outside service, so the bar is an
instruction, not an inference.

- Run only when the message asks for it: the literal `/add-pending-gh-comment`,
  or a plain instruction naming the action, such as "add it to the review",
  "stage it on the PR", "add it as a draft, don't send it".
- Never run it because it looks like the next step. Drafting a comment,
  approving of a draft, saying "perfect", or working through a list of findings
  are none of them a request to write to GitHub.
- One explicit ask covers one comment. Do not add the rest of a review's
  findings off the back of it, however ready they are.
- When in doubt, show the draft in chat and let the user ask.

## Never submit

- Never pass an `event` (`COMMENT`, `APPROVE`, `REQUEST_CHANGES`) and never call
  `submitPullRequestReview`. Submitting is the user's action and needs its own
  explicit go-ahead every time.
- Never resolve, edit, or delete anyone else's comment or thread.

## What the comment says

Get the text from `draft-gh-review-comment`: its voice rules, its `_nit_`
convention, its anchor rules, and its rule that a `suggestion` block only fits a
contained change. Show the draft in chat, then add it.

If the user hands you text, use it verbatim. Fix an obvious typo and say in one
line that you did.

## Steps

Work out the PR number from the branch when the user does not give one:

```bash
gh pr view --json number -q '.number'
```

**1. Find the pending review.** GitHub allows one pending review per person per
pull request, so an existing one has to be reused. A second one cannot be
created while it exists.

```bash
gh api graphql -f query='
query {
  repository(owner:"smile-io", name:"smile-core") {
    pullRequest(number:14505) {
      reviews(first:10, states:PENDING) {
        nodes { id author { login } comments(first:20){ nodes { path line } } }
      }
    }
  }
}'
```

The `id` is a `PRR_` node id. The listed comments show what is already staged,
worth checking so the new one does not repeat a point.

**2a. A pending review exists.** Add a thread to it. Put the body in a file and
pass it with `-F body=@path`, so backticks, fenced blocks and quotes survive the
shell.

```bash
gh api graphql -F reviewId="PRR_..." -F body=@/path/to/body.md -f query='
mutation($reviewId:ID!, $body:String!) {
  addPullRequestReviewThread(input:{
    pullRequestReviewId:$reviewId,
    path:"app/components/billing/stripe/models/checkout_session.rb",
    line:17,
    side:RIGHT,
    body:$body
  }) { thread { id comments(first:1){ nodes { path line state databaseId } } } }
}'
```

**2b. No pending review yet.** Create one holding the comment and no `event`,
which leaves it `PENDING`.

```bash
gh api graphql -F prId="PR_..." -F body=@/path/to/body.md -f query='
mutation($prId:ID!, $body:String!) {
  addPullRequestReview(input:{
    pullRequestId:$prId,
    threads:[{path:"path/to/file.rb", line:17, side:RIGHT, body:$body}]
  }) { pullRequestReview { id state comments(first:1){ nodes { path line state databaseId } } } }
}'
```

**3. Check the result.** The response must say `state: PENDING` and echo the
path and line you meant. It also carries `databaseId`, which is what the link
back is built from.

Hand back the Files changed link, not the `url` field. That field points at the
conversation tab, where a pending comment does not appear, while the diff view
does show it:

```text
https://github.com/<owner>/<repo>/pull/<number>/files#r<databaseId>
```

While the review is pending the comment is visible only to its author, so the
link opens it for the user and for nobody else.

## Anchoring

- `line` is the line number in the file's new state, with `side: RIGHT`. Use
  `side: LEFT` and the old line number for a line the diff removes.
- For a range, add `startLine` (and `startSide`), with `line` as the last line.
- The line has to be part of the diff, context lines included. Outside that the
  mutation fails. Move to the nearest line the diff covers rather than forcing
  it.
- Follow the anchor rules in `draft-gh-review-comment`: the line that causes the
  thing, the `def` line for a whole method, never a neighbouring line the
  comment does not mention.

## Failure modes worth knowing

- **`User can only have one pending review per pull request`**: one already
  exists, so go back to step 1 and add a thread to it.
- **The `states:PENDING` query returns nothing**: a pending review is visible
  only to its author, so check the authenticated account with
  `gh api user -q .login`.
- **`Pull request review thread line must be part of the diff`**: the anchor is
  outside the diff, see Anchoring.
- **The body arrives with its formatting stripped**: it went through the shell
  instead of `-F body=@file`. Rewrite it from the file.

## Reply to the user

Two or three lines. Where it landed (path and line), the Files changed link
built from `databaseId`, that it is pending, and how many comments the review
now holds. Never imply it was sent.

Write the path as `path/to/file.rb:42` so the terminal makes it clickable, and
put the GitHub link on its own line. Always the Files changed form, never the
`url` the API returns:

```text
Staged on `app/components/billing/stripe/models/session_purpose.rb:41`, pending. Your review holds seven comments, none submitted.

https://github.com/smile-io/smile-core/pull/14505/files#r3936095508
```

A reply that names a line without that link is incomplete, since the user has
no way to open the comment from it.

## Attribution

Everything written through this skill goes out under Mariano's own account and
must read as if he wrote it. The absolute rule in `~/.claude/CLAUDE.md` applies
in full: none of the AI self-identification lines, trailers, templated review
blocks, reaction footers or bot sign-offs it lists may appear in the body. A
PreToolUse hook enforces this, so fix the content rather than working around the
hook.

---
name: stage-pr-review
description: >-
  Code review a GitHub pull request with `/code-review`, keep the findings
  that change behaviour, verify each one against the PR's code, draft them in
  my voice and stage them as one pending review on the PR, anchored to lines
  of the diff, without submitting it. When the review needs a main message,
  that goes to a local Markdown file for me to read, never to GitHub. Nits
  stay out unless "--with-nits" is typed. Runs on the literal string
  "/stage-pr-review" typed in the message, and when "/smile-admin-practices-review"
  or "/smile-core-best-practices" is typed with someone else's PR, which hand
  their review over to it. Never on intent or a similar-looking request, and
  never as the next step after a review was reported in chat.
---

# Review a PR and stage the comments

Run the review, turn the findings that matter into comments the way Mariano
writes them, and put them on GitHub where only he can see them. Submitting is
his click.

## Trigger

Use this skill if and only if the message contains the exact literal string
`/stage-pr-review`, or `smile-admin-practices-review` or
`smile-core-best-practices` hands a PR over to it. They hand over only when
their own name was typed with someone else's PR
(`/smile-admin-practices-review <PR>`). "Review this and stage the comments", "add the findings to
my review", a PR URL on its own, or a review that just finished in chat must
not invoke it. Those get the review reported in chat, and the user asks for
the staging.

## Authorization

Typing `/stage-pr-review`, or one of those two practices skills with a PR, is
the go-ahead for running `/code-review` on the PR
and for creating, or adding to, Mariano's pending review on that PR. It is not
a go-ahead to submit that review in any form, to post a top-level comment, to
put a body on the pending review (the main message lives in a local file, see
step 7), to pass `--comment` or `--fix` to `/code-review`, or to edit, resolve
or delete anyone's threads. Those need their own ask every time.

## 0. Resolve the PR

What follows the token: a PR URL or number, an optional effort level for the
review (`low`, `medium`, `high`, `xhigh`, `max`), the optional flag
`--with-nits`, and any free text narrowing the set ("only the first three",
"skip the test ask"). Without a URL or number, use the current branch's PR
(`gh pr view --json number,url`). Stop and ask when none resolves.

```bash
gh pr view <pr> --json id,number,title,author,headRefOid,headRefName,state,isDraft
```

- Closed or merged: stop and report, there is nothing to stage.
- `id` is the `PR_` node id the mutations take. `headRefOid` is the code every
  claim is checked against.
- The author's first name comes from `gh api users/<login> -q .name`. Natalia
  is "Nati". With no name on the profile, skip the greeting.
- When the author is the user (`gh api user -q .login`), say so in one line and
  carry on. A pending review on your own PR works, it just reads oddly.

## 1. Read the code at the PR head

GitHub checks each comment's line against the PR's diff, and a comment is only
worth staging after its claim was checked against that same code. When
`git rev-parse HEAD` equals `headRefOid`, the working tree is that code.
Otherwise `git fetch origin <headRefName>` and read with
`git show <headRefOid>:<path>`. Never check the branch out over the user's
work.

## 2. Run the review

Invoke the `code-review` skill with the PR URL and the level when one was
given, the level first: `/code-review [level] <url>`. A level written after
the URL is misread and the last level is reused. Never add `--comment`, which posts the
findings as public inline comments, and never `--fix`. It forks into the
background, so wait for its task notification. Nothing is drafted or staged
from a prediction of what it will say.

When `/code-review` already ran on this PR in this conversation and
`headRefOid` has not changed since, reuse those findings instead of paying
for the review twice.

Run the repo's practices skill in this context while `/code-review` works,
and add its findings to the list:

- smile-admin: `smile-admin-practices-review`
- smile-core: the review section of `smile-core-best-practices`
- smile-internal: the review section of `smile-internal-house-style`
- smile-ui: `code-review-preact`
- smile-shopify-app-extensions: `code-review-preact`, plus
  `shopify-design-critique` when the diff changes what a shopper, cashier or
  merchant sees (a block, a UI extension's components, CSS, shopper copy or
  locale strings). With no store to render in, its rendered checks go under
  "Not verified", never in a finding.
- Any other repo: none. `/code-review` alone.

Their `behaviour` points are kept like correctness points. Their `practice`
points are convention points for step 3. The two Shopify-side skills grade
instead of tagging: `code-review-preact`'s Must fix, and
`shopify-design-critique`'s Blocker and High, are `behaviour`. Everything
below that is `practice`. Inside this skill they only report: skip their
own sections on posting and on improving the skill.

When the practices skill handed the PR over, it already ran at this
`headRefOid`, so reuse its findings, and keep its `practice` points as
`--with-nits` would: practices are what the user asked about.

The result is a JSON list with `file`, `line`, `summary` and
`failure_scenario`. Its strings can carry HTML entities (`&amp;&amp;`,
`&gt;`), so decode them before quoting any code from it.

## 3. Keep what changes behaviour

A pending review is for the points the author should act on before merging.
Everything else is noise in their inbox, and they can be asked for later with
`/add-pending-gh-comment`.

Keep by default:

- Correctness, data or security problems, including ones that only show on a
  failed transition, a `null` from the API, or a retried action.
- A root-cause point whose fix removes code the PR adds. The reviewer tags
  these "Altitude".
- A missing test for the PR's own fix, as a sentence on the code line it would
  cover.

Drop by default:

- Reuse, naming, duplication, convention and cleanup points. The reviewer
  usually opens these with "Reuse:", "Cleanup:" or "convention".
- Anything whose only subject is a test file: a selector, where a Mirage
  handler lives, how strong an assertion is.
- Behaviour the PR did not introduce. It can go in the chat report as
  pre-existing.

With `--with-nits` the dropped kinds are kept too, each opening with `_nit_`.
Free text in the args wins over all of this. Everything dropped is listed in
the final report, one line each, so the user can pick one up.

## 4. Verify each kept point

Follow the "Understand first" rule of `draft-gh-review-comment`: read the line,
the callers and the code the point depends on, at `headRefOid`. A claim about
coverage is checked with a grep of the tests and the Mirage factories, not
taken from the reviewer. A point that does not hold is dropped and named in
the report with the reason. A point softened into a vague question is worse
than no comment.

## 5. Draft in my voice

Load `draft-gh-review-comment` and `in-my-voice` and follow both. The parts
that matter most here:

- Plain language, per the "Plain language" section of `in-my-voice`: what
  goes wrong and for whom first, no commit SHAs, ticket ids or codepoints,
  only the identifiers the point needs.
- No questions. Each comment states what was found (what goes wrong, for
  whom, the one cause) and stops. No "How about X?", "Thoughts on X?" or
  "Would it make sense to X?" after it: what to do about it is the author's
  call. The one exception is something that stayed unclear after step 4,
  like whether a behaviour is intended. That comment is the question alone,
  opened with `**Question:**`.
- One point per comment. Two points are two threads, even on adjacent lines.
- The greeting ("Hey Nati!") goes in the main message when there is one (step
  7). Without one, it goes on the comment GitHub shows first: lowest path in
  file order, then lowest line. No greeting anywhere else.
- Short and concise. One finding and the one fact behind it. A closer
  ("happy either way") only on a point that is optional, never on a bug.
- When a point needs more than two or three sentences, split it into small
  paragraphs (the problem, the cause, any side note), never one long block.
- Each comment stands on its own. Never lean on another thread with "same
  thing here".
- A bug opens with the problem. A missing test is stated as what nothing
  covers: "Nothing tests this branch, so ...". A root-cause point says what
  the added code is working around and where that comes from.
- A code example when the fix has one obvious shape and code shows it faster
  than prose, fenced and tagged with the file's language, under a statement
  and with no "not tested" note after it. A `suggestion` block only when the
  change applies in one click and leaves the branch green, with the
  indentation and line breaks Prettier would give it. When the fix could go
  several ways, no example: the finding is enough.
- Name the source of a claim: "per the PR description", the method's name, the
  test file.
- Every paragraph on one line, every code word in backticks, no em dashes, no
  semicolons.

Anchoring:

- `line` is the number in the new file with `side: RIGHT`, and it has to sit
  inside a diff hunk, context lines included. A line outside the diff fails
  the mutation.
- When the line that causes the point is outside the diff, move to the
  nearest covered line the comment is about: the declaration of the flag the
  point would remove, the `if` line of the branch, the template line that
  reads the value. Say in the report that it moved and from where.
- A missing-test point goes on the code line, never on a test file.

## 6. Stage as one pending review

GitHub allows one pending review per person per PR, so look for one first,
with the query in `add-pending-gh-comment`. When one exists, add a thread per
comment with `addPullRequestReviewThread`. When none does, create the review
with every thread in one `addPullRequestReview` call and no `event`, which is
what leaves it `PENDING`.

Write each body to a file in the scratchpad directory and pass them as
variables, so backticks, fences and quotes survive the shell:

```bash
gh api graphql -F prId="PR_..." -F b1=@"$S/c1.md" -F b2=@"$S/c2.md" -f query='
mutation($prId:ID!, $b1:String!, $b2:String!) {
  addPullRequestReview(input:{
    pullRequestId:$prId,
    threads:[
      {path:"app/components/foo.gjs", line:98, side:RIGHT, body:$b1},
      {path:"app/components/foo.gjs", line:1222, side:RIGHT, body:$b2}
    ]
  }) { pullRequestReview { id state comments(first:20){ nodes { path line state databaseId } } } }
}'
```

The response has to say `state: PENDING` and echo every path and line. Each
`databaseId` builds the link:
`https://github.com/<owner>/<repo>/pull/<number>/files#r<databaseId>`. The
`url` field the API returns points at the conversation tab, where a pending
comment does not show.

Failure modes and their fixes are in `add-pending-gh-comment`: a second
pending review is refused, a line outside the diff is refused, a body that
went through the shell arrives unformatted.

## 7. Main message, when the review needs one

Decide whether the review needs a top-level message. It does when there is
something worth saying that belongs to no line: thanks for a fix the PR makes
along the way, a point about the PR as a whole, a word on how the comments
hang together. A review whose only content is the inline comments needs none,
and then the greeting stays on the first comment.

When it does, draft it in my voice: the greeting, one or two sentences, no
list of the comments. Write it to `review-body.md` in the scratchpad directory
and nowhere else. Never pass it as the review's `body`, never post it as a PR
comment. Mariano reads it and pastes it in when he submits.

## 8. Report

Open with one line: how many comments are pending on the PR and that none was
submitted. Then the main message's file path and text when step 7 wrote one.
Then each comment as the user will see it, so he can edit before
submitting:

````markdown
`app/components/activity-rule/editor.gjs:1222`

```markdown
If the flag stays, it never goes back to `false`. ...
```
https://github.com/smile-io/smile-admin/pull/10403/files#r4167781674
````

Four backticks around a draft that has a fence of its own. After the comments,
the dropped findings one line each with the reason (nit, test-only,
pre-existing, did not hold), and any anchor that moved. Nothing else.

## Attribution

Everything staged goes out under Mariano's account and reads as if he wrote
it. The rule in `~/.claude/CLAUDE.md` applies in full: no AI self-identification,
trailers, templated review blocks or bot sign-offs in any body. The
`block-claude-attribution.sh` hook enforces it. Fix the content, never the hook.

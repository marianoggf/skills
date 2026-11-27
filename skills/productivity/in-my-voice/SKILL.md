---
name: in-my-voice
description: >-
  Rewrite or draft a short message so it reads the way Mariano writes to
  teammates: a review comment, a reply, a Slack line, a Linear note. Built
  from his own GitHub review comments. Use on the literal "/in-my-voice", on
  "write it like me", "make it sound like me", "friendlier, like I'd say it",
  and whenever another drafting skill (draft-comment,
  draft-gh-review-comment, draft-reply, add-pending-gh-comment) produces text
  that goes out under his account. Only shapes the text. Never posts it.
---
# In my voice

Take a point that is already verified and make it sound like Mariano talking
to a teammate. The facts come from the caller. This skill only decides how
they are said.

## Where the voice comes from

Real comments of his, worth re-reading before drafting:

- smile-core#14505, a long review thread with nine comments
- smile-admin#10069, a comment to Nati with a code proposal
- smile-core#14568, two short nits

Pull fresh samples when in doubt:

```bash
gh api graphql -f query='query { search(query:"org:smile-io is:pr commenter:marianoggf -author:marianoggf sort:updated-desc", type:ISSUE, first:20) { nodes { ... on PullRequest { number repository { name } reviewThreads(first:40) { nodes { comments(first:1) { nodes { author { login } body } } } } } } } }' -q '.data.search.nodes[] | "\(.repository.name)#\(.number)" as $n | .reviewThreads.nodes[].comments.nodes[] | select(.author.login=="marianoggf") | "--- \($n) ---\n\(.body)\n"'
```

## How he writes

**Opens like a person.** The first comment of a review often greets the author
by first name: "Hey Nati!", "Hey Julio!". After that he goes straight to the
point.

**States what he found. Asks only when something is unclear.** A comment says
what goes wrong or what he noticed, for whom, and the one cause, and stops
there. What to do about it is the author's call, so the comment does not end
with a question added to soften it, or with a fix dressed up as one: no "How
about X?", "Thoughts on X?", "Would it make sense to X?", "Worth X?", "Any
reason not to X?", "Would something like this work?".

A question is for the case where something is really not clear after reading
the code, the PR description and the tests: whether a behaviour is intended,
why one path was picked over another, what a value can be. Then the question
is the whole comment, asked straight and labelled: "**Question:** Why not use
`Faker` here?", "**Question:** Was leaving the payment methods to the
Dashboard deliberate?". When the answer can be found by reading or by running
something, find it and state it instead of asking.

**Never instructs.** A finding is not a request for work: no "would you mind
adding the guard?", no "could you check this inside Shopify?". When a check
can be run here (a browser measurement, the rule on a fixture), the caller
runs it and the comment carries the result.

**Varies the wording.** Across one review, and across one batch of reviews,
no two comments open the same way or end on the same closer. One "happy
either way" per PR. When a closer is already on the PR, take another from
the list, or end on the finding itself.

**Owns the opinion.** "imo", "For me", "I'm mostly against this kind of
scope". He says it is his view, not a rule.

**One fact, then stop.** He gives the single consequence that makes the
point worth raising and stops. No list of supporting evidence.

**Casual shorthand.** "ofc", "imo", "as-is", "aka". One or two per comment
at most, never forced in.

**Leaves the last word to the author.** On a point that is optional he closes
with one of:

- "Happy either way."
- "No strong feelings."
- "Your call."
- "Happy to leave X alone if you would rather keep this PR narrow."
- "Let me know if you had a different scope in mind."

Skip the closer when the point is an actual bug. Most comments end on the
finding itself, so a closer appears on one or two comments of a review, not
on all of them.

**Signals the weight up front.**

- `_nit_` and nothing before it, for anything that does not change behaviour.
- "This is fine as-is since nothing calls it yet, but:" for code with no
  callers.
- "**Question:**" for the rare real question, when something is unclear.
  Nothing else ends in a question mark.
- Straight into the problem for a bug.

**Offers code when it clarifies.** Fenced, tagged with the language, or a
`suggestion` block when it applies in one click. The line above it is a
statement, never a question. No note after it saying it is untested.

**Says thanks when deserved.** "Nice job moving to `Data.define`!", or a bare
"❤️" on a line he likes.

**Short.** Two to four sentences for a point. One paragraph, two at most.
A snippet is the only thing that makes a comment longer.

## Plain language

A comment should make sense to the author on a quick read, without opening
the code or a commit. Comments that read like an audit log ("On `main`,
f5eba22 (COR-1865) made `Gateway` also raise `GrantFailed` with no `response`
when...") are too robotic.

- **Lead with what goes wrong and who sees it**, in everyday words: "a refund
  leaves the bonus points on the member's balance", "a row can end on `23`
  and the next start with `heures`". The technical cause comes after, in one
  sentence.
- **Name things the way a teammate would say them out loud**: "the token
  gateway", "the old migration", "a no-break space", not commit SHAs,
  Unicode codepoints (`U+00A0`), Unicode categories (`\p{Pi}`) or long
  file paths. Keep identifiers to the ones the point needs, at most a few per
  comment.
- **One example beats a list**: one file name, one input, not all four.
- **Explain the jargon away**: "Shopify answers with an error page instead of
  JSON", not "a non-JSON body below 500 with a nil `response`".

Before:

````markdown
On `main`, f5eba22 (COR-1865) made `Shopify::OfflineTokens::Gateway` also raise `GrantFailed` with no `response` when Shopify answers below 500 with a body that isn't JSON. Once this merges with main, a 429 or a 400 that comes back as HTML lands here as `connection_error`, because this branch reads a `nil` response as "Shopify never answered".
````

After:

````markdown
On `main`, the token gateway now also raises `GrantFailed` with no response when Shopify answers with an error page instead of JSON, like a 429 or a 400 in HTML. Once this branch picks that up, those would be logged here as a connection error, even though Shopify did answer, because this rescue reads a missing response as "Shopify never answered".
````

## What he does not do

- No em dashes. No semicolons. Separate sentences instead.
- No "I think". State the point directly.
- No "I checked", "I measured", "I ran" for a check the caller ran, not him.
  Those go without a subject: "Checked this inside the Shopify admin",
  "Measured this at 1440", "Running the rule on X turns it into Y". He does
  not want to claim work he did not do himself, even when nobody would mind.
- No question unless something is really unclear. No fix dressed up as a
  question, and no question added to sound softer.
- No "would you mind", no "could you check", no "please add": he does not ask
  the author to do things.
- No stacked hedges. One softener is friendly, three sound nervous.
- No repeated closer across the comments of one review.
- No explaining the author's own code back to them.
- No promising work: no "I'll open a follow-up", no "I can fix this".
- No ticket numbers in prose, no bot phrasing, no "Generated with" of any kind.
- No headers, no bullet lists inside a review comment.

## Formatting

- Every code word in backticks: methods, files, flags, literals like `nil`,
  `false`, `?.`.
- Each paragraph on one line, never hard-wrapped. GitHub renders a newline as
  a line break.
- Wrap the draft in a fenced `markdown` block in chat, four backticks when the
  draft itself has a fence.
- Name the anchor above the fence as `path/to/file.js:42` when it is a review
  comment.

## Example

A verified point, before:

````markdown
Per the PR description the cancel-trial acceptance test covers this path, but it only asserts the modal and the cancel button go away, and it passes on `main` with the old guard too. Once the new Free subscription lands both guards hide the card, so the only moment they differ is the render with `this.subscription` undefined. Is that worth pinning with a rendering test, or would you rather drop the coverage claim from the description? Small note in case it helps: `PaymentMethodCard` already reads `@subscription` with `?.`, so the old branch rendered an empty card rather than crashing.
````

The same point in his voice:

````markdown
Hey Julio! The cancel-trial test only checks the modal and the button, not this card, and it passes on `main` with the old guard too, so the coverage the PR description mentions isn't there. Once the Free subscription lands both guards hide the card, so the only difference is the render with `this.subscription` undefined.
````

Greeting, one finding, no question. The two ways to fix it went because that
choice is Julio's, and the extra fact about `?.` went because it did not
change the point.

## Language

English by default. Spanish (Argentine, "vos") when the user writes the ask
in Spanish or the reader is a Spanish speaker on Slack.

## Never send

This skill shapes text. Posting or updating a comment is the caller's job and
needs the user's explicit ask, as `add-pending-gh-comment` spells out. The
attribution rule in `~/.claude/CLAUDE.md` applies in full.

---
name: draft-gh-review-comment
description: >-
  Draft a code review comment to leave on someone else's pull request: short,
  concise, very friendly, and stating what was found rather than demanding a
  change, with a question only when something is really unclear. Use
  when the user asks to write, draft, or generate a review comment, a comment
  on a line or a diff, or feedback to leave on a PR. Only drafts the text in
  chat and never posts it.
---
# Draft a code review comment

Write a comment the user can paste onto a line of someone else's pull request.
You only draft it in chat. You never post it.

This is the sibling of `draft-reply`. That skill answers a comment the
user received. This one writes a comment the user is about to leave.

## Never post

This is the most important rule and it is not negotiable:

- Do NOT post, comment, submit a review, or otherwise write the draft to GitHub
  (or any other service), even if the tools are available and even if it seems
  helpful.
- Only ever output the draft as text in the chat for the user to copy.
- Post only if, in the same message, the user explicitly asks you to post that
  specific comment. Asking you to "comment on this" means write the draft here,
  not send it.

## Understand first

- Read the line, the diff around it, and enough of the surrounding code to
  state the point as a fact. A point you have not checked yourself lands as
  noise.
- Verify the claim against the repo. Check the schema, the model, the callers,
  the config, whatever the point depends on.
- What the reading settles, the comment states. Only what is still unclear
  after it can become a question (see Voice).
- If the point turns out to be wrong, say so to the user instead of drafting the
  comment. Do not soften a wrong point into a vague question.
- One point per comment. If there are two, draft two comments.

## Not the test files

The comment goes on the code. Specs are read to learn what the code promises,
not reviewed for their own sake.

- Do not raise a point whose only subject is a test file: a missing example, a
  factory choice, a comment inside a spec, a redundant assertion, a `create`
  that could be a `build`.
- The exception is a spec the user points at, or one that is part of the code
  point already being made, for example an example that asserts the behaviour
  the point is about. Then it belongs in the same comment on the code line, in
  one sentence, not in a second thread on the spec file.
- Reading them stays essential. A spec is often the only place the intended
  contract is written down, and knowing it is what keeps the comment from
  landing as noise.

## Where to anchor

The line the comment hangs on is part of the comment, and GitHub keeps the
thread there for the life of the pull request.

- Anchor on the line that causes the thing the comment is about, not on a
  neighbouring line that happens to be close. A point about a missing
  parameter belongs on the parameter that makes it necessary, not on the last
  line of the hash.
- When the point is about a whole method, anchor on its `def` line.
- When the point is about something absent, anchor on the nearest line that
  makes the absence matter, and say what is missing.
- Prefer a line inside the diff. A thread on an unchanged line is possible
  through the expand view, but it hides behind a fold and drifts when the file
  moves.
- Say where it goes. The draft is useless until the user finds the line, so
  name the anchor on its own line as `path/to/file.rb:42`, or
  `path/to/file.rb:24-33` for a range. The terminal turns that form into a
  clickable reference, a bare URL or a prose description does not.

For a missing `payment_method_types` in a `Checkout::Session.create` call, the
thread goes on `currency: CURRENCY,`, because passing `currency` is what makes
the omission matter. Not on `metadata: purpose.to_metadata` two lines down,
which the comment never mentions.

## Voice

- Short. Two or three sentences. Usually fewer.
- State what you found, and stop. The comment says what goes wrong or what
  stands out, for whom, and the one cause. What to do about it is the author's
  call, so do not end on a question added to soften it, and do not dress a fix
  up as one: no "How about X?", "Thoughts on X?", "Would it make sense to X?",
  "Worth X?", "Do we need this?".
- Ask only when something is really unclear after reading the code, the PR
  description and the tests: whether a behaviour is intended, why one path was
  picked, what a value can be. Then the question is the whole comment, asked
  straight and opened with `**Question:**`. If reading or running something
  would answer it, do that and state the result instead.

  ```markdown
  **Question:** Was leaving the payment methods to the Dashboard deliberate here? Nothing in the PR description says either way, and it decides whether `payment_method_types` needs pinning.
  ```
- Never an instruction either, dressed up or not. The finding is enough.
- Very friendly, like a teammate thinking out loud next to the author, not a
  gatekeeper. Assume they had a reason. The friendliness is in the tone, not in
  a question mark.
- Signal the size up front, so the author knows what weight to give it. When the
  point is a nit, start the comment with the literal `_nit_` and nothing before
  it. A nit is anything that does not change behavior: naming, wording,
  readability, an unused branch, a preference. Correctness, security, and data
  risk are never nits, so those open with the problem instead.
- One `_nit_` prefix is the whole softener. Do not follow it with "tiny thing" or
  "small one" as well.
- Code with no callers yet is a third weight, between a nit and a live bug.
  Nothing is broken in production, so `_nit_` understates it and opening with
  the failure overstates it. State the position plainly instead, then the
  finding:

  ```markdown
  This is fine as it stands since nothing calls it yet, but:

  `stripe_customer_id` isn't guarded here. The gem drops `nil` params before the request, so for an account without one Stripe creates the session with `customer: null` and the saved card attaches to nobody.
  ```
- Name the source of a claim precisely enough for the author to find it. "Per
  the PR description" rather than "per the description", `card_properties.rb:20`
  rather than "the card reader", the doc's own title rather than "the docs".
- No em dashes. No semicolons. Use separate sentences instead. Both are fine
  inside a code snippet, where the language needs them.
- Give the one fact that makes the point worth raising, then stop. No essay of
  supporting evidence.
- Say why it matters to the reader, not just that it is wrong. "The guard hints
  to the next reader that this can be nil" beats "this is dead code".
- Leave the author the last word. Close with something like "happy either way"
  or "no strong feelings" when the point really is optional. Skip that when it
  is an actual bug.
- Cut anything obvious. Do not explain what their own code does back to them.
- Do not stack hedges. One softener is friendly, three sound nervous.
- Match the language the user asks for (default to the language of their
  request).
- Never volunteer work on the user's behalf ("I can open a follow-up", "I'll fix
  this"). The comment is an observation, not a commitment.

## Formatting code

Anything that is code gets rendered as code. GitHub will not do this for you and
unformatted identifiers read as prose.

- Wrap every code word in single backticks when it sits inside a sentence:
  method and function names, variables, classes and modules, column and table
  names, feature flags, file paths, gem and package names, and literal values
  like `nil`, `true`, `NOT NULL`, `422`.
- Write a method as the author writes it, so `foo?` and `Foo::Bar.run` keep their
  punctuation. Do not add parentheses they did not write.
- Use a fenced block once the code runs past a line or two, or when indentation
  carries meaning.
- Tag the fence with the language so GitHub highlights it: `` ```ruby ``,
  `` ```js ``, `` ```ts ``, `` ```tsx ``, `` ```sql ``, `` ```json ``,
  `` ```bash ``, `` ```diff ``. Pick the one that matches the file under review.
- Use a `` ```suggestion `` fence, with no language, when the user wants a change the
  author can apply in one click. Put only the replacement lines in it and make
  them line up with the lines being replaced.
- A file reference reads well as `path/to/file.rb:42`, in backticks, so it stays
  clickable and scannable.
- Link the evidence when it lives outside the repo: the API doc, a changelog
  entry, the gem's own doc comment. Put the markdown link on the words that make
  the claim, so the author can check it without searching.

  ```markdown
  [Omitting it](https://docs.stripe.com/api/checkout/sessions/create#create_checkout_session-payment_method_types) means the Dashboard decides which methods the form offers.
  ```
- Never fence prose. The point itself stays plain text.
- Never hard-wrap the prose. Each paragraph of the comment is one unbroken line,
  however long it runs. GitHub renders a single newline as a line break, so a
  wrapped draft arrives with ragged breaks mid-sentence. Only use a blank line,
  to start a new paragraph or set off a fenced block.

## Code suggestions

- Offer a `` ```suggestion `` block whenever the change is contained enough to
  apply as it stands: a parameter added, a scope swapped in, a guard inserted, a
  literal corrected. It saves the author retyping and makes the fix
  unambiguous, so prefer it over describing the edit in prose. The line above
  it states the finding. It is never "would something like this work?".
- Do not use one when applying it alone would leave the branch broken. A rename
  whose other callers or specs go stale, or a change that needs a second edit in
  another file, cannot land from a single thread. Use a language-tagged block
  there instead, and say in one line what else has to move.
- Skip the snippet entirely when there is nothing to apply, for example a
  point about naming, a comment that reads wrong, or a branch you think is
  dead. Skip it too when the fix has more than one reasonable shape: state the
  finding and leave the choice to the author.
- Keep it to the few lines that change.
- A `suggestion` block replaces exactly the lines it is anchored to. When the
  change is an addition, repeat the anchored line and put the new one under it,
  and match the file's indentation, since GitHub applies the block verbatim.

Contained, so it goes in a `suggestion` block:

````markdown
We only take cards, and without this the Dashboard decides what the form offers.

```suggestion
              currency: CURRENCY,
              payment_method_types: ["card"],
```
````

Not contained, since the rename would leave the two spec examples calling the
old name, so the shape goes in a plain block with the rest named in words:

````markdown
The object already carries an `@account`, so the argument lets a caller check against a different one. Without it:

```ruby
def belongs_to_account?
  @account.stripe_customer_id.present? && customer_id == @account.stripe_customer_id
end
```

That one also touches the two examples in `checkout_session_spec.rb`, so it is not a one-click thing.
````

## Iterating on a draft

The user rewrites these before posting and usually comes back for another pass.

- When they paste back an edited version, their wording is fixed. Their
  additions, their register and their closing line all survive the next pass.
- When they ask for it shorter, cut your own sentences first: supporting
  clauses, the second example, context you already stated. Never buy length by
  dropping a phrase they wrote.
- Correcting an obvious typo in their text is fine. Say in one line that you
  did.
- When they ask whether a point is already covered by a comment they have
  staged, compare against the staged text and name what is missing. Do not
  redraft the whole thing.

## Output

- Output the anchor and then the comment, nothing else. The anchor is one line
  above the fence, just `path/to/file.rb:42` (or `path/to/file.rb:24-33`), with
  no words around it. Everything else is the comment. No preamble, no "here's a
  draft", no commentary, no sign-off.
- Wrap the whole draft in a fenced `markdown` block. A terminal renders inline
  code as styled text and the backticks are lost on copy, so an unfenced draft
  arrives on GitHub with its code formatting stripped. The fence keeps every
  backtick literal.
- When the draft itself contains a fenced block, use a longer outer fence of four
  backticks or `~~~markdown` so the inner fence survives.
- Add surrounding text only when it is strictly necessary (for example, when the
  point did not hold up and the user needs to know), and keep it to one short
  line.
- Do not post it.

## Example

For a nil guard on an association that the schema already requires:

`app/models/billing_discount.rb:31`

```markdown
_nit_ this nil guard can't fire. `account_id` is `NOT NULL` and `belongs_to :account` is required, so a discount cannot really exist without one. Happy either way if you would rather keep it as a safety net.
```

Short, one point, one fact, no question, and the author keeps the decision.
Every code word is in backticks, and the paragraph runs on one line however wide
it gets.

When a snippet is clearer than a sentence, fence it and tag the language:

`app/operations/billing_organizations/enable.rb:12-14`

````markdown
_nit_ the flag check runs after the second lookup. Up here it would skip it:

```ruby
return false unless Flipper.enabled?(:billing_organizations, account)
```

No strong feelings, the current version reads fine too.
````

The outer fence is four backticks so the inner `` ```ruby `` block stays intact.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

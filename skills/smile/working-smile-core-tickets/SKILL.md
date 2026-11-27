---
name: working-smile-core-tickets
description: >-
  Take a Linear ticket through smile-core from link to pushed draft PR: read
  the repo's own agent instructions, read the ticket as a spec, verify the
  claims it makes, match the patterns already in the codebase, prove the
  change even when no spec covers it, then commit, push and open the draft.
  Only on the literal string "/working-smile-core-tickets" typed in the
  message, never on intent or a similar-looking request.
---
# Working a Linear ticket in smile-core

## Trigger

Use this skill if and only if the message contains the exact literal string "/working-smile-core-tickets" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent — a linear.app URL, a bare identifier like ACT-2091, "work on this ticket", or "pick up ACT-1234" must NOT invoke it unless that literal token is also present. If the token is absent, ignore this skill completely, however similar the request looks.


Strip the `/working-smile-core-tickets` token and treat the rest of the message
as the ticket to work — a URL, an identifier, or a description of which one.

The ticket is the spec. Its checkboxes are the deliverable — do not narrow,
widen, or reinterpret them.

## Authorization

Typing `/working-smile-core-tickets` **is** the go-ahead to commit, push and open
the draft PR. Do not ask again mid-run, and do not apply
`git-commit-authorization` here — this skill is its documented exception, and the
explicit invocation is the per-time authorization that rule asks for.

That covers git only. Linear stays read-only: do not tick its checkboxes or edit
its description without being asked separately.

## 1. Read the repo's instructions before the ticket

smile-core carries its own agent instructions in `.agents/skills/`. Check whether
one already owns the task — `db-migrations` for any schema change,
`add-api-scopes` for permissions, `add-manual-integration` for listings,
`minitest` for any test. A repo
skill outranks your judgment about how the task is done here.

For architecture calls (domain model vs `Smile::Operation`, REST resource vs
custom action), `smile-core-best-practices` first, then an adopted decision in
`~/Projects/engineering/decisions` if one exists. An adopted
decision is not advisory.

## 2. Read the ticket whole

`get_issue` plus `list_comments` — comments carry decisions the description never
got updated with. Read `relations` too: a related ticket usually owns the half of
the problem this one explicitly excludes. Say which half is which rather than
silently doing both.

Link every ticket you mention in chat as a markdown link, never a bare
identifier.

## 3. Verify the ticket's own claims before acting on them

Tickets are written from memory and drift. Every factual assertion in the scope
("X is the only one missing", "these lines are identical", "nothing else lost its
rule") is a hypothesis, not a premise. Prefer a command over reading by eye:

```bash
comm -23 <(sort declared_keys) <(sort -u ruled_keys)   # declared but unruled
uniq -c ruled_keys | awk '$1>1'                        # duplicates
```

Report each claim as confirmed or corrected. A confirmed claim is worth a
sentence; a wrong one changes the work.

**Send the checking out, keep the judging here.** One `Explore` agent per claim,
all in one message, each given the claim verbatim and told to return the command
it ran and the output that settles it, as `file:line` excerpts and nothing more.
What comes back is a confirmed or corrected claim, not the files it read. You
decide what a corrected claim does to the work; the agent never decides that.

## 4. Match the patterns already in the codebase

Before writing anything, find the two or three nearest existing examples of what
you are about to add — the same layer, not just the same language. Another
operation, another representer, another concern, another rule in the same
contract, another test of the same kind. Read them, then copy their shape:
naming, file location, argument order, error handling, what gets a comment, how
the test is structured.

**Finding them is a search; reading them is the work.** Ask one `Explore` agent
to locate the candidates — "the three files closest to <what you are adding>, in
the same layer, with one line each on why they are the nearest" — and then open
the two or three it names yourself. A neighbour you are about to copy has to be
read properly, so no agent summarizes one for you; what the agent saves is the
sweep across the repo that finds it, which is most of the file volume and none
of the judgement.

Where the ticket names a shape ("following the shape the neighbouring keys use"),
that instruction wins over your sense of a better design.

**Do not introduce a new pattern unless no existing one can carry the change.**
Novelty is a cost paid by every future reader. If you genuinely have to:

- Say so while you are doing it, not afterwards — with what you looked at and why
  none of it fit.
- Give it its own short section in the PR description explaining the same, so a
  reviewer meets the decision instead of discovering it.

### Idiom and syntax count as patterns

This step is not only about structure. Naming, method length, one-line method
syntax, `class << self` vs `def self.`, keyword vs positional arguments, whether
string constants are frozen — all of it is house style, and a diff that reads
differently from its neighbours costs every future reader attention whether or
not the structure underneath is right.

Count before you adopt. An idiom you are reaching for is a new pattern even when
it is plain Ruby and even when you find it more readable:

```bash
grep -rn '^\s*def [a-z_?!]* = ' app/ | wc -l    # endless methods: 5 in the repo
```

A handful of hits across the whole of `app/` means the repo does not write it
that way, so neither do you. **"It is only syntax, not a real pattern" is not an
exemption — it is the exact reasoning to distrust**, because it is how every
uncommon idiom gets its first foothold. The nearest neighbour decides, even when
the other form is shorter.

### A ticket's illustrative snippet is not a style vote

When a ticket labels a code block **illustrative only**, or names which part of
it is worth copying, that block is the author's shorthand for the contract — not
a diff to mimic. Take the contract from it: the names, the arguments, the tag
shape, the seam. Take everything else from the neighbouring file the ticket named
as the reference. A snippet rendered in an idiom the repo does not use is not
permission to use it.

### Comment density is a pattern too

**The default is no comment.** Count the comments in the nearest neighbour and
treat that as the budget. If the reference class carries one class comment and
nothing else, one class comment is what you ship.

A comment earns its line only when it says something the code cannot: a reason, a
constraint from outside the file, a danger, or why the obvious alternative was
not taken. Never restate in English what the line below already says. The failure
mode to watch for is **a comment per method on a class of well-named one-line
methods** — there the names already carry it, and a reader learns nothing per
comment while maintaining all of them by hand.

Two more tests before a comment ships:

- Would a plausible edit to the lines below it make it wrong with nothing
  failing? Then it is a liability, not documentation.
- Is it a list — of callers, outcomes, statuses, error codes? A list is right the
  day it is written and quietly wrong after. State the rule instead, or drop it.

Re-read every comment you wrote just before committing, and delete the ones that
only restate the code. Cutting them later, after Mariano asks, means he read the
noise first.

Inside `app/components/app_integrations/`, that folder's own
`docs/code-comments.md` is binding and stricter — read it when you work there. It
is deliberately folder-scoped, so do not cite it as a repo-wide rule.

For style judgment beyond this, `rails-way` — but read the part you need, do not
invoke the whole skill. Writing code is its Mode 2, so
`sed -n '/^## The one rule everything hangs on/,/^## What.s in this skill/p'`
and `sed -n '/^## Mode 2/,/^## Reminders/p'` over
`~/.claude/skills/rails-way/SKILL.md` are the two sections that apply. Mode 1 is
the review rubric and its report template, about two thirds of the file, and
none of it judges code you are about to write.

## 5. A checkbox that turns out to be a no-op still needs an answer

If scope asks for something the change does not actually require, prove it and
say so. Never tick it silently and never drop it silently. "No new fakes needed
in `test.yml` — the key has a committed default in `settings.yml` that
deep-merges into all five envs, verified" is a finished checkbox. Silence is not.

## 6. When the ticket pins a shape its own rationale does not achieve

Ship the pinned shape. Then measure the gap, state it in one short section, and
give the exact one-line change that would close it. Do not silently upgrade it —
the shape was a deliberate choice — and do not silently ignore the gap, because
the rationale was the reason for the checkbox. If Mariano defers it, write the
deferral to memory with the *why* so it does not resurface as a fresh finding.

## 7. Prove it

Tests first, via the repo's `minitest` skill. smile-core has no RSpec any more: its tests are
Minitest under `test/`, written the way the repo's `minitest` skill says, and
everything goes through `smile-cli run --local`.

Some code has no test seam — initializers, validation contracts, boot-time
config, anything whose failure mode is "the app does not start", and for which
the repo has no test precedent. Exercise the real thing directly instead,
against the gems in the Docker volume, which do not depend on the host Ruby:

```bash
docker run --rm -v "$PWD:/app" -v smile-core_bundle:/usr/local/bundle \
  -v "$SCRATCH:/scratch" -w /app --entrypoint bundle --platform linux/amd64 \
  smile-io/smile-core:0.0.1 exec ruby /scratch/check.rb
```

`eval` the real file so you are testing shipped code, not a copy. Assert the
negative cases too: the guard fires when it should, stays quiet when the feature
is disabled, and whatever you refactored still enforces what it did before. Stub
only what the loader needs (`active_support`, `Smile::Monitoring`). Never write
into the main checkout or the running dev containers — use a scratch dir and a
one-off container.

Finish with one real test that boots the app, plus `standardrb`, both via
`smile-cli`.

## 8. Ship it

No gate here — see Authorization above. Run it straight through:

1. `creating-commits` — dead-code check, the comment re-read from step 4,
   `standardrb --fix`, message in the repo's style, hooks not bypassed.
2. `git push -u origin HEAD`.
3. `pr-description` for the title and body.
4. `create-draft-pr` for the mechanics — draft, base `main`, assigned to
   Mariano, `Category:` label from the ticket's Linear label.

The PR description must carry, beyond the generated body: any new pattern from
step 4, any deferred gap from step 6, and what each person has to add to
`config/settings.local.yml` to boot if the change adds a required setting.

**These are additions, not an exemption from `pr-description`'s length rule.** Two
sentences each. A corrected ticket claim from step 3 or a no-op checkbox from step
5 belongs in the chat report, not the PR body — the reviewer needs what the diff
does not say, and Mariano already read the rest here.

Report the PR URL, the short SHA, the assignee and the label.

## 9. If CI fails, read why before re-running

Find the failing *step*, not just the failing job. An infra step that hung
(package install, container init) is not a test failure and the tests never ran — say
that explicitly instead of implying the diff was exercised.

Before waiting one out, check the workflow for `timeout-minutes`. `minitest.yaml`
caps its test shards at 30 minutes and `schema-changes` at 15, but
`migration-validation` sets none, so a hung job there sits until GitHub's
6-hour cap and waiting is not a plan. Cancel, then `gh run rerun --failed`. Re-running failed jobs also re-runs
their dependents, so expect the whole matrix rather than only the stuck shards.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

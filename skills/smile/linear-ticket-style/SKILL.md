---
name: linear-ticket-style
description: >
  How to write Linear issues (title, description, scope, references) at the
  quality bar described here. Use whenever creating a new Linear issue or
  editing an existing one's description, title, scope or acceptance criteria,
  for any project. Trigger on requests like "create a Linear issue for X",
  "update this ticket's description", "tighten the scope on ACT-XXXX", "turn
  this plan into tickets", or "make this ticket less tedious to read".
---

# Linear ticket style

**A ticket is an argument that the work is understood, not a container for a
requirement.** It says what is true now, what should be true after, how to get
there, and which of the obvious ways to get there is wrong.

This skill is the bar. The examples below are illustrations of the style, not
tickets to copy.

The *how of the code* is welcome. Exact file paths, class names, line references,
constants, parameter names, a table of error-to-status mappings, illustrative
code. What is not welcome is a *how* nobody checked.

The *how of the work* is not yours to write. When the ticket needs something
found out, say what has to be known and leave the method to whoever picks it up:
"find out whether anything this handler reads changed shape between the two
versions", not "run the vendor's upgrade diff, then list the fields each handler
reads, then compare the two lists". Naming the tool and the steps reads as an
order, and it is the first thing to go stale. Do not add a research or spike step
at all unless the person asking for the ticket wants one.

All of it in plain English. Most people reading these tickets do not speak
English as a first language, so see the plain-English section below before
writing a single sentence.

## Do the research pass first

Write the ticket against the repo, not against a plan. Before drafting:

- Open the files you are about to name. Quote real paths and line numbers
  (`app/models/account.rb:52`, `config/settings.yml:123`). A path that has moved
  costs the reader more than no path at all.
- Find the prior art and name it. An existing gateway class is the pattern to
  follow. An existing cop in `lib/smile_cops/` is a complete template. Almost
  nothing is the first of its kind.
- Query the data when the ticket depends on the data. "Across 9,096 rows, 527
  hold `Canada`, in exactly one spelling" is what turns "write a migration" into
  "a single-predicate UPDATE over 527 rows, verifiable by counting before and
  after".
- Check what the source plan asserts. Where it is stale, say so in the ticket
  rather than propagating it, e.g. "The June plan asked for one, on the
  assumption that production was still pinned to the old API version. It is
  not."

Without a spec doc, this pass *is* the spec. Do more of it, not less.

## Draft to a file, never straight into Linear

Creating or updating the issue is the **last** step, not the first. A ticket is
easier to fix in an editor than in a Linear description, and the person asking
for it should see it before anyone else does.

So:

1. Write the ticket to a Markdown file in the **root of the repo you are working
   in**. Name it after the issue when it already exists (`ACT-2142.md`),
   otherwise use a short kebab-case slug (`set-primary-account.md`).
2. The file holds **exactly what goes into Linear and nothing else**: an `#` H1
   with the title, then the description body. No notes to the reader, no
   changelog, no "here is what I cut". Those belong in your reply. Pushing the
   file must be a copy, not an edit.
3. Say the path in your reply, summarise the decisions worth arguing about, and
   stop. Do not call `save_issue`.
4. Edit the file when they ask for changes. Push only when they say to push.
5. After pushing, keep the file in step with any later change to the issue, so
   the two never drift. The file is a working draft, so do not commit it, and
   delete it once the content has landed and they are done with it.

Same flow when editing an existing ticket: pull the current description into the
file first, so the diff you are proposing is visible.

## The shape

A small fixed spine, and a middle you invent per ticket.

| Section | What it is | When to use it |
|---|---|---|
| `## Context` | why this exists, what changes | always |
| named sections | the argument: traps, boundaries, risk, decisions | whenever the work has one, which is nearly always |
| `## Scope` | the checkbox list of what to build | when there is more than one thing to build |
| `## Shape` | illustrative code | when structure is faster to show than to describe |
| `## Notes` | leftovers that do not earn a section | when something is left over that no section fits |
| `## References` | the sources, each with why it is here | when the ticket rests on a file, a doc, or an API |

The order is not fixed. When an analysis section is what motivates the scope, it
goes **before** Scope: argue "Renaming the scope is not enough" first, then list
what to do.

Blocks and blocked-by are Linear relations, not description text. Set them as
relations.

## Title

- Drop the project name from the title if the issue already lives inside that
  project. It's redundant, the project is visible right next to the title.
- Prepend the phase/milestone when there is one, including its sub-letter, since
  that is what the milestone and the dependency lists use: `Phase 1b:`,
  `Phase 0a:`, `Phase 5a1:`. A ticket that belongs to no phase carries no prefix.
- Make the rest of the title an action: start with a verb (Add, Remove, Fix,
  Handle, Expose, Route, Confirm...), describing what gets built, not a noun
  phrase describing the artifact.
  - Good: `Phase 1a: Add POST /admin/data_exports`
  - Good: `Phase 1b: Make the plan-change lookup find archived plans`
  - Avoid: `Billing revamp, Phase 1a: endpoint that creates a data export job`

## Context

One paragraph to four, scaled to how risky the work is. A mechanical deletion
gets one line. A ticket that touches every activation gets four paragraphs and a
bolded risk statement.

What it does, in order:

1. Links the parent project.
2. States the situation in the world, not in the code. "Once a merchant deletes a
   reward, the points already spent on it stay spent."
3. Says what this ticket delivers, in one sentence.
4. Justifies the design choice if there is one to justify. "It is a flow object
   rather than a model method because it spans models, and because two callers
   will be able to run it for the same session at the same moment."
5. Flags the blast radius when it is wider than the project. "**No feature
   flag.** This runs on every activation, flag on or off."

For groundwork that a merchant will never see, say so plainly: "Nothing changes
for merchants." It stops the reviewer looking for a user-facing behaviour.

## Scope

Checkbox bullets, `- [ ]`, so the implementer can tick them off. Group under
`###` subheadings when the ticket has more than one part.

- A bullet may be long. Carry the reason with the instruction when the
  instruction would look arbitrary without it: "Take a `source` (`finalize` or
  `webhook`) so the metric can be tagged with it. Without that tag the
  webhook-vs-finalize ratio cannot be measured, and that ratio is how we find
  out the browser call is failing quietly."
- Name the file you expect the code to live in, and the base class or module it
  follows. Precision here is a starting point, not a cage.
- Decisions the implementer should own stay open, and say so: "Adding the class
  to the concern's existing 422 list is the smaller change, but it is a shared
  file, so confirm the shape before assuming it."
- Non-code work is scope too: a Datadog monitor, a data migration trigger, a
  written record, a number handed to the next phase.
- **Work the deploy depends on is its own ticket, never a checkbox.** A Vault
  secret, a Stripe endpoint, anything that has to exist before the code can
  boot: create it as a separate ticket that blocks this one, so the merge can
  see that it is still open. ACT-2114 carried two such boxes in its scope, the
  code merged without them, and the deploy failed in every environment.

Scope is not mandatory. A ticket that is one table of deletions plus an ordering
rule does not need one.

## The named sections are the point

Invent the headings per ticket. Most of them should appear once and never again.
**Headings are claims, not labels**: "Two sources, not one", not "Data sources",
so that scanning the headings reads as an argument.

The recurring kinds:

**The trap.** The obvious implementation, why it silently fails, what to do
instead. Emphasise the silence: a loud failure needs no ticket section.
"Renaming the scope is not enough" · "The flag alone is not a safe guard" ·
"Why the obvious approach fails" · "Two traps, both of which a copied matcher
hits" · "Read before implementing".

**The boundary.** What this ticket is not, and where that work actually lives.
"Half of this is already done, and it is easy to build twice" · "Two things that
look like they belong here and do not" · "What needs no work" · "Out of scope" ·
"The handler that is deliberately not here".

**The risk.** What must not change, and what breaks if it does. "Behaviour that
must not change" · "Regression" · "No merchant's tax rate changes" · "Rollback
interaction worth naming".

**The open question.** Stated as open, with the counter-argument, never resolved
by silence. "Ownership is an open question" · "The one to verify against the
provider rather than assume" · "Decide on the cop, removing it or keeping it as
insurance are both defensible, pick one rather than leaving it undecided".

**The ordering.** When sequence is load-bearing and getting it backwards is
unrecoverable. "Order inside the ticket" · "The five properties, and the one
that is an ordering rule" · "Deploy ordering matters".

**The evidence.** What was checked, and what it returned. "What production
actually holds" · "Two sources, not one".

**The coordination.** Who outside the squad is involved and what they need.
"Finance heads-up: what they need is the deploy date, that it covers 154 active
Canadian subscriptions, and that Canadian sales tax collected that week should
come out flat against the week before."

**Why this is its own ticket**, when someone would otherwise fold it into a
neighbour. "Reviewing it inside a diff that is mostly about saving a card is how
the risk gets missed."

Reach for a table whenever the content is a mapping: error to status, race to
guard, outcome to behaviour, test case to expectation, deleted thing to why it
is safe, before to after.

## Acceptance, without an Acceptance Criteria section

Do not add one. The checks live where they belong instead:

- a `## Regression` or `## Behaviour that must not change` section for the
  shared path this must stay invisible to
- a `## What a failure should do` section, when failing well is the requirement
- a table of manual cases with expected results, for work that can only be
  verified by hand
- a line naming the behaviour that is easy to miss: "The test that matters is
  the round trip: `from_metadata(to_metadata) == self`"

Prefer behaviour ("a provider outage must not answer 4xx") over ceremony
("returns exactly 403"), unless the specific value is the actual contract.

## Never ask the dev to write tests

Specs, request specs and acceptance tests are part of the definition of done on
every ticket. Putting them in the scope is redundant, and worse, it implies that
the tickets which do not mention them are exempt.

State the behaviour that has to hold. Do not say who asserts it, or in which
kind of test.

| Do not write | Write |
|---|---|
| "Add a spec asserting a new-style record resolves to the same tax rate id as a legacy one" | "No merchant's tax rate changes", with the before-and-after table under it |
| "Add regression specs for legacy accounts" | "An account on a legacy record must keep resolving exactly as it does today. This is a shared path, so the change has to be invisible to it" |
| "Unit test the three charge outcomes" | the table of the three outcomes and what each one does |
| "Cover the double-delivery case in a spec" | "The provider redelivers the same event: same lock, plus the lookup finds the row the first caller made" |

The same goes for a `- [ ]` bullet that just says "tests". If the ticket needs
nothing but tests said out loud, it needs a clearer statement of the behaviour.

Two things this rule does not touch, both of which stay in scope:

- **Manual QA**, when the work can only be checked by hand. A ticket can be
  entirely manual QA, with accounts, test data and expected field values.
- **Test infrastructure that is the deliverable itself**: a Mirage scenario and
  its request handlers, or fake values in `config/settings/test.yml` so the suite
  keeps booting after a new required key ships. That is work being asked for, not
  a reminder to test.

## Shape

Illustrative code, when structure is faster to show than to describe. Open it
with the standing disclaimer:

> **Illustrative only.** This is the shape, not a diff to copy. Check every
> signature against `main` before writing it.

Show two methods out of eleven, not all eleven. Put a comment on the line that
carries the risk. A pseudo-code call tree is often better than real code:

```
save_card
  validate!                     session complete? · session belongs to account?
  with_advisory_lock!("card_capture_#{session.id}")
    attach_payment_method       gateway.attach
    ...
  rescue ActiveRecordError
    detach_orphaned_payment_method
```

## References

A bullet per source, each with a short clause saying *why it is here*.

- In-repo paths, always: `app/services/billing.js`: the retry loop around
  activation, its limit, and the force flag it uses today.
- The spec, design doc, or plan the ticket came from, if one exists, pointed at
  the relevant part rather than the front page.
- External API docs when the ticket depends on third-party behaviour.

When there is no doc, References are code paths and prior art. That is a
complete References section, not a degraded one.

## Don't restate work another ticket owns

If a ticket depends on another (blocked-by) or sits next to one that owns a
piece of the work, don't repeat that piece in this ticket's scope. Point to the
other ticket instead, by identifier ("the secret ACT-1234 already plumbs in").
Watch for bullets that quietly mix two owners in one line, and split them so
each stays with its ticket. When you cut scope this way, prune any References
that only supported the removed part, so the References don't outlive the scope.

The same applies in reverse: when this ticket flags something a neighbour must
do, say whose it is, again by identifier. "Nothing to build here, the gateway
just raises. Whichever controller surfaces these has to map them, which is
ACT-1234. Flagged here because this is where the table lives and the table reads
as though the statuses were automatic."

## A finding is not automatically scope

The research pass turns up things that are true, worth knowing, and nothing to do
with this ticket. A stale domain on a neighbouring endpoint. A second endpoint
that is already disabled. Each one is its own problem that happens to live next
to this one.

Leave them out. A ticket about one subject that also carries two side findings
reads as three tickets, and the reader cannot tell which one they are being asked
to do. The test is the title: if the title does not cover it, it is not scope.

Do not drop the finding silently. Report it to the person who asked for the
ticket, say plainly that it now has no home, and offer it its own ticket. Losing
a real finding is a worse outcome than a slightly longer reply.

## Scale to the ticket

Sections earn their place. A ticket can be Context plus four scope bullets plus
one paragraph on what to leave alone, and be finished. Another needs a five-row
property table, a failure policy, and two sections on why it is blocked, and it
is also finished.

When two sections start saying the same thing, that is the template being forced,
not content missing. Cut one.

**Write the short version first.** The failure mode is not a thin ticket, it is a
ticket that says everything the research pass found and makes the reader mine it
for the part that matters. Every section you keep has to survive the question
"would the person doing this work be worse off without it". Two paragraphs of
context and one scope bullet is a finished ticket when that is the whole job.

When a section gets cut, check what was leaning on it. A fact that was carrying a
risk statement or justifying a decision has to move into the section that still
needs it, not leave with the section it happened to sit in.

### A small fix gets a small ticket

A typo, a wrong property name, a one-line guard, a dead getter: the ticket is
one Context paragraph, the scope bullets, and one line on the behaviour that
must hold. Nothing else. Under ten lines of body is normal.

The Context paragraph names the file and line, says what is wrong there, and
says what the code was meant to do. It does not introduce the feature the line
belongs to, does not tell the history of the bug, and does not explain why no
test caught it beyond one clause if the fix has to touch that test.

No References section: the lines are already in Context and Scope. No
production numbers unless they change what the implementer does. No "Why this
is its own ticket", no evidence section, no open question unless the fix
genuinely forks.

The research pass still runs in full. Most of what it finds is for the reply to
the person asking, not for the ticket. This is the size to aim for:

```markdown
# Fix the Enterprise check in the plan recommendation

## Context

`app/services/billing.js:1122` reads `this.chargeableSubscription.Enterprise`.
The getter is `isEnterprise` (`app/models/billing-subscription.js:205`), so the
read is always `undefined` and Enterprise merchants never get the Plus
recommendation the branch intends. The test stub copies the typo
(`tests/unit/services/billing-test.js:20`), which is why nothing failed since
2023.

## Scope

- [ ] `.Enterprise` becomes `.isEnterprise` at `app/services/billing.js:1122`.
- [ ] Rename the stub key at `tests/unit/services/billing-test.js:20` to match.

An Enterprise merchant is then recommended Plus, unless their plan costs more
than Plus, where the cheaper-plan rule at line 1158 applies as today.
```

The first draft of that ticket was three times longer and had a production data
section, a history section and an open question. Each was true. None changed
what the implementer would type.

## Plain English

Most of the people who read these tickets do not speak English as a first
language. A sentence that has to be read twice costs them more than it costs
you, and a reader who half-understands a trap has not been warned about it.

This is about the language, not the content. Keep the technical depth. Simplify
the sentences carrying it.

- **One idea per sentence.** If a sentence has two clauses joined by "which" or
  "and", it is usually two sentences.
- **Common words over rare ones.** Use instead of utilise, start instead of
  commence, about instead of regarding, so instead of thereby, enough instead
  of sufficient, before instead of prior to.
- **No idioms, metaphors, sarcasm, or understatement.** "This is the riskiest
  single edit in the project, and not as a figure of speech" is fine, because
  it explains itself. "Low-hanging fruit", "boil the ocean" and "famous last
  words" are not. Technical jargon the team shares (flow object, advisory lock,
  webhook) is not the problem. Cultural idiom is.
- **Prefer a single verb to a phrasal verb.** Cancel, not call off. Postpone,
  not put off. Delete, not get rid of. Phrasal verbs are one of the hardest
  parts of English and they rarely mean what their parts mean.
- **Same name for the same thing, every time.** Do not swap in a synonym to
  avoid repeating a word. If it is the reward in one paragraph, it is not "the
  offer" or "the item" in the next.
- **Active voice, with the actor named.** "The webhook job re-reads the session"
  beats "the session is re-read". The reader needs to know who does it.
- **No stacked negatives.** "Do not skip the guard unless the account is not
  modern" is unreadable. Say what the guard does and when it runs.
- **Spell out an acronym the first time**, unless it is core team vocabulary.
- **Bold, tables and short lists carry meaning better than long prose** for a
  second-language reader, and they are already the house style.

This is the tone to copy: "Once a merchant deletes a reward, the points already
spent on it stay spent." Fourteen simple words, and nothing about it is vague.

## Punctuation

- Never use em dashes (`—`) in ticket text. Rewrite with a comma, a period,
  parentheses, or a colon instead.
- Never use semicolons in ticket text. Split into two sentences, or use a
  comma or parentheses.
- The one exception is example code or code spans (e.g. a Vault path or a
  sample string that genuinely contains those characters). Leave those as-is.

## Tone

Declarative and calm. Short sentences. Bold reserved for the one thing that must
not be missed, usually a negative: **Do not widen the key to the account.**

Be honest, not agreeable-by-default. If a proposed edit loses something real, a
decision that needs flagging or a distinction worth keeping, say so directly
before making the edit, and let the person decide. If asked whether to split a
ticket, or whether a ticket belongs to this project at all, answer rather than
agreeing by default.

## Check the repos before proposing

Before drafting or editing, `git -C /Users/mariano/Projects/engineering pull
origin main`, so the check below runs against what is current rather than a stale
checkout. Then look through `references/`, `decisions/` and
`systems/<repo>/` for anything relevant, e.g.
`references/controller-patterns-examples.md` for anything touching a controller
or route shape. Cite the specific file and section when it shapes a proposal,
rather than presenting the pattern as your own idea.

The other repos are equally citable. All are read-only from outside.

| Repo | What it settles |
|---|---|
| `engineering` | org decisions, guides, references, per-system docs. Start at `README.md` |
| `smile-core` | Rails API monolith: models, `Smile::Operation`, controllers, routes, migrations, components |
| `smile-admin` | Ember merchant dashboard. `AGENTS.md` is the source of truth for its conventions |
| `smile-internal` | React internal admin. `AGENTS.md`, `CONTEXT.md`, `docs/adr/` |
| `infrastructure-live` | helm values, Vault paths, CSP, per-environment config, what actually ships |
| `smile-shared-rails` | the `SmileShared` gem: models and libraries shared across the Rails services |
| `smile-ruby-monitoring` | the `Smile::Monitoring` gem: metric, tracing and logging conventions |
| `smile-webhooks` | the webhooks microservice, for anything about outbound delivery |
| `smile-auth` | authentication and session behaviour |
| `ember-smile-core`, `ember-smile-polaris`, `smile-ui` | shared frontend components and design system |
| `smile-partners` | the partner portal, React and Tanstack |
| `smile-babelfish` | translations |
| `smile-cli` | developer and platform tooling |

If a claim in a ticket is about one of these repos, open it. A ticket that names
a file it never opened is the failure mode this whole skill exists to prevent.

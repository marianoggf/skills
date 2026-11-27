---
name: rails-way
description: >-
  Judge code against, or write and refactor it to, "the Rails Way" as
  practiced by 37signals' fizzy codebase and the DHH/Jorge Manrubia doctrine:
  rich domain models as the public API, behaviour blended into Active Record
  via domain-named concerns and POROs, no service or interactor tier. Two
  modes. REVIEW/RATE scores existing code 0-10 through three layers in order,
  Domain-Driven Design then Clean Architecture then Clean Code, citing good
  and bad references at file:line and returning a structured scorecard another
  skill can consume. CREATE/REFACTOR designs or rewrites code by descending
  those same three layers, borrowing 37signals idioms only where they honour
  the layer above. Governing rule in both: DDD governs Clean Architecture
  governs Clean Code, and on conflict the higher layer wins. Use on "the rails
  way", "like fizzy", "the fizzy way", "37signals style", "vanilla Rails",
  "how idiomatic is this", "with DDD in mind", or a request to rate code
  against DDD, clean architecture or clean code, in which case only that
  layer's topics are scored.
---

# rails-way — judge and write code the fizzy / 37signals way

This skill encodes "the Rails Way as practiced by **fizzy** and the **37signals** dev blog" as a
**three-layer lens** and applies it in two modes: **review/rate** existing code, or
**create/refactor** code to match. Everything it knows lives in `references/` (real GOOD examples
drawn from fizzy, real BAD anti-patterns drawn from smile-core, plus the 37signals concept
catalog), indexed by `GLOSSARY.md`.

## The one rule everything hangs on — layer precedence

```
        DDD            ── naming, seams, boundaries, the language        (WHAT the domain is)
         │  governs
   Clean Architecture  ── components, ports/adapters, dependency arrow   (HOW it's structured)
         │  governs
     Clean Code        ── methods, names, error handling, tests          (HOW it's written)

   37signals patterns  ── concrete idioms that satisfy all three         (inspiration / recipes)
```

- A **Clean Architecture** choice must not violate a **DDD** principle.
- A **Clean Code** choice must not violate a **Clean Architecture** principle.
- On conflict, the **higher layer wins** — **DDD is the final authority**. (Clean code is a
  subset of clean architecture, which is a subset of DDD concerns.)
- **37signals patterns are idioms, not overrides.** Borrow one only when it honors the layer
  above it — a vivid concern name (37signals) that breaks a bounded-context boundary (DDD) loses.

DDD lives at the level of *naming and seams* — what the concepts are, where the boundaries sit.
Clean Architecture puts that into practice with *components, services, adapters, dependency
direction*. Clean Code is the most concrete level — *methods, names, error handling*. But the
test at every level is the same: does it still honor the DDD model?

## What's in this skill

- **`GLOSSARY.md`** — the master tracker. 21 scored topics (9 DDD, 6 Clean Architecture, 6 Clean
  Code) in precedence order, each with its good/bad reference path, a one-line litmus question,
  and an "applies to" note; plus the 8 unscored 37signals idiom patterns. **Read it first in
  either mode** — it's the checklist that guarantees every relevant topic is considered, and the
  router that tells you which reference to open.
- **`references/ddd/`**, **`references/clean-architecture/`**, **`references/clean-code/`** — each
  topic ships a `-good.md` (the fizzy target) and a `-bad.md` (the smile-core anti-pattern to
  recognize and cite). Each `*-good.md` also documents an **idiomatic-Rails baseline** section —
  the neutral patterns that are acceptable and must NOT be flagged as violations.
  The smile-core BAD examples are a snapshot: some cited files are gone from `main` (the
  customer-notification deliver jobs went on 2026-11-11, and the whole RSpec `spec/` suite on
  2026-11-13 when smile-core moved to Minitest under `test/`). The snippet in the reference still
  teaches the pattern, but check a path exists at `main` before citing it as current smile-core.
- **`references/37signals-backend-patterns.md`** — the idiom catalog (concerns as domain traits,
  PORO operations, `CurrentAttributes`, `delegated_type`, scopes-as-language, etc.).

**Load references on demand, one topic at a time** — never read all of `references/` up front.
The glossary tells you which file to open for the topic in front of you.

---

## Mode 1 — Review / Rate

Triggered by "rate this the rails way", "how rails-y / idiomatic is this", "is this the rails
way", "score against fizzy", or when another skill hands code over for a rails-way score.

This mode is an **idiomatic-fit** judgment, **not** a correctness review — it does not hunt for
logic bugs (that's a correctness/bug review's job, not this skill's). It answers one question: *how close is this code to the
way fizzy/37signals would write it, and where does it drift?*

### Scope — full or single-layer

By default a review scores all three layers. **If the user names a single layer** — "against
DDD / domain-driven design", "on clean architecture", "on clean code" — **scope the review to
just that layer's topics** and skip the others entirely:

- **DDD** → glossary rows 1–9 only.
- **Clean Architecture** → rows 10–15 only.
- **Clean Code** → rows 16–21 only.

In a single-layer review the **overall score is just that layer's score** (the cross-layer
precedence weighting doesn't apply — there's only one layer). Still note, in
one line, any way the code's *higher-layer* shape would constrain it ("scored on DDD only; note
the SDK leak is also a Clean Architecture boundary issue if you want the full picture"), so the
user knows what a full review would add. Everything else in the procedure is the same.

### Procedure

1. **Read `GLOSSARY.md`.** Identify which topics the code actually exercises (within the scope
   above). A small, single-purpose class touches few topics — that's expected; the rest are
   **N/A**, not failures.
1.5 **Outside-in placement pass — DDD relational topics, BEFORE the inward walk.**
   Ubiquitous Language (#1), Bounded Contexts (#2), and Strategic Design (#9) are *relational* —
   properties of how the concept sits in the whole system, not of one file — and internal
   cohesion *camouflages* a misdrawn boundary (a flawlessly built ACL can sit in the wrong
   namespace). Judge placement first, from outside, with the internal code's quality set aside:
   a. **Name the boundary under review.** Single file → its primary class/namespace. Module/dir →
      the namespace it defines. Scattered file set → run this pass once *per coherent
      namespace/class*, never over the blob — placement needs exactly one claim to test.
   b. **Enumerate the unit's public exports** (classes, modules, constants, error classes).
   c. **Grep the caller set across the boundary:** `rg "Fully::Qualified::Name" -g '!<unit's own
      dir/file>' -g '!*_spec.rb' -g '!*_test.rb'`. The call sites are the ground truth for who owns the concept.
   d. **Three litmus questions:** (i) does the *fully-qualified* name read true at every call site,
      or does it lie there (`ManagedInstall::SessionToken` inside a login controller)? (ii) do all
      callers belong to this unit's named context, or span others (namespace under-claims — a
      shared concept squatting inside one consumer)? (iii) is the concept defined *once by its
      owner*, or by a context that's merely its first consumer?
   e. **Score #1/#2/#9 from this pass.** A well-built ACL in the wrong namespace is `drifting`,
      not `good` — clean seam, mis-located. Record the split: "BC: seam well-built but mis-placed
      (3 of 5 callers aren't this context) → drifting 3/10." A namespace is a *claim* about who
      owns the concept; this pass tests the claim against usage instead of assuming it.
      **This scoring of #1/#2/#9 is ALWAYS produced by a blind placement subagent (see *Execution
      — inline or fan out*), never from your own read — it runs on every review, inline or
      fan-out, and is never gated by review size or caller-graph triviality.**
2. **Walk the applicable topics top-down** — all DDD rows first, then Clean Architecture, then
   Clean Code. For each, open *only* that topic's `-good.md` and `-bad.md`. **Score each layer on
   its own terms:** a failing DDD verdict (e.g. an anemic model) is a *DDD* finding — do not let
   it bleed downward and re-count as `drifting` in every Clean Architecture and Clean Code topic.
   This firewall matters most when reviewing **inline** (no per-layer fan-out), because the DDD
   pass runs first and primes the rest; the precedence weighting in the roll-up already accounts
   for DDD's dominance, so re-penalizing it downstream double-counts.
   (Topics #1/#2/#9 are scored by the outside-in placement pass / blind agent in step 1.5, not
   from this inward read; here, judge only the intrinsic DDD rows. The inward read may add an
   "ACL well-built" sub-note to #2 but does not set its band.)
3. **Classify each applicable topic into one of five bands — band first, number second.** Do
   **not** reach for a free-floating 0–10 digit; that is the single biggest source of run-to-run
   and model-to-model variance (the bands cluster tightly; the digit *within* a band wobbles).
   Place the topic in a band, then map the band to its fixed representative number for the
   roll-up:

   | Band | Maps to | Meaning |
   |---|---|---|
   | **good** | **9** | Matches the GOOD (fizzy) reference patterns for this topic. |
   | **sound** | **7** | Carries this topic's good-ref defining *virtue* (see per-layer gloss below) but isn't an exemplary match. |
   | **thin** | **5** | The acceptable floor: it works/passes but lacks that virtue — vanilla passthrough that adds nothing. |
   | **drifting** | **3** | Matches a named violation signal in the `-bad.md` (heading toward the anti-pattern). |
   | **anti-pattern** | **0** | Matches a BAD reference anti-pattern, or plainly fails the topic's requirement. |

   `sound` and `thin` are the split of the old "baseline" — both draw on the `*-good.md`
   "baseline-acceptable" section; the divider is whether the code carries the topic's defining
   virtue, judged per layer:

   | Layer | The `sound` virtue (vs. `thin` = acceptable but lacks it) |
   |---|---|
   | **DDD** | domain intent — uses the domain's language, behavior where it belongs |
   | **Clean Architecture** | dependency/boundary discipline — arrow points inward, thin adapters, vendor detail behind a seam |
   | **Clean Code** | craft — well-factored methods, intent-revealing names, strategic *why*-comments, specific exceptions, F.I.R.S.T. tests |

   Nudge the mapped number ±1 only when you can name a concrete reason (e.g. a `sound` topic one
   blemish short of `good` → 8). Never emit a digit without first naming its band.

   - **Evidence before score — quote, then classify.** For each topic, *first* quote the specific
     line you're matching — a named violation signal from the `-bad.md`, or a pattern from the
     `*-good.md` "baseline-acceptable" section — *then* state the band that quote forces, with a
     `file:line` (or pasted-code location). The citation **determines** the band; it is not an
     after-the-fact justification. Never name a band without first naming what in the references
     it matches. This is what stops a run's holistic "it's all bad / all fine" mood from silently
     sweeping every topic the same way.
   - **The acceptable middle (drifting / thin / sound) is the only genuinely contested zone —
     resolve it deterministically, in this order:**
     1. Does the code match a **named violation signal** in the `-bad.md`? → **drifting** (or
        **anti-pattern** if it's an exact, cataloged match).
     2. Else, does it carry this topic's good-ref **defining virtue** (DDD: domain intent · CA:
        dependency/boundary discipline · CC: craft — see the per-layer gloss above)? → **sound.**
     3. Else, is it the acceptable floor — works/passes but lacks that virtue? → **thin.**
     4. If it's genuinely ambiguous or mediocre-but-uncataloged → **default to `thin`, never up
        to `sound`.** The floor of acceptable is the honest home for code that earns neither a
        named violation nor a clear virtue pass; defaulting upward is what used to load the old
        baseline with sub-baseline code. Do not invent `drifting` without a signal match.
   - Honor the acceptable band: do **not** push a topic below `thin` for patterns the `*-good.md`
     baseline section explicitly marks acceptable (standard RESTful actions on a domain noun,
     `created_at`, conventional join tables, etc.). Flag `drifting` only *below* that line — but a
     bare-but-acceptable pattern is `thin` (5), not `sound` (7); reserve `sound` for code that
     carries the topic's defining virtue.
   - A 37signals idiom that fits but is absent is **not** a deduction on its own — note it as an
     "idiom opportunity," not a failed score.

4. **Reconcile pass (same context — do not spawn anything).** After classifying every topic,
   re-visit *only* the boundary cases — anything you placed at `drifting`, `thin`, or `sound` —
   and re-apply the four-step boundary rule above once. These are the topics that swing between
   runs; a single deliberate second look at them (and nothing else) is the cheapest variance
   reducer available, and it costs no extra agent. Leave `good`/`anti-pattern` topics
   untouched — they don't move.

5. **Roll up:**
   - **Layer score** = average of that layer's band-mapped numbers over its scored (non-N/A)
     topics. These three per-layer numbers are the primary signal — always present them
     prominently.
   - **Overall** = precedence-weighted across layers (**DDD heaviest, then CA, then CC**) — a
     suggested weighting is DDD ×3, CA ×2, CC ×1 over the scored topics.
   - Precedence shows up in two places: the **weighting** above, and the **fix ordering** below
     (highest layer first). A weak DDD layer therefore pulls the overall down via its weight — but
     it is *not* hard-capped; the three per-layer scores carry the nuance the single number can't.
   - **Two numbers when inside and outside diverge — situated is authoritative.** The relational
     DDD rows (#1/#2/#9) and any CA boundary row that moved under the outside-in pass (step 1.5)
     carry both an **internal** band (the inward read) and a **situated** band (the min-merge with
     the placement verdict). Compute every layer average **and the overall from the situated
     numbers** — situated is the real score, because DDD governs and a misplaced concept is a real
     DDD violation however clean the code inside. The **internal** number is a diagnostic
     sub-score, not a peer: surface it only where it differs from situated.
   - **The gap is a headline finding.** `internal − situated` is one-directional (the outside view
     can only *lower* a row) and measures *how much of the problem is "wrong place" vs. "wrong
     code."* When it's material (≥ ~1.5 on the overall, or any relational row dropping two-plus
     bands), lead the headline with it — a large gap means the remedy is **relocation, not
     rework**, which is often the single most important thing the review found. When inside and
     outside agree, there is only one number — omit the parenthetical everywhere.

6. **Emit the scorecard** (structured, so a calling skill or agent can consume it). **List every
   topic in scope, not just a summary** — the at-a-glance table gives one row per glossary row with
   its band/number and a one-line *why* + citation, and below it a **Findings** block carries the
   maximal per-row detail (see template). Topics the code doesn't exercise are listed as **N/A**
   (group them on a single trailing line per layer to stay compact). The reader must be able to see,
   at a glance, every topic, the rate it got, and why — and then read the full problem + ranked fix
   options for each. **This per-topic layout is the required content in *both* execution paths —
   inline and fan-out alike. A per-layer table or a prose write-up is a supplement to the per-topic
   rows, never a replacement for them.** How this content is *delivered* — as a rendered HTML doc or
   inline as text — is decided by the output rule below; the content and its depth never change.

**Emit the scorecard as real Markdown** — actual `#`/`##`/`####` headings, GFM tables, `**bold**`
labels, and `-` bullet lists, exactly as shown below. Do **not** emit aligned/indented plain text
(it renders as one run-on paragraph and breaks the HTML report). **Wrap every reference, filename,
and band-name-used-in-prose in backticks** (`` `…-good.md §` ``, `` `good` ``) — backticked text is
skipped by the report's band color-coding, so an unbacticked "good" inside `domain-events-good.md`
won't be mistaken for a rating chip.

````
# Rails-Way Score: <situated-overall>/10

<headline, one line. When the gap is material lead with it: "internal craft <internal-overall> —
excellent code, wrong home → move, not rewrite"; otherwise e.g. "weak domain model drags it down".>

## DDD — <situated-layer>/10 (internal <n>)   ← drop the parenthetical when layers agree

| # | Topic | Band | Score | Why |
|---|-------|------|-------|-----|
| 1 | Ubiquitous Language | <band> | <n>/10 | <one-line why> — `<ref §>` (internal `good` 9 if the row moved) |
| 3 | Entities | <band> | <n>/10 | <one-line why> — `<ref §>` |
| 6 | Domain Events | <band> | <n>/10 | <one-line why> — `<ref §>` |

N/A: 2 Bounded Contexts · 4 Value Objects · 5 Aggregates

## Clean Architecture — <situated-layer>/10

| # | Topic | Band | Score | Why |
|---|-------|------|-------|-----|
| 10 | Dependency Rule | <band> | <n>/10 | <one-line why> — `<ref §>` |

N/A: <rows>

## Clean Code — <layer>/10

| # | Topic | Band | Score | Why |
|---|-------|------|-------|-----|
| 16 | Meaningful Names | <band> | <n>/10 | <one-line why> — `<ref §>` |

N/A: <rows>

## Findings

Maximal detail — one block per applicable row, highest layer first. Use this exact shape: a `####`
header, then each label on its **own paragraph** (blank line between), and fixes as a bullet list,
one option per line.

#### 10 Dependency Rule — <band> <n>/10

**Evidence** — "<the `-bad.md` violation signal or `-good.md` baseline line that forced the band>"

**Problem** — <what's wrong / what keeps it off `good`, 1–2 lines> (`file:line`)

**Fixes**

- **A · cheap** — <stop-gap…>
- **B · proper** — <…> → `<…-good.md §>`
- **C · idiomatic** — <…> → `<37signals §>`

#### 6 Domain Events — <band> <n>/10

**Evidence** — "<…>"

**Problem** — <…> (`file:line`)

**Fixes**

- **A · cheap** — <…>
- **B · proper** — <…> → `<…-good.md §>`
- **C · idiomatic** — <…> → `<37signals §>`

(`good` rows still get a block — **Evidence** + why it's good — and may carry an idiom opportunity
instead of fixes. N/A rows stay on the trailing N/A line, no block.)

## Fix order (precedence)

6 Domain Events → 3 Entities → 15 Boundaries → 19 Error Handling — DDD before CA before CC; a
placement-gap "move X" fix leads, since it lifts every relational row at once.

## Idiom opportunities (37signals, optional)

<pattern → where it'd apply>
````
Legend: every score shown is **situated** (the authoritative number). Note an `internal` sub-band in
the **Why** cell **only** where the inward read scored higher than the placement-adjusted result —
its presence flags a "right code, wrong place" row; its absence means inside and outside agree.

Keep each table-row *why* to one line — terse, the citation carries the detail; the **Findings**
block below the table is where the full evidence/problem/fixes live, and there detail is maximal (do
not abbreviate — every applicable row gets its evidence quote, problem, and 2–3 ranked fix options
by default). Order the fixes by **layer precedence**, not by how easy they are — a DDD fix outranks
a Clean Code polish even when the polish is a one-liner, because the lower layer can't be truly right
while the higher one is wrong.

### Output: local HTML file by default (standalone), inline as a sub-step

The maximal scorecard content above is always the same; this rule decides only *where it goes*. The
HTML is written **as a local file only** — nothing is uploaded or published anywhere. Do **not** use
the Artifact tool / claude.ai publishing; this is a local report you save and open in a browser, the
same shape as a saved markdown render.

- **Standalone (a human invoked this skill directly — either mode) → local HTML file by default.**
  Write **one self-contained HTML file** using this skill's `templates/report.html` shell: copy it
  and substitute `{{UNIT}}` (the file/class/module under review, used in the `<title>`) and
  `{{SCORECARD_MARKDOWN}}` (the full step-6 scorecard markdown, dropped verbatim into the hidden
  `#scorecard-source` block; escape any literal `</script>` as `<\/script>`). The page renders the
  markdown client-side via the `marked` CDN and falls back to a `<pre>` of the raw markdown if
  offline — so it is never unreadable, and the embedded markdown is the single source of truth a
  later agent session can recover. Save to `~/Projects/docs/rails-way/<unit-slug>.html`
  (`mkdir -p` first). Write the scorecard markdown **once**; it is both rendered and embedded. The
  chat message then carries the headline + the at-a-glance table + the **local file path**, and
  **always ends with that path** ("Scorecard saved to `<path>` — open in a browser; the source
  markdown is embedded inside for other agent sessions") — the file is invisible to the invoker
  unless you return its path.
- **Sub-step (another skill/agent invoked you) or mid-implementation (you're producing code edits and
  consulting this skill for the design) → inline by default, no file.** Return the full maximal
  content as text so the caller can consume/merge it; do not write a report the caller didn't ask
  for. This is the same condition that already keeps you from fanning out as a sub-step, extended to
  the report file.
- **Overrides win, both directions.** The invoker may force a file (`doc`), suppress it (`no-doc`/
  `inline`, printing the full scorecard + Findings in chat), or ask for a `markdown` file under
  `~/Projects/docs/rails-way/` instead of the HTML. Also fall back to inline automatically
  when running headless or as a sub-step that asked you to stay inline.
- **Detail is maximal in every path** — sub-step, inline, and markdown outputs are not shorter than
  the HTML file, only unwritten/unrendered.

**Create mode** follows the same gate: standalone → the design summary is written as the same local
HTML file by default, using stable section anchors (`#ddd-names-seams`, `#ca-structure`, `#cc-shape`,
`#idioms`) so a caller can point a downstream agent at a named section; sub-step / mid-implementation
→ return the design summary inline (the deliverable there is the code, not a saved report).

### Execution — inline or fan out (size-gated)

Per-topic scoring is **independent** — scoring one topic against its references never depends on
another topic's score (the top-down order only governs *presentation* and *fix ranking*). That
makes review mode a natural **fan-out**: the question is just whether the review is big enough to
be worth it.

- **Small review (≈4 or fewer applicable topics, or a short snippet) → inline.** Do it in this
  context. Spawning agents would cost more than it saves. **Exception: the blind placement
  subagent for #1/#2/#9 still runs (see below) — it is exempt from this size gate and fires even
  for an inline review.**
- **Full / large review (many applicable topics, or a whole file/diff) → fan out per layer.**
  Spawn up to **3 subagents — one per layer** (DDD / Clean Architecture / Clean Code). Give each
  only its layer's glossary rows and let it load *only its own* `-good.md`/`-bad.md` references.
  **Per-layer agents are independent scorers, NOT blind (reading the code is their job — only the
  DDD #1/#2/#9 placement subagent is blinded). Their prompt MUST carry only: (1) the layer's
  glossary rows, (2) the file paths in scope, (3) the instruction to load their own references,
  (4) the return format. It MUST NOT carry the orchestrator's evaluative observations — no "OCP:
  exemplary", no "this is acceptable", no "the central tension is X", no per-row band hints; those
  are exactly what the agent is spun up to determine. State what the code *is* (neutral, checkable
  facts as pointers — "these subclasses call `ShopifyAPI::*` directly", "the base raises
  `NotImplementedError`"), never what it *scores*. If you already read the files, pass the paths,
  not your read — a primed prompt overrides even correct references.**
  Each returns a **structured per-layer scorecard**: every applicable row with its band + one-line
  *why* + `file:line`, **plus, for every row, an `evidence:` quote, a `problem:`, and 2–3 ranked
  `fixes:` options** (the orchestrator stitches these into the Findings block) — the bulky reference
  docs stay in the subagent's context and never enter yours. You
  (the orchestrator) then roll up: weighted overall, merge cross-layer notes (e.g. an SDK leak
  that's both a DDD bounded-context and a CA boundary issue — dedupe it; or a type-dispatched
  operation tree that surfaces independently as DDD #3 anemic-entity / #9 misplaced-depth, CA #14
  SOLID, and CC #21 parallel-inheritance-hierarchies — credit each layer's score, but dedupe to one
  structural finding), and order the combined
  fix list highest-layer-first. **Roll-up does not mean summarize: the final output is still the
  full step-6 scorecard. Stitch each subagent's per-topic rows in verbatim (every applicable
  glossary row, one line each, with its band/number and citation) — the per-layer averages and the
  prose summary are added *around* those rows, never *instead of* them. If your final message
  collapses a layer to a single score without its per-topic rows, you have dropped required output.**
- **DDD relational topics ALWAYS get a BLIND placement subagent — no gate, no size exemption.**
  Whenever any of rows #1/#2/#9 are in scope (i.e. the unit names things or defines a namespace —
  effectively every review), spawn a dedicated agent that sees ONLY the unit's public export names
  + the step-1.5c caller-set grep — **NOT** the unit's source. This holds on the **inline path
  too**: a ≤4-topic review (or a sub-step invocation) still does the rest inline, but the placement
  scoring for #1/#2/#9 is *delegated to this one cheap agent* — it returns just three bands (~25k
  tokens) — because once you've read the source you can no longer be blind, and blindness is the
  whole point. Blinding it is what stops the inward DDD pass, having read a clean ACL, from
  anchoring Bounded Contexts high; an agent that sees only "type X under namespace Y, called from
  contexts A/B/C" cannot be seduced by craft. It returns bands for #1/#2/#9 only. The orchestrator
  takes the **minimum** of the blind and inward scores for those rows (a boundary violation can't
  be redeemed by a pretty seam) and surfaces both numbers in the row's *why*.
  **Never skip it.** When the caller set is empty or trivial (a new / single-caller unit), still
  run it — it then scores placement on namespace self-consistency alone and explicitly flags low
  confidence ("no callers yet → placement unverified") rather than being skipped. The *only* case
  it does not run is when none of #1/#2/#9 are in scope at all (e.g. a snippet that names nothing
  and defines no namespace).
- **"Thoroughly audit this" → fan out per topic.** When the user wants exhaustive coverage,
  spawn one agent per applicable topic instead of per layer. Reserve this for explicit
  thoroughness requests — it's the most expensive option.

**Subagents return data, not prose** — each one's final message is the structured scorecard the
orchestrator consumes, matching the composability contract below.

> **When invoked as a sub-step of another skill** (an orchestrating skill that is itself fanning
> out), do **not** fan out — orchestration nesting is limited. Run the review **inline**
> in whatever context called you and return the structured scorecard up. The fan-out plan is for
> **standalone** invocation only.

### Composability note

Both this scorecard and Mode 2's design output are written to be consumable by another skill or
agent without rework: the review scorecard can ride alongside a caller's own review output, and a
Mode 2 design summary can serve as a "rails-way alternative" for a caller that weighs options, with
this skill's `references/` + `GLOSSARY.md` as the house-style source. Keep the output structured and
self-contained, and — when a doc is written — return its path/URL so the caller can find it.

---

## Mode 2 — Create / Refactor

Triggered by "do it the rails way", "create this the rails way", "like fizzy", "make this more
like fizzy", "refactor the rails way", "vanilla Rails", "37signals style" — whether invoked
*before* code exists ("create X the rails way") or *after* ("now make this like fizzy").

The discipline is to **design through the layers in order**, settling each before descending —
because a lower layer can't be designed correctly until the layer above it is fixed.

> **Create mode is GOOD-only by design.** Load **only** the `*-good.md` references (plus
> `37signals-backend-patterns.md`) and the glossary's litmus questions. **Never open a `-bad.md`
> while writing or refactoring** — reading anti-pattern *code* risks imitating it. The glossary's
> one-line litmus cues already name the traps to steer away from; that abstract awareness is the
> only anti-pattern input create mode needs.

### Execution — inline by default

Unlike review, create mode is a **pipeline, not a fan-out**: the DDD decisions (names, seams,
which concepts are entities/value-objects/aggregates) are *inputs* to the Clean Architecture
design, which is an input to the Clean Code implementation — so the layers can't run in parallel.
Design is also a coherent act best done in one "head," so the names chosen at the DDD level flow
unbroken into the structure and the methods.

- **Default → inline.** Descend the layers yourself in this context. Do **not** split the design
  across subagents — the handoff overhead and the risk of a disjointed result outweigh any
  context savings for a normal-sized build.
- **Large multi-file build → optional DDD→CA→CC pipeline.** Only when the work is big enough to
  strain one context, run it as a sequential pipeline: a DDD agent settles names/seams and hands
  its decisions to a CA agent, which hands structure to a CC agent. This preserves the dependency
  order; it is **not** a parallel fan-out. When invoked as a sub-step of another skill, stay
  inline (same nesting limit as review).

### Procedure

1. **Read `GLOSSARY.md`.** It tells you which topics will apply and which `*-good.md` references
   to consult. (Ignore the `-bad.md` column here — that's for review mode.)

2. **DDD lens first — name the domain, pick the seams.** Before any class is written:
   - What does the domain *call* this? Use the team's real verbs and nouns (Ubiquitous
     Language). Promote states to first-class records/concepts where fizzy would (`Closure`,
     `Goldness`, `NotNow`) rather than boolean/enum columns.
   - What are the bounded contexts and boundaries? Where does an Anti-Corruption Layer belong so
     a vendor SDK never leaks into the core?
   - Which concepts are **entities** (own their lifecycle & invariants), **value objects**
     (immutable POROs), **aggregates** (one root, one transactional cascade), **domain events**
     (immutable past-tense facts), **repositories** (named composable scopes), **factories**
     (assemble whole aggregates)? Where does modeling **depth** belong (Core Domain) vs. stay
     thin (generic subdomain)?
   - Consult the relevant `references/ddd/*-good.md` for the target shape.

3. **Clean Architecture lens next — structure it without breaking the DDD model.** Place those
   concepts into components; point dependencies inward (inner code owns the port); keep adapters
   thin (controllers/jobs/serializers as delegators, not logic owners); separate stable policy
   from volatile detail behind an app-owned interface; honor SOLID. **Nothing here may rename or
   re-seam what DDD settled in step 2.** Consult `references/clean-architecture/*-good.md`.

4. **Clean Code lens last — write it well within that structure.** Short methods at one level of
   abstraction, guard clauses, CQS, intent-revealing names (`?` predicates, verb+noun), specific
   exception classes with clean transaction boundaries, no casual `nil`, F.I.R.S.T. tests, named
   constants. **Nothing here may move logic across a boundary the architecture established.**
   Consult `references/clean-code/*-good.md`.

5. **Reach for 37signals idioms as concrete recipes** — domain-named concerns
   (`module Model::Trait`), PORO operations (`Thing::Doer.new(record).run` behind a thin model
   method), the model as facade (`model.action`, no service tier), `CurrentAttributes` for request
   context, scopes-as-language, `delegated_type` for heterogeneous containers, `Positioned`/`Tree`
   + `with_lock` for ordering. **Only adopt an idiom where it satisfies the layer above it.**

6. **Self-check against the GOOD targets** before finishing — walk the applicable glossary rows
   top-down over what you just wrote and confirm each one **meets its `*-good.md` target** and
   answers its litmus question on the "good" side. This is a positive check ("does this match the
   fizzy shape?"), **not** a review-mode scoring pass — do **not** open the `-bad.md` files to do
   it. If something falls short of the good target, fix it or call it out with the reason and the
   good reference it should match.

### Output

- For a **refactor**, produce the changed code plus a short rationale tied to the layers ("moved
  the close/reopen lifecycle onto the entity per `entities-good.md` §1; the controller now just
  delegates `@card.close`").
- For a **from-scratch design** (or when feeding a caller that compares alternatives), produce a
  **design summary**: the domain names & seams chosen (DDD), where the logic lives and the
  dependency direction (CA), the method/PORO/concern shape (CC), and which 37signals idioms it
  uses — enough that someone could implement or choose it.

---

## Reminders

- **Read `GLOSSARY.md` first** in either mode; load each topic's references **on demand**, never
  the whole `references/` tree.
- **Execution is size-gated.** Review is a fan-out (per-topic scoring is independent): inline for
  ≈4-or-fewer topics, else spawn **one subagent per layer** (per topic only for "thoroughly audit
  this"), each loading its own references and returning a compact structured scorecard you roll
  up. Create is a **pipeline** (DDD→CA→CC dependency): inline by default, sequential subagent
  pipeline only for a large multi-file build. **As a sub-step of another skill (an orchestrating
  skill), stay inline** — don't nest orchestration. **One thing overrides the size gate in review mode:
  the blind placement subagent for DDD rows #1/#2/#9 always runs whenever those rows are in scope —
  even for an inline or sub-step review, and even when the caller graph is trivial.**
- **Precedence is the whole point:** DDD governs Clean Architecture governs Clean Code; on
  conflict the higher layer wins; 37signals idioms never override a higher layer.
- **Review mode is idiomatic-fit, not correctness** — it does not hunt logic bugs; a correctness
  review owns that.
- **Classify each applicable topic into a band, not a free digit** (`good`→9 / `sound`→7 /
  `thin`→5 / `drifting`→3 / `anti-pattern`→0; ±1 only with a named reason). **Quote the matching
  reference line *before* naming the band** — the citation determines the band. In the acceptable
  middle apply the deterministic rule (matches a `-bad.md` violation signal → `drifting`; carries
  the topic's defining virtue → `sound`; acceptable-but-anemic → `thin`; ambiguous → **default to
  `thin`, never `sound`**). Mark untouched topics **N/A**. After scoring, run the **reconcile
  pass** over only the `drifting`/`thin`/`sound` boundary cases. Score each layer on its own
  terms — don't let a weak DDD verdict re-count as drift downstream. Roll up precedence-weighted
  (DDD heaviest) and present the three per-layer scores prominently. Precedence lives in the
  weighting + highest-layer-first fix ordering — there is no hard cap.
- **Don't punish small code** — a focused class legitimately touches few topics; N/A is not a
  failing grade.
- **Honor the idiomatic-Rails baseline** documented in each `*-good.md` — flag drift below it,
  not the baseline itself.
- **Create mode descends the layers in order** — settle names & seams (DDD) before structure
  (CA) before implementation (CC); a lower layer never re-opens a higher layer's decision.
- **Create mode is GOOD-only:** load `*-good.md` + `37signals-backend-patterns.md` + the glossary
  litmus cues; **never open a `-bad.md` while writing/refactoring** (reading anti-pattern code
  risks imitating it). Review mode is the only mode that loads the `-bad.md` files.
- **Keep output structured and self-contained** so any caller can consume the
  scorecard or the design summary without rework.
- **Output: maximal detail always; local HTML file by default when standalone, inline as a sub-step.**
  Every applicable row carries an `evidence:` quote, a `problem:`, and 2–3 ranked `fixes:` options —
  never abbreviate. When a human invokes the skill directly (either mode), write it as **one
  self-contained local HTML file** from `templates/report.html` (scorecard markdown embedded in the
  hidden `#scorecard-source` block, rendered client-side via `marked` with a `<pre>` fallback), saved
  under `~/Projects/docs/rails-way/`, and return the file path. **This is a local file
  only — never the Artifact tool / claude.ai publishing.** When invoked as a sub-step of another
  skill, or mid-implementation where the deliverable is code, return the same maximal content inline
  with no file written. `doc` / `no-doc` / `markdown` overrides win; fall back to inline when headless.

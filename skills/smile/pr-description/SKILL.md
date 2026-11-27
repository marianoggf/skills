---
name: "pr-description"
description: "Generate a pull request description and title for the current branch in any Smile repo, matching that repo's own PR style and capturing the screenshots or screen recording yourself when the change is one a person can see. Use when the user asks to write/generate a PR description, a PR title, or to prep a PR summary for the current branch."
---

# PR Description

Generate a pull request description for the current branch, in the shape that
repo's own pull requests take. Follow this workflow exactly.

## Workflow

1. **Repository and branch:** Determine repo root and current branch (git). The
   repo decides the template — see [Which template](#which-template).
2. **Compare to main:** Base is always `main`. Review the commit list and file
   diff in `main...HEAD`. That is the evidence for every section you write.
3. **Screenshots or a recording:** Decide from that same diff whether the change
   is one a person can see, and whether a still shows it or it has to be
   recorded. If it is visible, capture it before writing anything — see
   [Screenshots and recordings](#screenshots-and-recordings-when-the-change-is-visible).
   A backend-only diff is not visible; skip the step rather than looking for
   something to show.
4. **Ticket from branch:** Extract the first ticket-like token with regex
   `[A-Za-z]+-[0-9]+` from the branch name (e.g. `ACT-1314` from
   `mariano/ACT-1314-create-canceltrial-operation`). Uppercase it. If none is
   found, ask the user for the ticket number.
5. **Output path:** Ensure `tmp/` exists (create if needed). Write to
   `tmp/tmp-pr-description-[TICKET].md` (e.g. `tmp/tmp-pr-description-ACT-1314.md`).
   Overwrite if it exists. If the user asks for a different path, use that.
6. **Fill the repo's template** exactly as the file in [Which template](#which-template)
   gives it, reading that one file and no other. No HTML comments left in.
   **The ticket is always a working Linear link**, whatever the template, its
   label, or its placeholder (`ACT-XXXX`, `[TICKET-NUMBER]`, anything else):
   `[POI-277](https://linear.app/smile/issue/POI-277)`, with the real team
   prefix. Never the bare identifier: GitHub does not link it on its own, so
   `**LINEAR Ticket:** POI-277` shows up as dead text (smile-core#16110). The
   same goes for any other ticket the body mentions.
   Give concrete testing details when the code and tests support them; where they
   do not, say what was not done rather than inventing a result.
7. **Reply** with the path to the generated file and a short preview.

## Which template

One file per repo, in this skill's directory. Read **only** the one for the repo
you are in: the others are other repos' house styles and must not be mixed.

| Repo | Template |
| --- | --- |
| `smile-core` | `references/templates/smile-core.md` |
| `smile-admin` | `references/templates/smile-admin.md` |
| `smile-internal` | `references/templates/smile-internal.md` |
| `smile-babelfish` | `references/templates/smile-babelfish.md` |
| anything else | `references/templates/other.md` |

The four repo files were derived from the repos' own `.github/pull_request_template.md`
and from recent merged pull requests by `marianoggf` and `diegonakamashi`. Where
the checked-in template and the real pull requests disagree, the real pull
requests win — those are the house style.

## House style, every repo

These hold whichever template you are filling:

- **Match the repo, not your habits.** Heading level (`#` vs `##`), the ticket
  line's exact label, and the section names are per-repo and are not
  interchangeable. Getting them wrong is the most visible way a generated
  description reads as generated.
- **No hard wrapping.** Write each paragraph or list item as one long line and
  let GitHub wrap it. Line breaks at 80 columns show up as ragged ends the
  moment someone edits or quotes the description. Press enter only between
  paragraphs and between list items.
- **Never tick a box you did not run.** A checkbox is a claim. If a check was not
  run, leave it unticked and say so in plain words ("Not opened in the app yet").
- **Lead with the why**, then the few things the diff cannot show: a trade-off, a
  decision that looks wrong, a known limitation you left deliberately. Bold the
  first few words of each such bullet so a reviewer can scan them.
- **Say what is not covered.** A known gap, a case no screenshot reached, a
  follow-up left out — one line each, at the end of the section it belongs to.
- **Never leave an empty bullet.** A bare `-` under Manual testing reads as a
  finished, empty list and is the easiest thing in a description to skim past. If
  there is nothing to put there yet, write `- **TODO:** <what still has to be run
  by hand>` — naming the flow, not just the word. Two things it is not: a
  deliberate decision not to test by hand is a plain statement instead ("Not
  opened in the app yet."), and a check you did run gets its real bullet with its
  result line. A `**TODO:**` left in the file means the pull request is not ready
  to mark ready for review, so say so in your reply.

## Screenshots and recordings when the change is visible

Read the diff and ask whether a person could see the change: a view, a template,
a component, a stylesheet, an email, or any copy someone reads. A backend-only
diff — models, operations, migrations, jobs, specs — is not visible, and that is
the common case in `smile-core`.

If it is not visible, skip this entirely. If it is, read
`references/screenshots.md` in this skill directory and follow it: it covers
which medium to use, before-and-after pairs, and how to capture them.

## Length

**A reviewer reads this before the diff, not instead of it.** Keep the whole body
under 300 words, and Description under 150 — about eight lines. If it runs longer,
you are retelling the diff.

Budget, per section:

- **Description**: one short paragraph on why, then at most three bullets on the
  choices a reviewer could not infer from the code — a trade-off, a decision that
  looks wrong, a known limitation. Nothing else.
- **Manual testing / Automated testing**: what you ran and the result line. Not a
  description of each test.
- **Deployment dependencies**: one line, or "None".

Cut these every time:

- Tables reproducing what a constant, a table, or the ticket already states. Link
  the ticket instead.
- Anything the diff shows plainly: file lists, method-by-method walkthroughs,
  restating a name that appears in the code.
- Background the ticket owns. One sentence and a link, never a summary of it.
- Praise, hedging, and "worth noting" preambles.

A note only earns its lines if a reviewer would otherwise ask about it, or would
"simplify" the code back into a bug. Two sentences each, three notes at most.

## Checklist before finishing

- The template used is the one for this repo, with its heading level, its exact
  ticket-line label, and its section names.
- Ticket placeholder replaced with a full Linear link,
  `[POI-277](https://linear.app/smile/issue/POI-277)`, never the bare
  identifier. Check it: `grep -nE '\*\*(LINEAR )?Ticket:\*\* [A-Z]+-[0-9]+' tmp/tmp-pr-description-*.md`
  must print nothing.
- Section headings unchanged, except `# Screenshots` / `# Recording`, which is
  present only when the change is visible.
- Every capture in the file is one you took this run, each with its one-line
  caption, a before/after pair wherever existing behaviour changed, and no PNG or
  webm left behind in the repo (`git status`).
- No checkbox ticked for a check you did not run, and no bare `-` left under
  Manual testing — it is either a real bullet, an honest statement, or a
  `- **TODO:**` line naming what is outstanding.
- No hard-wrapped paragraphs.
- The prose you wrote is under 300 words. Measure it without the headings and
  checkboxes:

  ```bash
  grep -hv '^#' tmp/tmp-pr-description-*.md | grep -v '^- \[' | wc -w
  ```

  Over 300, cut — do not justify it.

After that, generate another MD file with a PR title, called pr-title.md in the
same tmp folder as the PR description.

**No ticket number in the title.** Write what the change does and nothing else:
`Find accounts by a typed email address`, not `[ACT-2160] Find accounts by a typed
email address`. The ticket already has its own line at the top of the body, and
Linear links the pull request from its side, so a prefix only spends the width
that tells a reader what changed. Some existing pull requests in these repos do
prefix it — do not copy that.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

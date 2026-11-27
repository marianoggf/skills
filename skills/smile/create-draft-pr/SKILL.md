---
name: create-draft-pr
description: >-
  Open a GitHub pull request as a draft, with its body written by the
  `pr-description` skill so it matches the repo's PR style, assign it to me,
  and apply the right "Category:" label from the linked Linear ticket. One PR
  at a time, for the current branch. Use whenever the user asks to open,
  create, or draft a PR.
---
# Create a draft PR

How to open a pull request the way I like it. One PR, for the current branch.
Follow every step.

## Workflow

1. **Push the branch first.** Make sure the branch exists on the remote
   (`git push -u origin HEAD`) so the PR has a head to point at.

2. **Get the body from `pr-description`.** Do not write one here. Invoke the
   `pr-description` skill and use the file it produces as the PR body, verbatim.
   It owns the repo's template (heading level, the exact ticket-line label, the
   section names), the 300-word budget, the screenshots and recordings, and the
   rule about never ticking a check that was not run. Do not re-shape, re-wrap,
   or pad it on the way in.

   Two things follow from that, and they replace what this skill used to say:
   - **Screenshots and recordings are captured, not left blank.** `pr-description`
     takes them itself, uploads them, and adds a before/after pair when existing
     behaviour changed. Only leave the section empty if it reports that it could
     not capture one, and repeat its reason in the final report.
   - **The ticket line is per-repo, and the ticket is always a working link.**
     The label is `**LINEAR Ticket:**` in most repos and `**Ticket:**` in
     smile-admin, and the ticket itself is a full Linear link
     (`[POI-277](https://linear.app/smile/issue/POI-277)`), never the bare
     identifier, which GitHub leaves as dead text. If the body you are handed
     still has a bare one, fix it before opening the PR.

   If the body still carries a `- **TODO:**` line, or an unticked check that has
   to happen before review, say so in the report: the PR stays a draft until those
   are done.

3. **Pick the category label.** If the branch/PR links a Linear ticket, read it
   (Linear MCP `get_issue`) and look at its `labels`. Map the category to the
   repo's existing GitHub label. If the ticket has no category label, or there is
   no ticket, **infer the category from the change itself** using the table below.
   Say in the report that the label was inferred, so I can correct it.

4. **Open it as a draft, assigned to me, with the label.** One `gh` call, base
   `main` (unless told otherwise), the title from the `pr-title.md` that
   `pr-description` wrote next to the body:

   ```sh
   gh pr create --draft --base main --title "<title>" \
     --body-file tmp/tmp-pr-description-<TICKET>.md \
     --assignee @me --label "Category: <category>"
   ```

5. **Check it landed.** `gh pr view --json url,isDraft,assignees,labels`: a
   draft, assigned to me (`marianoggf`), with the one category label.

6. **Report** the PR URL, the assignee, the label applied, and anything
   `pr-description` left outstanding (a `**TODO:**` line, a check it could not
   run, a screenshot it could not capture).

## Category labels

**Never create a label.** The GitHub category labels already exist and are
prefixed `Category: `. Look them up with
`gh label list --search "Category"` and apply the existing one; if the exact
name is missing, you searched the wrong string — do not create a new one.

The Linear label is a bare word ("New things"); the GitHub label is the same
category prefixed with `Category: `. Match by meaning if the wording differs
(Linear "Keeping the lights on" ↔ GitHub `Category: KTLO`).

| GitHub label (apply this) | What it means |
| --- | --- |
| `Category: KTLO` | Keeping the product up and running (bugs, troubleshooting, dependency updates, routine tasks) |
| `Category: New things` | Work towards business objectives with new products, features or integrations |
| `Category: Improving things` | Improvements to existing features, including performance, reliability and security |
| `Category: Productivity` | Improvements to developer productivity or scaling other company operations |

When the ticket carries no category label, infer one from what the change
actually does — the four categories cover every change, so one of them always
fits:

- Fixing wrong behaviour, wrong copy, a dependency bump, or a routine chore →
  `Category: KTLO`.
- Making an existing feature better (performance, reliability, security, a
  clearer flow that already worked) → `Category: Improving things`.
- A new page, feature, endpoint, or integration → `Category: New things`.
- Tooling, CI, tests infrastructure, docs for developers, internal scripts →
  `Category: Productivity`.

Pick the one that describes the change's purpose, not the files it touched: a
docs-only fix that corrects a wrong statement is still KTLO. When two fit, prefer
the narrower one (a bug fix inside a feature is KTLO, not Improving things).
Always report that the label was inferred and from what.

## Notes

- smile-internal may fail `pnpm` in some shells (a pnpm/workspace quirk) and
  needs Node 22+ for lint/typecheck/test (smile-admin needs Node 24+). If `pnpm`
  won't run in smile-internal, run the checks directly:
  `volta run --node 22.22.0 node_modules/.bin/{tsc -b | eslint <files> | vitest run <files>}`.
- Never post comments or reviews on the PR unless I explicitly ask.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full: nothing this
skill drafts or posts carries Claude/AI attribution or bot boilerplate. The
`block-claude-attribution.sh` hook enforces it; fix the content, never the hook.

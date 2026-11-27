---
name: shopify-design-critique
description: >-
  Critique Shopify app UI against Shopify's own design, UX and accessibility
  rules (theme app extension UX guide, Built for Shopify, App Store
  requirements, Theme Store accessibility bar, checkout and customer account UX
  guides, App Design Guidelines and Polaris). Covers storefront widgets built
  as theme app extensions (app blocks, app embeds, cart page, cart drawer,
  product page), checkout and customer account UI extensions, POS, and
  embedded admin pages. Use it whenever the user asks whether a widget, block,
  extension, PR, screenshot or design "follows Shopify best practices", "is
  Built for Shopify ready", "would pass app review", "fits the theme", or asks
  for a design, UX or accessibility review of anything that renders inside a
  Shopify store, checkout or admin. Also use it for Smile's
  smile-shopify-app-extensions repo when a PR changes UI, even if the user
  only says "review the design" or "critique this".
---

# shopify-design-critique

Judge Shopify app UI the way Shopify's app reviewers and a merchant's
customers will. The question is not "is it pretty" but "does it follow what
Shopify asks of apps on this surface, and does it hold up in a real store".

Every finding must point at a Shopify rule (with its URL) or a WCAG
criterion, plus a concrete situation where the UI fails. Taste is not a
finding. If Shopify has no rule for something, say so and label the point a
judgment call, so the reader can tell a rejection risk from an opinion.

## 1. Find the surface and scope

State what you are reviewing and what you left out before judging.

Work out which surface the UI lives on, because the rules differ:

| Surface | How to recognise it | Read |
|---|---|---|
| Storefront (theme app extension) | `type = "theme"` in `shopify.extension.toml` or `shopify.theme.extension.toml`, `blocks/*.liquid` with `{% schema %}` (in smile-shopify-app-extensions the source is `app-blocks/<block>/block.liquid`), `assets/`, app embed `target` of `head`/`body` | `references/storefront.md` |
| Checkout, thank you, order status, customer accounts | `purchase.checkout.*`, `purchase.thank-you.*`, `customer-account.*` targets; `s-*` checkout components | `references/checkout-and-accounts.md` |
| Embedded admin, admin UI extensions, POS | App Home pages, `admin.*` or `pos.*` targets, `s-page`, `s-app-nav` | `references/admin.md` |

Read only the reference files for the surfaces in scope. A cart widget needs
`storefront.md`; it does not need the admin rules.

Also read `references/learnings.md`: it holds mistakes earlier runs made and
fixes not yet folded into the rules.

In smile-shopify-app-extensions, the theme app extension source lives in
`src/extensions/theme-app-extension/<feature>/` (CSS, scripts, snippets,
locales) and is built into `extensions/theme-app-extension/{blocks,assets}`.
Review the source; check the built block schema for targets and settings.
Read the PR description too: it usually holds screenshots and E2E recordings.

## 2. Gather evidence before judging

Code alone hides most design problems, and screenshots alone hide most
accessibility problems. Use both when you can.

- **Code pass:** the block schema (target, `enabled_on`, settings), the CSS
  (colours, fonts, units, focus, motion, touch sizes), the script (DOM it
  touches in the theme, loading and error states, live regions, focus
  handling), the locale files (every shopper string translated).
- **Rendered pass:** screenshots or a live store. Look at the states that
  matter on this surface. For a cart widget: guest, signed in with no
  points, enough points, applying, applied, error, empty cart, cart drawer
  open, 375 px wide, a dark colour scheme, and a second theme besides Dawn.
- **Worst-case data:** long reward names, large balances, one item vs many,
  long translations (German, French), a currency with no decimals, a
  discount that does not combine.

If a state was not rendered or a check could not be run (no screen reader,
no Lighthouse run), list it under "Not verified". Never turn a guess into a
finding.

When you have a browser tool and a store URL, render the states yourself
rather than asking for screenshots. When you only have code, say the rendered
checks are not verified.

## 3. Check against the rules

Walk the reference file for the surface. For each rule, decide: passes,
fails (with a concrete case), or not applicable. Spend most of the effort on
the rules tagged as hard requirements, then the accessibility numbers, then
the recommendations.

Rule tags in the reference files:

- **[BFS]** Built for Shopify requirement. Failing it blocks the badge.
- **[APP-STORE]** App Store requirement. Failing it can fail app review.
- **[ENFORCED]** The platform rejects the deploy.
- **[WCAG]** A WCAG 2.1 or 2.2 A/AA criterion. A failure here is a real
  accessibility bug, whatever Shopify says.
- **[THEME-STORE]** Binds themes, not apps. Use it as the bar the host theme
  already meets; an app block that drops below it makes the store worse.
- **[REC]** A Shopify recommendation. Not a gate, still worth fixing.

Shopify's docs disagree with themselves in a few places (touch target size,
network time budgets, rule numbering). The reference files note each
conflict and the value to use. Cite the requirement ID together with its URL,
because the Built for Shopify and App Store documents number rules
differently.

Fetched docs change. Before telling the user that something "will fail
review", re-open the cited URL if you have web access and confirm the rule
still says that.

## 4. Rate each finding

| Severity | Meaning | Examples |
|---|---|---|
| **Blocker** | Fails a [BFS], [APP-STORE] or [ENFORCED] rule, or blocks a shopper from finishing a purchase | Widget edits theme files; Check out button pushed off screen in the drawer at 375 px; widget throws in the theme editor |
| **High** | Fails a [WCAG] A/AA criterion, or breaks on a common theme or state | No accessible name on the stepper; contrast below 4.5:1; hardcoded `rgb(var(--color-foreground))` that breaks on Horizon |
| **Medium** | Misses a [REC] in a way shoppers or merchants will notice | Shopper copy in title case; error that does not say what to do next; no loading state |
| **Low** | Polish, or a judgment call with no Shopify rule behind it | Spacing off the 4 px grid; a hover effect without a reduced-motion variant |

Tiebreak: would a shopper or merchant contact support, or would a reviewer
reject the app? If yes, move it up a level.

One root cause is one finding, with every location listed. Cap the report at
about 15 findings; past that, keep the most severe and say how many minor
ones you dropped.

## 5. Report

Use this structure:

```markdown
## Shopify design critique: <what was reviewed>

**Scope:** <surfaces, files, states and themes looked at>. **Not in scope:** <what was left out>.

### Verdict
<Ready / Ready after the blockers / Not ready>, in one sentence with the main reason.

### Findings
| # | Severity | Area | Where | Problem (concrete case) | Fix | Rule |
|---|---|---|---|---|---|---|
| 1 | Blocker | Theme integration | `file.css:42`, drawer screenshot | ... | ... | [BFS 3.2.2](url) |

### What already follows Shopify's guidance
2 to 4 specific points, each with the rule it meets. Skip generic praise.

### Not verified
- <check> — <why, and how to verify it>

### Coverage
| Area | Result |
|---|---|
| Theme integration | Clear / N findings / Not reviewed |
| ... | ... |
```

Areas for the coverage table come from the section headings of the
reference file you used.

Write in plain English: short sentences, everyday words. Explain a Shopify
term the first time it appears (for example, "app embed: a block the merchant
switches on in Theme settings, which loads on every page"). The reader may be
a designer or PM, not the engineer who wrote the code.

Report only. Change code or post comments only when the user asks.

## 6. Improve this skill

The rules here are a snapshot of Shopify's docs and of what past reviews got
wrong. Keep them honest after each critique.

Signals worth recording:

- The user rejects a finding (false positive) or points out one you missed.
- A cited URL is gone, redirects, or no longer says what the reference file
  claims.
- The UI uses a pattern or surface the reference files have no rule for.
- The report broke its own rules: verdict does not match the severities, a
  number was guessed instead of measured, a finding has no concrete case.

For each one, add an entry to `references/learnings.md` with the date, what
happened, and the change it suggests. Keep it to the lesson; no store names,
customer data or local paths, because the skill is shared.

Do not edit `SKILL.md` or the rule files on your own. Show the user the
proposed change as a diff and apply it only when they agree, then mark the
entry as done. When you re-check a reference file against the docs, update
its "Researched" date. If the skill was installed from a shared gallery, tell
the user the change should go back there too, or the copies drift.

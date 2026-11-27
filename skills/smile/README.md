# Smile

Skills that only make sense at Smile: its repos, Linear, Slack, Datadog, deploys and internal tools.

## User-invoked

Run only when typed as `/<name>`; the model never reaches for them on intent.

- **[backend-pr-review](./backend-pr-review/SKILL.md)**: Advisory review of someone else's PR in a Smile Rails repo, answered in chat.
- **[batch-pr-review](./batch-pr-review/SKILL.md)**: Review several PRs at once, each at an effort picked from its risk, staged as pending reviews.
- **[bfcm-draft-checkin-to-dm](./bfcm-draft-checkin-to-dm/SKILL.md)**: The Points Squad's BFCM status update, built from Datadog and sent to my DM as a draft.
- **[daily-run](./daily-run/SKILL.md)**: The daily pass: reviews, merges, conflicts, triage tickets, support threads and an HTML report.
- **[full-ticket-run](./full-ticket-run/SKILL.md)**: Take one Linear ticket from Todo to a reviewed PR, in Orca or Herdr.
- **[merge-my-approved-pr](./merge-my-approved-pr/SKILL.md)**: Merge one approved PR of mine and follow its deploy to production.
- **[points-workspace](./points-workspace/SKILL.md)**: Set up a Herdr workspace with every Points Squad repo running from its own worktree.
- **[review-then-close](./review-then-close/SKILL.md)**: Hand my PR to a fresh Orca worktree for a review, then close this one.
- **[review-then-close-herdr](./review-then-close-herdr/SKILL.md)**: Hand my PR to a fresh Herdr space for a review, then close this one.
- **[snel-changes-page](./snel-changes-page/SKILL.md)**: A local page with every user-facing change since a date, with working Before/After.
- **[start-ticket](./start-ticket/SKILL.md)**: Take a Linear ticket from Todo to a pushed draft PR in one run.
- **[working-smile-core-tickets](./working-smile-core-tickets/SKILL.md)**: Take a smile-core ticket from link to pushed draft PR, verified.

## Model-invoked

The model reaches for them when the task fits; they can also be typed.

- **[argentina-shops](./argentina-shops/SKILL.md)**: Argentine merchants running Smile on their storefront, ranked by recent orders.
- **[code-review-preact](./code-review-preact/SKILL.md)**: Review Preact code, calibrated to smile-shopify-app-extensions.
- **[create-draft-pr](./create-draft-pr/SKILL.md)**: Open the current branch as a draft PR, with its description, assignee and Linear category label.
- **[datadog-api](./datadog-api/SKILL.md)**: Query Smile's Datadog (logs, metrics, monitors, traces, SLOs) to debug production.
- **[deel-ecomm-credit](./deel-ecomm-credit/SKILL.md)**: Load an online purchase into Deel as my Smile Ecomm Credit.
- **[embedded-shopify-test](./embedded-shopify-test/SKILL.md)**: Test or record a smile-admin change inside the real embedded Shopify admin.
- **[linear-ticket-style](./linear-ticket-style/SKILL.md)**: How to write a Linear issue: title, description, scope and references.
- **[narrated-video](./narrated-video/SKILL.md)**: A short narrated explainer video (mp4) about a feature, a plan or an update.
- **[pr-description](./pr-description/SKILL.md)**: Write the PR title and description in the repo's own style, with screenshots when visible.
- **[review-major-renovate-pr](./review-major-renovate-pr/SKILL.md)**: Deep review of one risky Renovate bump, proved in the real app.
- **[review-renovate-prs](./review-renovate-prs/SKILL.md)**: Triage the Renovate PRs waiting on me and merge the safe ones.
- **[rotate-aws-key](./rotate-aws-key/SKILL.md)**: Rotate my AWS access key with smile-cli and check both sides see it.
- **[serve-smile-core-worktree](./serve-smile-core-worktree/SKILL.md)**: Make localhost:3000 serve smile-core from the current worktree, and put it back.
- **[shopify-design-critique](./shopify-design-critique/SKILL.md)**: Critique Shopify app UI against Shopify's own design and accessibility rules.
- **[smile-admin-practices-review](./smile-admin-practices-review/SKILL.md)**: Check a smile-admin diff against Ember best practices and the repo's own.
- **[smile-core-best-practices](./smile-core-best-practices/SKILL.md)**: Where logic and endpoints go in smile-core, and what a review should not flag.
- **[smile-internal-house-style](./smile-internal-house-style/SKILL.md)**: What to leave out when writing feature code in smile-internal.
- **[snel-changes-review](./snel-changes-review/SKILL.md)**: Turn a changes page into a team review page on snel, with live votes.
- **[snel-publish](./snel-publish/SKILL.md)**: Publish or read a page on snel, with the snel plugin up to date.

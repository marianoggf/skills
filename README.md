# Skills

My agent skills for Claude Code and Codex: the ones I use every day at Smile, for code work in general, and for a few personal chores.

Each skill is a folder with a `SKILL.md`, grouped in buckets under `skills/`. `scripts/link-skills.sh` links every one of them into `~/.claude/skills` and `~/.agents/skills`, so the installed skills are this repo and a `git pull` keeps them current.

## Install

```bash
git clone git@github.com:marianoggf/skills.git ~/Projects/skills
~/Projects/skills/scripts/link-skills.sh
```

Re-run the script after adding, removing, or renaming a skill. `--dry-run` shows what it would do. A real folder already in the way (an old copy of a skill) is moved to the Trash, never deleted.

## Buckets

| Bucket | What goes there |
| --- | --- |
| [`smile/`](./skills/smile/README.md) | Only makes sense at Smile: its repos, Linear, Slack, Datadog, deploys, snel |
| [`engineering/`](./skills/engineering/README.md) | Code work that is not tied to Smile |
| [`productivity/`](./skills/productivity/README.md) | Writing, answer formats, lists, terminal workspaces |
| [`personal/`](./skills/personal/README.md) | Personal admin |

## [Smile](./skills/smile/README.md)

Skills that only make sense at Smile: its repos, Linear, Slack, Datadog, deploys and internal tools.

### User-invoked

Run only when typed as `/<name>`; the model never reaches for them on intent.

- **[backend-pr-review](./skills/smile/backend-pr-review/SKILL.md)**: Advisory review of someone else's PR in a Smile Rails repo, answered in chat.
- **[batch-pr-review](./skills/smile/batch-pr-review/SKILL.md)**: Review several PRs at once, each at an effort picked from its risk, staged as pending reviews.
- **[bfcm-draft-checkin-to-dm](./skills/smile/bfcm-draft-checkin-to-dm/SKILL.md)**: The Points Squad's BFCM status update, built from Datadog and sent to my DM as a draft.
- **[daily-run](./skills/smile/daily-run/SKILL.md)**: The daily pass: reviews, merges, conflicts, triage tickets, support threads and an HTML report.
- **[full-ticket-run](./skills/smile/full-ticket-run/SKILL.md)**: Take one Linear ticket from Todo to a reviewed PR, in Orca or Herdr.
- **[merge-my-approved-pr](./skills/smile/merge-my-approved-pr/SKILL.md)**: Merge one approved PR of mine and follow its deploy to production.
- **[points-workspace](./skills/smile/points-workspace/SKILL.md)**: Set up a Herdr workspace with every Points Squad repo running from its own worktree.
- **[review-then-close](./skills/smile/review-then-close/SKILL.md)**: Hand my PR to a fresh Orca worktree for a review, then close this one.
- **[review-then-close-herdr](./skills/smile/review-then-close-herdr/SKILL.md)**: Hand my PR to a new tab of the same Herdr space for a review, then close this tab.
- **[start-ticket](./skills/smile/start-ticket/SKILL.md)**: Take a Linear ticket from Todo to a pushed draft PR in one run.
- **[working-smile-core-tickets](./skills/smile/working-smile-core-tickets/SKILL.md)**: Take a smile-core ticket from link to pushed draft PR, verified.

### Model-invoked

The model reaches for them when the task fits; they can also be typed.

- **[argentina-shops](./skills/smile/argentina-shops/SKILL.md)**: Argentine merchants running Smile on their storefront, ranked by recent orders.
- **[code-review-preact](./skills/smile/code-review-preact/SKILL.md)**: Review Preact code, calibrated to smile-shopify-app-extensions.
- **[create-draft-pr](./skills/smile/create-draft-pr/SKILL.md)**: Open the current branch as a draft PR, with its description, assignee and Linear category label.
- **[datadog-api](./skills/smile/datadog-api/SKILL.md)**: Query Smile's Datadog (logs, metrics, monitors, traces, SLOs) to debug production.
- **[deel-ecomm-credit](./skills/smile/deel-ecomm-credit/SKILL.md)**: Load an online purchase into Deel as my Smile Ecomm Credit.
- **[embedded-shopify-test](./skills/smile/embedded-shopify-test/SKILL.md)**: Test or record a smile-admin change inside the real embedded Shopify admin.
- **[linear-ticket-style](./skills/smile/linear-ticket-style/SKILL.md)**: How to write a Linear issue: title, description, scope and references.
- **[narrated-video](./skills/smile/narrated-video/SKILL.md)**: A short narrated explainer video (mp4) about a feature, a plan or an update.
- **[pr-description](./skills/smile/pr-description/SKILL.md)**: Write the PR title and description in the repo's own style, with screenshots when visible.
- **[review-major-renovate-pr](./skills/smile/review-major-renovate-pr/SKILL.md)**: Deep review of one risky Renovate bump, proved in the real app.
- **[review-renovate-prs](./skills/smile/review-renovate-prs/SKILL.md)**: Triage the Renovate PRs waiting on me and merge the safe ones.
- **[rotate-aws-key](./skills/smile/rotate-aws-key/SKILL.md)**: Rotate my AWS access key with smile-cli and check both sides see it.
- **[serve-smile-core-worktree](./skills/smile/serve-smile-core-worktree/SKILL.md)**: Make localhost:3000 serve smile-core from the current worktree, and put it back.
- **[shopify-design-critique](./skills/smile/shopify-design-critique/SKILL.md)**: Critique Shopify app UI against Shopify's own design and accessibility rules.
- **[smile-admin-practices-review](./skills/smile/smile-admin-practices-review/SKILL.md)**: Check a smile-admin diff against Ember best practices and the repo's own.
- **[smile-core-best-practices](./skills/smile/smile-core-best-practices/SKILL.md)**: Where logic and endpoints go in smile-core, and what a review should not flag.
- **[smile-internal-house-style](./skills/smile/smile-internal-house-style/SKILL.md)**: What to leave out when writing feature code in smile-internal.
- **[snel-changes-review](./skills/smile/snel-changes-review/SKILL.md)**: Every user-facing change since a date, with working Before/After demos, as a team review page on snel with live votes.
- **[snel-publish](./skills/smile/snel-publish/SKILL.md)**: Publish or read a page on snel, with the snel plugin up to date.

## [Engineering](./skills/engineering/README.md)

Everyday code work that is not tied to Smile: commits, PRs, reviews, Rails, design alternatives.

### User-invoked

Run only when typed as `/<name>`; the model never reaches for them on intent.

- **[address-codex-review](./skills/engineering/address-codex-review/SKILL.md)**: Act on a Codex review sitting on my PR: verify, fix, reply, resolve.
- **[address-then-codex-review](./skills/engineering/address-then-codex-review/SKILL.md)**: Apply a list of fixes to my PR, then loop Codex reviews until it is clean.
- **[merge-and-close](./skills/engineering/merge-and-close/SKILL.md)**: Commit, push, open and merge the PR, stop servers, close the issue, then the worktree.
- **[merge-and-deploy](./skills/engineering/merge-and-deploy/SKILL.md)**: Commit, push, open and merge the PR, then deploy main to production with Kamal and check it.
- **[pair-with-codex](./skills/engineering/pair-with-codex/SKILL.md)**: Work on one thing with Codex, taking turns until both agree.
- **[stage-pr-review](./skills/engineering/stage-pr-review/SKILL.md)**: Code review a PR and stage the findings in my voice as a pending review.

### Model-invoked

The model reaches for them when the task fits; they can also be typed.

- **[add-pending-gh-comment](./skills/engineering/add-pending-gh-comment/SKILL.md)**: Add a drafted comment to my pending review on a PR line, without submitting.
- **[browser-access](./skills/engineering/browser-access/SKILL.md)**: How any agent reaches a browser: my Chrome first, DevTools, then an Orca tab.
- **[creating-commits](./skills/engineering/creating-commits/SKILL.md)**: Commit the right way: no dead code, a message that matches the repo, hooks run.
- **[draft-gh-review-comment](./skills/engineering/draft-gh-review-comment/SKILL.md)**: Draft a short, friendly review comment for someone else's PR.
- **[feature-idea](./skills/engineering/feature-idea/SKILL.md)**: Keep feature ideas for the current repo as GitHub issues labelled `idea`.
- **[git-commit-authorization](./skills/engineering/git-commit-authorization/SKILL.md)**: When to commit and push freely, when to ask, and what never to do without asking.
- **[html-alternatives](./skills/engineering/html-alternatives/SKILL.md)**: N design alternatives for a piece of UI, on a copy of the real page with a picker.
- **[mark-pr-files-viewed](./skills/engineering/mark-pr-files-viewed/SKILL.md)**: Mark translation, test and mock files as viewed so only real code stays open.
- **[mark-pr-ready](./skills/engineering/mark-pr-ready/SKILL.md)**: Take my draft PR out of draft once its description is still true.
- **[rails-way](./skills/engineering/rails-way/SKILL.md)**: Judge or write Rails code the 37signals way: rich models, concerns, REST.
- **[refresh-pr-description](./skills/engineering/refresh-pr-description/SKILL.md)**: Rewrite a PR description after a push so it says what the PR does now.
- **[resolve-pr-conflicts](./skills/engineering/resolve-pr-conflicts/SKILL.md)**: Merge main into my conflicting PRs and push, without force or rebase.
- **[sync-stacked-prs](./skills/engineering/sync-stacked-prs/SKILL.md)**: Propagate changes down a stack of dependent PRs.

## [Productivity](./skills/productivity/README.md)

Writing, answer formats, lists and terminal workspaces (Orca, Herdr).

### User-invoked

Run only when typed as `/<name>`; the model never reaches for them on intent.

- **[change-workspace-name](./skills/productivity/change-workspace-name/SKILL.md)**: Rename the current Orca worktree card.
- **[close-tab-safe](./skills/productivity/close-tab-safe/SKILL.md)**: Close a terminal tab in Orca or Herdr once nothing would be lost.
- **[close-worktree-safe](./skills/productivity/close-worktree-safe/SKILL.md)**: Close the current worktree in Orca or Herdr once nothing would be lost.
- **[hand-over](./skills/productivity/hand-over/SKILL.md)**: Pass this session to a fresh agent in a new tab, then close this one.
- **[qq](./skills/productivity/qq/SKILL.md)**: Answer only what was asked, in one or two sentences, and change nothing.
- **[question](./skills/productivity/question/SKILL.md)**: Answer-only mode: investigate and reply, change nothing.
- **[slack-format](./skills/productivity/slack-format/SKILL.md)**: Send text to my Slack DM with its formatting intact, to forward from there.
- **[take-over](./skills/productivity/take-over/SKILL.md)**: Pick up the work in a handoff document and carry on.
- **[tldr](./skills/productivity/tldr/SKILL.md)**: Ultra-brief, plain-language answers, for one message or the whole session.
- **[tldr-my-required-actions](./skills/productivity/tldr-my-required-actions/SKILL.md)**: Only the actions I must take now, or "Nothing needs you."

### Model-invoked

The model reaches for them when the task fits; they can also be typed.

- **[blixel-brb](./skills/productivity/blixel-brb/SKILL.md)**: Catch me up on a Blixel call I stepped away from.
- **[draft-comment](./skills/productivity/draft-comment/SKILL.md)**: Draft a new comment or message that opens a thread, on any platform.
- **[draft-reply](./skills/productivity/draft-reply/SKILL.md)**: Draft a reply to a comment or message, on any platform.
- **[in-my-voice](./skills/productivity/in-my-voice/SKILL.md)**: Rewrite a short message so it sounds like me.
- **[save-learning](./skills/productivity/save-learning/SKILL.md)**: Save an idea or lesson to my learning library at `~/learning/`, one page per topic.
- **[squad-idea](./skills/productivity/squad-idea/SKILL.md)**: Keep my list of ideas to improve the squad and bring them back at the right time.
- **[todo-list](./skills/productivity/todo-list/SKILL.md)**: My list of pending things: add, edit, remove, read back, with calendar reminders.
- **[whatsapp-format](./skills/productivity/whatsapp-format/SKILL.md)**: Reformat text so it pastes cleanly into WhatsApp.
- **[which-account](./skills/productivity/which-account/SKILL.md)**: Say whether Claude Code is signed in with my personal or Smile account.

## [Personal](./skills/personal/README.md)

Personal admin: rent, invoices and the vacations list. In Spanish, like the work they do.

### Model-invoked

The model reaches for them when the task fits; they can also be typed.

- **[aumento-alquiler](./skills/personal/aumento-alquiler/SKILL.md)**: Prepare the rent increase message and leave it unsent in WhatsApp.
- **[calcular-aumento-alquiler](./skills/personal/calcular-aumento-alquiler/SKILL.md)**: Calculate the rent adjustment from the contract and the ICL index.
- **[factura](./skills/personal/factura/SKILL.md)**: Issue a Factura C in ARCA, for the rent or for professional fees.
- **[ticket-ambiente-casa](./skills/personal/ticket-ambiente-casa/SKILL.md)**: Write the Linear ticket to model one more area of the house in El hogar, from its Drive folder.
- **[vacations-todo-list](./skills/personal/vacations-todo-list/SKILL.md)**: Keep the list of things to do for the vacations, and read it back.

## Not in this repo

Installed next to these, but owned elsewhere:

- [`mattpocock/skills`](https://github.com/mattpocock/skills): `grill-me`, `grilling`, `domain-modeling`, `handoff`.
- `ai-skills-gallery`: the `check-renovate-*` skills, by a teammate.
- `orca-cli` ships with Orca; `automate-everything` with its Herdr mod.

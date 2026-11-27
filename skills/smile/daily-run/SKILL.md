---
name: daily-run
description: >-
  The daily pass over my work: review the PRs waiting on me that are at most
  two weeks old, plus Polly's translation fixes, with batch-pr-review, merge my approved PRs one by one with
  merge-my-approved-pr, merge main into every other non-draft PR of mine that
  conflicts with it with resolve-pr-conflicts, start a full-ticket-run session for each POI
  Triage ticket from the last week that no Points Squad member owns (left in
  Triage, except at most one clear one assigned to me), answer, update and
  close the support threads in the cart-redeem, landing-page and translations
  feedback channels the way the squad does, list every Linear ticket of mine
  in progress, list what is pending in my personal todo list
  with todo-list, and list the messages in my starred Slack channels since 16:00 of my previous working day. In those channels it only lists what is mine: nothing
  Christian or another squad member already took or owns. Runs start to finish without asking anything
  and ends with an HTML report; every Slack reply is only a proposal in the
  report, never posted or saved as a Slack draft, and merges of PRs that are
  not mine are left to me, except the dependency updates assigned to me that
  pass every check, which it approves and merges. It never approves any other
  PR: reviews are staged as pending with stage-pr-review, and the report's
  Actions buttons let me approve or send each one myself with a click. Only on the literal string "/daily-run" typed in the message, never on intent or a similar-looking
  request.
---
# Daily run

## Trigger

Use this skill if and only if the message contains the exact literal string
"/daily-run" (case-insensitive). Without the token, ignore it, however close the
request looks.

Each step hands its work to a skill that already owns it where one exists. Step 4
and step 1's Polly part are the work Candido and Lucas already do in the squad's Slack channels;
they add nothing the squad does not do today.

Order: start step 3 in a background agent first, since it takes longest. Then
steps 1, 2 and 4, then step 5, then the report. Step 5 goes
after step 2 so its checks see the PRs this run merged.

**The run never waits for me.** It goes from start to the HTML report without a
single question. Anything that would need my answer (a merge of a PR that is not
mine, a post in Slack, a support ticket to Done) is left undone and
shows up in the report, as a proposed reply or a link, for me to do by hand.

## Authorization

Typing `/daily-run` is the same go-ahead as typing each step's own token
(`/batch-pr-review`, `/merge-my-approved-pr`, `/resolve-pr-conflicts`,
`/full-ticket-run`) for the PRs
and tickets this skill selects, and nothing more.

**No PR approvals.** The run never submits an approving review, or any
review, on a PR, except the dependency updates assigned to me (see "Major
dependency updates assigned to me" and "Minor and patch dependency updates
assigned to me"). Every other review is `stage-pr-review`'s pending review,
and a PR with nothing to say is only flagged clean in the report (see "Flag
the clean ones"); I approve it myself, from the row's Actions buttons or on
GitHub. A click on one of those buttons is mine, not the run's. Approving a production
deploy gate in step 2 is a deployment, not a PR review, and stays as it is.

Two Linear writes are part of the run: the one ticket step 3 may assign to me
and move to In Progress, and step 1's assignments to me of unassigned POI
tickets and Polly PRs. Beyond those and what the invoked skills do, step 1's
Polly part and step 4 change nothing others can see. They never post in Slack, never move a ticket,
and never merge a PR I did not author, except the dependency updates step 1
approves and merges (see "Dependency updates assigned to me"). Their replies are
proposals in the report only (see "Slack replies").

Step 5 writes only to my personal todo file, and only what `todo-list`'s
listing writes: a dated line in an entry's description and its `Revisado`
date, when a check changes the picture.

## Squad

Points Squad members, for "did the squad already answer":

| Person | GitHub | Slack |
| --- | --- | --- |
| Candido Sales Gomes | candidosales | U09D7UTR2PN |
| Lucas Lima | lucaslsl | UQ0MQ99J8 |
| Christian Bullock | smile-christian | U01CHKZJGUF |
| Mariano González (me) | marianoggf | U04J1AJ8HH8 |

The source of truth is the GitHub team `smile-io/points-squad`. If its members
differ from this table, use the team and say so in the report.

## 1. Review PRs from the last two weeks, and Polly's

Build the queue the way `batch-pr-review` step 1 does with `--queue`, then keep
only the PRs created in the last 14 days (`createdAt` on or after today minus
14 days). Add Polly's open PRs (below), read before the batch starts. Invoke
`/batch-pr-review` with those PR URLs named, so it does not build its own queue.

The older PRs are not reviewed, and the report does not list them.

### Nothing visible: pending reviews only

Every review in this step goes through `stage-pr-review`, which leaves its
comments as a pending review that only I can see and submit. That holds for
every PR in the batch, Polly's and minor or patch dependency updates
included. Nothing is submitted: no approval, no comment, no request for
changes.

A PR with nothing to say (no finding, no inline comment, nothing for me to
decide) is not approved either. Its report row carries the body to use
(`LGTM`, `Looks good to me` or `🚀`), and I approve it myself with the row's
"Approve without comments" button.

The only exceptions are the dependency updates assigned to me (below): a
major one follows `review-major-renovate-pr` in full (it may push a fix, posts
one comment with its tests and recordings, and approves when it is clean or
fixed), and a minor or patch one that passes every check is approved and
merged. A Renovate PR in the batch that is not assigned to me is never
approved: brief its agent (`review-major-renovate-pr` or
`review-renovate-prs --no-merge`) to report only, with no approval, no
comment and no push.

### Groups

Every reviewed PR lands in one group of the report, in this order:

1. `polly`, "Translation fixes": a PR listed in a Polly "Translation Fix" reply.
2. `squad`, "Points Squad": its author is in the Squad table.
3. `others`, "Other teams": everything else.

### Polly's translation fixes

Channel `#product-feedback-translations` (C09P9L12H8X), last 7 days. Polly
(Polyglot Polly) replies in each report's thread: first a validity assessment
with the POI ticket it created, then a "Translation Fix" reply with the PRs it
opened (smile-babelfish and smile-core) and a suggested response to the
merchant.

Take every thread with a "Translation Fix" reply that lists PRs and has no
"live in production" reply yet. For each:

- Open PRs join this step's batch, so they get a review.
- A PR already merged: check whether it deployed (smile-core ships to
  production on merge). Once it is live, the thread is step 4's, which drafts
  its closing post. While it is not, it is a line in the Polly group's `foot`.

Skip the rest: `:warning:` items are Christian's call, and a "No action needed"
verdict has no PR to handle.

**Assign without asking.** A POI ticket or a Polly PR with no assignee gets me
as assignee right away. One that already has an assignee is left alone.

**No approval, no merge.** Polly's open PRs are reviewed like any other PR:
a pending review, or flagged clean (below). I approve and merge
them myself.

### Major dependency updates assigned to me

A Renovate or Dependabot PR assigned to me that bumps a major version (its
title says `to vN` with N above the current major, or it carries Renovate's
`major` label) does not go through the batch. Each one gets its own subagent,
started in parallel with the batch, that runs `review-major-renovate-pr` on it
from start to end: it reviews the bump, tries to fix whatever it breaks on the
PR branch (code, automated tests, Chrome tests), has Fable and then Codex
review the fix until both are satisfied, tests the final result in Chrome with
recordings, posts one comment with the explanation and the recordings, and
approves the PR when it is clean or fixed (otherwise the comment says why).

The run never merges these, whatever the outcome: I merge them myself. One the
subagent approved gets no Reviews row, since it no longer waits on me; one it
could not fix is a `commented` row, with its one-line reason as the `message`. Minor
and patch bumps stay in the batch as before.

### Minor and patch dependency updates assigned to me: approve and merge

A Renovate or Dependabot PR assigned to me that is not a major bump is
approved and merged by the run when it passes every check, and only then:

- its CI is green;
- its review came out clean: no finding, nothing for me to decide.

The approval body is `LGTM`. Then it goes to step 2's queue and through
`/merge-my-approved-pr <PR URL>` like my own PRs, with all of step 2's rules
(stacked PRs skipped, deployment dependencies not merged, production gate
approved after staging). It gets no Reviews row; when the merge fails, it is a
`merges` row with the reason.

A dependency PR that fails any check is not approved and not merged, and the
run pushes no fix to it, not even a test-only one: what failed is staged as a
pending review, and its row (`commented`) says what failed. One assigned to someone else, or to nobody, is reviewed and never
approved or merged from here.

### Flag the clean ones

After `batch-pr-review` has staged its reviews, never submit any of them.
A PR whose verdict is Approve and whose pending review holds no inline comment
gets status `clean` in the report, which the page shows by highlighting its
"Approve without comments" button: it is safe to approve, and I do it myself. Its `message` is
the body to approve with, only one of `LGTM`, `Looks good to me` or `🚀`,
nothing else: no greeting, no name ("Hey Julio!"), no other words, even when
`batch-pr-review` drafted a longer main comment. Leave any empty pending
review as it is. Every other review stays pending for me to submit, with
status `commented`, whatever the verdict (Comment, Approve with inline
comments, or Request changes): changes are never requested, and the report
never offers it. A review the run submitted itself (the dependency
updates assigned to me, as the two sections above say) gets no row. Never approve a release-please PR.

## 2. Merge my approved PRs

```sh
gh search prs --author=@me --state=open --review=approved --draft=false --owner smile-io --archived=false --json url,repository,number,title
```

First drop the stacked ones: a PR whose `baseRefName` (`gh pr view <url> --json
baseRefName`) is not the repo's default branch (`gh repo view smile-io/<repo>
--json defaultBranchRef`) is never handed to the merge skill, which would stop
to ask about it. It is a row in the `merges` section with `s` `idle` and result
`skipped: stacked on <baseRefName>`.

For each remaining one, invoke `/merge-my-approved-pr <PR URL>`, one PR per run,
one run after the other. That skill keeps all its own gates (assignee, checks,
blockers, conflicts). Four things change when it runs from here:

- It does not invoke `close-worktree-safe` at the end. The daily run's worktree
  is not the PR's worktree.
- A PR that fails its gate is reported and skipped; the run goes on with the
  next one.
- A PR whose `Deployment dependencies` section says anything other than `None`
  is merged only when the skill verified every item itself (the dependency PR
  deployed, its migrations recorded and its trackable tasks finished with
  `succeeded`, through Metabase and Datadog). When any item cannot be verified
  or is not done, it is not merged, since it would need my answer, and the
  report says which item and why.
- The production gate is approved without asking, and that is the only
  change to the skill's gate: only after the staging deploy succeeded and,
  when the PR carries a migration, the skill's staging check of it passed. A
  failed staging deploy or a failed check stops there: no approval, no
  re-run, and the report says what failed. Every PR goes to production in
  this run.

This step only merges. It never moves a ticket: a ticket whose work is in
production is step 4's, which drafts its closing reply when someone is waiting
on it, and otherwise lists it for me to move to Done.

### Then fix the conflicts on my other non-draft PRs

The merges above only fix the conflicts of approved PRs. Once they are done (so
`main` already has what this run merged), run `resolve-pr-conflicts` over every
other open PR I authored in smile-io that is not a draft: not approved, or
waiting on review. Drafts are ignored: no pass, no row. Its other skips stay
(stacked PRs, a repo with no local checkout, a dirty worktree), and so does
its abort on a contradiction. Leave out the PRs step 2 already ran it on. One
pass per PR, no loop.

This pass adds no rows to the report. The `merges` section is only for PRs
ready to merge, and these are not.

## 3. Start the POI Triage tickets nobody in the Points Squad owns

Run this in a background agent.

1. List every ticket of team POI in the Triage state
   (https://linear.app/smile/team/POI/triage) created in the last 7 days
   (`createdAt` on or after today minus 7 days). Older ones are ignored, and
   the report does not list them.
2. Keep a ticket only when it is unassigned or its assignee is not in the
   squad.
3. Drop any ticket that already has a PR, in any state: Linear attachments, and
   `gh search prs --owner smile-io "<id>"`. That search also matches other
   ticket numbers (`POI-26` finds `POI-263`), so count a PR only when its
   title, body or branch contains the exact id.
4. Drop parent tickets, tickets with no clear deliverable, and tickets whose
   repo is unclear or spans more than one repo.
5. **Duplicates.** Two tickets are the same work when Linear links them as
   duplicates or related, they point at the same Intercom conversation or
   Slack thread, or they describe the same bug on the same screen. Compare
   every remaining ticket with the others and with the rest of POI Triage.
   For each group keep only the best defined one: the one with a clear
   deliverable, the repro or the exact string, and the most context (links,
   screenshots, the merchant), the older one on a tie. Only that one can be
   started. The others are never started, and nothing is written to them.
   The report gets a proposal box per group with a short comment, written
   with `in-my-voice`, to post on each duplicate in Linear: it is a duplicate
   of the kept ticket (linked), and the work continues there. Linear has no
   drafts, so the box has only the Copy button and a link to the ticket.
6. Every ticket left is started, with no limit per run.
7. For each ticket: a new worktree on Linear's `gitBranchName` from
   `origin/main`, made the way `points-workspace` makes them (no servers), and a
   new Herdr space running `claude` with this prompt:

   `/full-ticket-run <id> Do not assign this ticket to me and do not change its state: it must stay in Triage with its current assignee. Skip start-ticket's two Linear writes, and do not stop because the ticket is in Triage or assigned to someone else: the daily run picked it because nobody in the Points Squad owns it. No other Linear write either.`

8. Give each new space no status emoji: `change-workspace-name` puts none on a
   new worktree.

9. **Wait for every session**, the way step 1 waits for its reviews. The
   report is not written until each ticket's session has ended in one of
   these:
   - its draft PR is open (`gh pr list --head <branch>` returns it)
   - it stopped on a question for me, or on an error (read its terminal with
     `hc read <terminal>`)
   - it finished without a PR (`start-ticket` stopped on a wrong ticket claim
     or an unclear spec)

   Poll in the background with an `until` loop, never a fixed sleep. A session
   on the full route closes its own worktree after the PR is open; that is an
   end, not a failure.

**One ticket can be mine.** When more than one ticket is started and at least
one of them clearly deserves a PR (a concrete bug or change, a clear
deliverable, one repo, nothing left to decide), pick the clearest one, at most
one per run. That ticket's session gets plain `/full-ticket-run <id>`, without
the Triage instruction, so `start-ticket` assigns it to me and moves it to In
Progress as usual. Every other ticket keeps the prompt above.

No other Linear write from this step: no assignee, no state, no comment on any
other ticket.

**A summary for every ticket.** Every row, started or dropped, carries what
the run found and what I should do about it, each in one short, plain
sentence: `found` (the problem, where it is, what is known or missing) and
`next` (review the draft PR, answer the session's question, ask MX for a
repro, post the duplicate comment, hand it to Christian, nothing).

## 4. Support threads: answer, update and close

Channels `#product-feedback-cart-redeem` (C0CAMPFDU22),
`#product-feedback-landing-page` (C0BRCTHND44) and
`#product-feedback-translations` (C09P9L12H8X). This is Candido's loop in those
channels: answer the report, open the ticket, keep MX posted, and close the
thread when the fix ships. Each item is a row with its `kind`, and every draft
is a proposal in the report only (see "Slack replies"). This step writes
nothing and moves no ticket.

**Only what is mine.** This step is an engineer's view of these channels, not
Christian's and not the whole squad's. A row exists only when the next move is
mine; anything someone else already took, or that is theirs by ownership, is
noise and gets no row, not even an informative one:

- **Taken.** A post or thread a squad member or Christian already touched: a
  reply from one of them, or any reaction of theirs, whatever the emoji
  (`:will-circle-back:`, `:eyes:`, `:white_check_mark:`, `:construction:`, any
  other). Read who reacted with `slack_get_reactions`; the emoji alone does
  not say who added it. On Nov 19 a Get Pierced Co. question Christian had
  marked `:will-circle-back:` was still proposed to me.
- **Owned by someone else.** Updates and closings belong to whoever owns the
  ticket. A ticket is mine when its assignee is me, or when it has no
  assignee and I authored, merged or am assigned to one of its PRs. A ticket
  assigned to Candido, Lucas or Christian, or unassigned with their PRs, is
  theirs to update and close: no row, even when its closing was never posted.
  The ticket's assignee wins over a PR's assignee. On Nov 18 and 19, POI-259
  and POI-260 (Candido's) and POI-203 and POI-204 (unassigned, merged by
  Candido) were proposed to me as closings.

**New posts (`new`), last 3 days.** A top-level post by someone outside the
squad, that nobody above has taken. In translations, only posts Polly does not
handle: Polly's PRs are step 1's. Sort them:

- **A bug or a question.** Investigate read-only (the account in
  smile-internal, the storefront, the code) and draft a reply with
  `in-my-voice`: the answer, or the cause when known plus a line saying a
  ticket is coming. When the post is too vague to investigate, the reply is
  one concrete question for whoever posted it. When the fix needs code, the
  reply ends with `@Linear create a task for points squad`, the way Candido
  opens tickets there; that ticket lands in POI Triage, and step 3 of a later
  run picks it up.
- **A feature request, or anything addressed to Christian.** Christian's
  call: no reply and no row. The report lists only what expects a reply from
  me. A question shaped as "is there a way to", "can it", "is it on the
  roadmap", "can we add" is a feature request whenever the honest answer is
  "not today, it needs code": that is a product decision, not a bug. Only a
  bug (something that should work and does not) or a how-does-it-work
  question answered from what the product does today gets a reply. The
  landing-page rows of Nov 16 and 17 (left-aligned header, four tiles per
  row, a points shop carousel), all answered "no setting, needs code, ticket
  coming", were this kind of noise.
- **Anything else** (a page built, praise, an FYI): ignored.

**Updates (`update`), last 14 days.** A POI ticket of mine (see "Only what is
mine") whose PRs are not all in
production yet, where someone outside the squad asked for news in the last 14
days and no squad member answered after: the last message of its thread in
these channels, or a comment on the ticket in Linear. Draft a short update:
where the ticket is, its PR, and what is left. A question asked in Linear gets
its answer as a Linear comment ("Open in Linear"), and that row goes in the
report's Linear section, not in Support.

**Closings (`close`), last 30 days.** A POI ticket of mine (see "Only what is
mine") tied to a thread in these
channels (a Slack attachment in Linear, or the thread links the ticket), whose
PRs all reached production in the last 30 days, and whose thread has no squad
post saying so since. The ticket can be in any state, Done included. Draft the
closing reply: what was fixed and what was not, item by item when the ticket
lists items (its "Done when" or a numbered list), with the reason for each one
left out; that it is in production; the PR link; and a screenshot when the PR
has one. When someone outside the squad asked for it in Linear, the closing is
a Linear comment instead, in the Linear section. When the ticket is not Done
yet, the row's `after`
links it so I move it to Done after sending.

For a translations thread, first read the last two or three "live in
production" posts a squad member wrote there (Candido's are the model) and
match what they carry: who is tagged (Christian and Alex Hurst), the cause in
one or two sentences, what the customer now sees with an example, and a
suggested response to the merchant (Polly's, when it has one). No more than
those posts give.

**Ready for Done (`done`), last 30 days.** A ticket of mine, in any team,
whose state type is `started` (In Progress, In Review, Ready to Ship and the
like), whose PRs all reached production in the last 30 days, and that nobody
outside the squad is waiting on (no `update` or `close` row for it). Linear's
GitHub integration did not move it, or it was moved back; POI-273 sat in In
Review with its smile-core and smile-babelfish PRs merged and live. The row
links it in `after` so I move it to Done myself. These rows go in the
report's Linear section.

**Ongoing (`ongoing`), every run.** Every Linear ticket assigned to me, in any
team, whose state type is `started` (In Progress, In Review, Ready to Ship and
the like), so the Linear section always shows all my ongoing work, even on a
day with nothing to post. Read them with `list_issues` (`assignee: "me"`,
state type `started`), following `hasNextPage` until the last page: never stop
at the first page. A ticket that already has an `Update`, `Closing` or `Ready
for Done` row gets no `Ongoing` row; every other one does, with no exception
for age, team or project. A ticket step 3 started in this run counts too. A
run with no ongoing ticket at all is the only one whose Linear section has no
`Ongoing` row. Read-only: nothing to post and nothing to move.

**A ticket's PRs, and when they are in production.** Its PRs are its Linear
attachments that are GitHub PRs, plus `gh search prs --owner smile-io "<id>"`,
counting a PR only when its title, body or branch contains the exact id
(`POI-27` must not match `POI-273`). A release-please PR (branch
`release-please--*`) only names the ticket in its changelog and is never one
of its PRs. A ticket is in production when it has at least one merged PR, no
open PR (draft or not), and every merged PR is live: for smile-core, merged
is live; for a repo with a deploy workflow, the production deploy that
includes the merge commit succeeded (smile-ui: `Deploy main` with its `Deploy
to production` job green); infrastructure-live is live when the PR's Jarvis
comment says `Ran apply` for its `prod/` dirs; a repo that does not deploy
(such as smile-babelfish or a library) is live once merged. A PR closed
without merging does not count either way.

## 5. My pending list

Run `todo-list`'s "Listing" on the personal list,
`/Users/mariano/Projects/personal-todo.MD`. Never a repo's todo file: the daily
run is not about the repo it runs in. Follow the listing steps as that skill
writes them: read every entry, run the cheap checks each description lists
under "Al recordar, verificar", and when a check changes the picture, add the
dated line to the description and update `Revisado`.

Four things change when it runs from here:

- The answer goes in the report as one row per entry, not as a table in the
  chat, and in English like the rest of the report. The file stays in Spanish.
- A check can use what this run found: a PR merged in step 2, a ticket started
  in step 3, a thread answered in step 4. Say so in that check's line.
- An entry with an `Aviso` date or a deadline in its title that is today or
  already past says `due today` or `overdue since <date>` in its row.
- An entry a check shows as done, or as no longer making sense, is never
  removed by the run. Its row says `looks done`, and I remove it myself, with
  the row's × or with `/todo-list`.
- No suggestion and no next step anywhere.

Nothing else changes in the file: no entry added, removed or reworded, and no
reminder set or removed.

### Slack To-dos

The "In progress" items of my Slack To-dos (the old "Later" list) are to-dos
too. Only "In progress": the "Completed" ones are done.

No API reads that list. The Slack connector's `is:saved` search returns a
different set (on Nov 19 it gave two items, neither in progress, and missed
the one that was), and snel's Slack catalog has no call for it. Read it in
Chrome, where I am signed in to Slack, with the claude-in-chrome tools: a new
tab on `https://app.slack.com/client/T029QM797/to-dos` (Slack redirects
`/later` there), `get_page_text`, and keep only the items between the "In
progress" header and the "Completed" header. Close the tab after. Each item
shows its first line, the author, the channel or DM, and the post date.

Find each item's message with `slack_search_public_and_private` (its first
words as keywords, `from:` the author, `in:` the channel) to get its
permalink. Each one is a `pending` row with `source` `"slack"`, after the todo
file's rows: `title` (what the message asks, who posted it and where, in one
short line), `ref` (its permalink, text `Slack`, or `null` when the search
does not find it), `state` (`posted Nov 18`, or a deadline the message gives
me that is today or past, as above) and `tone` (`""`, or `warn`/`bad` with a
deadline). Read-only: never mark one complete, move or remind.

When the page cannot be read (Chrome not connected, Slack signed out, the
list never loads after a second try), one row with `source` `"slack"`, title
`Slack To-dos not read: <why>`, `tone` `warn`. Nothing in progress: no rows,
and the page leaves the list out.

### Slack today

Every message a person wrote since 16:00 (-03) of my previous working day,
in the channels of my Slack sidebar's **Starred** section,
seen or not: top-level messages and thread replies. Nothing from an app or a
bot, whatever it says: no Datadog, swarmia, deploy notices, Polly or
Workflow posts. DMs and channels outside Starred are not read.

**Since when.** The window starts at 16:00 -03 of my previous working day,
so what was posted after I stopped looking the day before is not missed (on
Nov 25 an #engineering post from Nov 24 18:28 fell between two runs). Walk
back one day at a time from yesterday and stop at the first day that is not
a Saturday, a Sunday, or a day I was off. My days off are all-day events on
the Company Shared Calendar (`1550ab7uk650ufqspsj2niubts@group.calendar.google.com`)
whose title starts with my name, with or without the accent: "Mariano
González - Public Holiday", "Mariano Gonzalez - Q4 Wellness Day", "Mariano
González - Vacation". Read them with one `list_events` call on that
calendar, `fullText` `Mariano`, from 31 days before today to today. An
all-day event's `end.date` is the day after its last day. So a Monday run
starts on Friday 16:00, and the run after a vacation starts at 16:00 of the
last day before it. When the calendar cannot be read, use the previous
weekday and say so in the run's chat line.

**Which channels.** The Starred section changes over time, so it is read on
every run and never kept in this skill. In the same Chrome tab as the Slack
To-dos (any `app.slack.com/client/T029QM797/...` view), read Slack's own
saved state in the page with the javascript tool, read-only: IndexedDB
`reduxPersistence`, store `reduxPersistenceStore`, key
`persist:slack-client-T029QM797-U04J1AJ8HH8`. Its `starredChannels` (a JSON
string) maps each channel id to `{"isStarred": true}`; the starred ones are
the list, and `channels[<id>].name` is each name. Read only those keys,
never write, and never call Slack's API with the session's token (Claude
Code blocks it anyway). Never open a channel or click a conversation:
opening one marks it read.

**Messages.** One `slack_search_public_and_private` call with
`after:<the day before the window's first day>` (Slack's `after:` excludes
the date it names) and an `in:<#C…>` filter per starred channel (they OR), `include_bots`
false, sorted by timestamp, following `cursor` to the end. Drop any result
the search still marks `[BOT]`, and any posted before the window's 16:00. Read a thread with `slack_read_thread` when
a reply needs its parent to make sense.

**Seen.** From the same saved state:

- A top-level message: `unreadChannelCounts[<channel id>].unreadCnt` is how
  many of the channel's newest top-level messages I have not read, bots
  included. Read the channel's history since the window's start with
  `slack_read_channel` (`oldest` that 16:00 -03, bots included) and mark the newest
  `unreadCnt` of them unread: a person's message among them is `false`,
  every older one `true`.
- A thread reply: Slack keeps read state only for threads I follow, and
  shows it in the Activity inbox
  (`https://app.slack.com/client/T029QM797/activity`): the thread's item
  button reads "Mark as unread" (`true`) or "Mark as read" (`false`). A
  thread with no item there is `null`, shown as "Unknown".
- The page or its saved state cannot be read: every row `null`, and the
  starred channels are those of the last report, said in the run's chat
  line.

One `slack_inbox` row per message, newest first. Its description is a
simplified version of the original, not a one-liner: plain words, every
point the message makes kept (what is asked, of whom, by when, why, each
numbered step or PR), the detail and tone left out. Length is fine as long
as it reads simpler than the original. PRs written `core#16412`, tickets as
`POI-273`.

- A top-level message: `summary` is that message, simplified; `reply` is
  `null`.
- A thread reply: read the whole thread with `slack_read_thread`. `summary`
  is the thread's main (parent) message, simplified, naming who wrote it,
  even when it was posted before the window; `reply` is the reply itself,
  simplified. The page shows the reply under the main message, after the
  replier's name. Read-only: nothing marked read or unread, nothing starred or
unstarred. Nobody wrote in the window: `slack_inbox` is `[]`. `slack_since`
is the window's start as the page shows it: `Tue 16:00`, or `Fri Nov 21
16:00` when it is more than a week back.

## Slack replies

Every reply step 4 writes stays in the report only, behind one "Copy & open in
Slack" button that copies the text and opens the thread ("Copy & open in
Linear" for a Linear comment; the template builds the label from the `open`
link's text). I paste and send it myself.

- Never `slack_send_message_draft`, `slack_send_message` or any scheduled
  send. Nothing is written to Slack, not even a draft.
- Mentions as Slack ids in the `text`: Christian `<@U01CHKZJGUF>`, Alex Hurst
  `<@U09AW6GDRAA>`. Pasted as plain text, Slack never turns `<@U…>` into a
  mention, and turns `@handle` into one only when that person is in the
  client's cache. So the template's copy buttons put the reply on the clipboard
  as `slack/texty` (the Quill delta Slack copies itself, where a mention
  carries the id, and which also carries the code, links, quotes and lists)
  plus plain text with each id written as its handle, for any other app. The
  dialog shows the handles too. Anyone else mentioned: their id in the text and
  their handle in `"mentions"` in the run data (`{"U…": "@handle"}`), or the
  pasted mention reads `@U…` until Slack resolves it. Never edit the template's
  copy code to get around this.
- Written for Slack's markdown, the /slack-format rules: a PR is a link,
  `[core#15925](https://github.com/smile-io/smile-core/pull/15925)`, never a
  bare `core#15925`, which Slack leaves unlinked; a translation string, old or
  new, goes in backticks (`` `有効期限は(有効期限)までです。` ``), also inside
  the suggested response to the merchant. Ticket ids stay bare (`POI-273`).
- No "Sent using Claude" or any other attribution in the text.
- "Open in Slack" links the thread itself, a permalink that opens the desktop
  app:
  `https://smileio.slack.com/archives/<channel>/p<ts without the dot>?thread_ts=<ts>&cid=<channel>`.

## Report

An HTML page at `~/daily-run/<YYYY-MM-DD>.html` (a second run the same day adds
`-2`), opened with `open` when it is written. In the chat, one line with its
path and nothing else.

**Copy `report-example.html` from this skill's directory and replace only its
`run-data` JSON block.** Do not edit its styles or scripts. Everything in
English, plain and short. The page is dark, quiet, with a sidebar of the six
sections (Reviews, Merge status, Triage tickets, Support threads, Linear,
Pending list); one section shows at a time.

### The `run-data` JSON

Any `</` inside a string is written `<\/`. Every text is rendered with
`textContent`, so no HTML goes in the JSON. A link is `{"t": text, "h": url}`.
Every link opens in a new tab. Inside any text (summaries, recommendations,
messages, replies, pending titles) the page turns ticket ids (`POI-273`) and
PR refs (`core#15925`) into links on its own, so write them in exactly those
forms and never as URLs. The one exception is a reply's `text`, which is pasted
into Slack: its PRs are markdown links (see "Slack replies"). The pending list is numbered by the page.

- `date`: `Wednesday, November 18`.
- `refreshed`: leave it out. The page's "Refresh" button opens
  `dailyrun://refresh`, whose handler (`open-chat.py` in this skill's
  directory) re-reads what I may have acted on since the run, rewrites the
  file and sets `refreshed` to the time. No Claude runs; it is `gh`, plus
  Linear's API when a key is in the keychain as `daily-run-linear`.
  - Reviews: rewrites `status`, `title`, `assignee`, `renovate` and
    `comments` and drops every PR no longer waiting on my review. A PR is still waiting when it is open and
    has a pending review of mine to submit, a review request to me (a
    re-request after my review counts), or a request to one of my teams I
    have not answered with a submitted review.
  - Merge status: drops the PRs merged or closed since, keeps `title` and
    `assignee` current.
  - Triage tickets: drops a ticket whose PR merged; with the Linear key, also
    one done, canceled or duplicate, and keeps `assignee` current.
  - Linear: with the Linear key, drops a ticket done, canceled or duplicate and an
    Update I commented on since the report's day, and rebuilds the Ongoing
    rows from every ticket assigned to me whose state type is `started` (new
    ones appear, finished ones leave, `state` is current, `pr` is the row's
    PR while open, else the first open PR attached to the ticket; the
    `gh search` part of "A ticket's PRs" is skipped). Without the key it only
    drops an Ongoing row whose PR merged.
  - Support: with the Linear key, drops a Closing row once its ticket is
    done. Replies stay: whether I posted one is in Slack, which it does not
    read.
  - Pending list: an entry whose `ref` PR merged or closed turns `looks
    done`. Nothing is removed. The `slack_inbox` rows are left as the run
    wrote them: read state is only in Slack's page, which the refresh does
    not open.
  So the JSON keys these rows use (`pr`, `ticket`, `kind`, `ref`) must keep
  the shapes below for the refresh to find them.
- `created`, on every row of `reviews`, `merges`, `tickets`, `support` and
  `linear`: a
  date as `2026-11-17`, which the page shows as `X days ago` in a Created
  column. For a PR, its `createdAt`; for a ticket, its `createdAt`; for a
  support row, the date of the thread's top post (from its `thread_ts`, in
  -03); for a `linear` row, the ticket's `createdAt`. The refresh button rewrites it for
  reviews.
- `reviews`: one row per reviewed PR: `pr` (link), `title` (the PR's title),
  `assignee` (the PR's assignees by full name, or `-`), `message` (the main
  comment), `renovate` (`true` when Renovate or Dependabot opened the PR),
  `comments` (see below) and `status` (`clean` or `commented`, see "Flag the
  clean ones"; never `rejected`). The page shows two tables,
  "Pull requests" and "Renovate", with the columns PR, Created, Title,
  Assignee, Message, Comments and Actions. Nothing else: no group lines, no notes.
  - `comments`: the inline comments of my pending review, as
    `[{"path", "line", "start", "hunk", "body"}]` (`start` is the first line
    of a multi-line comment, else `null`; `hunk` is GitHub's `diffHunk`), `[]`
    when there is none. Do not write them by hand: after the report is
    written, and before `open`, run
    `/usr/bin/python3 -I <this skill's dir>/open-chat.py "dailyrun://comments?file=<report path>"`,
    which reads every row's pending review from GitHub and fills them. The
    Comments column opens them the way GitHub shows them: the last lines of
    the diff, then the comment.
  - Actions: while my review is not submitted, three buttons: "Approve with
    comments" (submits the pending review as an approval), "Send comments"
    (submits it as a comment, no approval) and "Approve without comments"
    (deletes the pending comments and approves with the message alone). The
    first two are off when the PR has no pending comment. Each asks first in
    a dialog where the message can be edited, then calls
    `dailyrun://review`, which submits with `gh` and removes the row: a sent
    review no longer waits on me. There is never a button to request changes.
  - Only PRs still waiting on my review get a row. A PR the run approved (a
    dependency update assigned to me) or that is merged or closed by the time
    the report is written gets none. The refresh drops the rest once they stop
    waiting (a re-request after my review keeps one).
  - The page shows each assignee by first name only (`Candido`), and adds the
    last name's initial when two people share a first name (`Lucas L.`,
    `Lucas A.`). The JSON keeps full names; the template's
    `SAME_FIRST_NAME` lists the people outside the page who share one.
- `merges`: only PRs ready to merge (approved, not a draft) that step 2 did
  not merge. Never a draft, a PR waiting on review, or a row from the
  conflict pass. Each row: `pr` (link), `title` (the
  PR's title), `assignee` (by name, or `-`) and `reason`
  (`minitest is red (3 of 12 shards)`, `stacked on <branch>`, `deployment
  dependencies: <what>`, `staging deploy failed`, `conflict left alone:
  <why>`). Empty when every ready PR merged; the page then says so.
- `tickets`: one row per Triage ticket step 3 looked at: `ticket` (link),
  `created` (the ticket's creation date as `2026-11-17`; the page shows it
  as `X days ago`), `assignee` (`You`, a
  name or `-`), `pr` (link or `null`), `space` (the Herdr
  space of its session, or `null`), `title`, `summary` (what the ticket's
  description asks, in one or two plain sentences a newcomer understands), and
  the recommendation the modal
  shows (the `summary` opens it, as its Problem section): `found` (one sentence), `steps` (one to three short actions, a
  duplicate's comment included as "Post this comment: ..."), and `basis`: why,
  from how a similar ticket was handled (link it in the text by id; the
  squad's past tickets, threads and PRs are the source).
- `support`: one row per step 4 item answered in Slack: `kind` (`Reply`,
  `Update` or `Closing`), `channel` (`#product-feedback-cart-redeem`,
  `#product-feedback-landing-page` or `#product-feedback-translations`; the
  page shows one list per channel), `thread` (link), `ticket` (link or
  `null`), `problem`, `text` (the reply to paste), `open` ("Open in Slack" link) and
  `after` (the link to move the ticket to Done, or `null`). Nothing from
  Linear goes here.
- `linear`: one row per step 4 item done in Linear, plus one `Ongoing` row
  per ongoing ticket of mine (see "Ongoing" in step 4), shown in its own
  Linear section: `kind` (`Update`, `Closing`, `Ready for Done` or
  `Ongoing`), `ticket` (link),
  `title` (the ticket's title, short), `problem` (`null` for Ready for Done
  and Ongoing), `text` (the comment to paste, or `null`
  for Ready for Done and Ongoing), `open` ("Open in Linear" link, or `null`),
  `after` (the link to move the ticket to Done, or `null`), and on Ongoing
  rows `state` (the ticket's Linear state, `In Review`) and `pr` (its open
  PR as a link, or `null`; the first one when it has several). The action
  rows come first, then the Ongoing ones, oldest `created` first.
- `problem`, on `support` and `linear` rows: what the thread or ticket
  reported, read from the post or the ticket's description, in one or two
  plain sentences a newcomer understands, plus who asked for news when the
  row answers that. The Reply and Comment modals show it as their Problem
  section, above the text to paste. Never what was fixed: that is the
  reply's job.
- The `kind` values above are the only ones. Each pill explains its kind in a
  hover tooltip that the template already carries, so a new `kind` needs its
  text added to `KIND_TIPS` in the template.
- `pending`: one row per entry: `title` (short, in English), `ref` (link or
  `null`), `state` (`overdue since Nov 17`, `due tomorrow`, `looks done`, or
  `""`) and `tone` (`bad`, `warn` or `""`). A todo file row also has `heading`: the
  entry's title exactly as its `## ` line has it in the file (Spanish, links
  included), without the `## `. The page shows a × on that row on hover,
  which asks first and then calls `dailyrun://todo-remove`: it deletes the
  whole entry from the file, as `todo-list`'s "Removing" does, after copying
  it to `~/daily-run/todo-removed.md`. An entry with an `Aviso` is not touched
  there; a Herdr tab opens with `/todo-list` typed, so the reminder goes too.
  The refresh drops a row whose `heading` is no longer in the file. A Slack To-do adds `source`
  `"slack"`; the page shows those in their own "Slack To-dos" list, under the "Todo list" one.
- `slack_inbox`: one row per person's message in a starred channel since
  `slack_since` (see "Slack today" in step 5), newest first, shown as a table
  under the Pending list's "Slack since <slack_since>" header with only Time,
  From and Channel; a click on the row (or its "Summary" button) opens the
  summary, and the reply under it, in a dialog. Seen rows are dimmed. A ×
  on hover dismisses a row at once, with no dialog: the page keeps it in the
  browser's localStorage by the message's permalink, so it stays hidden after
  a reload, a refresh and in a later report that lists the same message.
  Nothing is sent to Slack and the file is not touched. "N dismissed · Bring
  back" under the table restores them. Fields: `time` (`10:42` for today,
  `Tue 18:28` for an earlier day, in -03), `seen`
  (`true`, `false` or `null`), `type` (`Message` or `Thread reply`), `from`
  (the person's full name; for a thread reply, the replier), `where` (link:
  text the `#channel`, `h` the message's permalink), `summary` and `reply`
  (see "Slack today"). The page counts the unseen ones in the
  sidebar badge.
- `slack_since`: the start of the Slack window (see "Slack today"),
  `Tue 16:00`. The page names it in the header ("Slack since Tue 16:00").
- `mentions` (optional): `{"U…": "@handle"}` for anyone a reply tags besides
  Christian and Alex Hurst, whom the template already knows.

### Content rules

- **Every PR is written `<repo>#<number>`**, the repo without the `smile-`
  prefix (`core#15895`, `admin#10901`), and `extensions#1995` for
  smile-shopify-app-extensions.
- Every text is plain and short: one idea per sentence, no jargon.
- No em dashes anywhere.

## No Claude attribution

The absolute rule in `~/.claude/CLAUDE.md` applies here in full. Every Slack
reply reads as written by me: no em dashes, no "Sent using Claude".

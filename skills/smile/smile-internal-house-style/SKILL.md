---
name: smile-internal-house-style
description: >-
  Decide what to leave out when writing feature code in Smile Internal
  (smile-internal): cut UI text and controls that will not help most admins,
  reuse the wording, helpers and patterns the app already has, question a
  restriction before explaining it, extract a duplicate at the smallest useful
  size, send an admin to the form that already owns a write instead of growing
  a second one, keep the feature's public exports and the diff to what is
  used, and cover every line and branch you add or change with a test. Use
  when building or changing a page in smile-internal, writing UI copy, help
  text, labels, placeholders, empty states or validation rules, adding a
  helper, export or abstraction, adding a shortcut that writes a record
  outside the page that owns it, or deciding whether something is worth adding
  at all. Also use to check a plan Mariano proposes against these rules, and
  say so before building when it works against one. Also the practices check
  when reviewing a smile-internal PR, branch or diff, including inside
  stage-pr-review, batch-pr-review or review-then-close.
---

# Earn its place (Smile Internal)

The repo's own `.agents/skills/build-a-page/SKILL.md` covers how to wire a page
together. This skill covers what to leave out of it.

Everything you add has two costs. An admin has to read and process it, and you
have to test it. So each element, sentence, and rule has to earn those costs.
Ease and delight is a design goal in this repo (see
`docs/adr/0019-delight-is-a-design-principle.md`), and a smaller surface is
usually the easier one.

The rules below come from review feedback on pull requests in smile-internal.
Paths in this skill are relative to the repo root.

## Say so when the plan works against these rules

Mariano asked for this explicitly: when what he proposes runs against something in
this skill, name it before building, so he can rethink it. Not a refusal and not a
lecture — one or two sentences that say which rule it hits, what it will cost
later, and the cheaper shape. Then it is his call: if he keeps the original, build
it in full and stop arguing.

This applies to a plan of his, a ticket's wording, and a design in a Figma or a
screenshot. It also applies to your own half-built work: if you notice mid-change
that you are adding a second way to do something, say it then, not in the PR
description.

## The one test

Before adding any text, control, or rule, ask: **is this relevant to most
people, in most situations?**

> Basically every piece of text/information we add to the UI is another thing
> someone's brain has to read and process — so unless it's going to be relevant
> to most people + situations, it's potentially just a distraction that could be
> eliminated.

There are three answers:

- **Relevant to most admins, most of the time** — keep it.
- **An edge case, but the admin is stuck without it** — show it only to the
  people who reach that case, rather than to everyone who opens the page. For
  example, instead of telling everyone a search needs two characters, tell only
  the person who typed one character and paused.
- **Neither** — cut it.

Redundancy fails this test too. If the search field's placeholder already says
what to search by, an empty-state line repeating it is one more thing to read
for no new information.

## Reuse the wording the app already has

Before writing new copy or inventing a control, find where Internal already
solves the same problem, and match it.

- **Placeholders.** The accounts, home, partners, and apps searches each have a
  placeholder that names what you can search by — the accounts search uses
  `ACCOUNT_SEARCH_PLACEHOLDER`, `"Search by ID, name, store URL or email"`
  (`src/features/accounts/lib/accounts.ts`). If your field calls
  the same endpoint, use the same words. A narrower placeholder is not just
  untidy: it tells the admin the field searches less than it does.
- **Labels.** Internal does not show a visible label on a search field when the
  placeholder already makes it obvious (accounts, partners, apps). Those fields
  keep the label for assistive tech with
  `labelAccessibilityVisibility="exclusive"`. Do the same instead of adding a
  visible label.
- **Components.** Read the vendored reference in `docs/polaris/` rather than
  guessing a property, and prefer a Polaris component over custom CSS
  (`docs/adr/0002-polaris-web-components.md`).

## Reuse the helper, not just the wording

The same rule one level down. Before writing a formatter, a guard, or a small
hook, check whether the shared layer already has it.

- `src/utils/` — `formatCents` (money.ts), `formatDate`, `formatTime`,
  `toDateInputValue`, `dateInputToIso` (date.ts), `isHttpUrl`, `isHttpsUrl`,
  `formatUrlDomain`, `safeInternalPath` (url.ts), `initials`,
  `prefersReducedMotion` (motion.ts), `switchChecked` (polaris.ts), and the toast
  helpers.
- `src/lib/` — `apiFetch`, `parseApiResponse`, the session store, `polarisModal`,
  `useClientPagination`, `useDocumentTitle`.

The repo has already had to turn one of these into a lint rule.
`eslint.config.mjs` blocks an inline `Intl.NumberFormat` currency formatter and a
`toLocaleString` with `style: "currency"` anywhere outside `src/utils/money.ts`,
because passing the merchant's own currency once rendered amounts with the wrong
symbol. Lint covers money and nothing else. Every other helper is on you.

Look inside the file you are editing too. When the same value (a "none"
placeholder like `"—"`, say) is a named constant in one place and a bare literal
in the code below it, either is defensible; both in one file is the thing to
avoid. Pick one and match it.

## Do not build the wrapper; extract the part that repeated

When the same code appears two or three times, the tempting fix is a component or
hook that owns the whole shape. The smaller fix is usually the right one: pull out
only the piece that actually repeated and leave the rest alone.

`docs/adr/0021-no-shared-modal-wrapper.md` is the worked example. The app has
about 18 modals across nine files. A shared `<Modal>` wrapper was considered and
rejected, for two reasons. The contents differ too much — plain confirmations,
destructive confirmations with a typed or checkbox guard, forms, and one modal
that polls a running task. And a wrapper would have hidden the part of Polaris
that already works with no JavaScript at all: a button opens a modal by carrying
`commandFor={MODAL_ID}` and `command="--show"`, and a Cancel button inside closes
it with `command="--hide"`. What had really been duplicated was the open/close
plumbing, copied into three files, so only that was extracted, into
`src/lib/polarisModal.ts`.

For a new modal, then: open and close with the declarative `commandFor` /
`command` attributes, and reach for `showModal` / `hideModal` only when
JavaScript has to do it, such as closing the modal in a mutation's `onSuccess`.

## One writer per record: send them to the form that owns it

When a page already owns creating or editing something, do not grow a lighter
version of it somewhere else, even when the lighter version saves a click. Send
the admin to the owner with the context prefilled in the URL, and let the owner do
the write.

The worked example is PR #205. The organization picker on an account's Billing
page searched organizations, and when the search matched nothing it created one
under the typed term and linked the store in a single click. Matt's review pulled
it apart with three questions, which are the ones to ask of any shortcut like it:

- **Will the admin expect the change of mode?** That field was a search box until
  the moment it found nothing, and then it was a name field. Nobody typing quickly
  into a search box is thinking about capitalization, so a lowercase or abbreviated
  term becomes the organization's name with nothing said about it.
- **Is the form really this small forever?** The shortcut assumed a name is all it
  takes to create an organization. The day the real form gains a second required
  field, the shortcut is quietly creating incomplete records.
- **Who keeps the second one in step?** Two UIs that create the same record both
  have to follow every change to the fields, the validation, and the error handling
  ("name already taken", and so on). That cost does not go away, and it is paid by
  whoever forgets.

Then weigh it against how often the flow runs. Matt's own test: a shortcut on
something everyone uses every day may be worth the duplication; on a concept the
company just introduced, it is not. Say which of the two you think you are in.

What the flow became: the no-match state names the term and links to
`/billing-organizations/new?name=<term>&account_ids=<id>`. The create page prefills
the name, asks about the store with a default-checked checkbox, and after its own
create calls the membership action that already existed. One form still owns the
fields, the validation, and the errors; the click saving survives as a prefill.

There is a judgement under this worth making out loud, because it decides the
answer: **some records are meant to be set up deliberately, not in passing.** A
billing organization is one — you create it, add stores, set a primary. If the flow
you are shortcutting is genuinely a passing action, the trade may go the other way.
Name the assumption either way, the way Matt did, so it can be argued with instead
of being smuggled in.

## Question the rule before you explain it

Help text that explains a restriction is a sign the restriction may not be
needed. Check whether the constraint is real — enforced by the backend, or
required by the data — or whether you invented it.

The add-member account picker is the worked example. It had a two-character
minimum before it would search, plus a line of help text explaining the minimum.
The endpoint paginates and the accounts list search runs on a single character,
so the minimum was not protecting anything. Both the minimum and the sentence
explaining it were removed.

Fix the cause, not the symptom: remove the restriction, and the text explaining
it goes with it.

**One caveat on that example: the repo is split on it today.** The picker now
searches from the first character, and so does the accounts list
(`src/features/accounts/components/accountsListPage.tsx` has no minimum). But three
list pages still hold a three-character minimum —
`BILLING_ORGANIZATIONS_SEARCH_MIN_LENGTH`, `PARTNERS_SEARCH_MIN_LENGTH`, and
`APPS_SEARCH_MIN_LENGTH`, each `= 3`. Below it, each page's debounce effect returns
without searching and without telling the admin why, so those three fail the middle
case of the one test above: the person who typed two characters is exactly the
person who needs to be told, and is told nothing.

Do not quietly change one of the three. They share a pattern, so either match it
or change all three deliberately and say so in the PR. If you touch one, name the
split.

## Handle the general case, not the visible one

When you handle a case, check whether the real rule is broader than the one in
front of you. Guarding against "this account is already a member of *this*
organization" misses that the rule is really "an account belongs to only one
organization" — a different organization is the case that will actually bite.

Where the backend already enforces the general rule, let it, and surface its
error clearly. Do not reimplement half of it in the UI.

## The barrel exports what something outside the feature uses

A feature's `index.ts` is its public API. ESLint enforces that other features and
routes can reach only that file, never a path inside the feature
(`docs/adr/0017-feature-based-folder-structure.md`,
`docs/feature-boundary-enforcement.md`). So everything listed there is surface you
have committed to keeping.

An export that nothing outside the feature imports is surface with no reader. Code
inside the feature reaches its own files directly, not through its own barrel, so
adding it there buys nothing. `src/features/billing-organizations/index.ts` exports
`createBillingOrganization` and `CreateBillingOrganizationInput`, and nothing
outside the feature imports either one — the mutation hook inside the feature
imports the function from `../lib/billingOrganizations`. Add the export when a
route or another feature actually needs it, not in advance.

## Comments carry the why, not the what

This repo comments more than most codebases, and the comments are load-bearing:
they record why a shape was chosen, what broke last time, and the trap the next
person will walk into. Match that density and match that content. A non-obvious
choice with no reason written down is a question a reviewer has to ask.

What to leave out is the comment that restates the line under it. It costs a read,
adds nothing, and goes stale the moment the code changes. If a comment would only
repeat the code, write the reason instead, or write nothing.

## Fit the real viewport

Check the layout at 100% zoom on a small (about 13") laptop, not just in a large
browser window. A modal holds roughly five result rows before it scrolls. If a
list can be longer than that, cap it (a limit on the request or in the UI) or use
a denser row so more fits.

This is a browser check. jsdom will not catch it.

Three more things jsdom cannot catch, all written up under "Polaris web component
gotchas" in `.agents/skills/build-a-page/SKILL.md`: an `s-button-group` renders its
child buttons at zero size, an `s-select` mounted before its options have loaded
renders empty, and `getBoundingClientRect()` on an `s-button` returns 0×0 even for a
visible button. If your change touches any of them, `pnpm start:mock` in a real
browser is the only check that will tell you.

## Keep the diff to the ticket

An unrelated fix riding along in the same branch is one more thing the reviewer has
to hold in their head, and it stops the change being reverted on its own. When you
notice something wrong outside the ticket's scope, raise it and leave it, or ask
whether it should be its own change. The PR template has a line for exactly this:
"trade-offs, follow-ups, things left out".

The one thing that is not separate is the dead code your own change leaves behind.
Deleting that is part of the change.

## Cover everything you add or change

Restraint pays off twice here: a branch you did not add is one you do not have to
cover. Whatever you do add, you cover.

- **Every line and branch you add or change gets a test.** This is per change,
  not per repo: the aggregate number can stay healthy while the file you just
  wrote is untested. After a change, run `pnpm test --coverage` (the same command
  CI runs, which posts the result as a comment on the PR) and read the per-file
  rows for the files you touched. Every line and branch you added or modified
  should be covered. If something you wrote is not exercised by a test, write the
  test or delete the code.
- **Modified code counts, not just new files.** If you change what a function
  does, add or update a test that would fail if the change were reverted. A test
  that passes both before and after your change is not covering it.
- **Test the failure branch too**, not only the happy path. Stub a failing
  request with `server.use` rather than leaving the error path uncovered. See the
  repo's `.agents/skills/write-tests/SKILL.md` and `docs/testing.md`.
- **Branches coverage should stay above 90%** overall. It is the repo's general
  goal, and it slipped below during the billing-organizations work. Vitest does
  not fail the build on a threshold, so nothing stops a gradual slip except you.
- **A branch you cannot test in jsdom is a design smell.** Prefer a shape whose
  branches are all reachable from a test (`docs/testing.md`). If logic only works
  through a real custom element, move it somewhere a test can reach.
- **If the bar itself is wrong, change it deliberately.** 90% may turn out to be
  too high for this repo and push toward tests that are not worth writing. That
  is a fine conclusion to reach — but reach it in a PR that says so, rather than
  letting the number drift down.

## Before you open the pull request

- [ ] Every sentence added to the UI passes the one test above.
- [ ] Copy and controls match the existing equivalent elsewhere in Internal.
- [ ] No new helper duplicates one already in `src/utils/` or `src/lib/`, and no
      value is written two ways in the same file.
- [ ] Anything that repeated was extracted at its smallest useful size, not
      wrapped in a component that owns the whole shape.
- [ ] No second way to create or edit a record: a shortcut hands off to the form
      that owns it, with the context prefilled.
- [ ] Anything in the plan that works against a rule here was raised before it was
      built, not explained afterwards.
- [ ] Each restriction is real, not invented; no help text explains a rule that
      could have been removed.
- [ ] The case handled is the general one.
- [ ] The feature's `index.ts` gained an export only because a route or another
      feature imports it.
- [ ] No comment restates the code, and every non-obvious choice has its reason
      written down.
- [ ] The diff holds the ticket's work and the dead code this change leaves
      behind, and nothing else.
- [ ] The layout fits a 13" laptop at 100% zoom.
- [ ] Every line and branch added or changed is covered by a test, and Branches
      coverage is still above 90%.

## When reviewing

Check the diff against every rule above and the checklist. Each finding has
the `path:line` at the PR head, the rule, the existing code it should match
when there is one, and the change. Two tags:

- `behaviour`: the difference changes what an admin sees or what gets written.
  A second writer for a record, a restriction that blocks a real case, a branch
  with no test.
- `practice`: the code works, but not the way the repo does it.

When the whole diff follows the rules, say so in one line. In
`stage-pr-review`, `behaviour` points are kept like correctness points and
`practice` points follow its nit rules.

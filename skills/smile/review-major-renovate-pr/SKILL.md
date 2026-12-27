---
name: review-major-renovate-pr
description: >-
  Deep-review ONE risky Renovate dependency PR: a major bump, or a minor whose
  changelog touches layout, position maths, animation, event handling or
  anything else with a visible runtime surface. Assigns the PR to me, works
  through every changelog entry and diffs the published tarballs to catch what
  the changelog omits, maps every real change onto our actual usages, verifies
  the assumptions at runtime in a browser rather than by reading CSS,
  exercises the impacted surfaces including edge paths that never run on a
  stock display, and attributes any failure with an A/B against the old
  version before blaming or clearing the PR. When the bump breaks something,
  it tries to fix it on the PR branch (code, automated tests, Chrome tests),
  has a Fable subagent review the fix, then runs address-then-codex-review
  until both are satisfied, tests the final result in the browser many ways
  with recordings, and posts one comment with the explanation and the
  recordings. Approves the PR when it is clean or was fixed, as standing
  authorization; otherwise leaves a comment saying why. Never merges. Use when handed a single Renovate PR to check properly. NOT
  for triaging the whole Renovate queue, which is review-renovate-prs.
---
# Review one risky Renovate PR

The job is to answer a single question: **can this bump change what a user
sees or does, anywhere in our code?** Everything below exists because a
changelog cannot answer that.

Renovate PRs look boring and mostly are. The ones that bite are the ones where
the diff does more than the changelog says, or where a headline change is
irrelevant to us and a silent one is not.

## 1. Assign it to me — first, always

Before reading anything:

```bash
gh pr edit <number> --repo smile-io/<repo> --add-assignee @me
```

Do this even if the review ends in "leave it alone", and even if it is already
green. It is how the PR stops being invisible in my queue. Skip only if
`assignees` already lists me — re-adding is a no-op, but reporting it as newly
assigned is misleading. GitHub silently drops unassignable logins instead of
erroring, so read the assignees back if it matters.

## 2. Read the PR and pin the version pair

```bash
gh pr view <number> --repo smile-io/<repo> \
  --json title,body,state,mergeable,files,additions,deletions,statusCheckRollup
```

From the body take the **old and new version numbers** and the changelog
entries. From `files` confirm the PR is only a manifest plus a lockfile — if it
carries source changes, that is a different review.

Check the lockfile diff actually matches the claim:

```bash
git diff HEAD~1 -- pnpm-lock.yaml
```

Only the bumped package and its own resolution should move. Transitive churn
that the body does not mention widens the blast radius and belongs in the
report.

Then make sure the local checkout is the thing you are about to test:

```bash
git rev-parse HEAD
gh pr view <number> --repo smile-io/<repo> --json headRefOid -q .headRefOid
```

These must match. Serve the PR branch as-is — do not offer to switch to `main`,
the branch *is* the subject.

## 3. The changelog is the checklist; the diff is the superset

The changelog from step 2 is not optional and not background reading — every
entry in it gets an explicit verdict in step 4 and appears in the report. It is
the fastest route to the author's own account of what changed and why, and it
names the upstream issues worth opening when a bullet is ambiguous.

What it cannot be is the *boundary* of the review, because it is written to
summarise, not to enumerate. So work the list, then go wider.

**This is the step that earns the review.** Download both published versions
and diff the shipped code:

```bash
cd "$SCRATCHPAD" && mkdir -p pkg && cd pkg
for v in <old> <new>; do
  curl -sL "https://registry.npmjs.org/<pkg>/-/<pkg>-$v.tgz" -o "$v.tgz"
  mkdir -p "$v" && tar xzf "$v.tgz" -C "$v" --strip-components=1
done
diff -ru <old>/dist <new>/dist -x '*.map'
```

Exclude `*.map` or the diff is unreadable. Also diff `package.json` (peer
deps, `engines`, `exports`) and the type declarations, and compare the file
lists — a file that appeared or vanished is a bigger signal than any bullet in
the changelog.

Read the whole diff. Expect to find **changes the changelog never mentions**,
and treat those as the highest-risk items precisely because nobody wrote them
down. A "fix jitter" bullet can arrive alongside a rewritten margin-collapse
branch that changes geometry for every consumer.

## 4. Find our usages, and check each change is even reachable

```bash
grep -rn "<pkg>" --include="*.gjs" --include="*.js" --include="*.hbs" \
  --include="*.ts" --include="*.scss" app tests config
```

For every usage, work out which code paths in the diff it can actually enter,
and write down the answer per changelog entry. Most will be no-ops, and saying
*why* they are no-ops is the review:

- What are the defaults? A fix to a `grid` code path is irrelevant if the
  library defaults to `y` and we never pass a direction. Read the default out
  of the installed source, do not assume it.
- Does our markup meet the precondition? Gap handling does nothing to a plain
  block container. A margin-collapse branch does nothing when margins are 0.
- Is the usage reachable by a user at all? A component that only appears in an
  integration test is not a user-facing surface — say so, and shift the
  browser effort onto the ones that are.

Rank the surfaces by real exposure and spend the testing time there.

## 5. Verify the assumptions at runtime, not by reading CSS

A claim like "our container has no gap" is a guess until the browser confirms
it. Boot the app (`smile-cli run pnpm start`; Mirage, via
`USE_MIRAGE_IN_DEV=true` in smile-admin, is usually the right call for a
dependency bump — deterministic and no backend) and read the computed values
off the live DOM:

```javascript
const el = document.querySelector('<our container>');
const s = getComputedStyle(el);
({ display: s.display, rowGap: s.rowGap, parsedRowGap: parseFloat(s.rowGap) });
```

Check exactly the inputs the new code reads — computed gap, margins, parent
`display`, `offsetHeight` vs `getBoundingClientRect().height`. `parseFloat`
of `normal` is `NaN`, which libraries coerce to 0; that is the difference
between a feature applying to us and not.

Capture the before state too, so "unchanged" is a measurement.

## 6. Drive the real interaction in Chrome

Reach the browser through the `browser-access` skill's order: the Claude in
Chrome extension first, then the playwright-extension MCP, then the
chrome-devtools MCP or Orca, which have none of my sessions. Snapshot for
uids or refs, then interact.

**Synthetic instant gestures usually do not work.** A library that throttles
its move handler (16ms is common) or waits on rAF sees a
mousedown→mousemove→mouseup fired in one tick as a click, not a drag. It may
even complete a no-op commit and look like a success. Pace it yourself:

```javascript
fire('mousedown', y, handle);
await sleep(30);
for (let i = 1; i <= 12; i++) { fire('mousemove', y + d * i / 12); await sleep(35); }
fire('mouseup', y + d);
```

Dispatch on the element the library actually binds (a handle, not the row),
with `bubbles: true`, and deliver the trailing `click` a real browser would —
some libraries list `click` among their end actions.

Then test the things that break in practice, not just the happy path:

- **Repeats.** Do the same gesture 5+ times in a row. Whole classes of bug
  leave state stuck after the first success.
- **Interruptions.** Start the next gesture *inside* the previous one's
  animation window. This is where cancelled-animation and unhandled-rejection
  bugs live. Watch for them explicitly:
  `window.addEventListener('unhandledrejection', ...)`.
- **Clean state after.** Residual transforms, leftover classes, stuck
  `getAnimations()`, drifting offsets. A correct end result on top of dirty
  state is a latent bug.
- **The neighbouring interaction.** If a row both drags and clicks, prove a
  drag still does not fire the click, and a click still works.
- **Non-trivial content.** An expanded, animating, or unusually tall item
  behaves differently from a uniform row.
- **Keyboard equivalents,** where the library provides them — usually the most
  deterministic way to exercise the same position maths.

### Force the edge path

A subpixel fix does nothing on a stock 1x display, where every rect is already
an integer — so the changed code never runs and a green result proves nothing.
Manufacture the condition:

```javascript
style.textContent = '<item selector> { padding-top: 10.4px !important; }';
```

Then confirm ordering stays correct and gaps between adjacent items stay ~0
with no cumulative drift. Same idea for other guarded paths: fractional
scale, zoom, RTL, a container that wraps.

Finish with `list_console_messages` and check for new errors or unhandled
rejections. Recognise the pre-existing ones — a missing ngrok widget script or
a known deprecation warning is not a finding.

## 7. Attribute every failure before you report it

A red test or a broken interaction is **not** yet evidence against the PR. Do
the A/B before saying anything either way:

```bash
cp package.json /tmp/pkg.bak && cp pnpm-lock.yaml /tmp/lock.bak
sed -i '' 's/"<pkg>": "<new>"/"<pkg>": "<old>"/' package.json
pnpm install --no-frozen-lockfile
# rebuild, rerun the exact failing thing
cp /tmp/pkg.bak package.json && cp /tmp/lock.bak pnpm-lock.yaml
pnpm install --frozen-lockfile
```

Restore the tree and confirm it is clean (`git status --porcelain`) before
moving on. Fails on both versions → pre-existing, say so and clear the PR.
Fails only on the new one → a real finding, and now you can describe it
precisely.

Two cheaper checks first, when they apply:

- **Same SHA, different outcome.** Compare `headSha` across CI runs. One pass
  and one fail on identical content is a flake, full stop.
- **Mock server, not app.** A dev-mode failure whose stack sits inside Mirage
  (or MSW) is a mock limitation. Prove it by reproducing it with the reviewed
  feature untouched — dirty an unrelated field that hits the same endpoint. And
  read the request payload: if the data our code produced is correct, the bug
  is downstream of us.

Re-run a genuinely flaky CI job (`gh run rerun <id> --failed`) so the PR ends
green rather than leaving a red X for the next person to re-litigate.

Also run the suites that cover the impacted surfaces, and the full suite if
the surface is broad — CLAUDE.md says test builds use their own working
directory (`pnpm test:build`), and `--filter` matches QUnit test names, not
paths.

## Models for steps 8 to 11

Steps 8 (the fix), 10 (the final browser pass, recordings and comment) and 11
(approve or say why not) run on Opus. When this session is not already on
Opus, hand each of those steps to a subagent with `model: "opus"` (the Agent
tool), giving it the PR, the findings so far and the step's text, and wait
for it before moving on. Step 9's review runs on Fable, or on Opus when my
Fable usage is at 85% or more, and its loop runs with Codex as `address-then-codex-review` says.

## 8. Not clean: fix it on the PR branch

When step 7 leaves a real finding against the bump, the job is to make the
bump work, not to report it and stop.

1. Check out the PR's branch in its own worktree, from the PR head. Read the
   repo's CLAUDE.md and agent instructions first.
2. Fix our side: adapt the usages, config, types or overrides the new version
   needs. Do not revert or pin the bump back; that is giving up, not fixing.
3. Add automated tests that would have caught the breakage, following the
   repo's own test conventions, and run the suites that cover the impacted
   surfaces (the full suite when the surface is broad).
4. Test the impacted UI in Chrome as in step 6, edge paths included.
5. Commit with `creating-commits` and push to the PR branch. Renovate stops
   rebasing a branch once it carries someone else's commits, so the fix stays.

Give it an honest try, several approaches if the first fails. When the bump
cannot be made to work (the upstream package is broken, or the fix would need
a decision that is mine to make), stop fixing and go to step 11 without
approving.

## 9. Fable review, then Codex until both are satisfied

Once the fix is pushed and green, read my weekly Fable usage first:

```bash
tok=$(security find-generic-password -s "Claude Code-credentials" -w | python3 -c "import json,sys;print(json.load(sys.stdin)['claudeAiOauth']['accessToken'])")
curl -s https://api.anthropic.com/api/oauth/usage -H "Authorization: Bearer $tok" -H "anthropic-beta: oauth-2025-04-20" \
  | python3 -c "import json,sys;print(next((l['percent'] for l in json.load(sys.stdin).get('limits',[]) if ((l.get('scope') or {}).get('model') or {}).get('display_name')=='Fable'),'unknown'))"
```

Never print or store the token. Below `85`, the reviewer below runs on Fable.
At `85` or more, or `unknown`, it runs on Opus instead (`model: "opus"`),
and step 10's comment says Fable was skipped and at what usage.

1. Start a subagent on Fable (the Agent tool with `model: "fable"`) to review
   the whole PR diff against its base, the bump and the fix together, for
   correctness and for anything the new version changes that the fix missed.
   It reports findings; it changes nothing. Apply every finding that holds up,
   run the tests, and push.
2. Then invoke `/address-then-codex-review` on the PR. This skill naming it is
   the literal invocation that skill requires. Follow it to the end: it asks
   Codex for a review, fixes what holds up, replies to every thread, and
   re-requests until Codex confirms the PR is clean.
3. When Codex's rounds changed code, run the Fable review once more on the new
   diff. Stop when Fable has nothing left that holds up and Codex is clean.
   If they still disagree after three rounds each, stop and say so in step
   10's comment.

If Fable is unavailable for any other reason (blocked, an error), run the same
review on Opus and say so in the comment.

## 10. Final browser pass, recorded, and one comment

Test the final result in Chrome in as many ways as the impacted surfaces
allow: every surface step 4 found, the edge paths from step 6, desktop and
mobile widths, keyboard use, a slow network when loading matters, and an A/B
against the base branch for anything that looks different. When something
fails, fix the code (back to step 8 for that change, and step 9 for its
review) and test again.

Record every UI test attempt, the failed ones too. Capture and upload the
recordings the way `pr-description`'s `references/screenshots.md` says
(GitHub's user-attachments upload, never committing the files).

Then post one comment on the PR (`gh pr comment`), written as me with
`in-my-voice`, plain and short:

- what the new version broke and why, in one or two sentences;
- what the fix changes, and the tests it adds;
- what Fable and Codex flagged and what changed because of it;
- each UI test: what was tried, the result, and its recording.

No Claude attribution, no templated review block, no reaction footers (see the
global CLAUDE.md rule).

A PR that was clean from the start, with nothing to fix, still gets step 10:
the recorded browser pass and the comment.

## 11. Approve, or say why not. Never merge

- **Clean, or fixed:** approve with `gh pr review <number> --repo
  smile-io/<repo> --approve --body "LGTM"`. The details live in step 10's
  comment. Read `reviewDecision` back to confirm it landed.

  Clean or fixed means all of these, not just a green CI badge: every
  changelog entry has a verdict and none lands as a regression; nothing in the
  tarball diff is unaccounted for; the recorded browser pass passed, edge
  paths included; every failure was fixed or attributed away from the PR in
  step 7; Fable and Codex are both satisfied (or Fable was unavailable and
  the comment says so).

  This is standing authorization: Mariano gave it on Sep 3, 2026 for clean
  reviews and extended it on Nov 18, 2026 to PRs this skill fixed. Do not end
  on "want me to approve?".
- **Could not fix it:** no approval. The comment from step 10 says what broke,
  what was tried, why it could not be fixed, and what I could do (close the
  PR, keep the old version, wait for an upstream fix).
- **Never merge.** Never run `gh pr merge` from this skill, whatever the
  outcome. See [[never-merge-without-explicit-ask]].

Then report in chat: the per-changelog-entry verdicts, the fix and its tests,
the reviewers' rounds, the browser tests with their recording links, and the
outcome. Say whether a dev server or a worktree is still around and offer to
stop or remove it.

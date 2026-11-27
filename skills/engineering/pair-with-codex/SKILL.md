---
name: pair-with-codex
description: >-
  Work on one thing together with Codex in the current worktree, taking turns
  until both agree: a local file, a Linear ticket, a PR's description or code,
  a branch, or a plain task. Claude grounds the work and goes first, Codex is
  called headless through the official Codex plugin and keeps one thread for
  the whole loop, both log every round in a shared notes file, and the loop
  stops when both say "no changes" in a row or the round cap is hit.
  Everything stays local: nothing is committed, pushed or posted. Only on the
  literal string "/pair-with-codex" typed in the message, never on intent or a
  similar-looking request.
---
# Pair with Codex

## Trigger

Use this skill if and only if the message contains the exact literal string "/pair-with-codex" (case-insensitive, anywhere in the message). Do NOT trigger it on meaning or intent: "ask Codex what it thinks", "get a second opinion", "review this with another agent" must NOT invoke it unless that literal token is present. If the token is absent, ignore this skill completely, however similar the request looks.

Two agents improve one piece of work by taking turns: one edits, the other
checks and edits, until neither has anything left to change. The user does not
take part in the loop. They want the final result and a short report.

## Arguments

```text
/pair-with-codex <target> <goal> [--rounds N] [--effort <level>] [--codex-first]
```

- `<target>`: a file path, a Linear ticket (URL or `ACT-1234`), a PR (URL or
  number), a branch, or a plain-text task.
- `<goal>`: free text, such as "refine", "review", "implement", "make it
  shorter". With no goal, ask once what the result should be.
- `--rounds N`: the round cap, 10 by default.
- `--effort <level>`: Codex's reasoning effort, `medium` by default. Pick
  `high` only for code with real risk (auth, money, migrations).
- `--codex-first`: Codex takes round 1. Claude still does the setup.

## Authorization

Typing `/pair-with-codex` is the go-ahead for: creating a notes file and, when
needed, a draft file in the worktree root; running Codex with write access to
this worktree; editing the target locally; running specs; read-only production
queries through Metabase when a claim depends on data. It is not a go-ahead to
commit, push, check out another branch, or write to Linear, GitHub, Slack or
any other service. Publishing the result is a separate ask, handled by the
skills that own it (`creating-commits`, `linear-ticket-style`,
`refresh-pr-description`, `draft-reply`).

## 0. Requirements

Codex runs through the official OpenAI plugin, `codex@openai-codex`
(github.com/openai/codex-plugin-cc). Its `codex-companion.mjs` script wraps
the Codex app server, keeps one Codex thread per worktree, and returns only
Codex's final message.

```bash
ROOT=$(ls -d ~/.claude/plugins/cache/openai-codex/codex/*/ | sort -V | tail -1)
COMPANION="$ROOT/scripts/codex-companion.mjs"
```

- No `ROOT` → the plugin is not installed. Stop and tell the user to run
  `/plugin marketplace add openai/codex-plugin-cc`, then
  `/plugin install codex@openai-codex` and `/reload-plugins`.
- A denied call to `node "$COMPANION"` → the permission rule is missing. Stop
  and tell the user to add
  `Bash(node /Users/mariano/.claude/plugins/cache/openai-codex/codex/*/scripts/codex-companion.mjs *)`
  to `permissions.allow`. Do not try another way to run Codex.
- Codex missing or not logged in (the companion says so) → stop and tell the
  user to run `/codex:setup`.

## 1. Resolve the target into a local artifact

Both agents only ever edit files in this worktree. Turn the target into one:

| Target | Artifact | Read first |
|---|---|---|
| Local file | the file itself | the file, and the ticket or spec it answers |
| Linear ticket | `<ID>-ticket-draft.md`: title as `#` heading, then the description | the issue, its comments, linked docs |
| PR description | `<repo>-<n>-pr-description.md`: title as `#` heading, then the body | `gh pr view`, the diff |
| PR code, branch | the working tree | the diff against the base, the ticket |
| Plain task | the files the task touches | whatever the task names |

For PR code or a branch, the current branch must be the PR's head. If it is
not, stop and ask: do not check out a branch on your own. Uncommitted changes
already in the working tree that are not part of the task: stop and ask.

Snapshot every artifact file into the scratchpad (`<name>.r0`) before anyone
edits it. Diffs against the snapshot are how each round is read.

## 2. Ground the work

Before writing anything, do the reading the goal needs: check the claims in
the target against the code, the schema and, when numbers matter, production.
Note `path:line` for each. This is what makes Claude's first round worth
having; a first round from memory is the one thing this step must not produce.

When the artifact is a ticket draft, load `linear-ticket-style` first and
follow it. Copy its fixed sections into the rules below (`## Context`, and
`## Scope` with `- [ ]` checkboxes), or Codex will turn every section into a
claim heading.

## 3. Write the notes file

`<slug>-pair.md` in the worktree root, where `<slug>` is the ticket id, the PR
number or a short name. Not in the scratchpad: Codex works in the worktree, and
the scratchpad can be wiped mid-session. It holds:

1. A line saying the file is temporary and which files are the real output.
2. **The source:** the ticket or PR text, quoted, so Codex does not need
   Linear or GitHub access.
3. **The goal**, in one or two sentences, plus any hard constraint the user
   gave.
4. **The rules** (copy them, adapted to the target):
   - Keep the target's style: tone, length, structure. For a document, cutting
     is as welcome as adding. For code, match the surrounding code.
   - Text that goes out under the user's name follows his rules: plain English
     (he is not a native speaker), no em dashes, no AI attribution, no ticket
     ids in code comments.
   - Check every claim in the code. Quote `path:line` when disagreeing.
   - Codex has no production access. When a number is needed, ask Claude in
     this file.
   - One editor at a time. On your turn, edit the artifact, then append a
     `## Round N: <Claude|Codex>` section **at the end** of this file: what you
     changed and why, what you disagree with and why. End it with
     `Verdict: changes` or `Verdict: no changes`.
   - For code: run the specs related to your change before the verdict, and
     say which ones ran and how they ended.
   - Do not touch other files. No git writes, no commits, no external writes.
   - Done when both write `Verdict: no changes` in a row, or after N rounds.
5. **Round 1** (unless `--codex-first`): Claude's changes and verdict, plus any
   open question worth Codex's opinion.

## 4. Run a Codex turn

Every Codex turn is one `task` call. The first one starts a fresh thread, every
later one continues it with `--resume-last`, so Codex remembers the earlier
rounds. Leave `--model` out: Codex then uses the user's default model.

Pipe the prompt through stdin, so quotes and backticks in it need no escaping:

```bash
node "$COMPANION" task --write --fresh --effort <effort> <<'PROMPT'
You are working on <target> together with Claude, taking turns. Read
<slug>-pair.md in this directory and follow its rules exactly. It is your
turn: Round N (Codex). Edit the output files it lists as needed, then append
your section at the END of <slug>-pair.md. Do not touch any other file. When
you are done, reply with exactly one line: ROUND N DONE
PROMPT
```

Later turns use `--resume-last` instead of `--fresh`, and a short prompt:
"Claude finished Round N. Re-read the output files and the 'Round N: Claude'
section of `<slug>-pair.md`. Your turn: Round N+1 (Codex), same rules. Reply
with exactly one line: ROUND N+1 DONE".

Run the call with `run_in_background: true`. A Codex turn often takes longer
than the foreground Bash timeout, and the harness wakes this session when the
command exits. Do not poll it.

When it exits:

- The output is a few `[codex]` progress lines (thread id, turn started,
  turn completed), then Codex's final message on the last line. Expect
  `ROUND N DONE` there, and check that every turn after the first says
  "Resuming thread" with the same thread id.
- A non-zero exit, or no `ROUND N DONE` → read the output once. "Task ... is
  still running" means a turn was started twice: wait for it, never start a
  second one. Anything else → report it and stop.
- Then read the result from the files, not from stdout: the new section of the
  notes file and the diff of each artifact against the last snapshot.

`--write` gives Codex the `workspace-write` sandbox: it can edit files in this
worktree and nowhere else.

## 5. Claude's turn

- Check each Codex change against the code before accepting it. Revert what
  does not hold up, and say why in the round section with evidence. Accept what
  does, plainly.
- Argue a disagreement once, with evidence. Do not concede just to end the
  loop, and do not fight over taste: the target's existing style decides.
- When a revert happened because a rule in the notes file was incomplete, fix
  the rule too, so the next round does not repeat it.
- Snapshot the artifacts again (`<name>.rN`), append the round section, then
  run the next Codex turn.

Before writing `Verdict: no changes`, read the whole artifact once more as a
reader would, not just the last diff.

The user asked not to be involved: do not check in between rounds. When the
harness asks for a status, one line on the current round is enough.

## 6. Close

When both verdicts are `no changes` in a row, or the cap is hit:

1. Delete the notes file and the scratchpad snapshots.
2. `git status --short`: only the artifact files should show. Leave them
   uncommitted. A draft file for a ticket or PR stays; it is the result.
3. Report in chat:
   - the outcome: agreed after N rounds, or the cap was hit;
   - what changed in the artifact, numbered, one line each;
   - what was proposed and reverted, and why;
   - at the cap: each open point with both positions in one line, for the user
     to decide;
   - for code: which specs ran and how they ended.

The Codex thread stays in Codex's history. `node "$COMPANION" result --json`
prints its session id when the user wants to open it with `codex resume`.

Do not publish anything, and do not offer to in the same breath as the report
unless the target came from Linear or GitHub, where one line saying which skill
would publish it is enough.

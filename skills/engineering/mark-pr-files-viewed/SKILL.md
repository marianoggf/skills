---
name: mark-pr-files-viewed
description: >-
  Tick GitHub's "Viewed" checkbox on a pull request's translation/language
  files, test files and mock data (Mirage, fixtures, mocks), so only the
  functional code stays open in the Files changed tab. Works on any GitHub
  repo, through the GraphQL API (no browser clicking). Use when I ask to mark
  as viewed / "marcar como visto" / check the "visto" box on the language,
  locale, i18n or translation files, the tests or the mocks of a PR, and on
  "/mark-pr-files-viewed". Can also do only one of the groups, or undo it.
---

# Mark a PR's translation, test and mock files as viewed

The "Viewed" checkbox in GitHub's Files changed tab is per user and has a
GraphQL mutation behind it (`markFileAsViewed` / `unmarkFileAsViewed`), so this
never needs a browser. `mark-viewed.sh` next to this file does the whole job.

## Run it

```bash
~/.claude/skills/mark-pr-files-viewed/mark-viewed.sh <PR URL | number> [-R owner/repo] [--only translations|tests|mocks] [--dry-run] [--unview]
```

- The PR URL can be any GitHub PR link, including `/files` or `/changes`.
- With a bare number it uses `-R`, or the repo of the current directory. With
  nothing at all it takes the current branch's PR.
- `--only translations`, `--only tests` or `--only mocks` when I ask for just
  one group; otherwise all three.
- `--unview` unticks the same files instead.
- Files already in the wanted state are skipped, so a re-run is harmless.

Run it straight away (it only touches my own per-user review state, nothing
other people see). Use `--dry-run` first only when the PR is in an unfamiliar
repo layout and the file list could plausibly catch real code.

## What counts

- **Translations**: anything under a `translation(s)/`, `locale(s)/`, `i18n/`,
  `l10n/`, `lang(s)/`, `languages/` folder, `*.lproj/`, Android
  `values-xx/strings.xml`, and `.po .pot .mo .xliff .xlf .arb .strings
  .stringsdict .resx` files. Includes the source language (e.g. `en.json`).
- **Tests**: anything under `test(s)/`, `spec(s)/`, `__tests__/`,
  `__mocks__/`, `__snapshots__/`, `e2e/`, `cypress/`, `playwright/`,
  `testdata/`, plus files named `*_test.*`, `*.test.*`, `*-test.*`,
  `*_spec.*`, `*.spec.*`, `*Test.*`, `*Tests.*`, `*Spec.*`, `test_*.py`,
  `conftest.py`, `*.snap`. Test helpers inside those folders count too.
- **Mocks**: anything under a `mirage/`, `fixtures/`, `__fixtures__/`,
  `mock(s)/` folder (smile-admin's `app/mirage/` included), plus files named
  `*.mock(s).*` or `*.fixture(s).*`. Paths under `docs/` stay open, so a guide
  about Mirage is still read.

What stays open is the functional code, plus docs, config and lockfiles.

If I name other files to mark (generated files, docs, lockfiles),
don't change the script's patterns: run the same `markFileAsViewed` mutation
for those paths directly with `gh api graphql` (the PR's node id comes from
`gh pr view <n> -R owner/repo --json id`).

## Report

One line: how many files were marked, split by group, and the PR link. Don't
list every file unless I ask.

# Testing

AGENTS.md is the authority. Summary for review:
- Default to **integration tests** through the largest reasonable surface.
- Mock only external things: network, the global `shopify`, time, randomness.
- Query what the user perceives.
- The existing fine-grained unit tests are not the model to copy.

## Test type

| Change | Expected test |
|---|---|
| New screen / flow / hook with data | Integration: render the app or screen, real hooks, msw for the network, surface factory for `shopify` |
| Algorithm, parser, money/points math, validation | Focused unit test is fine (a deliberate choice) |
| Static UI PR (phase 1) | Light render test or none. Don't demand data tests for stubbed data |
| Trivial getter, type-only module | None (AGENTS.md) |
| Complex cross-surface flow | Playwright (`tests/e2e/`, runs against a real store, not in CI). Suggest it, don't block on it |

Model integration test:
`extensions/admin-customer-details-action-redeem-points/src/tests/integration/redeemPoints.test.tsx`.

## Mocks and factories

- **Shopify global**: use the surface factories in
  `tests/utils/mockFactories/shopify/*` (`checkout`, `admin`,
  `customerAccount`, `cartLine`, `pos/*`) and install them with
  `setMockShopify` (`tests/utils/mockFactories/setMockShopify.ts`). Signals
  use `MockSignal` (`tests/utils/mockImplementations/signal.ts`). A hand-rolled
  `global.shopify = {…}` next to these factories is a should-fix (AGENTS.md:
  extend the factory instead).
- **Smile models**: fishery factories in `tests/factories/*` (`BaseFactory`).
  Use traits, one behaviour per trait, chained (`rewardFactory.fixedDiscount()`).
  An inline object literal standing in for a model is a should-fix.
- **Network**: msw `setupServer` handlers per test. Don't mock the repo's own
  hooks or `shared/smileApi` functions; that hides the integration you
  meant to test.
- **Mocks that ignore the request.** Shared handlers such as
  `tests/utils/mockSmileApi/pos.ts` return the
  same body whatever the query params are. When the diff adds an `include`
  or other param that decides what the backend returns, the test must assert
  the request (`new URL(request.url).searchParams`) or the mock must honour
  the param. Otherwise dropping the param leaves every test green.
- **Factory mocks more capable than Shopify.** The surface factories'
  `i18n.formatCurrency` (`tests/utils/mockFactories/shopify/i18n/formatCurrency.ts`)
  passes every option to `Intl`, but Shopify's ignores some (`currencyDisplay`).
  When code branches on `formatCurrency` output, a test needs a formatter that
  drops those options, or the production path never runs.
- Mock the `shopify` global explicitly per test, not through a shared mock
  that hides intent.

## Queries and interactions (testing-library) [R]

- Query priority: `getByRole` with name > `getByLabelText` > `getByText` >
  `data-testid` (last resort). AGENTS.md: don't pass a test ID through a
  component's public props for an element it renders privately.
- `<s-*>` elements aren't real controls in jsdom. Use the helpers in
  `tests/utils/polarisWebComponents.ts` (`getPolarisWebComponentByTagName`,
  `setInputValue`). Don't hand-roll a `dispatchEvent` in each test.
- Drive through user actions (`userEvent.click`/`type`), not by calling props
  or handlers directly.
- Async UI: `await screen.findBy…` or `waitFor`. Never sleep. A missing
  `await` before `userEvent` or `findBy` is a flake: should-fix, or blocking
  if the assertion can pass vacuously.
- [P] State updates outside testing-library helpers need `act()` from
  `@testing-library/preact` (or `preact/test-utils`).

## What makes a test worthless

| Smell | Fix |
|---|---|
| Asserts a hook was called / a prop was passed / render count | Assert what's on screen or what was sent over the wire |
| Passes before the implementation change | It asserts nothing. Make it fail first |
| Mocks the module under test or its direct collaborator | Use the real collaborator, mock the boundary |
| Snapshot of a whole tree | Targeted assertions on visible text and roles |
| Only the happy path for money/points logic | Add zero balance, insufficient points, API error, missing customer |
| `it.skip` / `xit` to get green | Not allowed |
| Shared mutable fixture across tests (`let customer` reused) | Build per test from factories |

## Signals in tests [P]

- Reset module-level signals in `beforeEach`, or create them per test via a factory function.
- Assert the DOM after an interaction, not `signal.value`.
- Dispose manual `effect()`s and unmount rendered components in cleanup.

## Prove a gap

For risky new logic, invert one condition the diff adds (drop a `!`, swap
`>` for `>=`) in a scratch worktree. Run only that test file
(`pnpm vitest run <path>`). Restore the file. A mutation that stays green is the
finding; name the missing test case. Never do this in the user's working tree.

Worktree setup for smile-shopify-app-extensions (about 10 seconds):

```sh
W=<scratchpad>/pr<n>
git fetch -q origin pull/<n>/head:refs/remotes/origin/pr-<n>-review
git worktree add -q --detach "$W" origin/pr-<n>-review
# Gitignored files Vitest needs; without them suites fail with
# "Could not locate module #shared/environment".
cp shared/environment.js shared/environment.d.ts "$W/shared/"
# Theme app extension diffs also need the generated locale list; without it,
# "Cannot find module '../../config/locales'".
# The config dir is gitignored too, so create it first or `cp` fails.
mkdir -p "$W/src/extensions/theme-app-extension/config"
cp src/extensions/theme-app-extension/config/locales.ts "$W/src/extensions/theme-app-extension/config/"
(cd "$W" && pnpm install -r --frozen-lockfile --prefer-offline --ignore-scripts)
(cd "$W" && pnpm vitest run extensions/<name>/src)   # baseline must pass first
```

`--offline` fails on missing registry metadata; use `--prefer-offline`.
When the PR doesn't touch `pnpm-lock.yaml`, skip the install and symlink
instead: `ln -s "$PWD/node_modules" "$W/node_modules"` and the same for
`shared/node_modules`.
Afterwards list what you'll remove, then
`git worktree remove --force "$W" && git update-ref -d refs/remotes/origin/pr-<n>-review`.
Run Vitest from the worktree root, not the extension folder: the root
`vitest.config.ts` holds the `#shared` aliases.

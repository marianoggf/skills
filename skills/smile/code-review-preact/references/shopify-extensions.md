# Shopify extension runtime, imports, dependencies

## Entry points

```tsx
// ✅ checkout / customer-account / admin (2025-10+)
import '@shopify/ui-extensions/preact';
import { render } from 'preact';
export default function extension() {
  render(<Extension />, document.body);
}

// ✅ POS, so `shopify.*.current.value` is reactive
import { renderWithSignals } from '#shared/preact';
export default function extension() {
  renderWithSignals(<HomeTile />, document.body);
}
```

- The entry stays thin. The app lives in `src/apps/*`. The module path
  declared in `shopify.extension.toml` must match the file.
- The `unit` project in `vitest.config.ts` picks up
  `extensions/*/src/**/*.test.*` by glob, so a new extension's tests run
  without a config change. One that needs its own `#types` or setup (as
  `points-redemption-at-checkout` and `admin-discount-function-link` do) needs
  its own project there, and an exclude in `unit`.

## Forbidden in 2025-10+ extensions (blocking)

`react`, `react-dom`, `@types/react`, `@shopify/ui-extensions-react`,
`@shopify/polaris`, `react-reconciler`, or any library that needs
`preact/compat` to run. If the code is in an older-API extension, flag it for
migration rather than extending it.

## API versions and surfaces

- `api_version` is per extension. Bumping one extension without checking
  `shared/` code it uses is a should-fix (AGENTS.md).
- `shared/**` must stay surface-agnostic. It reaches Shopify through
  `shared/contexts/ShopifySurface.tsx`, and surface-specific hooks live under
  `shared/surfaces/<surface>/`. An import of
  `@shopify/ui-extensions/checkout` from `shared/hooks` is a should-fix.
- No `../../` across extension boundaries. Shared logic moves to a workspace
  package (`#shared`).
- UI extensions run in a sandbox (a web worker for checkout/customer-account).
  There is no `window`, `document` beyond the render root, `localStorage`, or
  arbitrary DOM APIs. Code that uses them works in Vitest's jsdom and fails in
  the real surface. Check the surface's API docs (Shopify Dev MCP) when in doubt.
- Network calls from a UI extension go through the Smile API helpers
  (`shared/smileApi/utils/requests.ts`, `shared/hooks/apiRequest.ts`), not raw
  `fetch` with hand-built headers. `requests.ts` holds module-level mutable
  `smileClient`/`language`. AGENTS.md: copy a module-level `let` to a `const`
  before an async closure, or narrowing is lost.
- Check what a field holds in real data before branching on it. Metafields,
  settings, and Smile API fields can be missing or null even when the type
  says otherwise. `noUncheckedIndexedAccess` is on. `!` and `as` that silence
  it are warning bells (AGENTS.md TypeScript).
- A new `include` value sent to smile-core: smile-core's `IncludeParams`
  (`app/controllers/concerns/include_params.rb`) splits `include` on commas,
  and an include missing from the endpoint's `allowed_includes` is logged and
  dropped, not rejected. So the extension can merge before the smile-core PR
  that adds the include; the field is just absent until then. Check the
  endpoint's `allowed_includes` and the representer's `opt_in_property` in
  the linked smile-core PR (`gh pr diff <n> --repo smile-io/smile-core`).

## Bundle size (64 KB per UI extension; nothing in CI checks it)

- **A new dependency** needs its size checked (bundlephobia, or build and
  compare `dist/`) and a reason it can't be a few lines of local code.
  Preact-compatible or zero-dep only.
- Pin exact versions (`"1.2.3"`, no `^`/`~`). Shared deps use `catalog:` from
  `pnpm-workspace.yaml`. Review the `pnpm-lock.yaml` diff, not just
  `package.json`.
- Import by path, not the whole library: `lodash/debounce`, never
  `import _ from 'lodash'` (`no-full-lodash-import`). No `moment` (`no-moment`).
  Use `Intl` for dates, numbers, and currency.
- **Barrel files.** The repo uses `components/index.ts` barrels by convention.
  These are fine because they re-export local files. A barrel that re-exports a
  heavy third-party module, or `shared/` code from another surface, can pull
  unused code into every extension that imports one thing from it
  (`no-barrel-import`).
- Large static data (locale tables, icon maps) imported into a UI extension
  counts toward 64 KB. `generate-loyalty-hub-locales` exists for this reason.
- Ask "how much bigger did the extension get?" when the diff adds an import
  from a new package or a new `shared/` module graph. Put it in `Not checked:`
  if you can't build it.

## Theme app extension (`src/extensions/theme-app-extension`)

- Built with webpack into `extensions/theme-app-extension/`. Review the
  source. Edits to the build output are **blocking** (they get overwritten).
- Server-rendered markup is injected, then hydrated. The first client render
  must match the server render:
  - No `Date.now()`, `Math.random()`, `window`, or `localStorage` reads during render.
  - Form controls keep `value`/`checked` across `hydrate()`.
  - No invalid nesting (`<p><div>`, nested `<a>`/`<form>`), which the browser
    rewrites and Preact then mismatches.
- It runs on every storefront page of every merchant. Every KB and every
  blocking script costs merchant conversion. Defer non-critical work (analytics,
  polling) until after load. Never code around one theme's quirks (AGENTS.md).
- After a change there, the author needs `pnpm build:theme-app-extension:prod`.
  A "change isn't taking effect" report usually means the build didn't run.

## Generated files and config

- Don't commit `dist/` or `.shopify/`. AGENTS.md also says not to commit
  `shopify.d.ts`, but the repo tracks it for every extension, so don't flag
  a new extension for committing it.
- `app-config/*.toml` `prefix`/`subpath` changes fail Danger. App proxy paths
  are fixed at install.
- Per-extension `tsconfig.json` stays `extends` + `include`. Don't touch the
  root `tsconfig.json` for an extension's needs.
- `changelog.md` is deprecated (generated from GitHub releases). Don't ask for entries.

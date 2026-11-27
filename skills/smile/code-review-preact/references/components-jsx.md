# Components, JSX, events, a11y, copy

Tags: `[P]` Preact-specific, `[R]` holds in React and Preact.

## Structure (AGENTS.md, restated only to make citing easier)

- Files ≤100 lines (150 hard ceiling). One responsibility, which can be named
  in a sentence without "and".
- Single-use subcomponents go in `components/` beside the parent, one file
  each, re-exported from `components/index.ts`. Genuinely reusable ones go
  in a scoped or repo-level `shared/`.
- Named exports only, except the extension entry's `export default function extension()`.
- Prop types extracted (`type RewardRowProps = {…}`), not inline.

## Component definition [R]

```tsx
// ❌ defined inside the parent: a new component type every render, so its state resets and the DOM remounts (`no-nested-component-definition`)
function RewardList({ rewards }) {
  const Row = ({ reward }) => <s-text>{reward.name}</s-text>;
  return rewards.map(r => <Row key={r.id} reward={r} />);
}
// ✅ module scope
const RewardRow = ({ reward }: RewardRowProps) => <s-text>{reward.name}</s-text>;
```

Also flag `renderSomething()` helper methods that return JSX inside a
component (`no-render-in-render`). They usually want to be a subcomponent
in `components/`.

## Composition [R] (Vercel composition-patterns)

- **Boolean-prop pile** (`<RewardCard compact showCost hideIcon isPos />`):
  each boolean doubles the states. Prefer explicit variants
  (`<PosRewardCard />`) or children (`no-many-boolean-props`,
  `prefer-explicit-variants`).
- **Prop drilling and forwarding** (AGENTS.md "Compose; don't drill"): a
  component taking props only to pass them to a child should take `children`
  or slots instead. The type is `ComponentChildren` from `preact`.
- **A parameter that selects behaviour means two units.** `save(mode)` is two functions.
- `children` over `renderX` props (`no-render-prop-children`).
- No `defaultProps` on function components, no `propTypes` (TypeScript covers it).
- [P] `children` can be one vnode, an array, or nothing. Use
  `toChildArray(children)` before `.length`/`.map` (`preact-no-children-length`).

## Conditional rendering [R]

```tsx
// ❌ renders "0" for a zero balance, zero cashback, or empty list length (`jsx-numeric-and-leaked-render`)
{customer.pointsBalance && <s-text>{balanceLabel}</s-text>}
{rewards.length && <RewardList rewards={rewards} />}
// ✅
{customer.pointsBalance > 0 ? <s-text>{balanceLabel}</s-text> : null}
```

In this domain, 0 points, $0 cashback, and empty reward lists are normal
states. Treat a `&&` on a number as a bug until proven otherwise.

## Lists and keys [R]

- Stable, unique `key` from data (`reward.id`). `key={index}` only when the
  list never reorders, filters, or inserts (`no-array-index-as-key`). Never
  `Math.random()`/`uid()` at render (`no-random-key`).
- A key that encodes state (`key={`${id}-${loading}`}`) remounts on purpose.
  Make sure it's on purpose.

## Events and forms [P]

Preact events are native DOM events: no synthetic event, no pooling. Use
`e.currentTarget`, typed via `TargetedEvent`.

- **Plain DOM inputs** (theme app extension): `onInput` for per-keystroke
  text. Core `onChange` fires on commit (blur/Enter), unlike React
  (`preact-prefer-oninput`). `onDblClick`, not `onDoubleClick`
  (`preact-prefer-ondblclick`).
- **`<s-*>` fields** (`s-text-field`, `s-number-field`, `s-select`…) emit both
  `input` (per keystroke) and `change` (on commit). The repo uses `onChange`.
  That's correct when the value matters only once entered. Flag `onChange`
  only when the behaviour needs per-keystroke updates: live validation, a
  character counter, enabling a submit button while typing.
- **Controlled vs uncontrolled.** A `value` with no handler that updates it is
  a dead input. Prefer `defaultValue` when the field doesn't need to be driven
  from state.
- **Button type.** A `<button>`/`<s-button>` inside a `<form>` that isn't
  meant to submit needs `type="button"`.
- `class` and `className` both work in Preact. Flag only inconsistency
  within a file.

## Polaris web components and the extension DOM [P]

- Use `<s-*>` components in UI extensions. Plain `<div>`/`<button>` don't
  render in checkout, customer-account, or admin sandboxes.
- Don't use `dangerouslySetInnerHTML` with merchant or API content. On the
  storefront (theme app extension), this is an XSS path into the merchant's site.
- Check a prop name against the component's API (Shopify Dev MCP or
  `node_modules/@shopify/ui-extensions/build/ts/surfaces/<surface>/components/*.d.ts`)
  before flagging it. The `<s-*>` JSX types come from the generated `shopify.d.ts`.

## Accessibility [R]

oxlint runs about 28 `jsx-a11y` rules as errors on plain JSX. They don't
understand `<s-*>` components, so check these by hand:

- Use the element that matches the action. Navigation is a link with `href`
  (`<s-link>`/`<s-button href>`). Actions are buttons. Never put `onClick` on
  `<s-text>`/`<s-box>`/`<div>`.
- Icon-only buttons and image-only links need an `accessibilityLabel` (or
  `aria-label` on plain DOM).
- Every form field has a `label`. A placeholder is not a label. Errors use the
  component's `error` prop, so they're announced.
- Images need alt text (`alt` / `accessibilityLabel`). Decorative icons are hidden.
- Async status (points applied, redemption failed) needs to be announced. Use
  the surface's banner/toast components, not text that silently swaps.
- Theme app extension (plain DOM): semantic HTML before ARIA, visible focus
  (`:focus-visible`, never `outline: none` with no replacement), keyboard
  handlers on custom interactive elements, and `prefers-reduced-motion` for
  animation.

## Copy (AGENTS.md "User-facing copy")

Review every string the diff adds or changes:
- Does it match the mechanism behind it?
- Is it right in every state that reaches it (first run vs "again", zero
  balance)?
- Do action labels describe what happens now?
- Strings go through the extension's existing i18n mechanism
  (`i18n.translate` / `shopify.i18n` plus `locales/*.json`, or the theme
  extension's locale bundle). Hardcoded English in a shopper- or
  merchant-visible string is a should-fix. Check that new keys exist in
  `en.default.json` at least.
- Points/cashback naming follows the merchant's program name (`[PROM-91]`
  precedent).

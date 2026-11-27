# Signals and reactivity

Source: Jovi De Croock's `preact-signals-*` skills (Preact core maintainer),
plus how this repo reads Shopify APIs. All rules are `[P]`.

## Shopify API signals (the most common signal code in this repo)

Shopify exposes many API values as signals: `shopify.cart.current`,
`shopify.locale.current`, and surface hook results like
`cost.subtotalAmount`, `order`. These need two things:

1. **Read `.value`.** Don't call it, and don't pass the signal object where a
   plain value is expected. `{cost.subtotalAmount}` renders `[object Object]`
   or the signal's text form. You want `cost.subtotalAmount.value.amount`.
2. **The read must be reactive.**
   - Checkout and customer-account entries import the surface's `/preact`
     module, which registers signals with Preact for you.
   - POS does not. Its entries must call `renderWithSignals` from
     `shared/preact.ts`. A new POS entry that calls plain `render` will show
     the cart/locale from mount time and never update. This is **blocking**.
     Check `extensions/pos-loyalty-program/src/entryPoints/**`.
   - Reading `.value` inside a `useEffect` callback or an event handler gets
     the current value but does not subscribe. That's fine for handlers. In
     an effect, the signal value must also be a dep, or read in render and
     passed in.

`shared/contexts/ShopifySurface.tsx` exists so shared code doesn't touch
Shopify modules directly. Shared code that imports
`@shopify/ui-extensions/checkout` (or another surface) is a should-fix.

## @preact/signals rules

The repo's AGENTS.md prefers signals for shared state, but app code today
uses `useState`. A PR that introduces signals into an extension should follow
the state pattern already in that extension (AGENTS.md: "follow the existing
pattern in that extension"). Raise mixing two patterns in one extension as a
should-fix to discuss, not a bug.

**Signals are not deep proxies.**
```tsx
// ❌ no notification
todos.value.push(item);
profile.value.name = 'Ada';
// ✅ assign a new reference
todos.value = [...todos.value, item];
profile.value = { ...profile.value, name: 'Ada' };
```

**Component-local signals use hooks.**
```tsx
// ❌ a new signal on every render, so state resets
function Counter() { const count = signal(0); … }
// ✅
function Counter() { const count = useSignal(0); const double = useComputed(() => count.value * 2); … }
```
Module-level `signal()` is fine for app-wide state. Tests must reset it (see testing.md).

**Truthiness.** `if (isLoading)` on a signal is always true. Use `if (isLoading.value)`.

**Conditional reads.** Only `.value` reads that actually run are tracked.
```ts
// ✅ fine: `enabled` is a signal, so the computed re-runs when it flips and then subscribes to `points`
const label = computed(() => (enabled.value ? points.value : 0));

// ❌ `isReady` is a plain variable: if it is false on the first run, `points` is never
// subscribed, and nothing re-runs the computed when `isReady` later becomes true
const label = computed(() => { if (!isReady) return 0; return points.value; });
```
Read signals before early returns that depend on non-signal values, or use
`.peek()` / `untracked()` deliberately when not tracking is intended.

**After `await`.** `.value` read after an `await` inside an effect or computed
is not tracked. Read before the `await`.

**Computeds are pure.** No signal writes, fetches, or analytics inside
`computed()`/`useComputed()`. Put writes in an action, handler, or effect.

**Batch related writes.** Several writes that form one logical update go in
`batch(() => { … })`, so subscribers don't see a half-updated state.

**Effects dispose.** A manual `effect()` returns a disposer that must run on
unmount. `useSignalEffect` handles this. Don't use `effect` to compute a
value; that's `computed`.

**Rendering choice.** `{count}` (the signal) updates the text node without
rerendering the component. `{count.value}` subscribes the component and
rerenders it. Both are valid; flag only when the PR claims a perf goal
and uses the other one. Passing a signal to a DOM attribute
(`<input value={sig}>`) works in Preact. Don't assume it works on `<s-*>`
custom elements without checking.

**`For` / `Show`.** Children don't rerender on non-signal parent variables.
Pass signals down.

**Lint.** `@preact/eslint-plugin-signals` (works with oxlint's JS plugin
support) catches `no-signal-truthiness`, `no-value-after-await`,
`no-conditional-value-read`, `no-signal-write-in-computed`, and
`no-signal-in-component-body`. If a PR adds signals at scale, suggest it once,
as a nit.

## jotai (`customer-account-loyalty` only)

Existing atoms live in `src/atoms/`. AGENTS.md forbids introducing a new state
library, so jotai appearing in any other extension is a should-fix. Inside
`customer-account-loyalty`, review atoms with the same rules:
- Derived atoms stay pure.
- Async atoms handle errors.
- Write atoms replace values instead of mutating them.

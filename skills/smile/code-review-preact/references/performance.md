# Performance

Measure before claiming. "A performance change without a number is a
refactor." Raise speed findings only with a concrete cost: N requests, a list
of size M, a KB figure. Bundle size lives in shopify-extensions.md.

## Network waterfalls (CRITICAL; the biggest real cost in extensions) [R]

```ts
// ❌ sequential when independent: 2× the latency on every checkout render
const program = await fetchProgram();
const customer = await fetchCustomer(id);
// ✅
const [program, customer] = await Promise.all([fetchProgram(), fetchCustomer(id)]);
```

- Await inside the branch that uses the value (`async-defer-await`). Check a
  cheap sync condition before awaiting a remote one
  (`async-cheap-condition-before-await`).
- `await` in a loop over cart lines, rewards, or products is N round trips
  (`async-await-in-loop`). Batch, or use `Promise.all` with a bound.
- The same request fired by several components (program data, customer)
  should come from one shared hook/context, not N fetches. Check
  `shared/hooks` and `shared/contexts` before accepting a new fetch.
- Polling needs an interval floor, a stop condition, and cleanup
  (`Earned.tsx` is the model).

## Re-renders [R]

- Don't wrap everything in `memo`/`useMemo`/`useCallback`. Flag new ones with
  no measured reason as lean findings (`no-usememo-simple-expression`).
  Preact's diff is cheap and these add code and stale-deps risk.
- `memo` is defeated by inline object/array/function props
  (`no-inline-prop-on-memo-component`). Hoist `[]`/`{}` defaults to module
  constants (`prefer-stable-empty-fallback`).
- Hoist static JSX, regexes, and `Intl.NumberFormat`/`DateTimeFormat`
  instances out of render (`rendering-hoist-jsx`, `js-hoist-regexp`).
  Formatters are expensive to construct.
- Subscribe narrowly. Pass the derived boolean or primitive a child needs, not
  the whole cart/customer object. For signals, see signals-reactivity.md.
- A context provider whose `value={{…}}` is rebuilt every render rerenders every
  consumer. Memoize the value or split the context.

## Rendering and JS [R]

- Lists over ~50 items (activity history, reward catalogs) need pagination or
  windowing.
- Lookups inside a loop over another list: build a `Map`/`Set` once
  (`js-set-map-lookups`, `js-index-maps`). O(n²) over cart lines × rewards is
  small today and grows with the merchant's catalog.
- Combine `filter().map()` chains over large arrays into one pass only when the
  array is large. Otherwise it's a nit at most.
- Theme app extension (real DOM): no layout reads (`getBoundingClientRect`,
  `offsetHeight`) in render. Animate only `transform`/`opacity`. No
  `transition: all`. Passive scroll/touch listeners. Images need `width`/`height`.

## Not applicable to Preact

Drop these React/Next rules if a source suggests them: RSC/server components,
`React.cache`, `next/dynamic`, `useTransition`/`useDeferredValue`/`<Activity>`,
React Compiler rules, `useEffectEvent`, `use()`, `useOptimistic`,
`useFormStatus`, `forwardRef` removal (React 19).

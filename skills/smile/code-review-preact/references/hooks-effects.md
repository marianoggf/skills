# Hooks, effects, async

Tags: `[P]` Preact-specific, `[R]` holds in React and Preact.
React Doctor rule names in `code` where one exists.

## The effect decision (the most-misplaced code in Preact reviews)

| What the code is doing | Right place |
|---|---|
| Value computed from props/state | Plain expression during render (`useMemo` only if measured as expensive) |
| Reaction to a click/submit/input | The event handler |
| Sync with something outside Preact (subscription, timer, listener, fetch keyed on an input) | `useEffect` with cleanup |
| Reading a Shopify API signal | Read `.value` in render (see signals-reactivity.md) |
| Shared fetch with loading/error state | The existing hook in `shared/hooks/apiRequest.ts` or a surface hook. Don't hand-roll a new one. |

## Derived state [R] `no-derived-state-effect`, `no-mirror-prop-effect`

```tsx
// ❌ one render with a stale value, and drift when deps lie
const [fullName, setFullName] = useState('');
useEffect(() => setFullName(`${first} ${last}`), [first, last]);

// ✅
const fullName = `${first} ${last}`;
```

The repo has this shape in `shared/surfaces/checkout/hooks/channelKey.ts`.
New code must not copy it. Also flag "reset state when a prop changes" via
an effect (`no-adjust-state-on-prop-change`): use a `key` on the child or
derive it instead.

## Event-triggered effects [R] `no-event-trigger-state`

```tsx
// ❌ a flag set in a handler, then an effect that does the work
const [submitted, setSubmitted] = useState(false);
useEffect(() => { if (submitted) void redeem(); }, [submitted]);

// ✅ do the work in the handler
const onRedeem = () => { void (async () => { await redeem(); })(); };
```

## Async in effects [R] `no-fetch-in-effect`, `no-async-effect-callback`

```tsx
// ❌ async callback (returns a promise, so cleanup is lost); setState after unmount or after a newer request
useEffect(async () => { setData(await fetchPoints(id)); }, [id]);

// ❌ IIFE with no cancellation, the common shape in this repo (programData.ts, identifiedCustomer.ts)
useEffect(() => {
  (async () => { setData(await fetchPoints(id)); })();
}, [id]);

// ✅ void-marked IIFE, abort on cleanup, ignore the stale result
useEffect(() => {
  const controller = new AbortController();
  void (async () => {
    try {
      const points = await fetchPoints(id, { signal: controller.signal });
      setData(points);
    } catch (error) {
      if (!controller.signal.aborted) setError(error);
    }
  })();
  return () => controller.abort();
}, [id]);
```

Flag as **blocking** when the effect's deps can change while a request is in
flight (a customer ID, cart contents, locale). The older response can then
land after the newer one and overwrite it. When deps are `[]` and the
component lives for the whole extension, it is a should-fix. A `let live = true`
flag (as in `cashback-account-page/src/apps/AccountPage.tsx`) is acceptable
when the request can't take a signal.

AGENTS.md rules that apply here:
- Use `void (async () => { try {…} catch {…} })()`, with one `try` inside.
- Never chain `.then()`/`.catch()`.
- Never leave an empty `catch`. A comment saying why the failure is dropped is required.

## Cleanup [R] `effect-needs-cleanup`

Every `addEventListener`, `setInterval`/`setTimeout`, `requestAnimationFrame`
loop, `MutationObserver`/`IntersectionObserver`, or subscription in an effect
returns a teardown that uses the **same function reference**:

```tsx
// ❌
useEffect(() => { window.addEventListener('resize', () => setW(innerWidth)); }, []);
// ✅
useEffect(() => {
  const onResize = () => setW(innerWidth);
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}, []);
```

Polling done right: `extensions/cashback-after-order/src/components/Earned.tsx`
(`stopped` flag). `shared/hooks/rafPolling.ts` deliberately leaves `endedRef`
set on unmount. Read its comment before flagging callers.

## Dependencies [R] `rerender-dependencies`

- Every value read inside an effect or callback that can change goes in the
  deps. `react-hooks/exhaustive-deps` is off for ~65 files in `.oxlintrc.json`
  and suppressed inline in a few more. In those files, check the deps by hand.
- Prefer primitive deps: `[customer.id]`, not `[customer]`, when only the ID is
  read. An object rebuilt each render re-fires the effect every render.
- `JSON.stringify(obj)` as a dep (18 existing sites) hides which fields matter,
  costs a serialize per render, and leaves the closure reading the stale
  `obj`. In new code, name the primitive fields. Don't ask for a rewrite of
  existing sites the diff doesn't touch.
- A new `// oxlint-disable-next-line react-hooks/exhaustive-deps` needs a
  comment saying why the omitted dep is safe. With no reason, it's a should-fix.

## State updates [R]

```tsx
// ❌ stale closure: `items`/`state` captured before an await or in a []-deps callback
setItems([...items, x]);
setState({ ...state, loading: false }); // after await, as in shared/hooks/programData.ts
// ✅ functional update
setItems(current => [...current, x]);

// ❌ expensive initializer runs every render (`rerender-lazy-state-init`)
const [index] = useState(buildIndex(rewards));
// ✅
const [index] = useState(() => buildIndex(rewards));

// ❌ mutate then set (same reference, so no rerender) (`no-direct-state-mutation`)
items.push(x); setItems(items);
```

Several `setState` calls in a row from one event are batched. Cascading
effects that each set state from the previous one (`no-cascading-set-state`,
`no-effect-chain`) mean extra renders and are usually derived state in
disguise.

## Rules of hooks [R]

- Call hooks unconditionally at the top level. oxlint `rules-of-hooks` is an
  error, so this is usually caught. Check custom hooks called inside
  loops or `.map`.
- [P] Import hooks from `preact/hooks` (or the surface's
  `@shopify/ui-extensions/*/preact`), never `react` (`preact-no-react-hooks-import`).
  Two copies of Preact give `__H` undefined crashes.
- A custom hook named `use*` that calls no hooks is a plain function. Rename
  it. The repo's naming rule also applies: say what it returns, e.g.
  `customerPointsBalance`, not `useData`.

## Refs [R] `no-ref-current-in-render`

Reading or writing `ref.current` during render is unpredictable. Use refs
for values that change but must not rerender (latest callback, timers), and
read them in handlers and effects.

## Side effects in render [R] `no-set-state-in-render`

`setState`, analytics `publish`, listener registration, or a fetch in the
component body run on every render. `shared/hooks/smileAnalytics.ts`
registers listeners during render on purpose; its cleanup lives in an
effect. Don't let new code copy that without the same reasoning.

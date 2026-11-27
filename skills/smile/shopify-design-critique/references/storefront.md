# Storefront rules: theme app extensions

Applies to app blocks and app embeds rendered in an Online Store 2.0 theme:
cart page, cart drawer, product page, account page, floating launchers.

Researched 2026-10-16. Re-open a URL before quoting a rule as a rejection reason.

Sections:
1. Placement and block type
2. Theme integration (colour, type, layout)
3. Merchant settings and the theme editor
4. Cart, prices and discounts
5. Shopper-facing copy
6. Accessibility
7. Motion
8. Performance
9. Trust, branding and dark patterns
10. Platform limits
11. Known conflicts in Shopify's docs

Short names for sources used below:
- TAE-UX: https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/ux
- TAE-CONFIG: https://shopify.dev/docs/apps/build/online-store/theme-app-extensions/configuration
- BFS: https://shopify.dev/docs/apps/launch/built-for-shopify/requirements
- APP-REQ: https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements
- APP-BP: https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices
- A11Y: https://shopify.dev/docs/storefronts/themes/best-practices/accessibility
- THEME-REQ: https://shopify.dev/docs/storefronts/themes/store/requirements
- PERF-APP: https://shopify.dev/docs/apps/build/performance/storefront
- PERF-THEME: https://shopify.dev/docs/storefronts/themes/best-practices/performance
- DISCOUNTS: https://shopify.dev/docs/storefronts/themes/pricing-payments/discounts
- SETTINGS: https://shopify.dev/docs/storefronts/themes/architecture/settings/input-settings

---

## 1. Placement and block type

- [BFS 3.2.1] Storefront UI must be built as a theme app extension, so
  uninstalling the app removes it. (BFS)
- [BFS 3.2.2] The app must not add, remove or edit the merchant's theme
  files. (BFS) Injecting markup into the theme's DOM at runtime is not
  editing files, but it is fragile; see section 2.
- [APP-STORE 5.1.1] Theme changes go through theme app extensions only.
  (APP-REQ)
- [APP-STORE 5.1.2] The widget renders without errors in the theme editor and
  the online store. (APP-REQ) Check the theme editor preview, where
  `Shopify.designMode` is true and the cart may be empty.
- [REC] App block: content placed inside a section's layout (`target:
  section`). App embed: floating or global UI (`target: head` or `body`),
  off by default, merchant turns it on in Theme settings > App embeds.
  (TAE-CONFIG)
- [REC] Use an app embed so scripts load only on the pages that need them,
  rather than everywhere. (PERF-APP) An embed that runs on every page should
  return early on pages where it renders nothing.
- [REC] Floating embed UI must not cover page content. (TAE-CONFIG build
  page) Check it against the store's other launchers (chat, rewards) and the
  mobile sticky add-to-cart bar.
- Fact: blocks cannot render on checkout step pages. (TAE-CONFIG)
- Fact: Dawn's cart page footer (`sections/main-cart-footer.liquid`) accepts
  `@app` blocks. Dawn's cart drawer does not (no schema, no `@app` loop), and
  Shopify has no cart drawer target. A drawer widget therefore needs an app
  embed plus script that finds the drawer at runtime. Judge how it finds the
  drawer: hardcoded Dawn class names fail on other themes; a fallback chain
  and a "do nothing" path when no drawer is found is the safe design.
  Whether Horizon's drawer accepts app blocks is not verified.
- [REC] Merchants switching themes must turn embeds on again. Onboarding
  should say so. (help.shopify.com/en/manual/online-store/themes/customizing-themes/apps)
- [APP-STORE 5.1.3] Detailed setup instructions for blocks and embeds, with a
  deep link strongly recommended. (APP-REQ)

## 2. Theme integration (colour, type, layout)

The strongest Shopify statement: "App blocks should inherit theme styling such
as typography and colors" and be built "responsively to the size of the
section they sit in". (TAE-UX) BFS 5.14.3 (subscription apps) makes it a hard
rule for that category: UI "must automatically match the color palette, font,
font-size, and font weight of the store's current theme by default". Use it as
the bar for any storefront widget.

Checks:
- [REC] Colours come from the context: `currentColor`, `inherit`,
  `color-mix(in srgb, currentColor N%, transparent)`, or values read from the
  computed style of the surrounding theme element. Hardcoded brand colours
  (other than for error/success states) are a finding.
- [REC] Theme CSS variables are not an API. Dawn defines colours as RGB
  triplets (`rgb(var(--color-foreground))`); Horizon defines full colour
  values (`var(--color-foreground)`, with `--color-foreground-rgb`). Code that
  assumes one breaks on the other. Any theme variable needs a fallback:
  `var(--x, currentColor)`.
- Fact: "Color scheme settings aren't supported in app blocks." (SETTINGS) An
  app block cannot offer the theme's scheme picker. An unset `color` setting
  returns `blank`; treat blank as "inherit", not as a hardcoded default.
- [REC] Fonts: `font: inherit` or `font-family: inherit`. No web fonts loaded
  by the app. (Theme Store bans custom fonts for themes, THEME-REQ.)
- [REC] Units: Dawn sets the root font size to 62.5%, so `1rem` is 10 px
  there, while Horizon's `1rem` is 16 px. App CSS in `rem` changes size from
  theme to theme. Prefer `em`, inherited sizes, or px for small fixed parts.
- [REC] Dark colour schemes: the widget's text, borders, fills and focus ring
  must stay visible on a dark background. A cart drawer often uses a
  different scheme from the page (`color-{{ settings.cart_color_scheme }}` in
  Dawn).
- [REC] Layout responds to the container, not the viewport. Test in a narrow
  cart drawer (about 360 to 420 px) and a wide cart page column. Container
  queries or intrinsic layouts beat viewport media queries here.
- [REC] Styles are namespaced (a prefix or BEM block) and never restyle theme
  elements globally (`button`, `input`, `.price`). No `!important` or ID
  selectors needed to win; if they are, the CSS is fighting the theme.
- [BFS 4.1.2, admin wording, apply to storefront] No horizontal page scroll
  on mobile; multi-column layouts stack on small screens.
- [REC] Reserve space for content that loads late (`min-height`) so the cart
  does not jump. (PERF-THEME)

## 3. Merchant settings and the theme editor

- [REC] Block `name` under 25 characters; do not put the app name in it.
  (TAE-CONFIG)
- [REC] "Don't clutter the theme editor with configurable settings." Keep
  settings to visual ones, especially for embeds, which share one panel.
  (TAE-UX)
- [REC] Merchants can add, remove, reposition, configure and preview a block
  before publishing; for embeds, activate, deactivate, configure, preview.
  (TAE-UX)
- Fact: every input setting needs a `label`; `info` is optional. (SETTINGS)
- [REC] Use `enabled_on` or `disabled_on` (not both) to keep a block to the
  templates it works on, for example the cart template. (TAE-CONFIG)
- [REC] `available_if` with an app-data metafield hides the block when the
  feature is off. Prefer this over rendering an empty wrapper.
- [REC] If the feature is configured in the app admin (on/off, copy), the
  theme editor block should not duplicate those settings.

## 4. Cart, prices and discounts

- [REC] Show discounts in two places: on the line items and in the order
  summary. A cart-wide discount sits between subtotal and total. (DISCOUNTS)
- [REC] Strike through the original price only when it is higher than the
  final price. (DISCOUNTS)
- [REC] After the widget changes the cart (applies a code, adds a reward
  product), the theme's totals, line items and discount lines must update
  too, or the page must reload them. A widget that says "Applied" while the
  theme subtotal still shows the old price is a High finding. Prefer the
  Section Rendering API (`sections` parameter on `/cart/*.js`, up to 5
  sections, handle `null` for failed ones) over a full page reload.
  (https://shopify.dev/docs/api/ajax/section-rendering)
- Fact: `/cart/update.js` accepts `{ discount: 'CODE' }` (comma-separated for
  several, empty string removes all). The Liquid docs say manual codes apply
  only at checkout. Which wins for a "redeem as code" widget needs a live
  test; the review should state what was observed.
  (https://shopify.dev/docs/api/ajax/reference/cart)
- [REC] When a code cannot combine with the discounts already in the cart,
  say so in plain words and say what the shopper can do (keep the code for
  another order, remove the other discount). Do not show a reward as applied
  when Shopify rejected it.
- [THEME-REQ, host bar] Cart shows per-item and order-level discount
  amounts; changing quantity refreshes all lines so totals stay accurate.
- [REC] Money comes from Shopify formatting (`money` filters, or the shop's
  `money_format` in JS), in the cart's presentment currency. Hand-built "$"
  strings break in other currencies and locales.
- [APP-STORE 1.1.9] No pre-selected optional charges; optional charges are
  off by default, itemised and disclosed. (APP-REQ, APP-BP)
- [REC] Redeeming points is optional: the checkout UX guide's own example
  marks a "Redeem points" field as optional. The widget must never block the
  path to Check out. (https://shopify.dev/docs/apps/build/checkout/ux-for-checkout)
- [REC, inferred] The widget sits above or near the Check out button. In a
  drawer, an expanded panel must not push Check out out of view; cap its
  height or scroll inside it.

## 5. Shopper-facing copy

- [REC] Every shopper string goes through locale files (`{{ 'key' | t }}` or
  the extension's locale JSON). Storefront strings cannot be edited by
  merchants, so hardcoded English is a finding for non-English stores.
  (TAE-CONFIG)
- [ENFORCED] Max 100 locale files, 15 KB each. (TAE-CONFIG)
- [REC] Copy represents the merchant, not the app: "Redeem points", not
  "Redeem Smile points". (Customer account UX guide, applied to storefront:
  https://shopify.dev/docs/apps/build/customer-accounts/ux)
- [REC] Sentence case for headings and buttons; plain language at about a
  US grade 7 reading level; start actions with a verb; one word per concept
  across the flow; no exclamation marks; use contractions; numerals with
  thousands separators. (https://shopify.dev/docs/apps/design/content and
  /content/grammar-and-mechanics; written for admin, the closest Shopify has
  for shopper copy)
- [REC] Errors say what happened and what to do next, and avoid "invalid",
  "forbidden", "fatal" and raw error codes. (https://shopify.dev/docs/apps/design/user-experience/alerts)
- [REC] Long translations fit: check German and French in the narrowest
  container. Truncate with an ellipsis only where the full text is
  available another way.

## 6. Accessibility

Shopify holds themes to WCAG 2.1 AA in practice (Theme Store: Lighthouse
accessibility average of at least 90). An app block that falls below the host
theme makes the store fail. Cite WCAG criteria for failures.

- [WCAG 1.4.3] Text contrast at least 4.5:1; 3:1 for text at 24 px regular or
  18.5 px bold and up. Muted or grey text made with `color-mix` or opacity
  must be measured on the real background. (A11Y)
- [WCAG 1.4.11] Icons, input borders, focus rings and control boundaries at
  least 3:1. (A11Y)
- [WCAG 1.4.1] Colour is not the only signal: errors and applied states also
  use an icon or text. (A11Y)
- [WCAG 2.5.8, 2.2 AA] Pointer targets at least 24 x 24 CSS px (Theme Store
  uses the same floor). [REC] 44 x 44 px for primary controls: buttons,
  steppers, close buttons, option controls. (A11Y)
- [WCAG 2.1.1, 2.4.7] Everything works by keyboard, with a visible focus
  indicator that meets 3:1. No content only on hover. (A11Y)
- [WCAG 2.4.11, 2.2 AA] A focused element is not hidden behind a sticky
  drawer footer or a floating launcher.
- [WCAG 4.1.2] Every control has an accessible name, role and state.
  Disclosure buttons use `aria-expanded` and `aria-controls`. Icon-only
  buttons (+, -, close) have a translated `aria-label`. Sliders expose value
  text people understand ("200 points, $2.00 off"), not only a number.
- [WCAG 4.1.3] Status changes (applying, applied, error, balance changed) are
  announced through a live region (`role="status"` / `aria-live="polite"`, or
  `role="alert"` for errors) that exists in the DOM before the message is
  written. (A11Y; Dawn uses the same pattern)
- [REC] After an action replaces or removes the focused control (Apply
  becomes Applied), move focus somewhere sensible instead of dropping it to
  `body`.
- [REC] Drawers and modals: focus moves in on open, stays in while open, Esc
  closes and returns focus to the launcher. A widget inside the theme's
  drawer must not break the theme's focus trap (for example by rendering
  outside it or adding focusable elements after the trap's last element). (A11Y)
- [WCAG 1.3.1] Headings in order; do not add an `h1`/`h2` inside a cart
  drawer that already has its heading. Lists are lists.
- [WCAG 1.4.10, 1.4.4] Works at 320 px wide and at 200% zoom without losing
  content or the Check out button.
- [REC] `tabindex` only `0` or `-1`; no `autofocus`. (A11Y)
- [REC] Sale and regular prices are distinguishable for screen readers, not
  only by strike-through styling. (A11Y)

## 7. Motion

- [REC] Animate `transform` and `opacity` only (or grid-template-rows for
  height), never `transition: all`. (PERF-THEME)
- [WCAG 2.3.3 is AAA, so REC] Honour `prefers-reduced-motion`: drop or
  shorten non-essential transitions. Shopify only states this for media, so
  a missing reduced-motion variant is a Low finding, not a failure.
- [REC] State changes are not carried by motion alone; the end state is
  readable without the animation.
- [BFS 4.3.x, admin wording] Attention-grabbing animation only in response to
  a user action. No pulsing or bouncing to draw the eye.

## 8. Performance

- [BFS 2.2.1] The app must not lower the storefront Lighthouse performance
  score by more than 10 points. Mobile, weighted Home 17%, Product 40%,
  Collection 43%, measured before and after install on a clean supported
  theme. Run each URL at least 3 times and take the median; single runs vary
  by 5 to 10 points. (BFS, PERF-APP,
  https://shopify.dev/docs/storefronts/themes/best-practices/performance/testing-for-performance)
  Note: the cart page is not in the weighted set, but an app embed that loads
  everywhere is.
- [REC] Assets from the extension `assets/` folder (Shopify CDN), referenced
  through the schema `javascript`/`stylesheet` or `asset_url`. Schema JS loads
  `async`. (PERF-APP, TAE-CONFIG)
- [REC, "suggested"] Compressed CSS referenced from the schema under 100 KB,
  JS under 10 KB. (TAE-CONFIG)
- [REC] No render-blocking scripts; `defer` non-critical work; build drawer
  or dialog DOM only when first opened; debounce handlers, passive listeners;
  `width`/`height` on images. (PERF-THEME)
- [REC] Network calls show a loading state when the wait is noticeable (about
  500 ms) and time out with an error message; a spinner on its own has no
  timeout. (https://shopify.dev/docs/api/app-home/web-components/feedback-and-status-indicators/spinner)

## 9. Trust, branding and dark patterns

- [APP-STORE 5.1.4] App branding on storefront only where customers interact
  with the branded element; otherwise standard attribution, at most 24 x 24 px.
  Loyalty programs are named as a case where the program name may show.
  (APP-REQ, APP-BP)
- [APP-BP] Never ask for app reviews or ratings, or promote other apps, in
  storefront UI.
- [APP-STORE / THEME-REQ] No fake urgency or scarcity: no fictitious
  countdowns, stock levels or viewer counts.
- [REC] Do not pre-select a reward or auto-apply a redemption that spends the
  shopper's points without a clear action from them.
- [REC] Points cost, resulting discount and what happens to the points if the
  code is not used should be visible before the shopper confirms.

## 10. Platform limits

All [ENFORCED] unless marked, from TAE-CONFIG. Exceeding them fails deploy.

| Item | Limit |
|---|---|
| All extension files | 10 MB |
| Blocks per extension | 30 |
| Liquid across all files | 100 KB |
| Locale files | 100 |
| Each locale file | 15 KB |
| Schema CSS (compressed) | 100 KB, suggested only |
| Schema JS (compressed) | 10 KB, suggested only |

JSON files cannot contain comments or trailing commas. `shopify app build`
runs Theme Check against the extension.

## 11. Known conflicts in Shopify's docs

- Touch targets: 44 x 44 (accessibility page), 24 x 24 (Theme Store), 48 x 48
  (theme performance page). Use 24 as the failure floor and 44 as the target
  for primary controls.
- WCAG version: Shopify's pages mix 2.0 and 2.1. Review against 2.2 AA and say
  which criteria are 2.2-only (2.4.11, 2.5.8).
- Rule numbers: BFS and App Store requirements number rules differently (BFS
  5.1.1 is a script-tag ban for ads and analytics apps; App Store 5.1.1 is
  "use theme app extensions"). Always cite the URL with the number.
- Manual discount codes in cart: see section 4.

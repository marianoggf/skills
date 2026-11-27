# Checkout, thank you, order status and customer account UI extensions

Researched 2026-10-16. Re-open a URL before quoting a rule as a rejection reason.

Sources:
- CHECKOUT-UX: https://shopify.dev/docs/apps/build/checkout/ux-for-checkout
- CHECKOUT-API: https://shopify.dev/docs/api/checkout-ui-extensions/latest
- BLOCK-TARGET: https://shopify.dev/docs/api/checkout-ui-extensions/latest/targets/checkout/block
- APPLYING: https://shopify.dev/docs/apps/build/checkout/extension-performance/applying-changes
- PRE-PURCHASE: https://shopify.dev/docs/apps/build/checkout/product-offers/ux-for-pre-purchase-product-offers
- POST-PURCHASE: https://shopify.dev/docs/apps/build/checkout/product-offers/ux-for-post-purchase-product-offers
- ANNOUNCEMENT: https://shopify.dev/docs/apps/build/checkout/thank-you-order-status/ux-for-announcement-bar
- ACCOUNTS-UX: https://shopify.dev/docs/apps/build/customer-accounts/ux
- ACCOUNTS-PLACEMENT: https://shopify.dev/docs/apps/build/customer-accounts/extension-placement
- APP-REQ: https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements
- APP-BP: https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices
- REJECTIONS: https://shopify.dev/docs/apps/build/discounts/discount-rejections

## 1. Components and branding

- Fact: UI uses Shopify's components (`s-*` web components or the UI
  extension components). They inherit the merchant's branding and "the CSS
  cannot be altered or overridden". (CHECKOUT-API) A finding here is about
  using the wrong component or fighting the layout, not about colours.
- [REC] Use secondary buttons for offers and optional actions. Primary is for
  progress actions such as "Pay now". (PRE-PURCHASE)
- [APP-STORE 5.6.2, 5.6.3] Do not promote the app or ask for reviews in
  checkout. (APP-REQ)
- [REC] Customer accounts: do not expose the app's brand, no "Supported by"
  text; copy represents the merchant. (ACCOUNTS-UX)

## 2. Placement

- [REC] Merchants place block extensions in the checkout editor; do not
  assume what surrounds the block. Set `default_placement` and test the other
  supported locations. Some are conditional: `ORDER_SUMMARY4` appears below
  Pay on mobile only on one-page checkout; the order summary is collapsed on
  mobile. (BLOCK-TARGET, PRE-PURCHASE)
- Fact: the `block` target lists a loyalty use case: points balance and
  points this order earns. (BLOCK-TARGET)
- [REC] Show components only when customers need them. (CHECKOUT-UX)
- [REC] Customer accounts: do not force an extension onto a page where it
  does not fit; build a full-page extension instead. Wrap full pages in Page.
  (ACCOUNTS-PLACEMENT)
- [ENFORCED] Up to 3 extensions per block target location; bundle at most
  64 KB (128 KB for full-page customer account extensions). (CHECKOUT-API)
- Fact: Information, Shipping and Payment step targets need Shopify Plus.

## 3. Content

- [REC] Make it clear when something costs money. Explain why personal data
  is requested. Mark optional fields as optional; the guide's own example is
  a "Redeem points" field marked optional. (CHECKOUT-UX)
- [REC] Localize every string (post-purchase does not support localization).
  (CHECKOUT-UX)
- [REC] Customer account status names: one to three words, sentence case.
  (ACCOUNTS-UX)
- [APP-STORE 5.6.4, 5.8.3] Product name, image and price match the store.
- [APP-STORE 5.8.x] Post-purchase: preset accept and decline labels, price
  under the title, strike-through original price, no exclamation marks in the
  callout, nothing that makes the offer feel compulsory. (POST-PURCHASE)
- [REC] Discount rejection messages name the code and the reason, and are
  localized. Only automatic discounts support them. (REJECTIONS)

## 4. States and behaviour

- [REC] Network calls under one second; render a skeleton first so checkout
  is not blocked. Post-purchase: two seconds or less. (APP-BP, POST-PURCHASE)
- [REC] Skeletons match the final content's size to avoid layout shift.
  Banner only for errors. No success banner after adding an item; the order
  summary is the confirmation. (PRE-PURCHASE)
- [REC] Customer accounts: errors in a banner with `critical` or `warning`
  tone that says what went wrong and how to fix it. "Don't use toasts for
  error messages." (ACCOUNTS-UX)
- [REC] Apply changes only on clear buyer intent; debounce input (example:
  500 ms); never write during render; check `shopify.instructions`
  (`canUpdateNote`, `canSetCartMetafields`, `canAddCartLine`) before writing;
  retry only on network errors. (APPLYING)
- [REC] The extension must work with none of its settings set. (CHECKOUT-API)
- [REC] Test mobile and desktop, guest and Shop Pay, physical, digital and
  discounted products, ship and pickup. (CHECKOUT-UX)

## 5. Trust

- [APP-STORE 1.1.9, 5.6.5] No pre-selected optional charges; explicit buyer
  consent. (APP-REQ)
- [APP-STORE 5.6.6] No countdown timers.
- [APP-STORE 5.6.8, 5.6.9] Do not collect data already in checkout fields or
  ask for payment information.
- [REC] Announcement bar: only for content that needs immediate attention;
  loyalty information and enrollment are listed uses; let merchants edit the
  copy. (ANNOUNCEMENT)

## 6. Accessibility

Shopify's components handle most of it. Still check:
- [WCAG 4.1.2] Icon-only buttons have an `accessibilityLabel`; images have
  alt text.
- [WCAG 4.1.3] Async results are announced (components with live regions,
  or a banner that appears in place).
- [WCAG 1.4.1] Do not rely on a tone colour alone.
- [WCAG 3.3.1] Field errors name the field and the fix.

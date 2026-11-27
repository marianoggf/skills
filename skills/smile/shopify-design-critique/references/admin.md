# Embedded admin (App Home), admin UI extensions and POS

Researched 2026-10-16. Re-open a URL before quoting a rule as a rejection reason.

Sources:
- BFS: https://shopify.dev/docs/apps/launch/built-for-shopify/requirements
- DESIGN: https://shopify.dev/docs/apps/design (subpages /layout, /app-structure,
  /visual-design, /content, /content/voice-and-tone,
  /content/grammar-and-mechanics, /user-experience/alerts)
- BUTTON: https://shopify.dev/docs/api/app-home/polaris-web-components/actions/button
- BANNER: https://shopify.dev/docs/api/app-home/polaris-web-components/feedback-and-status-indicators/banner
- SPINNER: https://shopify.dev/docs/api/app-home/web-components/feedback-and-status-indicators/spinner
- EMPTY: https://shopify.dev/docs/api/app-home/latest/patterns/compositions/empty-state
- APP-BP: https://shopify.dev/docs/apps/launch/shopify-app-store/best-practices

## 1. Look and structure

- [BFS 4.1.1] Match the admin: cards, Polaris-style buttons, sans-serif body
  text at admin size, admin spacing, consistent icons; sub-pages have a back
  button to the parent. Rejection triggers: non-admin button styles, body text
  much bigger or smaller, serif or script fonts, no back button.
- [BFS 4.1.2] Responsive, no horizontal page scroll on mobile, columns stack.
- [BFS 4.1.3] App name does not truncate in the nav.
- [BFS 4.1.4] `s-app-nav`, no emojis in nav, sub-pages highlight the parent.
- [BFS 4.1.5] Contextual save bar for forms; no leaving with unsaved changes
  without Save or Discard.
- [BFS 4.1.6] Modals use `s-modal` with heading and `primary-action` /
  `secondary-actions` slots.
- [REC] 4 px spacing grid; stack components for spacing; text in cards, not on
  the page background; a card has at most one primary action; no primary
  buttons in tables. (DESIGN /layout)
- [REC] Admin blocks under 600 px tall; action extensions under 1200 px with
  at most two pagination steps; no promotions or review requests in admin UI
  extensions. (DESIGN /app-structure)
- [REC] Minimum text: 13 px for headings, body and controls; 12 px for
  captions. (DESIGN /visual-design)

## 2. Content

- [BFS 4.2.1] Clear, correct language; labels have enough context.
- [REC] Sentence case for headings, buttons, card titles. Grade 7 reading
  level. Verbs first on buttons. One term per concept. No periods in single
  sentences of UI copy; at most one exclamation mark per page; contractions;
  "and" not "&"; numerals with separators; currency code after the amount
  ("$10,000 USD"); "Dec 11, 2024"; "10:30 am". (DESIGN /content)
- [REC] Do not state how merchants feel; do not call simple steps "successes";
  do not promise outcomes. (DESIGN /voice-and-tone)
- [BFS 4.2.2] Onboarding is short, findable, completes, can be dismissed, and
  justifies data requests. [BFS 4.2.3] Home shows whether the app (including
  its theme blocks and embeds, via `app.extensions()`) is set up and working.
- [BFS 4.2.6] Visual customization has a real-time preview.

## 3. Buttons, feedback and states

- [BFS 4.2.5] In a button group, the most likely next action is most
  prominent. [REC] One primary per context; `tone="critical"` only for hard to
  undo destructive actions; icon-only buttons need a label; use `loading` for
  async actions. (BUTTON)
- [BFS 4.2.4] Errors are red, say how to fix the problem, sit next to the
  field, do not auto-dismiss, and do not show before the merchant interacts.
  [REC] Validate on blur, not while typing. (DESIGN /alerts)
- [REC] Banners: short, one message, CTA for info/warning/critical,
  dismissible unless action is required, never stacked, do not reappear in
  the session after dismissal. Toasts: three words or fewer, success only.
  (BANNER, DESIGN /alerts)
- [REC] Empty states name the cause and give the next step; "nothing yet" and
  "no filter match" are different. (EMPTY)
- [REC] Spinners only for waits over about 500 ms, inside the thing loading,
  with an accessibility label and your own timeout. (SPINNER)

## 4. Colour and trust

- [REC] Text neutral; green only for positive status; yellow for attention;
  red only for errors and destructive actions; contrast at least 4.5:1;
  never colour alone. (DESIGN /visual-design)
- [BFS 4.3.1 to 4.3.7] No false claims; no pressure (countdowns, guilt CTAs,
  rewards for 5-star reviews); no unsolicited modals on load; attention
  animation only after a merchant action; do not impersonate Shopify (no
  Sidekick icon or "magic purple" for AI); promotions dismissible; plan-gated
  features shown disabled and labelled.
- [APP-BP] Works in the Shopify mobile app: App Bridge, session tokens, no
  reliance on third-party cookies or local storage, works in incognito.

## 5. Performance (admin)

- [BFS 2.1.1 to 2.1.3] At the 75th percentile over 28 days (at least 100
  calls per metric): LCP 2.5 s or less, CLS 0.1 or less, INP 200 ms or less.
  Needs the latest App Bridge.

## 6. POS

No POS-specific design guide was found in this research. Apply the
component, content and state rules above, and say in the report that POS
guidance was not verified.

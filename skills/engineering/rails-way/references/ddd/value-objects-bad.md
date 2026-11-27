# Value Objects — ANTI-PATTERN Reference (smile-core)

This is the verified anti-pattern reference for the DDD topic **Value Objects** in smile-core. Each example below is a domain concept that is a textbook small, focused, attribute-defined value — a color, a status token, a discount, a notification, a points balance, an email recipient — yet is modeled in smile-core as bare primitives, untyped hashes, or copy-pasted formatting instead of a single immutable, attribute-equal value type. Every example was adversarially reviewed against the actual code in both repos and against the fizzy "good" baseline; fizzy is the clean contrast in each case, not a co-offender.

## Violation signals

- **Primitive obsession**: a domain value (color, preset, discount, recipient) carried as a bare `String`/`Integer`/`Hash` instead of a small value type.
- **The same little computation duplicated**: identical preset->color branches, discount-type branches, or `points_balance_formatted` re-implemented across several models/operations/jobs instead of living in one shared value type.
- **No attribute equality / no single source of truth**: you compare raw strings with `==`, palette literals are re-declared as constants in 4+ models, vocabulary constants are duplicated across files — there is nothing interchangeable to pass around.
- **Drift between copies**: the same domain value renders differently depending on which copy you hit (`1000 points` vs `1,000 points`), the recipient hash flips key order and conditionally includes a key — or one copy treats a stored amount as dollars while another maps it into a cents column.
- **Untyped bags of args**: a cohesive value smeared across positional primitives plus a mutable, defaulting `{}` hash whose expected keys are tacit knowledge.
- **Storage artifacts leaking**: code must `.strip` whitespace off a raw `character(7)` column because there is no value type to hide the storage representation.

## Model examples

### Example 1: `Color` as raw hex strings with `FONT_COLOR_*` constants duplicated across 4 models

**Refs:** `app/models/launcher.rb:17-18`, `app/models/panel_header.rb:21-22`, `app/models/customer_notification_theme.rb:21-22`, `app/models/display_setting.rb:38-39`; account defaults `app/models/account.rb:470-475`; `structure.sql:2768-2769,8334`

```ruby
# launcher.rb
FONT_COLOR_WHITE = "#FFFFFF".freeze
FONT_COLOR_BLACK = "#000000".freeze

# panel_header.rb
FONT_COLOR_WHITE = "#FFFFFF".freeze
FONT_COLOR_BLACK = "#000000".freeze

# customer_notification_theme.rb
FONT_COLOR_WHITE = "#FFFFFF".freeze
FONT_COLOR_BLACK = "#000000".freeze

# display_setting.rb
FONT_COLOR_WHITE = "#FFFFFF".freeze
FONT_COLOR_BLACK = "#000000".freeze

# account.rb
def default_primary_color; "#000000"; end
def default_secondary_color; "#FFFFFF"; end
```

**Why this violates the principle:** A color is the textbook small, focused value concept, yet smile-core models it as a bare hex `String` everywhere. The literal palette (`#FFFFFF` / `#000000` / `#6568FE` / `#FFC400`) is duplicated as constants in four separate models (launcher, panel_header, customer_notification_theme, display_setting) and as inline defaults in account, and even re-encoded into DB CHECK constraints (`structure.sql:8334` `ARRAY['#000000','#FFFFFF']`). There is no `Color` type: no attribute-based equality (you compare raw strings), no shared focused concept, and the same "what is white/black" knowledge is restated 5+ times. This is primitive obsession plus the same little fact duplicated instead of a shared value type. The `display_setting#customized_primary_color` even has to `.strip` whitespace off a `character(7)` column because the raw string leaks storage artifacts a value object would have hidden.

**Why fizzy's version doesn't excuse this:** fizzy defines exactly one `Color = Struct.new(:name, :value)` with a single frozen `COLORS` pool and `Color.for_value` to rehydrate it (`app/models/color.rb`), so "a color" has attribute equality and lives in one place; smile-core never created that type, scattering raw hex literals and re-declaring `FONT_COLOR_WHITE`/`BLACK` in four models, which fizzy's one-struct approach specifically avoids.

**What good would look like:** Introduce a `Color` value object (`Struct`/`Data.define` wrapping the hex/preset) with a single frozen palette and attribute equality; store the primitive in the column but project the `Color` on read, replacing the duplicated `FONT_COLOR_*` constants and per-model `#fff`/`#000` literals.

### Example 2: `color_preset` string compared inline instead of a preset value token

**Refs:** `app/models/launcher.rb:82-87`, `app/models/panel_header.rb:56-62`, `app/models/display_setting.rb:67-71`; constants `COLOR_PRESET_PRIMARY`/`SECONDARY` duplicated `panel_header.rb:18-19`, `customer_notification_theme.rb:20-21`

```ruby
# launcher.rb
def color
  if color_preset == PRIMARY_COLOR
    account.display_setting.primary_color
  else
    account.display_setting.secondary_color
  end
end

# panel_header.rb
def banner_color
  if banner_color_preset == COLOR_PRESET_PRIMARY
    account.display_setting.primary_color
  else
    account.display_setting.secondary_color
  end
end

# display_setting.rb
def color_lookup_from_preset(preset)
  if preset == COLOR_PRESET_PRIMARY
    primary_color
  else
    secondary_color
  end
end
```

**Why this violates the principle:** A color preset is a closed-vocabulary status token (`primary`/`secondary`) — precisely what a value-object wrapper is for. Instead it is a raw `String` compared with `==` against duplicated `COLOR_PRESET_PRIMARY`/`SECONDARY` constants, and the identical preset->color branch is re-implemented in launcher, panel_header and display_setting. There is no predicate-bearing value (no `preset.primary?`), no single source of the vocabulary, and the same tiny computation is copy-pasted across models.

**Why fizzy's version doesn't excuse this:** fizzy wraps closed-vocabulary tokens like `indexed_by`/`sorted_by`/`assignment_status` in `ActiveSupport::StringInquirer` (`.inquiry`) so callers say `indexed_by.closed?` on an attribute-equal value (`app/models/filter/fields.rb:36-46`); smile-core leaves the preset a bare string and re-codes the `==` branch in three models, the duplication-instead-of-value-type smell fizzy's `.inquiry` idiom removes.

**What good would look like:** Wrap the preset column in `.inquiry` (or a small `ColorPreset` value type) exposing `preset.primary?`/`preset.secondary?`, and centralize the preset->color resolution in one method so the branch isn't restated per model.

### Example 3: Points-balance-plus-label rendered as duplicated formatting across the Customer hierarchy instead of a `PointsBalance` value object

**Refs:** `app/models/customer.rb:532-538`, `app/models/customer_preview.rb:25-28`, `app/models/smile_ui_customer.rb:29-38` (chain: `CustomerPreview < SmileUiCustomer < Customer`)

```ruby
# app/models/customer.rb:532
def points_balance_formatted
  points_program = account.points_reward_program
  return nil unless points_program.present?

  pluralize(points_balance, points_program.points_label_singular, points_program.points_label_plural)
end

# app/models/smile_ui_customer.rb:29  (SmileUiCustomer < Customer)
def points_balance_delimited
  number_with_delimiter(points_balance)
end

def points_balance_formatted
  unless points_program.present? && points_program.is_enabled?
    return nil
  end
  pluralize(number_with_delimiter(points_balance), points_program.points_label_singular, points_program.points_label_plural)
end

# app/models/customer_preview.rb:25  (CustomerPreview < SmileUiCustomer)
def points_balance_formatted
  return nil unless points_program.present?
  pluralize(number_with_delimiter(points_balance), points_program.points_label_singular, points_program.points_label_plural)
end
```

**Why this violates the principle:** "A points balance rendered with its program's singular/plural label" is a tiny, focused, attribute-defined concept (a quantity + the two label words) — the textbook shape of a value object that knows how to render itself. Instead it is modeled as a raw integer (`points_balance`) plus three loose strings (`points_label_singular`/`plural`, the delimiter rule), and the same little computation is re-implemented three separate times within ONE inheritance chain (`Customer -> SmileUiCustomer -> CustomerPreview`). The duplication has already drifted: the base `Customer#points_balance_formatted` formats the raw integer with NO `number_with_delimiter`, while both subclasses pass it through `number_with_delimiter` first — so the identical domain value renders differently (`1000 points` vs `1,000 points`) depending on which subclass you hold. There is no shared type that owns the (quantity, label-pair, delimiter) value and its formatting; the concept is smeared across primitives and copy-pasted methods, which is exactly primitive obsession plus "the same little computation duplicated instead of a shared value type."

**Why fizzy's version doesn't excuse this:** fizzy does not duplicate a domain value's formatting across near-identical models; its small closed-vocabulary value concepts (status tokens via `StringInquirer` at `app/models/filter/fields.rb:36-46`, `Color` via a frozen `Struct` pool, a time `Range` via `TimeWindowParser`) are each captured ONCE as a shared, attribute-equal value type and reused, never re-derived inline in three subclasses with a divergence between them.

**What good would look like:** Introduce a small immutable `PointsBalance` value object (e.g. `Data.define(:amount, :singular_label, :plural_label)`) with a single `#to_s`/`#formatted` that owns the delimiter+pluralize rule; build it once from the points program and let all three `Customer` variants render via that one value type, eliminating the drift.

### Example 4: "A discount" (`20% off` / `$10 off`) as bare type-string + numeric column pairs, branched and re-formatted at four sites

> Note: this example spans the model and operation layers — the type-branch lives in two models and two operations. It is filed under models because the missing value type belongs on the models that own the columns.

**Refs:** `app/models/billing_coupon.rb:25-31`; `app/models/discount_link.rb:4-5, 35-41`; `app/operations/discount_links/apply.rb:68-72`; `app/operations/billing_subscriptions/sti_operations/shopify/create_app_subscription.rb:219-226`; only-one-of rule `app/contracts/billing_coupon_contract.rb:45-58`; column type `db/structure.sql:2675` (`discount_amount numeric(10,2)`)

```ruby
# app/models/billing_coupon.rb:25-31 — branch #1: currency helper, cents/100
def formatted_value
  case discount_type
  when DISCOUNT_TYPE_FIXED_AMOUNT
    number_to_currency(amount_cents_off.to_f / 100, precision: 2, strip_insignificant_zeros: true)
  when DISCOUNT_TYPE_PERCENTAGE
    number_to_percentage(percent_off, precision: 0, strip_insignificant_zeros: true)
  end
end

# app/models/discount_link.rb:35-41 — branch #2: hardcoded "$"; DISCOUNT_TYPE_* constants re-declared at :4-5
def amount_description
  if discount_type == DISCOUNT_TYPE_PERCENTAGE
    "#{discount_amount}% off"
  else
    "$#{format("%.2f", discount_amount)} off"
  end
end

# app/operations/discount_links/apply.rb:68-72 — branch #3: hand-mapping one shape onto the other
base_data.merge(
  discount_link.percentage? ?
    {percent_off: discount_link.discount_amount.to_f} :
    {amount_cents_off: discount_link.discount_amount.to_i}
)

# app/operations/billing_subscriptions/sti_operations/shopify/create_app_subscription.rb:219-226 — branch #4
def discount_value_data(coupon)
  case coupon.discount_type
  when BillingCoupon::DISCOUNT_TYPE_FIXED_AMOUNT
    {amount: coupon.amount_cents_off.to_f / 100}
  when BillingCoupon::DISCOUNT_TYPE_PERCENTAGE
    {percentage: coupon.percent_off.to_f / 100}
  end
end
```

**Why this violates the principle:** "A discount" is a value a product person would name unprompted — a kind (`20% off` or `$10 off`) plus an amount — and it is exactly the small, focused, attribute-defined concept a value object exists for. Instead it is smeared across primitives: two nullable numeric columns (`amount_cents_off`/`percent_off`) whose only-one-of invariant lives in an external contract rather than the value itself (`billing_coupon_contract.rb:45-58`), and a bare `discount_type` string whose `DISCOUNT_TYPE_*` vocabulary is re-declared per model (`discount_link.rb:4-5`). The same type-branch is then re-implemented at four sites — two models, two operations — with the formatting drifting between them (locale-aware `number_to_currency` in `BillingCoupon` vs a hardcoded `"$"` in `DiscountLink`). Worst, the copies have drifted on the **unit**: `discount_links.discount_amount` is `numeric(10,2)` (`db/structure.sql:2675`) and is rendered as *dollars* (`"$%.2f"` in `amount_description`), yet `apply.rb:71` maps that same value `.to_i` into `amount_cents_off` — the column every other site divides by 100 before display — so at most one of those two sites can be handling the unit correctly. There is no attribute equality and nothing interchangeable to pass around; each consumer re-derives the branch, the formatting, and the unit from raw columns.

**Why fizzy's version doesn't excuse this:** fizzy has no billing subdomain to compare feature-for-feature, but its posture on exactly this shape of value is uniform — a kind-plus-payload concept is captured once as an attribute-equal type (`Color` as a `Struct` with a frozen pool, `Passkey::Authenticator` via `Data.define`, closed-vocabulary tokens via `StringInquirer`) and never re-branched on a raw type string across sites. And smile-core's own billing code proves the typed-money idiom is available in-repo: `BillingSubscription` uses `monetize :amount_cents` / `:mrr_cents` (`app/models/billing_subscription.rb:177-204`) so money there is a real value object, while the discount amount is left as a bare numeric with hand-rolled cents math — a local omission, not a shared Rails idiom.

**What good would look like:** One immutable `Discount` value type (e.g. `Data.define(:kind, :amount)` with factories `Discount.percentage(20)` / `Discount.fixed(Money.new(1000))`) owning the branch, the formatting (`#to_s`), and the unit, so dollars-vs-cents confusion is unrepresentable; `BillingCoupon` and `DiscountLink` store the primitives but project the `Discount` on read, the operations pass it whole, and the four hand-written branches collapse into the type.

## Controller examples

> No verified Value Objects anti-patterns were found in the controller layer of smile-core. This matches the fizzy baseline, which observes that Value Objects do not genuinely manifest in controllers — controllers translate HTTP params into model calls and merely pass through values constructed one layer down. After the exhaustive (replenished) search, the controller layer appears genuinely clean for this topic, and no example was fabricated to fill this section.

## Job examples

### Example 1: `NotifySlackJob` passes a Slack message + attachment as loose primitives/hash

**Refs:** `app/jobs/notify_slack_job.rb:5`, `app/jobs/notify_slack_job.rb:18-19` (verified: `perform` is at line 6 and the `post` call at line 21; snippet and pattern are accurate)

```ruby
def perform(message, channels, attachments = {}, icon = nil, bot_name = nil)
  return unless SmileConfig.slack.enabled
  ...
  Array(channels).each do |channel|
    slack_client = Slack::Notifier.new(
      "https://hooks.slack.com/services/.../...",
      channel: channel,
      username: bot_name
    )
    slack_client.post(text: message, attachments: [attachments], icon_url: icon, mrkdwn: true)
```

**Why this violates the principle:** A "Slack notification" is a small cohesive value (text + attachment + icon + bot name) but it is smeared across five positional primitives, with the attachment carried as a raw, mutable `Hash` defaulting to `{}`. There is no notification value type: callers must remember positional order and the attachment hash's expected keys, the hash is mutable and not attribute-equal, and the structure is reconstructed inline at the `Slack::Notifier.post` call. This is primitive obsession — a domain value modeled as a bag of loose args + an untyped hash.

**Why fizzy's version doesn't excuse this:** This is not the GlobalID identity-reference pattern fizzy deems correct for jobs (`account_tenanted.rb`) — there is no persisted record being pointed at here, just a transient value (a message) that deserves to be a value object; fizzy's jobs stay thin precisely because the values they pass are constructed as proper types in the model layer, whereas smile-core invents an ad-hoc primitive+hash shape inside the job.

**What good would look like:** Introduce a `SlackNotification` value object (`Data.define(:message, :attachment, :icon, :bot_name)`) built by callers and consumed by the job, replacing the positional primitives and raw `attachments` hash.

### Example 2: Email recipient (`to_line`) modeled as an ad-hoc raw hash in six customer-notification jobs

**Refs:** `app/jobs/customer_notification/deliver_points_earned_notification_job.rb:38`, `app/jobs/customer_notification/deliver_birthday_notification_job.rb:31`, `app/jobs/customer_notification/deliver_points_expiry_reminder_job.rb:37`, `app/jobs/customer_notification/deliver_referral_advocate_rewarded_notification_job.rb:44`, `app/jobs/customer_notification/deliver_referral_offer_notification_job.rb:30`, `app/jobs/customer_notification/deliver_referral_friend_rewarded_notification_job.rb:42`

```ruby
# deliver_points_earned_notification_job.rb:38
  to_line: {email: customer.email, name: customer.full_name}.compact,

# deliver_referral_advocate_rewarded_notification_job.rb:44
  to_line: {name: advocate_customer.full_name, email: advocate_customer.email}.compact,

# deliver_referral_offer_notification_job.rb:30
  to_line: {email: to_email},

# deliver_referral_friend_rewarded_notification_job.rb:42
  to_line: {email: referral.receiver_customer_email},

# deliver_birthday_notification_job.rb:31
  to_line: {email: customer.email, name: customer.full_name}.compact,
```

**Why this violates the principle:** An email recipient (an email address plus an optional display name) is exactly the kind of small, focused, attribute-defined concept a Value Object should capture: two recipients with the same email+name are interchangeable, the thing has no identity of its own, and it is immutable. Instead it is reconstructed as a bare, untyped hash inline in six separate jobs feeding the same `CustomerNotifications::Render.run(to_line:)` contract. The duplication is not even uniform: the key order flips (`{email:, name:}` vs `{name:, email:}`), some call sites include `name` and `.compact` it while others omit `name` entirely (`{email: to_email}`), and the source of the email varies (`customer.email`, `advocate_customer.email`, `referral.receiver_customer_email`, a loose `to_email` param). Nothing guarantees the shape `Render` expects, validates the address, or normalizes the name — it is primitive obsession: the same little "recipient" computation duplicated across jobs instead of a shared value type.

**Why fizzy's version doesn't excuse this:** fizzy never scatters a domain value as a re-built raw hash across multiple jobs; its values are interned/constructed once as real value types (`Color` `Struct` + frozen `COLORS` pool, `Passkey::Authenticator` via `Data.define`, `StringInquirer` tokens) and merely passed through, and its job layer deliberately constructs no values at all — it does not hand-roll a different `{email:, name:}` hash literal in six places.

**What good would look like:** Introduce a tiny immutable value object, e.g. `Recipient = Data.define(:email, :name)` with a `to_line` projection (or a `Customer#to_recipient` / `Recipient.from(customer)` factory), and have every job build/pass that single value type instead of inlining a hand-ordered, conditionally-compacted hash.

> Only two job-layer examples above; no third was verified. The strongest remaining candidate — elapsed-milliseconds metric math re-derived inconsistently across several jobs — is instrumentation duplication (a Clean Code concern), not a value a product person would name, so it was not counted here and no example was fabricated to reach three.

## Takeaways

- The dominant smile-core failure for this topic is **primitive obsession**: colors, presets, discounts, Slack notifications, points balances, and email recipients are all carried as bare `String`/`Integer`/`Hash` rather than small immutable value types with attribute equality.
- The second, compounding failure is **duplication instead of a shared value type**: the same fact or computation (`FONT_COLOR_WHITE`, the preset->color branch, the discount-type branch, `points_balance_formatted`, the `{email:, name:}` recipient hash) is restated across 3-6+ sites — and has already **drifted** (`1000` vs `1,000 points`; flipped hash key order; a discount amount rendered as dollars at one site and mapped into a cents column at another).
- fizzy is the clean contrast in every case, not a co-offender: `Color` (`Struct` + frozen pool), `Passkey::Authenticator` (`Data.define`), and `StringInquirer` status tokens each capture a value concept once, with attribute equality and a single source of truth.
- The recurring fix is the same shape: define one tiny immutable value type (`Struct`/`Data.define`/`.inquiry`), store the primitive but project the value on read, and let every site build/pass that single type — eliminating the scattered literals, copy-pasted branches, and untyped hashes.

# Code Smells & Heuristics — ANTI-PATTERN Reference (smile-core)

This document is the BAD-phase counterpart to the fizzy "what good looks like" doc: it catalogs verified, adversarially-reviewed places in `smile-core` where code smells — God classes, duplication, magic literals, feature envy, shotgun surgery, and dead code carried "just in case" — are present and actionable. Every snippet below is copied from real code at the cited `file:line` refs; none are invented or padded. Each entry pairs the smell with why fizzy's idioms do not excuse it and a one-line direction for the fix.

## Violation signals

- **God class / bloated responsibility** — one model accreting many unrelated reasons to change in a single file.
- **Magic literals at the call site** — unnamed string/number sets inline instead of an intention-revealing constant.
- **Duplication / copy-paste** — the same algorithm, predicate, or orchestration body reproduced across siblings.
- **Shotgun surgery** — a single conceptual change forcing synchronized edits across many files or blocks.
- **Feature envy** — a decision made almost entirely from another object's data, but living on the wrong class.
- **Dead / transitional code** — superseded shims, endpoints, and empty deprecated classes kept in-tree behind "Removed in PR N" / "# DEPRECATED" comments.
- **Bypassed in-house abstraction** — the codebase already built the right concern, but call sites hand-roll the boilerplate anyway.
- **Parallel inheritance hierarchies** — a model's `type`/STI taxonomy mirrored by a *second* inheritance tree (operations/services/jobs) keyed off it via `safe_constantize`; adding a model subtype forces a parallel subclass in the shadow tree (often several: perform / adjust / unfulfill).
- **Middle Man** — a class or tier that mostly forwards to the object it wraps, reaching back into that object for nearly all its data (`Tree.run(model)` whose body is `model.this`, `model.that`); the behavior envies the model it delegates from.

## Model examples

### Example 1: `Account` — God class accreting unrelated responsibilities

`app/models/account.rb:1-696` (assocs 41-121; billing 349-359; currency 452-461; colors 391-403; trial 645-650; intercom 501-503)

```ruby
def has_billing_info?
  if preferred_billing_provider.nil? || preferred_billing_provider == BillingPaymentMethod::PROVIDER_STRIPE
    chargeable_billing_subscription&.billing_payment_method&.has_full_stripe_info?
  elsif preferred_billing_provider == BillingPaymentMethod::PROVIDER_SHOPIFY
    billing_payment_methods.with_type("shopify_billing").exists?
  else
    preferred_billing_provider == BillingPaymentMethod::PROVIDER_MANUAL
  end
end
# ...
def default_primary_color; "#000000"; end
def default_secondary_color; "#FFFFFF"; end
# ...
def currency_conversion_rate
  return 1 if currency_code.nil?
  Money.default_bank.get_rate("USD", currency_code) || 1
rescue Money::Currency::UnknownCurrency
  1
end
# ...
def intercom_id; super || id; end
```

Why this violates the principle: This 696-line model owns billing-provider branching, currency/FX math, brand-color defaults, Stripe customer caching, trial eligibility, Intercom identity, VIP/points labels, program status, and ~80 lines of `has_*` / `has_many` associations. These are many independent reasons to change colliding in one file — the textbook God Class smell. Feature areas that have nothing to do with each other (FX rates vs. brand colors vs. Intercom) all live inline. A handful of concerns (`Account::Billing`, `Account::EarningRules`, `Account::AppIntegrations`, `Account::PlatformIntegration`) have been extracted; the rest of the unrelated behavior stays in the class body, which is itself evidence the team knows how to split but stopped.

Why fizzy's version doesn't excuse this: fizzy keeps models narrow — `Webhook::DelinquencyTracker`, `MagicLink`, `Card::Entropic` each have one reason to change, and cross-cutting behavior is mixed in via focused concerns (`Eventable`). The fizzy doc explicitly lists "Responsibilities kept narrow" as a property of its models; Account violates it, and its own extracted concerns (`Account::Billing` and friends) show the team knows how to split but stopped. (fizzy's own `app/models/account.rb` is 56 lines composed of concerns; its largest model, `webhook/delivery.rb`, is 186 lines — a quarter of Account's size.)

What good would look like: Extract cohesive concerns/value objects (`Account::Currency`, `Account::Branding`, `Account::TrialEligibility`) so each policy lives with the data it owns and the file shrinks to associations + glue.

### Example 2: `Account` — hardcoded free-tier plan-slug array (magic strings)

`app/models/account.rb:609-615`; same set duplicated at `app/operations/accounts/calculate_order_limit_flags.rb:69-71`

```ruby
def requires_plan_upgrade_to_enable_reward_program?
  is_past_order_limit_grace_period && ["free", "free-2026-01", "starter-2023-04", "essential-2026-01", "standard-2026-01"].include?(chargeable_billing_subscription.base_plan_slug)
end

def on_smile_plus_plan?
  chargeable_billing_subscription&.base_plan_slug&.include?("plus")
end
```

Why this violates the principle: The set of "entry/free-tier" plan slugs is an inline literal array with no name, and the same conceptual list reappears (as symbols) in `Accounts::CalculateOrderLimitFlags:69-71` and across seeds. Adding or renaming a plan slug forces edits in multiple unrelated places (shotgun surgery), and the array reads as five magic strings rather than an intention-revealing `FREE_TIER_PLAN_SLUGS` constant. `on_smile_plus_plan?` likewise matches the magic substring `"plus"`.

Why fizzy's version doesn't excuse this: fizzy gives every threshold/limit an intention-revealing name referenced once (`DELINQUENCY_THRESHOLD`, `CODE_LENGTH`, `EXPIRATION_TIME`) so each policy has a single change point; this is the opposite — an unnamed literal list copied to a second call site. The fizzy baseline only blesses *named* unit literals, not repeated unnamed string sets. Notably, smile-core itself uses the named-constant idiom in the same file family (`BillingSubscriptionTemplate::TRIALABLE_SLUGS`), so the inline duplicated array is the inconsistent case, not the house style.

What good would look like: Define `FREE_TIER_PLAN_SLUGS` (and a `BillingSubscription#free_tier?` predicate) in one place and reference it everywhere instead of re-listing the slugs.

### Example 3: `ActivityRule#customer_award_conditions` / `#vip_tier_award_conditions` — duplicated feature-envy reach into `Condition` internals

`app/models/activity_rule.rb:242-259` (data owners: `app/models/condition.rb:15-17` attribute_definition; `app/models/condition/attribute_comparison.rb:1-5`)

```ruby
def customer_award_conditions
  award_conditions.select do |condition|
    condition.is_a?(Condition::AttributeComparison) &&
      condition.attribute_definition.is_a?(CustomerAttributeDefinition) &&
      # Special case: exclude the date of birth updated at condition...
      condition.attribute_definition.attribute_path != "date_of_birth_updated_at"
  end
end

def vip_tier_award_conditions
  award_conditions.select do |condition|
    condition.is_a?(Condition::AttributeComparison) &&
      condition.attribute_definition.is_a?(CustomerAttributeDefinition) &&
      condition.attribute_definition.attribute_path == "vip_tier_id"
  end
end
```

Why this violates the principle: Both selectors answer the same sub-question — "is this condition an `AttributeComparison` against a `CustomerAttributeDefinition`?" — by reaching three levels into the condition each time: its concrete class, its `attribute_definition`'s class, and that definition's `attribute_path`. That compound predicate is copy-pasted verbatim across the two methods (and a third site, `app/contracts/customized_activity_rule_condition_contract.rb:6-8`), so a change to how a "customer attribute condition" is identified forces edits in multiple spots (shotgun surgery). It is also feature envy: the decision is made almost entirely out of `Condition`'s and its `attribute_definition`'s data, yet lives on `ActivityRule`. `Condition::AttributeComparison` is an empty class body and `Condition` exposes only the raw `attribute_definition` reader — neither offers a `customer_attribute?` predicate, so the type-introspection had to be performed externally.

Why fizzy's version doesn't excuse this: Unlike fizzy's `Eventable`, where the per-type decision (`should_track_event?`, `eventable_prefix`) is a template method defined ON the object that owns the state and overridden by subtypes — so siblings never re-derive the classification from the outside — smile-core's `ActivityRule` interrogates each `Condition`'s class and its `attribute_definition`'s class/path from outside, duplicating the same three-part check instead of letting `Condition` answer "am I a customer-attribute comparison?".

What good would look like: Add a predicate to `Condition` (e.g. `customer_attribute_comparison?(path: nil)` on `Condition::AttributeComparison`, default `false` on `Condition`) so the introspection lives next to the data, then both selectors become `award_conditions.select { |c| c.customer_attribute_comparison?(...) }` with the dob-exclusion expressed once.

### Example 4: `Reward` STI tree shadowed by parallel `RewardFulfillment::Perform`/`AdjustValue` operation trees (parallel inheritance hierarchies, feature envy, middle man)

Files: model STI `app/models/reward.rb` → `reward/abstract_shopify_discount.rb` → `reward/shopify_fixed_amount_discount.rb`; shadow trees `app/operations/reward_fulfillment/perform.rb:13` (dispatch) + ~28 `perform/*` siblings, mirrored again at `app/operations/reward_fulfillment/adjust_value/` and `app/operations/reward_unfulfillments/perform/`

```ruby
# perform.rb:12-14 — the shadow tree is keyed off the model's class name:
reward_type = reward.class.name.demodulize
operation = "RewardFulfillment::Perform::#{reward_type}".safe_constantize
```

**Why this violates the principle:** The `Reward` STI taxonomy is mirrored by a second (and third, and fourth) inheritance tree of non-AR operations — `RewardFulfillment::Perform::*`, `AdjustValue::*`, `RewardUnfulfillments::Perform::*` — each dispatched by `reward.class.name.demodulize`. Adding one `Reward` subtype forces a parallel subclass in every shadow tree: the textbook *parallel inheritance hierarchies* smell. The operations are also *middle man* / *feature envy* — `Perform`/`Complete` decide almost entirely from `reward_fulfillment`'s and `reward`'s data and write attributes back onto it (`complete.rb:23-34`), so the behavior envies the objects it wraps and belongs on them. The dispatch is `case`-free, which is why it reads as OCP at a glance; structurally it is a type-dispatched service tree shadowing the model — the same shape whether reached from the OCP lens or this one.

**Why fizzy's version doesn't excuse this:** fizzy has no `app/operations` tier and no STI, so there is no second taxonomy to keep in lockstep; variant behavior is a small strategy resolved through the model (`Notifier.for`) or a concern on it, never a parallel hierarchy that grows one-for-one with the model's subtypes.

**What good would look like:** Collapse the shadow trees — fold each reward type's fulfilment behavior onto the reward/fulfillment domain object (or one stateless strategy selected by `delegated_type`), so a new reward type is one new recordable, not N parallel operation subclasses; the model owns its own `perform`/`adjust` verb.

## Controller examples

### Example 1: `Partners::WebhooksController` — the identical `AuditLogger` failure+success pair copy-pasted around `create`, `update`, and `destroy`

`app/controllers/partners/webhooks_controller.rb:12-109` (`create` begin :30 / rescue :32; `update` :66 / :68; `destroy` :94 / :96)

```ruby
def create
  # ... param! coercion, webhook build/assign ...
  begin
    Partners::Webhooks::Create.run(webhook: webhook, auth_context: auth_context)
  rescue => e
    AuditLogger.log do |l|
      l.failure event: l.Create(webhook),
        auth_context: auth_context,
        request: request,
        message: e.message
    end
    raise
  end

  AuditLogger.log do |l|
    l.success event: l.Create(webhook),
      auth_context: auth_context,
      request: request
  end

  respond_with_blueprint(webhook, status: :created, blueprint: Partners::WebhookBlueprint)
end

# update (:66-82) and destroy (:94-109) repeat the identical failure+success pair,
# differing only in l.Update / l.Delete
```

Why this violates the principle: Three actions in one file each hand-roll the identical begin/run/rescue→`l.failure`/re-raise, then `l.success` block — three verbatim copies differing only in the event constructor (`l.Create`/`l.Update`/`l.Delete`). The `auth_context:`/`request:` plumbing is duplicated six times (two blocks per action). This is wholesale duplication and shotgun surgery: changing the audit payload (a new field, a different event shape) means editing three synchronized pairs here, plus the same shape hand-rolled again in the internal controllers (`internal/email_controls_controller.rb#manage`, `internal/usage_credits_controller.rb#destroy`).

Why fizzy's version doesn't excuse this: fizzy consolidates cross-cutting policy into one named place (`Authorization` concern for access gates, `SmtpDeliveryErrorHandling` for retry policy) so a rule changes in a single file; its controller rescues are narrow, single-exception, action-local one-liners, never a repeated multi-line log-and-reraise algorithm. And smile-core itself already built the declarative alternative for exactly this shape in the internal tier (`Internal::AuditedAction#audit_action`, `Internal::BaseController#audit_log`), so the copy-paste is a bypassed in-house abstraction as much as a duplication.

What good would look like: Promote the around-action audit wrapper to a shared concern the partners tier can use (`audit_action :create, :update, :destroy, with: :webhook_event`) so the failure/success pair is declared once, not pasted per action.

### Example 2: `Internal::AdminSessionsController` — duplicated Login-event audit blocks with the inherited wrapper one level away

`app/controllers/internal/admin_sessions_controller.rb:8-86` (`local_auth` success block :22-26; `google_auth` failure blocks :38-43 and :68-73, success block :78-82; the bypassed `Internal::BaseController#audit_log` at `base_controller.rb:30-36`)

```ruby
def google_auth
  # ...
  begin
    payload = Google::Auth::IDTokens.verify_oidc(params[:token], aud: SmileConfig.smile_internal.google_oauth_client_id)
  rescue => e
    AuditLogger.log do |l|
      l.failure e.message,
        event: l.Login("Unknown admin", context: "Internal Portal - Google OAuth"),
        auth_context: authenticated_context, request: request
    end
    raise Errors::UnauthorizedError.new "Invalid token."
  end
  # ...
  begin
    @admin.save!
  rescue => e
    AuditLogger.log do |l|
      l.failure "Save admin: #{e.message}",
        event: l.Login("admin[#{@admin.id}]", context: "Internal Portal - Google OAuth", changes: filtered_admin_changes(@admin)),
        auth_context: authenticated_context, request: request
    end
    raise
  end

  AuditLogger.log do |l|
    l.success event: l.Login("admin[#{@admin.id}]", context: "Internal Portal - Google OAuth", changes: filtered_admin_changes(@admin)),
      auth_context: authenticated_context, request: request
  end
  # ...
end
```

Why this violates the principle: `local_auth` and `google_auth` hand-roll four failure/success Login-event `AuditLogger` blocks between them, each re-stating the `context: "Internal Portal - …"` label and the `auth_context:`/`request:` plumbing, and two of them duplicating the full `l.Login("admin[#{@admin.id}]", …, changes: filtered_admin_changes(@admin))` payload verbatim. Meanwhile the controller *inherits* the declarative wrapper for exactly this shape — `Internal::BaseController#audit_log` (`base_controller.rb:30-36`), a `yield; log_success; rescue; log_failure; raise` around-action — one inheritance level away. Duplication plus a bypassed in-house abstraction: one change to audit semantics (a new field, a different context label) is a four-block edit in this file alone. (The same `google_auth` body is also cited under Functions — functions-bad.md Controller Example 2 — for its mixed-altitude 55-line shape; the duplicated audit blocks scored here are their own smell.)

Why fizzy's version doesn't excuse this: fizzy's auth controllers carry zero logging boilerplate — `SessionsController#create` and `Sessions::PasskeysController#create` handle the failure path with a single redirect/render — and fizzy centralizes any cross-cutting policy in one concern (`Authorization`, `SmtpDeliveryErrorHandling`) so a rule changes in a single file, never in four hand-pasted blocks per controller.

What good would look like: Build the Login event in one per-action event builder and route both actions through the inherited `audit_log` wrapper (or `Internal::AuditedAction`'s `audit_action ... with:`), so each auth action reads verify → save → issue token and the audit pair is declared once.

### Example 3: Dead and transitional code annotated instead of deleted — the "Removed in PR 4" shim, the kept-but-"unecessary" endpoint, and an empty `# DEPRECATED` class

`app/controllers/internal/accounts_controller.rb:37-46`; `app/controllers/smile_ui/customers_controller.rb:8-38`; `app/models/trackable_task/shopify_integration_perform_initial_sync.rb:1-5`

```ruby
# accounts_controller.rb:37-46 — a live, routed shim annotated with its own removal plan
# PR 1.5 → PR 3 back-compat shim: smile-internal still mints single-use login
# tokens via ?include=users.single_use_login_token on this read endpoint. New
# callers should POST /internal/accounts/:id/login_tokens instead. Removed in PR 4.
if params[:include]&.include?("users.single_use_login_token") && auth_context.admin?
  @include_user_login_tokens = true
  ...

# smile_ui/customers_controller.rb:8-38 — a routed endpoint whose own header declares it unnecessary
# Technically speaking, this endpoint is actually unecessary with the
# new approach for initializing Smile UI. ... so for now
# we're keeping this endpoint around in a much simplified form. Once we've fully
# migrated ... we can update the frontend to skip this step and then remove this endpoint ...
def identify_with_jwt
  ...

# trackable_task/shopify_integration_perform_initial_sync.rb:1-5 — the terminal form
# DEPRECATED: This task is no longer used.
class TrackableTask
  class ShopifyIntegrationPerformInitialSync < TrackableTask
  end
end
```

Why this violates the principle: Three escalating forms of dead/transitional code carried in-tree behind comments. The back-compat shim is live and routed while its comment promises "Removed in PR 4" — the team has already decided it should go, and its replacement (`POST /internal/accounts/:id/login_tokens`, served by `internal/accounts/login_tokens_controller.rb`) already exists in-tree. `identify_with_jwt` is a whole routed endpoint whose own 16-line header declares it "actually unecessary", kept "for now" pending a frontend change. And the empty `TrackableTask::ShopifyIntegrationPerformInitialSync` class is the terminal form: a class with no body, annotated `# DEPRECATED: This task is no longer used.` instead of being deleted — code kept purely "just in case", shipped in every deploy.

Why fizzy's version doesn't excuse this: fizzy's baseline blesses only *intentional* extension points (template hooks like `should_track_event? = true`), not superseded code left behind "just in case". The fizzy doc lists "Dead / unreachable code removed" as a property; these self-described soon-to-be-removed pieces are the inverse. fizzy's only legacy/shim usages are functional fallbacks for real production data (`color.rb` parsing broken legacy export JSON, a Rails namespacing shim), never a routed endpoint or empty class self-tagged as superseded/deprecated.

What good would look like: Delete on sight — remove the shim now that the login-tokens endpoint exists, ticket the frontend change that unblocks removing `identify_with_jwt`, and delete the empty deprecated class; the Boy Scout rule says dead code goes, not gets annotated.

## Job examples

### Example 1: `CustomerNotification` deliver jobs — copy-pasted Build→Render→Deliver pipeline

`app/jobs/customer_notification/deliver_birthday_notification_job.rb:8-42`; `deliver_points_earned_notification_job.rb`; `deliver_points_expiry_reminder_job.rb`; `deliver_referral_advocate_rewarded_notification_job.rb:8-63`; `deliver_referral_friend_rewarded_notification_job.rb:8-60`; `deliver_referral_offer_notification_job.rb`

```ruby
def perform(customer_notification_id, reward_fulfillment_id)
  auth_context = AuthenticatedContext.new(system: true)
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  reward_fulfillment = RewardFulfillment.includes(customer: :customer_locale_preference).find_by(id: reward_fulfillment_id) || return
  customer = reward_fulfillment.customer
  return unless customer.present? && customer.email.present?
  SmileI18n.with_locale(**locale_params_for(customer)) do
    affordable_points_product = PointsProductsCustomerCanAfford.new.call(customer).take
    template_data_object = CustomerNotifications::BuildTemplateDataObject.run(customer_notification:, customer:, reward_fulfillment:, affordable_points_product:, auth_context:)
    notification_data = CustomerNotifications::Render.run(customer_notification:, template_data_object:, to_line: {email: customer.email, name: customer.full_name}.compact, auth_context:)
    CustomerNotifications::Deliver.run(customer_notification:, customer:, notification_data:, auth_context:)
  end
end
```

Why this violates the principle: Six deliver jobs repeat the same skeleton: `AuthenticatedContext.new(system: true)` → `find_by||return` → `with_locale(locale_params_for)` → `BuildTemplateDataObject.run` → `Render.run(to_line)` → `Deliver.run`, plus a near-identical `with_lock("FOR NO KEY UPDATE")` + already-sent-log + `update(*_notification_delivery_id:)` idempotency block in the locking variants. The orchestration is copy-pasted; only the lookup target and a couple of kwargs vary. Tuning the pipeline (e.g. lock semantics, error rescue) means editing all six.

Why fizzy's version doesn't excuse this: fizzy already shows the team CAN share job logic here — `locale_params_for` lives in the `CustomerLocaleParams` concern — yet the much larger build/render/deliver/idempotency pipeline was NOT extracted. fizzy delegates delivery to one consolidated path (`Notification::Bundle.deliver_all`, with the model owning `#deliver`) and pulls repeated job behavior into concerns (`AccountTenanted`, `SmtpDeliveryErrorHandling`); these six jobs duplicate it instead.

What good would look like: Extract a `CustomerNotifications::DeliverPipeline` (or a concern with a `deliver_notification(customer:, notification:, **extra)` template method) so each job only supplies its lookup + delivery-id field, not the whole pipeline.

### Example 2: `KafkaConsumerJobs::CustomerUpdated` marketing-sync jobs — identical payload-parsing/auth_context copy-pasted across 4 siblings

`app/jobs/kafka_consumer_jobs/customer_updated/create_or_update_contact_on_hubspot_job.rb:7-38`; `add_or_update_contact_to_address_book_on_dotmailer_job.rb:18-37`; `add_or_update_list_member_on_mailchimp_job.rb:18-37`; `send_klaviyo_profile_update_job.rb:20-36`

```ruby
    sidekiq_retries_exhausted do
      Metrics::TrackStatusToSyncCustomerWithIntegration.run(status: "dead", integration_name: "hubspot")
    end

    def perform(payload)
      set_customer_id(payload)
      set_event_happened_at(payload)

      Webhooks::Send::CreateOrUpdateContactOnHubspot.run(customer_id: @customer_id, event_happened_at: @event_happened_at, auth_context: auth_context)
    end

    private

    def auth_context
      AuthenticatedContext.new(system: true)
    end

    def set_customer_id(payload)
      @customer_id = if payload.is_a?(Hash)
        payload["customer_id"]
      else
        payload
      end
    end

    def set_event_happened_at(payload)
      @event_happened_at = if payload.is_a?(Hash)
        payload["event_happened_at"]
      end
    end
```

Why this violates the principle: Four jobs in the same `CustomerUpdated` module (hubspot, dotmailer, mailchimp, klaviyo profile) each contain byte-for-byte identical private methods `set_customer_id`, `set_event_happened_at`, and `auth_context`, plus the same `sidekiq_retries_exhausted` + set/set/run perform shape. They differ only in the queue name, the `integration_name` string, and the service object invoked. The payload-normalization logic (Hash-vs-scalar branching) is copy-pasted verbatim across four files — classic duplication and shotgun surgery: changing how a `customer_updated` payload is parsed (e.g. a new key) requires editing all four. The repo already proves it knows how to extract shared job behavior via `app/jobs/concerns/customer_locale_params.rb`, making the copy-paste a deliberate omission.

Why fizzy's version doesn't excuse this: fizzy puts cross-cutting job behavior (account tenancy, SMTP error policy) into shared concerns like `AccountTenanted` and `SmtpDeliveryErrorHandling` mixed into `ApplicationJob` exactly once, rather than re-pasting the same private helpers into every sibling job.

What good would look like: Extract a `CustomerUpdatedPayload` concern (or a small value object) holding `set_customer_id`/`set_event_happened_at`/`auth_context` + the retries-exhausted metric, parameterized by `integration_name`, and include it in all four jobs so payload parsing has one change point.

### Example 3: `CompleteVipTierChangeJob` duplicated verbatim across `RewardFulfillmentCompleted` and `RewardFulfillmentFailed`

`app/jobs/kafka_consumer_jobs/reward_fulfillment_completed/complete_vip_tier_change_job.rb:1-20`; `app/jobs/kafka_consumer_jobs/reward_fulfillment_failed/complete_vip_tier_change_job.rb:1-20`

```ruby
    def perform(reward_fulfillment_id)
      reward_fulfillment = RewardFulfillment.find_by(id: reward_fulfillment_id) || return
      vip_tier_change = reward_fulfillment.vip_tier_change || return
      auth_context = AuthenticatedContext.new(system: true)

      # If any other fulfillments associated with this tier change are
      # still pending, we can't yet mark the tier change as complete
      return if vip_tier_change.reward_fulfillments.pending.present?

      VipTierChanges::Complete.run(
        vip_tier_change: vip_tier_change,
        auth_context: auth_context
      )
    end
```

Why this violates the principle: The two files are identical except for the enclosing module name (`RewardFulfillmentCompleted` vs `RewardFulfillmentFailed`). The entire perform body — the `find_by`-or-return guards, the pending-fulfillments early return, the explanatory comment, and the `VipTierChanges::Complete.run` call — is duplicated word-for-word, comment and all. This is pure duplication / shotgun surgery: any change to how a VIP tier change is completed (an extra guard, a different auth context, additional logging) must be made in two separate files that have no shared source, and they will silently drift if only one is updated.

Why fizzy's version doesn't excuse this: fizzy's `Storage::ReconcileJob` keeps the single piece of completion logic on the domain object (`owner.reconcile_storage`) and has one job delegate to it, rather than two near-identical jobs each re-implementing the same orchestration body verbatim. (Where fizzy has same-named jobs across directories — `Card::CleanInaccessibleDataJob` / `Board::CleanInaccessibleDataJob` — each is a single-line delegation to a domain method, not a duplicated body.)

What good would look like: Define the completion logic once — either a single shared base class / concern that both kafka events include, or move the whole guard-and-complete sequence into `VipTierChanges::Complete` (or `RewardFulfillment`) so both jobs become a one-line delegation to the same code path.

### Example 4: `NotifySlackJob` — hardcoded Slack webhook URL with embedded credential

`app/jobs/notify_slack_job.rb:13-17`

```ruby
Array(channels).each do |channel|
  slack_client = Slack::Notifier.new(
    "https://hooks.slack.com/services/T029QM797/B7XE4572S/[REDACTED-TOKEN]",
    channel: channel,
    username: bot_name
  )
```

Why this violates the principle: The Slack incoming-webhook endpoint — including the secret token path segment — is a raw magic string baked into the job body. It is unnamed, unconfigurable, and (worse) a leaked credential committed in source. The job already reads `SmileConfig.slack` for enabled/channel_overrides, so the URL conspicuously bypasses that same config object. Rotating the webhook or pointing at a different workspace is a code edit, not a config change.

Why fizzy's version doesn't excuse this: fizzy's baseline allows *named* literal config but specifically flags an "unnamed, repeated literal at a call site" as the smell; a hardcoded secret URL is the extreme of that. fizzy jobs read tuning values as named params/constants (`SearchReindexJob`'s `batch_size`/`rich_text_limit`) and store webhook destinations as DB-backed model attributes (`Webhook::Delivery` builds its URI from `webhook.url`), never inlining an endpoint+token.

What good would look like: Move the webhook URL into `SmileConfig.slack` (alongside the enabled/channel_overrides it already reads) and reference it by name, removing the secret from source.

## Takeaways

- The dominant smell across smile-core's in-scope code is **duplication of an already-abstracted policy** — `AuditedAction`, `CustomerLocaleParams`, and `VipTierChanges::Complete` all exist, yet call sites hand-roll the audit boilerplate, the payload-parsing helpers, and the completion pipeline anyway; the fix is almost always to route through the concern/model the team already built.
- **God classes and magic literals concentrate in `Account`**: a 696-line class with many reasons to change, and unnamed plan-slug arrays duplicated to a second call site — both inconsistent with smile-core's own named-constant idiom (`TRIALABLE_SLUGS`).
- **Dead transitional code is carried in-tree behind "removed in PR N" comments** while its replacements already exist, the inverse of the Boy Scout rule — delete on sight rather than annotate.
- **One leaked credential** (`NotifySlackJob`'s hardcoded webhook+token) is the extreme case of the magic-literal smell and should move into the config object the job already consults.
- **A parallel inheritance hierarchy is the structural smell behind smile-core's operation tier**: the `Reward`/`Activity`/`Event` STI taxonomies are each shadowed by `safe_constantize`-dispatched operation trees that must grow in lockstep — feature envy and middle man at scale. Match it by shape; score it `drifting` even though the dispatch is `case`-free.

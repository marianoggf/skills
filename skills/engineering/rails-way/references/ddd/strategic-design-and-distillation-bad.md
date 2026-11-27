# Strategic Design & Distillation — Anti-Pattern Reference (smile-core)

> **This is an ANTI-PATTERN reference.** Every example below is a *verified violation* of the Strategic Design & Distillation principle in smile-core, kept after adversarial review. Distillation asks a team to spend its modeling budget where the product differentiates — the loyalty Core Domain — and to keep generic/presentation subdomains thin and off-the-shelf. The violations here invert that: bespoke depth is poured into a generic presentation config, while core loyalty rules leak out of the model and into controllers and inbound-integration jobs.

## Violation signals

- **Modeling depth pointed at the wrong subdomain** — a bespoke metaprogramming DSL and a 218-line model built to hold storefront widget copy/colors, rivaling the effort spent on actual loyalty mechanics.
- **Core invariants re-derived inline at a delivery edge** — a controller hand-rolls a `where.not(...).or(...)` or a balance guard that already lives, more deeply, in a model scope/operation.
- **Behaviorally divergent shadow copies** — the edge re-derivation is not just duplicated but *weaker* than the authoritative rule (drops a `pending` state, drops the Redis lock + reload, uses a different predicate).
- **Inverted depth in jobs** — domain classification, eligibility gating, ID normalization, and core-object assembly concentrated in 150+ line inbound jobs that reach *into* model constants instead of asking the model.
- **Hollow STI hierarchies** — a deep subclass tree whose subclasses are empty while the rules that differentiate each type are scattered across near-duplicate orchestration jobs, with no `should_deliver?`/`eligible?` concept on the model at all.
- **Depth poured into a shadow operation tree** — bespoke per-type modeling lives in a parallel `safe_constantize`-dispatched operation hierarchy (`Foo::Perform::<Type>`) that shadows a model's STI/type taxonomy, while the model itself stays anemic; the Core-Domain depth landed in the service tier, not the entity that owns the concept.

## Model examples

### Example 1: Panel — a generic presentation-config model given bespoke core-level depth

`app/models/panel.rb:1`, `app/models/panel.rb:40` (55 customizable string attributes), `app/models/concerns/customizable_attributes.rb:1-128`

```ruby
class Panel < ApplicationRecord
  include CustomizableAttributes
  include Smile::I18nAccessor
  belongs_to :account, inverse_of: :panel, touch: true
  include ImageModel
  has_one :panel_header, inverse_of: :panel
  has_and_belongs_to_many :sales_channels

  customizable_attributes(
    :points_earning_title,
    :rewards_catalog_title,
    :referral_detail_title,
    :referral_detail_description,
    :referral_detail_they_get_label,
    :referral_detail_you_get_label,
    :referral_share_by_email_title,
    # ...55 customizable string attributes in total, all UI copy/labels
    :vip_program_details_title,
    :birthday_form_title,
    :join_program_cta
  )
```

**Why this violates the principle:** Panel is a pure presentation-config model (widget copy, colors, border-radius, z-index) — a Generic/presentation subdomain. Yet it is given conspicuous bespoke modeling depth: 55 individually-declared customizable string attributes routed through a 128-line `CustomizableAttributes` DSL concern that supports `store_customized_fields_in_json`, `delegate_customized_fields_to`, `fall_back_to_super`, `customizations_applied_when`, and i18n fallbacks. This is modeling effort spent on UI string customization that rivals the effort spent on actual loyalty mechanics — the inverse of distillation. The `CustomizableAttributes` framework itself is a generic settings-bag abstraction over-engineered into a metaprogramming DSL, applied uniformly to DisplaySetting, Launcher, Panel, and even CustomerNotification.

**Why fizzy's version doesn't excuse this:** fizzy keeps its generic/presentation surface off-the-shelf and three-lines-thin (Session is `belongs_to :identity`; styling is not modeled at all) precisely to reserve modeling budget for the Card core; smile-core instead invents a bespoke 128-line config DSL and a 218-line model just to hold storefront widget copy, so this is over-engineering a generic subdomain, not idiomatic restraint.

**What good would look like:** Treat widget styling/copy as a single off-the-shelf JSONB settings blob (or an off-the-shelf theming library) with no per-string accessor; delete the bespoke `customizable_attributes` DSL and let the front end own presentation defaults, reserving modeled depth for loyalty mechanics.

> Only one model-level violation was verified for this topic. Additional examples were intentionally **not** fabricated to pad the section.

## Controller examples

### Example 1: `ShopifyExtensions::InitController#order_activity` — core "rewarded activity" rule re-derived as raw SQL at a delivery edge

`app/controllers/shopify_extensions/init_controller.rb:133-143`; duplicated model vocabulary at `app/models/activity_rule_match.rb:14-15,26-28` and `app/models/reward_fulfillment.rb:86,165`

```ruby
activities = Activity.all
activities = policy_scope(activities) if auth_context.customer?
activities = activities.where(account_id: identified_integration.account_id) if auth_context.guest?
activities = activities
  .joins(activity_rule_matches: :reward_fulfillment)
  .includes(activity_rule_matches: :reward_fulfillment)
  .where(activity_type: "shopify_order", external_id: order.external_id)

activities = activities
  .where.not(activity_rule_matches: {rewarded_at: nil})
  .or(activities.where.not(reward_fulfillments: {scheduled_fulfillment_at: nil}))
```

**Why this violates the principle:** "Which order activity counts as rewarded" is a core loyalty-domain rule, and the models already concentrate it in named vocabulary: `ActivityRuleMatch.was_ever_rewarded` (`where.not(rewarded_at: nil)`) plus its `was_ever_rewarded?` predicate, and `RewardFulfillment.pending_scheduled` / `pending_and_scheduled?` (`scheduled_fulfillment_at` present). Instead of composing that vocabulary, the controller re-derives the rule inline as raw `where.not(... rewarded_at: nil).or(... scheduled_fulfillment_at: nil)` against the join tables. The core rule is now scattered: it lives both in the model scopes/predicates and hand-rolled at this edge surface, so the next change to "what is rewarded" has to be found and fixed in two places. The inline `scheduled_fulfillment_at` check also drops the `pending` state the `pending_scheduled` scope requires, so the edge already disagrees with the distilled rule. Depth that the team DID invest in the core models is undercut by bypassing it where the value should be expressed.

**Why fizzy's version doesn't excuse this:** fizzy's thin controllers delegate to rich model methods (`@card.triage_into(column)`, `card.detect_activity_spikes`) and never re-implement a model rule inline with raw column `where.not`; the depth lives in the model and the controller speaks its vocabulary, the opposite of re-deriving the rule against the join tables here.

**What good would look like:** Replace the inline `where.not(...).or(...)` with the existing model vocabulary (e.g. scope through `ActivityRuleMatch.was_ever_rewarded` / `RewardFulfillment.pending_scheduled`, or add a single named `Activity` scope like `rewarded_for_order` that composes them) so the "rewarded" rule has one home in the core model.

### Example 2: `ShopifyFlow::AdjustPointsBalanceController#create` — negative-balance loyalty invariant re-derived inline at the delivery edge

`app/controllers/shopify_flow/adjust_points_balance_controller.rb:27-30,32-49`; canonical rule at `app/operations/points_transaction/apply.rb:65-69`; contrast sibling at `app/controllers/admin/points_transactions_controller.rb:9-19`

```ruby
    if points_change < 0 && (customer.points_balance + points_change) < 0
      render json: {message: "Cannot remove #{points_change.abs} points — customer only has #{customer.points_balance} points."}, status: :bad_request
      return
    end

    points_transaction = PointsTransaction.new(
      source_type: PointsTransaction::SOURCE_TYPE_ADJUSTMENT,
      reference: "shopify_flow_action",
      customer: customer,
      account: auth_context.account,
      points_change: points_change,
      ...
    )

    ActiveRecord::Base.transaction do
      ShopifyFlowActionRun.create!(...)
      PointsTransaction::Apply.run(points_transaction: points_transaction, auth_context: auth_context)
    end
```

**Why this violates the principle:** "Don't let a customer's points balance go negative" is the central invariant of Smile's Core Domain (loyalty points), and it is modeled with conspicuous depth in `PointsTransaction::Apply`: it acquires a Redis per-customer mutex, reloads the customer, recomputes `new_balance`, and only then enforces `if new_balance < 0 && new_balance < customer.points_balance && !negative_balances_allowed?` (apply.rb:60-69) — a direction-aware check that still permits a transaction that *improves* an already-negative balance. The model file even warns in a header comment that PointsTransactions must ALWAYS go through Apply or balances get out of sync (points_transaction.rb:1-6). This controller re-derives that same core rule inline at line 27 as a thinner, racier, behaviorally-different copy: it reads `points_balance` with no lock and no reload (so two concurrent Flow runs can both pass the check and overdraw), and it uses `(balance + change) < 0` rather than the canonical `new_balance < customer.points_balance` guard — meaning its semantics diverge from the authoritative rule. The result is a critical Core-Domain invariant scattered to a delivery-edge integration controller instead of being concentrated where it is deeply modeled, and the controller's copy is strictly weaker than the model's.

**Why fizzy's version doesn't excuse this:** Fizzy's thin single-verb controllers (Cards::TriagesController calling `@card.triage_into`) never re-implement a model invariant at the HTTP edge — the depth lives in the model and the controller only exposes the domain verb; here the controller does NOT trust `PointsTransaction::Apply` (which it nonetheless calls two lines later) and pre-litigates the balance rule itself.

**What good would look like:** Delete the inline guard and let `PointsTransaction::Apply` own the invariant — exactly as the sibling `Admin::PointsTransactionsController#create` does (build the transaction, call `Apply.run`, no pre-check); then translate Apply's `Errors::ValidationError` into the Flow-shaped `{message:...}` response in `handle_shopify_flow_error` (which already handles `Errors::ValidationError`), so the one authoritative, mutex-guarded rule serves every entry point.

## Job examples

### Example 1: `ShopifyFlowActivityJob` — domain classification, requirement-gating, and Activity assembly all living in a 157-line inbound integration job

`app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:1-157` (esp. `:28-47`, `:80-86`, `:116-125`); model that should own the logic: `app/models/activity_definition/shopify_flow_action.rb:13-25` (`CUSTOMERS_TRIGGER_TYPES` / `ORDERS_TRIGGER_TYPES`); contrast: fizzy `app/jobs/event/webhook_dispatch_job.rb:1-18`, fizzy `app/jobs/webhook/delivery_job.rb:1-9`

```ruby
      if is_customer_activity?
        @customer = sync_customer
      end

      if is_order_activity?
        @order = sync_order
        @customer = @order.try(:customer)
      end

      return unless meets_activity_requirements?

      activity = Activity.new(
        activity_type: activity_definition.activity_type,
        account_id: activity_definition.account_id,
        integration: integration,
        activity_definition: activity_definition,
        customer: @customer,
        data_json: build_activity_data_json,
        external_id: @payload[:action_run_id]
      )
      ...
    def is_customer_activity?
      ActivityDefinition::ShopifyFlowAction::CUSTOMERS_TRIGGER_TYPES.include?(activity_definition.trigger_type)
    end
    def is_order_activity?
      ActivityDefinition::ShopifyFlowAction::ORDERS_TRIGGER_TYPES.include?(activity_definition.trigger_type)
```

**Why this violates the principle:** Activity ingestion is the front door to the loyalty Core Domain (an Activity is the trigger that ultimately earns points), yet the domain decision logic for turning a Shopify Flow event into an Activity is concentrated in a 157-line Kafka consumer job rather than in the Activity / ActivityDefinition model. The job itself classifies the trigger (`is_customer_activity?` / `is_order_activity?` by reaching INTO the model's `CUSTOMERS_TRIGGER_TYPES` / `ORDERS_TRIGGER_TYPES` constants instead of asking the model), gates on activity requirements (`meets_activity_requirements?`), normalizes external IDs (`normalize_id` regex), and hand-assembles and persists the Activity (`build_activity_data_json` + `Activity.new` + `Activity::Create`). The core concept's construction rules are scattered across job-private methods, so the model layer that should hold this depth is thin while the orchestration adapter carries the rules — uniform-or-inverted modeling depth, with core rules sitting in plumbing rather than concentrated where the value is. Notably, smile-core's own `ActivityProcessing::Signup::CreateActivityJob` (11 lines) delegates to a plain `CreateActivity` service object, so this job is an in-repo outlier, not the house style.

**Why fizzy's version doesn't excuse this:** fizzy's equivalent inbound-event job, `Event::WebhookDispatchJob` (18 lines), does NOT do this: it delegates immediately — `Webhook.active.triggered_by(event).find_each { |w| w.trigger(event) }` — pushing "which subscribers match this event" into the model scope `triggered_by` and "how to react" into `Webhook#trigger`; `Webhook::DeliveryJob` is a 9-line `delivery.deliver`. fizzy's largest non-concern job is 60 lines and keeps classification/eligibility in model scopes and methods, so the 157-line job-as-domain-logic pattern is not idiomatic Rails that fizzy also exhibits.

**What good would look like:** Keep the job thin (parse payload, resolve integration, hand off) and move the Shopify-Flow-to-Activity translation into the domain: give `ActivityDefinition::ShopifyFlowAction` predicate methods (`customer_activity?`, `order_activity?`) so callers stop reaching into its constants, and fold trigger classification, requirement gating, ID normalization, and Activity assembly into an operation (e.g. `Activity::CreateFromShopifyFlow`) or the Activity model — concentrating the core's construction rules where the strategic value is.

### Example 2: CustomerNotification deliver jobs hold the per-notification eligibility/dedup rules that the anemic STI subclasses should own

`app/jobs/customer_notification/deliver_points_expiry_reminder_job.rb:8-22` (esp. `:17-21`); `app/jobs/customer_notification/deliver_points_earned_notification_job.rb:15-22,50-56`; `app/jobs/customer_notification/deliver_referral_offer_notification_job.rb:14-16`; anemic models: `app/models/customer_notification/points_earned.rb:1-4` (empty subclass), `app/models/customer_notification/new_points_expiry_warning.rb:1-9`; base `app/models/customer_notification.rb:1-104` (no `should_deliver?`/`eligible?` method)

```ruby
def perform(customer_notification_id, customer_id)
  return unless Flipper[:points_expiry_notifications].enabled?
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  customer = Customer.includes(:customer_locale_preference).find_by(id: customer_id) || return
  return unless customer_notification.is_enabled?
  return unless customer.email.present?
  # At the moment, this is the best proxy we have for points earned through explicit customer action
  return unless customer.points_transactions.with_source_type(PointsTransaction::SOURCE_TYPE_REWARD_FULFILLMENT).any?
  # Do not send notifications to customers who never placed an order
  return unless customer.orders.any?
```

**Why this violates the principle:** smile-core invested in a deep STI model hierarchy for its loyalty-notification subdomain (14 CustomerNotification subclasses: PointsEarned, Birthday, NewPointsExpiryWarning, ReferralOffer, plus parallel CustomerNotificationDefinition/Listing/Preview trees) — the structural signature of modeling depth. But the rules that actually DIFFERENTIATE one notification type from another — who is eligible to receive it (points-expiry: "best proxy for explicit customer action" + "never placed an order" + Flipper gate), idempotency/dedup (points-earned: FOR-NO-KEY-UPDATE lock on `points_earned_notification_delivery_id`), and prerequisite checks (referral-offer: `friend_reward` must exist) — do NOT live in those subclasses. PointsEarned is a literally empty 3-line class; NewPointsExpiryWarning only declares an association and one boolean. The differentiating domain logic is scattered across six near-duplicate `deliver_*_job.rb` files, each re-deriving its own send-eligibility inline, with no shared `should_deliver?`/`eligible?` concept on the model at all (grep confirms none exists). Modeling depth is inverted: the place built to express per-type behavior is hollow, while the orchestration layer carries the business decisions.

**Why fizzy's version doesn't excuse this:** fizzy's notification/dispatch jobs (`app/jobs/event/webhook_dispatch_job.rb`, `app/jobs/webhook/delivery_job.rb:1-9`) are pure one-line delegators — `delivery.deliver` — that carry zero eligibility or dedup logic; every "should this fire / for whom" decision lives in the rich Card concerns and the Event/Webhook models (e.g. `Notification::Bundle#deliverable?` on the model, called from `#deliver`), so fizzy's depth is concentrated in the domain types, not leaked into per-type jobs the way smile-core's notification rules are.

**What good would look like:** Push send-eligibility and dedup onto the CustomerNotification STI subclasses (e.g. a polymorphic `deliverable_to?(customer)` / `already_delivered?(context)` on PointsEarned, NewPointsExpiryWarning, etc.) so each notification type owns its own rule, and let the deliver jobs shrink to a uniform find -> guard -> BuildTemplateDataObject -> Render -> Deliver delegation.

## Takeaways

- **smile-core inverts the distillation gradient fizzy gets right.** It pours bespoke depth into a generic presentation subdomain (a 128-line `CustomizableAttributes` DSL and a 218-line `Panel` model for widget copy) while letting Core-Domain loyalty rules leak out of the model layer.
- **Core invariants are re-derived at delivery edges and arrive weaker.** The "rewarded activity" rule and the negative-balance invariant each have an authoritative, deeply-modeled home (model scopes / `PointsTransaction::Apply`), yet are hand-rolled inline in controllers as racier, behaviorally-divergent copies that already disagree with the canonical rule.
- **Inbound jobs carry domain depth that belongs in the model.** A 157-line Kafka job classifies, gates, normalizes, and assembles the core Activity by reaching into model constants — and a hollow 14-class CustomerNotification STI tree pushes all its differentiating eligibility/dedup logic into near-duplicate deliver jobs.
- **The fix is consistently the same allocation move:** keep generic/presentation surfaces off-the-shelf and thin, and concentrate each core rule in exactly one model/operation home that every edge (controller, job, integration) speaks to — the discipline smile-core already demonstrates in `ActivityProcessing::Signup::CreateActivityJob` and `Admin::PointsTransactionsController`.

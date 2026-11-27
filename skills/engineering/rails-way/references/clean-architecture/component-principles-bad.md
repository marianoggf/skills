# Component Principles — Anti-Pattern Reference (smile-core)

> **This is an ANTI-PATTERN reference.** Every example below is a *verified* violation of Component Principles found in smile-core, kept after adversarial review and checked against the fizzy GOOD doc for the same topic. Use it to recognize the failure modes — not as a style to imitate.

Component Principles are about cohesion (REP/CCP/CRP — what belongs in a unit) and coupling (ADP/SDP/SAP — how units depend on each other). In a Rails monolith the "component" is read as a namespace / module / concern boundary. The violations here all share a root: code that changes for *unrelated* reasons is packaged together (god models, grab-bag namespaces), or one capability that changes *together* is scattered across files/namespaces (duplicated concerns, split job pairs), or the dependency arrow points from a stable record *back toward* volatile concretes.

## Violation signals

- A single model file runs to hundreds of lines with dozens of inline public methods spanning many unrelated axes of change (branding, currency, feature flags, VIP, referrals, gift cards) while only a couple of concerns are extracted.
- The same capability is split across two namespaces — including a same-basename twin (`RemoveAllExpiredPointsJob` at the flat root *and* under `RewardProgram::Points::`).
- A job class inlines volatile domain logic (id-normalization, requirement policy, payload assembly) and hard-depends on many concrete classes instead of delegating the *what* to a stable command/model method.
- A stable, widely-depended-on record reaches *back* into the concrete sibling aggregates that point at it, via a `case <type>` string switch — creating bidirectional cycles and an inverted dependency arrow.
- The same policy (exception→HTTP mapping, customer/user authentication) is hand-copied into 2–4 near-identical concerns under sibling namespaces, and the copies have already drifted.
- An aggregate is served by two sibling top-level namespaces that differ only by pluralization (`NewIntegration::` vs `NewIntegrations::`), with the plural one a grab-bag with no matching model.
- Behavior/operation classes packaged per vendor so a new provider clones the whole namespace instead of dropping a variant behind one seam, with the operation tree mirroring a parallel model inheritance tree.

## Model examples

### Example 1: `Account` — god model mixing many axes of change with almost nothing extracted

`app/models/account.rb:18-24`, `app/models/account.rb:462-601` (779 lines total)

```ruby
include Smile::PublishToKafka
include Smile::Deprecations
include Account::EarningRules
include Account::AppIntegrations
include Account::PlatformIntegration
include Account::Billing
# ...779 lines later, all inline on the base class:
def primary_color ... end
def default_secondary_color ... end
def currency_conversion_rate ... end
def currency_supported_for_conversion? ... end
def points_label_singular ... end
def intercom_id ... end
def feature_rollouts ... end
def new_feature_flags ... end
def program_status ... end
def uninstall(reason: nil) ... end
```

**Why this violates the principle:** CCP violation. `Account` is a 779-line god model whose inline methods span at least six unrelated axes of change — branding/colors (`primary_color:462`, `email_brand_color:489`), currency conversion (`currency_conversion_rate:540`, `currency_supported_for_conversion?:576`), feature flags/rollouts (`feature_flags:354`, `feature_rollouts:595`, `new_feature_flags:601`), Intercom integration (`intercom_id:589`, `owner_intercom_hash:720`), program/uninstall status (`program_status:336`, `uninstall:284`, `uninstalled?:280`), and channel/platform detection (`include_channel?:404`, `channel:428`, `platform_type:271`). Only four concerns are extracted — and even those are near-empty shells (`app/models/concerns/account/app_integrations.rb` is 7 lines, `platform_integration.rb` 7, `earning_rules.rb` 25, `app/models/account/billing.rb` 15) — so the extraction is cosmetic; the substance stays inline on the base class. Touching currency logic means editing the same class as feature-flag logic and branding logic.

**Why fizzy's version doesn't excuse this:** fizzy's `Card` is the deliberate inverse — it decomposes into ~24 single-axis concerns under `app/models/card/` (`Closeable`, `Colored`, `Taggable`, `Searchable`...) and `card.rb` is a thin manifest of includes; even fizzy's own `Account` (56 lines) is composed from concerns. fizzy proves the codebase knows how to slice an aggregate by axis-of-change, so `Account` is a genuine CCP miss, not idiomatic-Rails fat-model tolerance.

**What good would look like:** Extract per-axis concerns under `app/models/account/` (`Account::Branding`, `Account::Currency`, `Account::FeatureFlags`, `Account::ProgramStatus`) so `account.rb` becomes a thin include manifest like `card.rb`.

### Example 2: `Customer` — VIP, points, referrals, gift-cards all inline in one 680-line model

`app/models/customer.rb:6-13`, `app/models/customer.rb:322-354`, `app/models/customer.rb:424-559`

```ruby
include Customer::Signup
include Customer::Authentication
# everything else is inline in the 680-line base class:
def vip_milestone_description_template_field ... end
def vip_milestone_description
  template = milestone_vip_program.public_send(template_field)
  Tilt["handlebars"].new { template }.render(data_object)
end
def next_vip_tier ... end
def vip_progress_to_next_tier_percentage_formatted ... end
def referral_url ... end
def referral_clicks_count ... end
def points_balance_expires_at_formatted ... end
def has_gift_cards? ... end
```

**Why this violates the principle:** CCP/CRP violation. Only `Signup` and `Authentication` are extracted; the bulk — a large VIP-tier subsystem (milestone descriptions and Handlebars rendering at `322-354`, `next_vip_tier` at `429-431`, tier-progress and formatted deltas at `440-503`), points-balance/expiry presentation (`505-537`), referral mechanics (`referral_url` at `294-302`, click/purchase counts at `314-320`), and gift-card checks (`has_gift_cards?` at `554-556`) — is crammed inline. These are distinct capabilities that change for distinct reasons (VIP rules vs points expiry vs referrals vs gift cards) yet share one file, so a consumer needing only points balance transitively drags in the entire VIP/referral/gift-card surface.

**Why fizzy's version doesn't excuse this:** fizzy keeps `Card`'s per-capability behaviour in dedicated concerns (`Closeable` owns the whole close vocabulary and nothing else) so a reader gets one capability's vocabulary at a time. `Customer` forces the opposite: the VIP vocabulary and the points vocabulary are inseparable, which fizzy's concern-per-capability discipline explicitly avoids.

**What good would look like:** Pull `Customer::VipProgress` (the ~15 `vip_*` methods + Handlebars rendering), `Customer::PointsBalance`, and `Customer::Referrals` into concerns under `app/models/customer/`, mirroring `Customer::Signup`.

### Example 3: `RewardFulfillment#reward_program` — back-reference cycle into five source aggregates

`app/models/reward_fulfillment.rb:131-148` (defining model); reverse edges: `app/models/points_purchase.rb:10`, `app/models/activity_rule_match.rb:8`, `app/models/referral.rb:34-35`, `app/models/vip_tier_change.rb:27-28`

```ruby
# The original "cause" of the reward_fulfillment
# will contain a reference back to the reward_program
def reward_program
  case source_type
  when "vip_tier_change"
    VipTierChange.includes(:reward_fulfillments)
                 .find_by(reward_fulfillments_vip_tier_changes: {reward_fulfillment_id: id})
                 .try(:reward_program)
  when "points_purchase"
    PointsPurchase.find_by(reward_fulfillment: self).try(:reward_program)
  when "activity_rule_match"
    ActivityRuleMatch.find_by(reward_fulfillment: self).try(:reward_program)
  when "referral_tracking_reward"
    Referral.find_by(receiver_reward_fulfillment: self).try(:reward_program)
  when "referral_sender_reward"
    Referral.find_by(sender_reward_fulfillment: self).try(:reward_program)
  end
end
```

**Why this violates the principle:** This is an ADP cycle plus an SDP inversion. `RewardFulfillment` is one of the most widely-depended-on records in the domain — `PointsPurchase` (`points_purchase.rb:10`), `ActivityRuleMatch` (`activity_rule_match.rb:8`), `Referral` (`referral.rb:34-35`), and `VipTierChange` (`vip_tier_change.rb:27-28`) all hold `belongs_to`/`has_many` edges pointing *at* it. Yet `reward_program` makes `RewardFulfillment` reach back into every one of those four sibling aggregates by name, creating bidirectional dependencies (e.g. `PointsPurchase → RewardFulfillment` *and* `RewardFulfillment → PointsPurchase`). The arrow points from the stable, foundational fulfillment record *toward* volatile concrete source models — the reverse of SDP. The hardcoded `case source_type` string switch means the stable model is closed over a fixed roster of sources: adding a new way to earn a reward forces an edit to `RewardFulfillment` itself. Note that `reward_fulfillments` has a `source_type` discriminator column but *no* `source_id` — there is no polymorphic FK, so the model literally cannot reach its origin generically and is forced into per-type reverse queries.

**Why fizzy's version doesn't excuse this:** fizzy inverts exactly this direction with a polymorphic `source`/`eventable` association: the generic unit (`Event`, `Search::Record`, `Notification`) never names its concrete owners — it reaches them only polymorphically — so the graph stays acyclic and the stable abstraction has zero compile-time knowledge of the volatile aggregates that point at it. Here `RewardFulfillment` names `VipTierChange`, `PointsPurchase`, `ActivityRuleMatch`, and `Referral` explicitly and queries each one, which is the back-edge fizzy's polymorphism is designed to prevent.

**What good would look like:** Make the source a polymorphic `belongs_to :source` (and drop the `source_type` string switch); then `reward_program` is just `source&.reward_program`, defined once against a small interface the four source models implement — restoring a one-directional, acyclic dependency from each volatile source toward the stable fulfillment record.

## Controller examples

### Example 1: `remove_image` — one action copy-pasted across 11 sibling controllers inside the `admin/` slice

`app/controllers/admin/{activity_definitions,activity_rules,customer_notification_themes,customer_notifications,launchers,panel_headers,panels,rewards,referral_sharing_options,vip_tiers,referral_landing_prompts}_controller.rb` — the `remove_image` member action (representative: `admin/launchers_controller.rb:36-44`); all inherit from `Admin::BaseController`; the capability they share is `RemoveImage` (`app/operations/remove_image.rb`).

```ruby
# admin/launchers_controller.rb — representative; 8 more are identical modulo the model class + local name
def remove_image
  param! :id, Integer, required: true
  param! :image, String, required: true

  launcher = Launcher.find(params[:id])
  RemoveImage.run(model: launcher, image: params[:image], auth_context: auth_context)

  respond_with(launcher)
end
```

**Why this violates the principle:** CCP/CRP violation — and a *within-slice* one. "Validate `id`/`image`, load the record, hand it to the `RemoveImage` operation, serialize the result" is a single capability with a single axis of change, yet it is reimplemented in eleven sibling `admin/` controllers. Nine are byte-identical apart from the model class and the local variable name (verified: normalize those two tokens and all nine hash to one body; raw `diff` between any two copies is exactly 3 lines — the `.find`, the `RemoveImage.run` argument, and the `respond_with` argument; 9 lines each). This is *not* the intentional cross-slice separation that decouples `admin/` from `v1/` or `smile_js/` — it is duplication *inside one application*, where a shared home already exists (`Admin::BaseController`) and no concern under `app/controllers/concerns/admin/` owns the action. A change to the param contract or the operation-call shape must be applied eleven times.

**Why fizzy's version doesn't excuse this:** fizzy lifts a repeated controller action into one shared place the siblings depend *toward* — `CardScoped` is the single loader/scoper all 19 `Cards::*` controllers include, rather than each re-deriving `set_card`/authorization inline. A "remove the image" action shared by eleven admin resources is exactly the granule fizzy puts on the base controller or in one concern, not copied elevenfold.

**What good would look like:** One shared action on `Admin::BaseController` (or an `Admin::RemovesImage` concern) that resolves the target generically — e.g. from `controller_name.classify.constantize` or a declared `image_resource_class` hook — collapsing ~90 lines into a single definition; a resource needing a variant (an extra `allowed_includes`, a `find_or_create`) overrides a hook instead of forking the action.

## Job examples

### Example 1: `RemoveAllExpiredPointsJob` — same capability split across the flat root and the `RewardProgram::Points` namespace

`app/jobs/remove_all_expired_points_job.rb:1-11` and `app/jobs/reward_program/points/remove_all_expired_points_job.rb:1-13`

```ruby
# app/jobs/remove_all_expired_points_job.rb  (FLAT ROOT)
class RemoveAllExpiredPointsJob
  def perform
    RewardProgram::Points.points_expiry_enabled.find_each do |reward_program|
      RewardProgram::Points::RemoveAllExpiredPointsJob.perform_async(reward_program.id)
    end
  end
end

# app/jobs/reward_program/points/remove_all_expired_points_job.rb  (NAMESPACED)
class RewardProgram
  class Points::RemoveAllExpiredPointsJob
    def perform(reward_program_id)
      RewardProgram::RemoveAllExpiredPoints.run(reward_program: ..., auth_context: ...)
    end
  end
end
```

**Why this violates the principle:** CCP violation. The points-expiry capability is one feature that changes together, but its two halves live in two different namespaces: the fan-out enqueuer sits at the flat `app/jobs/` root with a bare class name, while the per-program worker is correctly under `RewardProgram::Points::`. They even share the exact class basename (`RemoveAllExpiredPointsJob`), so the namespace boundary actively lies about where the capability lives. The root placement is driven by Sidekiq periodic registration using a bare string class name (`config/initializers/sidekiq.rb:77,80`) — but that does not require root placement; a namespaced class string would register identically. The identical split repeats for `SendAllPendingPointsExpiryRemindersJob` (`app/jobs/send_all_pending_points_expiry_reminders_job.rb:13` enqueues `RewardProgram::Points::SendAllPendingPointsExpiryRemindersJob`).

**Why fizzy's version doesn't excuse this:** fizzy namespaces jobs to the aggregate they serve (`Card::`, `Notification::`, `Event::`) so the async unit lives next to its capability — a points-expiry orchestrator would be `RewardProgram::Points::EnqueueExpiryJob`, not a root-level twin. fizzy's exact analog (`Account::IncinerateDueJob`, a recurring fan-out that iterates `Account.due_for_incineration`) is namespaced to its aggregate, and there are zero basename collisions between its root jobs and its nested jobs. The repo clearly knows the namespace (the worker uses it); leaving the orchestrator at the root is the cohesion break fizzy avoids.

**What good would look like:** Move both root enqueuers into `RewardProgram::Points::` alongside their workers (e.g. `RewardProgram::Points::EnqueueExpiredPointsRemovalJob` + `...::RemoveAllExpiredPointsJob`) so the whole capability shares one namespace.

### Example 2: `KafkaConsumerJobs::ShopifyFlowActivityReceived::ShopifyFlowActivityJob` — fat job owning volatile business logic and fanning out to many concretes

`app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:7-156`

```ruby
def perform(message)
  @payload = message.with_indifferent_access
  if integration.blank? ... return end
  if activity_definition.blank? ... return end
  @customer = sync_customer if is_customer_activity?
  @order = sync_order if is_order_activity?
  return unless meets_activity_requirements?
  activity = Activity.new(activity_type: ..., data_json: build_activity_data_json, ...)
  Activity::Create.run(activity: activity, auth_context: auth_context)
end
# plus inline: normalize_id (gid:// regex stripping), meets_activity_requirements?,
# is_customer_activity?, build_activity_data_json, sync_customer, sync_order
```

**Why this violates the principle:** SDP/CRP violation. This 157-line job carries volatile domain logic itself — Shopify `gid://` id-normalization (`normalize_id`, `139-147`), activity-requirement policy (`meets_activity_requirements?`, `116-125`), customer/order trigger-type branching (`is_customer_activity?`/`is_order_activity?`, `80-86`), and payload assembly (`build_activity_data_json`, `149-155`) — and hard-depends on five concrete classes (`NewIntegration::ShopifyNewIntegration`, `ActivityDefinition::ShopifyFlowAction`, `Channel::Shopify::ShopifyCustomer::Sync`, `Channel::Shopify::ShopifyOrder::Sync`, `Activity::Create`). The async boundary and the business rules are fused, so changing the requirement policy or id format means re-reading the job. It is an outlier even within its own repo: sibling Kafka consumer jobs follow the thin-delegator pattern — `MatchOrderWithReferralJob` does `Order.find_by; Order::MatchAndUpdateReferral.run`, `RewardSenderJob` does `Referral.find_by; Referrals::RewardSender.run`.

**Why fizzy's version doesn't excuse this:** fizzy keeps jobs deliberately thin: `Card::CleanInaccessibleDataJob#perform` is `card.clean_inaccessible_data`, with queue/retry policy in the job and the *what* delegated to a stable model method. This job inverts that — the volatile *what* lives in the job — so it is the exact SDP arrow-direction smell fizzy's thin-delegator pattern was contrasted against, not acceptable enqueue coupling.

**What good would look like:** Push the orchestration into a command object (e.g. `ShopifyFlow::ProcessActivity.run(payload:)`) and id-normalization into a value object; leave the job as a thin `perform` that deserializes the message and delegates.

### Example 3: `NewIntegration` domain split across two sibling job namespaces (`NewIntegration::` vs `NewIntegrations::`)

`app/jobs/new_integrations/calculate_initial_repeat_purchase_rate_job.rb:1-15`, `app/jobs/new_integrations/close_uninstalled_accounts_nightly_job.rb:1-18`, `app/jobs/new_integrations/nightly_bigcommerce_webhook_health_check_job.rb:1-17`, `app/jobs/new_integration/yotpo_new_integration/sync_reviews_for_integration_job.rb:1-13`, `app/jobs/new_integration/shopify_new_integration/sync_user_job.rb:1-12` (model: `app/models/new_integration.rb`)

```ruby
# app/jobs/new_integrations/calculate_initial_repeat_purchase_rate_job.rb
module NewIntegrations               # <-- PLURAL module, no matching model
  class CalculateInitialRepeatPurchaseRateJob
    include Sidekiq::Job
    def perform
      trackable_task = TrackableTask::CalculateInitialRepeatPurchaseRate.new
      TrackableTasks::CreateAndStart.run(trackable_task:, auth_context: AuthenticatedContext.new(system: true))
    end
  end
end

# app/jobs/new_integration/yotpo_new_integration/sync_reviews_for_integration_job.rb
class NewIntegration::YotpoNewIntegration   # <-- SINGULAR, mirrors the NewIntegration model
  class SyncReviewsForIntegrationJob
    include Sidekiq::Job
    def perform(integration_id)
      integration = NewIntegration.healthy.find_by(id: integration_id) || return
      NewIntegration::StiOperations::YotpoNewIntegration::SyncReviewsToActivities.run(integration:, auth_context: AuthenticatedContext.new(system: true))
    end
  end
end
```

**Why this violates the principle:** The same domain aggregate (`NewIntegration` — a real STI base model at `app/models/new_integration.rb`) is served by TWO sibling top-level job namespaces that differ only by pluralization. The singular `NewIntegration::` deliberately mirrors the STI subclass tree and the parallel `app/operations/new_integration/sti_operations/<subtype>/` hierarchy, so it holds per-record sync jobs (Yotpo/Shopify). But the plural `NewIntegrations::` is a module with *no corresponding model* — a grab-bag of unrelated nightly/cross-cutting jobs (repeat-purchase-rate metrics, closing uninstalled accounts, a BigCommerce webhook health check) parked here only because they were spawned around integration onboarding. There is no single home for "new integration async work" (REP fails), and the plural bucket bundles classes (metrics, account closure, webhook health) that have no common reuse (CRP fails); `close_uninstalled_accounts` is really account lifecycle and `calculate_repeat_purchase_rate` is really metrics. A maintainer touching integration jobs must know which of two confusingly-named namespaces to look in.

**Why fizzy's version doesn't excuse this:** fizzy never forks one aggregate across two near-identical namespaces — every job namespace is singular and model-aligned, and it parks cross-cutting/batch work under the *same* single aggregate namespace. `app/jobs/account/incinerate_due_job.rb` (a nightly sweep) sits beside `app/jobs/account/data_import_job.rb`; `app/jobs/card/activity_spike/detection_job.rb` (metrics) sits beside the per-record `card/clean_inaccessible_data_job.rb`. So fizzy's batch/metrics jobs for an aggregate live under the one singular namespace — exactly where smile-core's `NewIntegrations::` jobs should be — confirming the second plural namespace is the defect.

**What good would look like:** Collapse to one model-aligned namespace (`NewIntegration::`) for jobs that act on the aggregate, and relocate the genuinely cross-cutting jobs in the plural bucket to namespaces that match what they actually change with — e.g. `Account::CloseUninstalledAccountsNightlyJob` and `Metrics::CalculateInitialRepeatPurchaseRateJob` — so each job sits with the capability it serves.

**Sibling failure — vendor-scoped operation namespaces (CCP/CRP):** The same `StiOperations` device packages operations by *vendor mechanism*, not by axis of change. `app/operations/billing_subscriptions/sti_operations/shopify/` holds five Shopify-only operations (`apply_usage_charges.rb:14`, `create_app_subscription.rb`, `reconcile_chargeable_subscription.rb`, …); adding a second billing provider duplicates the entire namespace rather than dropping a variant behind one stable seam (CRP — these classes are reused together only because they share a vendor, not a reason to change). `app/operations/new_integration/sti_operations/bigcommerce_new_integration/sync_shop.rb:2` packs 30+ private helpers and an inline `BigcommerceExternalServiceWrapper` call into one operation, mixing transport, vendor mapping, and multi-model writes (REP/SRP). The `StiOperations` namespace mirrors the STI *model* tree, so a maintainer must navigate parallel vendor hierarchies in both `app/models` and `app/operations` for one capability. (The behavior-coupling angle of these same trees is `solid-principles-bad.md` Operation Example 1.)

**What good would look like:** Package by capability and let the integration domain object own its vendor specifics behind an Anti-Corruption Layer (`integration.sync_shop` dispatching through a thin per-vendor adapter), so "sync a shop" lives in one place and a new provider is a new adapter, not a cloned `sti_operations/<vendor>/` directory.

### Example 4: `CompleteVipTierChangeJob` — one whole capability cloned across two Kafka-topic namespaces (job *and* consumer)

`app/jobs/kafka_consumer_jobs/reward_fulfillment_completed/complete_vip_tier_change_job.rb:1-21`; `app/jobs/kafka_consumer_jobs/reward_fulfillment_failed/complete_vip_tier_change_job.rb:1-21`; consumers `app/consumers/reward_fulfillment_completed/complete_vip_tier_change_consumer.rb:1-11` and `app/consumers/reward_fulfillment_failed/complete_vip_tier_change_consumer.rb:1-11` (routed at `config/karafka_routes.rb:122,126`)

```ruby
# app/jobs/kafka_consumer_jobs/reward_fulfillment_completed/complete_vip_tier_change_job.rb
module KafkaConsumerJobs::RewardFulfillmentCompleted   # vs ...::RewardFulfillmentFailed — only this line differs
  class CompleteVipTierChangeJob
    include Sidekiq::Job
    include Sidekiq::RewardFulfillmentConfiguration

    def perform(reward_fulfillment_id)
      reward_fulfillment = RewardFulfillment.find_by(id: reward_fulfillment_id) || return
      vip_tier_change = reward_fulfillment.vip_tier_change || return
      auth_context = AuthenticatedContext.new(system: true)

      # If any other fulfillments associated with this tier change are
      # still pending, we can't yet mark the tier change as complete
      return if vip_tier_change.reward_fulfillments.pending.present?

      VipTierChanges::Complete.run(vip_tier_change: vip_tier_change, auth_context: auth_context)
    end
  end
end

# app/jobs/kafka_consumer_jobs/reward_fulfillment_failed/complete_vip_tier_change_job.rb  (byte-for-byte identical body)
module KafkaConsumerJobs::RewardFulfillmentFailed
  # ...exact same 20 lines...
end
```

**Why this violates the principle:** The two jobs are byte-for-byte identical apart from the module-name prefix (verified: raw `diff` of the bodies returns 1 line — the `module` declaration; normalize the namespace token and the diff is 0; 21 lines each). "Complete the VIP tier change once no sibling fulfillments are still pending" is one capability with one axis of change, yet it is physically split into two files under two Kafka-topic namespaces (`RewardFulfillmentCompleted`, `RewardFulfillmentFailed`). The namespace records only *which event fired*, not any behavioral difference — both topics need the identical follow-up. This is a direct CCP/CRP violation: a change to the completion guard (e.g. the `pending?` check) must be made twice, with two chances to drift, and there is no stable shared unit either topic depends toward. The duplication even compounds one layer up — the two enqueuing consumers are clones too, differing only in the namespace token. (Contrast Example 1, where the two *halves* of one capability are split; here a *whole* capability is copied.)

**Why fizzy's version doesn't excuse this:** fizzy realizes the opposite — when multiple triggers need the same follow-up, they all depend *toward* one shared unit rather than each carrying a copy: the two-layer `::Eventable` abstraction routes every aggregate's events through one shared recorder, and `AccountTenanted` is prepended once into `ApplicationJob` for every job to share. fizzy never forks an identical job per triggering event.

**What good would look like:** One shared `KafkaConsumerJobs::CompleteVipTierChangeJob` (or a `VipTierChanges::CompleteFromFulfillment` operation) that both consumers enqueue; the only topic-specific part is `job_arguments_from_message`, so the capability lives in exactly one place.

### Example 5: `RefreshCustomerTierJob` — same tier-refresh follow-up cloned across two Kafka-topic namespaces

`app/jobs/kafka_consumer_jobs/order_updated/refresh_customer_tier_job.rb:1-19`; `app/jobs/kafka_consumer_jobs/points_transaction_created/refresh_customer_tier_job.rb:1-17`; consumers `app/consumers/order_updated/refresh_customer_tier_consumer.rb` and `app/consumers/points_transaction_created/refresh_customer_tier_consumer.rb` (routed at `config/karafka_routes.rb:85,94`)

```ruby
# order_updated/refresh_customer_tier_job.rb
class KafkaConsumerJobs::OrderUpdated::RefreshCustomerTierJob
  include Sidekiq::Job
  sidekiq_options queue: :customer_tier_calculate_high

  def perform(order_id)
    order = Order.includes(customer: :customer_locale_preference).find_by(id: order_id) || return
    return if order.performed_by_guest?
    auth_context = AuthenticatedContext.new(system: true)
    SmileI18n.with_locale(account: order.account_id, customer: order.customer) do
      RewardProgram::StiOperations::MilestoneVip::RefreshCustomerTier.run(customer: order.customer, auth_context: auth_context)
    end
  end
end

# points_transaction_created/refresh_customer_tier_job.rb — same shape, only the record load differs
class KafkaConsumerJobs::PointsTransactionCreated::RefreshCustomerTierJob
  # perform(points_transaction_id): loads PointsTransaction instead of Order (no guest guard),
  # then the identical with_locale + RefreshCustomerTier.run(customer:, auth_context:)
end
```

**Why this violates the principle:** The shared capability is "given a record that carries a customer, refresh that customer's VIP tier." Both copies resolve `record.customer` and delegate to the same `RewardProgram::StiOperations::MilestoneVip::RefreshCustomerTier` operation inside the identical `SmileI18n.with_locale` wrapper. The only genuine variation is *how the customer is loaded from the message* (an `Order`, with a guest-skip guard, vs a `PointsTransaction`); the post-load logic is pure clone (`diff` of the bodies = ~5 lines, all in the load step; the two consumers differ only in namespace and the payload key `:order` vs `:points_transaction`). One axis of change — the refresh policy — is split across two topic namespaces. This is a softer case than Example 4 because the load step legitimately differs, but it is the same defect: the reusable granule has been copied, not shared.

**Why fizzy's version doesn't excuse this:** as in Example 4, fizzy funnels many triggers into one shared unit (`::Eventable`, `CardScoped`) instead of cloning the follow-up per trigger; the per-source difference would be a thin adapter, not a forked job.

**What good would look like:** A shared job/operation taking `(customer_id)` that owns the guest-skip + locale-wrap + `RefreshCustomerTier.run`; each topic supplies only a small adapter resolving the customer from its own message shape, so the refresh policy changes in exactly one place.

## Takeaways

- **Two opposite failure modes, one root cause.** God models (`Account`, `Customer`) pack *unrelated* axes of change into one file; scattered policies (the `admin/` `remove_image` action copied across eleven controllers, the `CompleteVipTierChangeJob`/`RefreshCustomerTierJob` Kafka-topic clones, the `RemoveAllExpiredPointsJob` twin) split *one* axis of change across files/namespaces. Both break CCP/CRP — the unit boundary just doesn't track the axis of change.
- **Duplication-as-coupling has already drifted in practice.** Two of the eleven `admin/` `remove_image` copies have already diverged — `VipTiersController` added an `allowed_includes: ALLOWED_INCLUDES` argument, and `ReferralLandingPromptsController` forked into a `find_or_create` + `render blueprint:` shape with a hardcoded `:customized_icon` — proof that "copy the action per controller" is not a stable equilibrium.
- **Watch the dependency arrow on stable records.** `RewardFulfillment#reward_program` is the canonical inversion: a foundational record reaching *back* into the volatile concretes that point at it via a `case source_type` switch (with no `source_id` FK to do it polymorphically) — a cycle and an SDP violation in one method.
- **The fizzy yardstick is direction and cohesion, not the use of concerns/jobs/namespaces themselves.** Every violation here has a fizzy counterpart that does the inverse idiomatically (composed `Card`, single `CardScoped`, polymorphic `eventable`, thin delegating jobs, one singular aggregate namespace), so none of these can be waved off as "just idiomatic Rails."

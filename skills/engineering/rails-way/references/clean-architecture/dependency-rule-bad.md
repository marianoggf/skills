# Dependency Rule & Concentric Circles — ANTI-PATTERN Reference (smile-core)

This is an ANTI-PATTERN reference: every example below is a *verified* violation of Clean Architecture's Dependency Rule, where source-code dependencies are supposed to point only inward (outer rings — Frameworks/Drivers, Interface Adapters — depend on inner rings — Use Cases, Entities — never the reverse). The recurring failure in smile-core is the inversion of that arrow: inner-ring entities reaching outward by name to use-case classes, the asset pipeline becoming a hard dependency of the domain, and business/eligibility rules migrating outward into controllers and jobs. Each entry pairs the real code with why it inverts the rule and what the inward-pointing version would look like.

## Violation signals

- An `ApplicationRecord` entity (inner ring) names and calls a use-case/operation class in an outer ring (e.g. `ShopifyVipMetafieldSyncs::SetMetafields.run(...)`, `Account::Reset.run(...)`, `Accounts::CalculateFeatureFlagsHash.run(...)`).
- An entity *orchestrates* a multi-step workflow across several outer interactors inside a `transaction`, instead of owning the behavior itself.
- An entity fabricates an interface-adapter concern (e.g. building an `AuthenticatedContext`) deep inside the domain object.
- A model computes its own attribute value by reaching into the view/asset-pipeline (`ActionController::Base.helpers.image_url(...)`) — the domain cannot resolve its own default without the framework being booted.
- A controller re-implements a domain invariant that already lives in a use case (e.g. the negative-balance guard), often against a stale/unlocked in-memory value, diverging from the authoritative inner-ring rule.
- A job (Frameworks/Drivers ring) owns the *which/whether* decision — eligibility proxies, matching, branching, payload shaping — instead of delegating to one named inward verb, with no domain predicate to delegate to.

## Model examples

### Example 1: `ShopifyVipMetafieldSync` — entity delegates almost everything to an outer Use-Case ring

`app/models/shopify_vip_metafield_sync.rb:11-19,90-122`

```ruby
class << self
  def set_metafields(...)
    ShopifyVipMetafieldSyncs::SetMetafields.run(...)
  end
  def set_metafield_for_customers(...)
    ShopifyVipMetafieldSyncs::SetCustomersVipMetafields.run(...)
  end
end

def update_metafield_definition(variables)
  ShopifyVipMetafieldSyncs::UpdateMetafieldDefinition.run(shopify_vip_metafield_sync: self, variables: variables)
end

private

def create_metafield_definition
  ShopifyVipMetafieldSyncs::CreateAndPinMetafieldDefinition.run(shopify_vip_metafield_sync: self)
end

def start_full_sync
  ShopifyVipMetafieldSyncs::StartFullSync.run(shopify_vip_metafield_sync: self)
end

def stop_full_sync
  ShopifyVipMetafieldSyncs::StopFullSync.run(shopify_vip_metafield_sync: self)
end
```

Why this violates the principle: The Dependency Rule says Use Cases depend on Entities, never the reverse. Here the Entity (an `ApplicationRecord`) reaches OUTWARD by concrete name to the whole `ShopifyVipMetafieldSyncs::*` interactor ring — every class method, AASM before-hook (`start_full_sync`/`stop_full_sync`/`create_metafield_definition`), and public verb hands off to a named use-case object. The model cannot perform its own behavior; its logic lives in an outer ring it depends on. Dependencies point outward, the opposite of the rule.

Why fizzy's version doesn't excuse this: Fizzy has no interactor/service layer at all (grep for `::*.run(`/`::*.call(` in fizzy/app/models returns nothing) — its entities own their verbs (`card.publish`, `webhook.trigger`) or define inward ports (`Search::Record`, `PushTarget`); they never name an outer use-case class, so this is not the idiomatic Rails baseline fizzy blesses.

What good would look like: Pull the sync behavior back onto the entity (or behind a port the entity owns and the Shopify driver implements), so the dependency arrow runs from the outer Shopify adapter inward to the model — not from the model out to `ShopifyVipMetafieldSyncs::*`.

### Example 2: `Account#uninstall` / `#new_feature_flags` — entity orchestrates outer interactors

`app/models/account.rb:284-298,601-613`

```ruby
def uninstall(reason: nil)
  return if uninstalled?
  NewIntegration.transaction do
    NewIntegration::Destroy.run(
      new_integration: platform_integration,
      force: true,
      destroy_dependencies: false,
      reason: reason,
      auth_context: AuthenticatedContext.new(system: true)
    )
    Account::Reset.run(account: self, auth_context: AuthenticatedContext.new(system: true))
  end
end

def new_feature_flags
  Accounts::CalculateFeatureFlagsHash.run(
    account: self,
    auth_context: AuthenticatedContext.new
  )
end
```

Why this violates the principle: The `Account` entity reaches outward to named use-case classes in an outer ring (`NewIntegration::Destroy`, `Account::Reset`, `Accounts::CalculateFeatureFlagsHash`) and even orchestrates a multi-step workflow across them inside a transaction. Inner code (the entity) is depending on — and coordinating — outer Use Cases, inverting the dependency arrow. It also fabricates an `AuthenticatedContext` (an auth/interface-adapter concern) deep inside the domain object.

Why fizzy's version doesn't excuse this: Fizzy entities own this kind of intent themselves (e.g. `User#draft_new_card_in`, `Card#publish`) and never delegate to a named outer interactor or build an auth context; the equivalent 'reset/uninstall' workflow in fizzy would be a method on the entity, so fizzy's idiom does not excuse routing entity behavior out to `Accounts::*`/`Account::Reset`.

What good would look like: Either keep the uninstall/reset behavior as plain methods on `Account` (inner logic), or invert it — let an outer interactor depend on `Account`, not `Account` on the interactor; the entity should not name or sequence outer use-case classes.

### Example 3: `CustomerAccountPageSetting` default_*_url (representative of ~100 `ActionController::Base.helpers.image_url` calls across models)

`app/models/customer_account_page_setting.rb:14-29`; same pattern in `app/models/nudge.rb:71`, `app/models/nudge_definition.rb:69`, `app/models/wallpaper_option.rb:15`, `app/models/vip_tier.rb:166`, `app/models/app_listing.rb:27-29`, `app/models/reward_definition.rb:87` and ~95 more reward_definition/activity_definition/reward_program_definition files

```ruby
def default_hero_image_url
  ActionController::Base.helpers.image_url("customer-account-page/hero.png")
end

def default_redeeming_modal_image_url
  ActionController::Base.helpers.image_url("customer-account-page/redeeming-modal.png")
end

def default_product_image_fallback_url
  ActionController::Base.helpers.image_url("customer-account-page/product.png")
end

def default_points_program_icon_url
  ActionController::Base.helpers.image_url("customer-account-page/points-program-icon.svg")
end
```

Why this violates the principle: These default-attribute methods are domain accessors (the model decides what its default hero/icon image is), but they compute that value by calling into `ActionController::Base.helpers.image_url` — the controller/view asset-pipeline, squarely in the Frameworks/Drivers ring. Inner entity code thus depends on the asset host, digest fingerprinting, and asset-pipeline configuration of the outer ring; the model literally cannot resolve its own default value unless the controller/view framework is booted. Repeated ~106 times across models, this makes the asset pipeline (an outer concern) a hard dependency of the domain layer instead of the domain exposing a stable identifier the outer ring resolves to a URL.

Why fizzy's version doesn't excuse this: fizzy models never touch the asset pipeline (no `image_url`/`asset_path`/`ActionController::Base.helpers` anywhere in `app/models`). Its "default avatar" is stable domain data — `User::Avatar#avatar_background_color` (`app/models/user/avatar.rb:31-33`) returns a color constant — and rendering into an image/URL happens in the outer ring (`app/views/users/avatars/show.svg.erb`, `BridgeHelper#bridge_icon`'s `asset_url` in `app/helpers/bridge_helper.rb:3`). Where a model-layer payload genuinely needs a URL it uses route url_helpers inside a dedicated boundary payload object (`Notification::DefaultPayload#avatar_url`, `default_payload.rb:38-40`), never `ActionController::Base.helpers` on the entity.

What good would look like: Have the model expose a stable asset key/identifier (e.g. `"customer-account-page/hero.png"`) and resolve it to a full URL in the serializer/presenter or via an injected asset-resolver port; the model should depend on an abstraction it owns, not on `ActionController::Base.helpers`.

## Controller examples

### Example 1: `ShopifyFlow::AdjustPointsBalanceController#create` — negative-balance domain rule re-implemented in the controller

`app/controllers/shopify_flow/adjust_points_balance_controller.rb:19-49`, `app/operations/points_transaction/apply.rb:65-69,157-159`, `app/models/customer.rb:103-105,239-241`

```ruby
def create
  points_change = evaluate_points(params.dig(:properties, :points))
  customer = find_or_create_shopify_customer_from_online_store(
    account: auth_context.account,
    shopify_customer_id: normalized_customer_id,
    trigger_signup: false
  )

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
end
```

Why this violates the principle: The 'a points adjustment cannot drive a customer's balance negative' invariant is a core domain rule that already lives in the inner ring: `PointsTransaction::Apply` computes `new_balance = customer.points_balance + points_change` (apply.rb:157-159) and raises `Errors::ValidationError` when `new_balance < 0` (apply.rb:65-69) — and it does so correctly, after acquiring a Redis mutex on `customer.points_balance_mutex_key` and reloading the customer to read the committed balance. This controller re-implements that same business rule outward at line 27, computing `customer.points_balance + points_change < 0` itself against a stale, unlocked in-memory balance, before the operation runs. Business logic has migrated from the use-case into the interface-adapter ring, and the controller now depends on the model's raw `points_balance` column to make a domain decision rather than asking the domain. Worse, because it runs the check outside the mutex/reload that `Apply` uses, the controller's copy of the rule is racy and can diverge from the authoritative one.

Why fizzy's version doesn't excuse this: Fizzy controllers carry no such policy: `Cards::TriagesController` calls `@card.triage_into(column)` and lets the model own the rules; the closest analog here, `V1::PointsTransactionsController#create` (v1/points_transactions_controller.rb:24-56), creates a `PointsTransaction` and hands the whole balance decision to `PointsTransaction::Apply.run` without re-checking the balance itself — proving the negative-balance guard is meant to live inward, and that this controller is the outlier, not the convention.

What good would look like: Delete the controller's balance arithmetic and let `PointsTransaction::Apply` be the single authority for the negative-balance rule (it already raises `Errors::ValidationError` under the mutex); translate that domain error into the Shopify-Flow `{message:}`/400 response in `handle_shopify_flow_error` instead of pre-computing the rule from the raw `points_balance` column.

> Only one controller-level violation was verified for this topic. Additional examples were intentionally not fabricated or padded — the single entry above is the verified one.

## Job examples

### Example 1: `ShopifyFlowActivityJob` — multi-step business workflow embedded in the job

`app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:7-58,80-86`

```ruby
def perform(message)
  @payload = message.with_indifferent_access
  if integration.blank? ... return
  if activity_definition.blank? ... return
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
  Activity::Create.run(activity: activity, auth_context: auth_context)
end
```

Why this violates the principle: The job (outer Frameworks/Drivers ring) carries the whole business workflow: resolve integration, resolve the activity definition, decide customer-vs-order handling (`is_customer_activity?`/`is_order_activity?`), enforce eligibility (`meets_activity_requirements?`), and shape the activity's `data_json`. Only the final persist is delegated to `Activity::Create`. Domain decisions and orchestration live in the job rather than inward, so the outer ring owns logic the inner ring should.

Why fizzy's version doesn't excuse this: Every in-scope fizzy job is a thin delegator/infra wrapper — it calls one inward verb (`record.create_mentions(mentioner:)`, `webhook.trigger(event)`) and embeds no matching/eligibility rules; the 'which/whether' lives on the entity. This job embeds exactly the rules fizzy keeps inward, so the after_commit-enqueue allowance does not cover it.

What good would look like: Move the resolve/sync/eligibility/data-shaping into a single domain entry point (e.g. `Activity.ingest_shopify_flow(payload)` or one interactor) so the job just deserializes the message and calls that one verb.

### Example 2: `CustomerNotification::DeliverPointsExpiryReminderJob` — eligibility policy owned by the job

`app/jobs/customer_notification/deliver_points_expiry_reminder_job.rb:14-21`; enqueued by `app/operations/reward_program/send_all_pending_points_expiry_reminders.rb:128`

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

Why this violates the principle: The job is the sole owner of the eligibility POLICY for who qualifies to receive a points-expiry reminder. Two of the gates are not mere presence guards but domain decisions: 'customer must have an earned (reward-fulfillment-sourced) points transaction' is explicitly a business PROXY ('the best proxy we have for points earned through explicit customer action'), and 'customer must have placed an order' is a business rule about audience. The job reaches into the ORM to express these rules directly via raw association traversal (`customer.points_transactions.with_source_type(...).any?`, `customer.orders.any?`). The 'whether to notify' decision is the inner domain's responsibility, but here it has migrated outward into the framework/job ring — and crucially the enqueuing operation `SendAllPendingPointsExpiryReminders` (which already selects candidate customers, line 128) does NOT contain these two rules anywhere, so the job, not a domain object, defines them. Inner notification policy depending on outward job infrastructure is the inversion of the Dependency Rule.

Why fizzy's version doesn't excuse this: Fizzy keeps the whether-to-notify decision INSIDE the domain: `Notifier#should_notify?` (and recipient selection in `Notifier#recipients`) owns the policy, and `NotifyRecipientsJob` is a one-line delegate (`notifiable.notify_recipients`) that contributes no eligibility rules. Fizzy's other thin jobs add only infrastructure (queues, retries, cursors). Here the analogous 'should this customer be notified' proxy rules live in the job itself with no domain predicate (e.g. `customer.eligible_for_points_expiry_reminder?`) to delegate to.

What good would look like: Move the eligibility proxies into a domain predicate the job delegates to (e.g. `Customer#eligible_for_points_expiry_reminder?` wrapping the earned-transaction proxy and the placed-an-order rule, or fold them into the candidate selection in the `SendAllPendingPointsExpiryReminders` operation), leaving the job to call one named domain check plus its infrastructure (locale, delivery, error handling).

> Two job-level violations were verified. A third was intentionally not fabricated or padded — only the verified entries appear above.

## Takeaways

- The dominant smile-core failure is the **inverted arrow**: inner-ring entities (`ShopifyVipMetafieldSync`, `Account`) naming and orchestrating outer-ring use-case classes, the exact reverse of "Use Cases depend on Entities."
- **The asset pipeline has become a domain dependency**: ~106 model methods compute their own default attribute values via `ActionController::Base.helpers.image_url`, so entities cannot resolve their own state without the view framework booted.
- **Business rules have leaked outward** into controllers and jobs — a duplicated, racy negative-balance guard in `AdjustPointsBalanceController`, and whether-to-notify eligibility policy owned entirely by `DeliverPointsExpiryReminderJob` — when the authoritative inner-ring home (`PointsTransaction::Apply`, a domain predicate) exists or should exist.
- Fizzy is the load-bearing contrast in every case: it has no interactor ring for entities to call, keeps URL/asset resolution in the outer ring, and keeps controllers/jobs as thin delegators to domain verbs — so none of these patterns are excused by an idiomatic-Rails baseline.

# Entities & Use Cases — ANTI-PATTERN Reference (smile-core)

This is an **anti-pattern reference**: a catalogue of verified, adversarially-reviewed violations of Clean Architecture's innermost circles in smile-core. Each example shows enterprise/application business rules that have leaked *out* of the domain — into god-object models, controllers, and Sidekiq/Kafka jobs — or domain entities that have been hollowed out into anemic DB rows whose real rules live in a parallel transaction-script layer. Contrast every case against the fizzy GOOD doc: the fix is always to put the rule on the entity or in one cohesive use case, and reduce the delivery mechanism to a single call.

## Violation signals

- A domain entity computes its core business question by reaching outward to a named use case / interactor (`SomeThing::Operation.run(...)`), and even synthesizes the outer ring's `AuthenticatedContext`.
- A model is simultaneously a **god object** (hundreds of lines, a dozen unrelated concerns) and **anemic** (the interesting rules delegate out to `SomeNamespace::*` operations and just memoize the result).
- A model header explicitly forbids callers from mutating the record directly and tells them to route through an external operation — the entity cannot perform its own core invariant.
- A controller action computes multi-step domain invariants inline against `params` and persists with `update!`, with no domain method or operation owning the rule (so a job/console/second endpoint can bypass it).
- A controller assembles a non-trivial multi-join domain query that *defines* a domain concept ("a rewarded order activity") in raw ActiveRecord.
- A Sidekiq/Kafka job parses an external payload, branches on domain state, enforces eligibility/idempotency rules, normalizes ids, and assembles entities field-by-field — i.e. the job *is* the use case, with at most a terminal `Operation.run` tacked on.
- The same state-change-consequence rule is duplicated across sibling jobs, confirming the policy lives in the delivery mechanism rather than the domain.

## Model examples

### Example 1: `CustomerActivityRule` — availability rule depends on an outer matcher use case

`app/models/customer_activity_rule.rb:19-33,52-56`

```ruby
def is_available?
  set_has_is_available_run
  return false unless activity_rule.is_available_to_customer?(customer)
  rate_limit_conditions.each do |condition|
    match_result = Condition::MatchesActivity.run(condition: condition, activity_rule: activity_rule, activity: activity_stub, auth_context: rule_condition_auth_context)
    unless match_result.matches?
      set_not_available_reason(condition, match_result)
      return false
    end
  end
  true
end

def customer_matches_rule_customer_conditions?
  activity_rule.customer_award_conditions.all? do |condition|
    Condition::MatchesActivity.run(condition: condition, activity: activity_stub, activity_rule: activity_rule, auth_context: rule_condition_auth_context).matches?
  end
end
```

Why this violates the principle: This domain object (the rule-availability entity) computes its core business question — is this rule available to this customer — by reaching outward to the `Condition::MatchesActivity` use case and synthesizing an `AuthenticatedContext`. The decision logic the entity exists to express is actually owned by an outer interactor it depends on; the inner ring depends on the outer ring. `Condition::MatchesActivity` includes `Smile::Operation` + `Smile::Policy` (`app/operations/condition/matches_activity.rb:1-4`), i.e. an outer-ring interactor/policy, and the entity even hand-builds the outer ring's auth context via `AuthenticatedContext.new(system: true)` (line 100).

Why fizzy's version doesn't excuse this: Fizzy keeps selection/eligibility rules inward as scopes/methods on the entity itself (`Webhook.triggered_by`, `Notifier#should_notify?`) — the outer ring calls in. It never has a domain predicate delegate to a named outer matcher object with a hand-built auth context, so this is not fizzy's accepted polymorphism/concern idiom.

What good would look like: Move the condition-matching predicate behind a method the `Condition` entity owns (`condition.matches?(activity, customer)` lives inward), and let `CustomerActivityRule` call that domain method rather than the outer `Condition::MatchesActivity.run` interactor.

### Example 2: `Account` (god object / kitchen-sink entity)

`app/models/account.rb:1-779` (key: `:271` platform_type, `:462-476` colors, `:540-579` currency, `:601-613` feature flags/usage, `:615-635` billing provider, `:696-746` trial & order-limit)

```ruby
def primary_color
  customized_primary_color || default_primary_color
end

def currency_conversion_rate
  return 1 if currency_code.nil?
  Money.default_bank.get_rate("USD", currency_code) || 1
rescue Money::Currency::UnknownCurrency
  1
end

def new_feature_flags
  Accounts::CalculateFeatureFlagsHash.run(account: self, auth_context: AuthenticatedContext.new)
end

def trial_eligible?
  trial_eligibility[:eligible]
end

def requires_plan_upgrade_to_enable_reward_program?
  is_past_order_limit_grace_period && ["free", "free-2026-01", "starter-2023-04", "essential-2026-01", "standard-2026-01"].include?(chargeable_billing_subscription.base_plan_slug)
end
```

Why this violates the principle: A single 779-line class crams together a dozen unrelated enterprise concerns: brand colors, currency conversion, billing-provider resolution, trial eligibility, order-limit flags, Stripe customer handles, channel lookups, feature flags, and platform detection. This is the opposite of "one operation per use-case/command object." Worse, the rules that are genuinely interesting are not even here: `trial_eligible?`, `eligible_trial_type`, `usage_limits`, `new_feature_flags`, and order-limit predicates all just delegate to `Accounts::*` operation objects and cache the result (`trial_eligibility`, `order_limit_flags`). So the entity is simultaneously a god object (too many responsibilities) and anemic (the real rules live elsewhere), with the model acting as a façade of getters over an external transaction-script layer.

Why fizzy's version doesn't excuse this: fizzy's `Account` is sliced into focused single-purpose concerns (`Account::Incineratable#incinerate` etc.), each exposing one verb-named operation that actually encodes and executes the rule on the entity; it never becomes a 779-line hub of unrelated getters delegating out to a parallel operations layer, so the fizzy precedent of "rules on the model" does not license this kitchen-sink-plus-delegation shape.

What good would look like: Break `Account` into cohesive concerns by capability (`Account::Currency`, `Account::Branding`, `Account::Trial`, `Account::OrderLimits`) and let the rule live where it executes; where an `Accounts::*` operation already owns the rule, call it from a focused concern rather than fanning dozens of pass-through readers off the root model.

### Example 3: `PointsTransaction` (anemic entity — rows with no rules)

`app/models/points_transaction.rb:1-7` (header warning), `:120-159` (predicates); `app/operations/points_transaction/apply.rb` (where the rules actually live); identical pattern: `app/models/customer.rb:1-3`

```ruby
# This is the model for points_transactions ...
# These records should ALWAYS be manipulated through the PointsTransaction::Apply and
# PointsTransaction::Cancel operations!
# Manipulating them directly may result in the points_transactions records
# and the customer's actual points_balance getting out of sync. Don't do it!
class PointsTransaction < ApplicationRecord
  # ...
  def spends_points?
    points_change < 0
  end

  def awards_points?
    points_change > 0
  end

  def cancelled?
    cancelled_by_points_transaction_id.present?
  end
```

Why this violates the principle: The central enterprise rule of this entity — "applying a points transaction must atomically adjust the owning customer's points_balance" — is deliberately NOT on the entity. The class header forbids callers from mutating it directly and pushes all behavior into `PointsTransaction::Apply` / `::Cancel`. What remains on the model is just scopes, validations, and trivial boolean getters (`spends_points?`, `awards_points?`, `cancelled?`). The entity is a DB row that cannot perform its own core operation; the business rule that ties the transaction to the balance lives entirely outside the domain object. The `Customer` model carries the same "use the operations to adjust the balance" warning, so the points domain has no entity that owns the points invariant.

Why fizzy's version doesn't excuse this: fizzy concentrates the rule on the entity itself — `Card#close` runs the closure inside the model's own transaction and emits the event; it never tells callers "do not mutate this record, go use an external operation" nor reduces the model to passive getters, so this is the precise inverse of the fizzy entity rather than the "rules on AR models" pattern fizzy endorses.

What good would look like: Give `PointsTransaction` (or a thin `Customer#apply_points_transaction`) a real domain method that wraps the balance adjustment + record creation in one transaction, so the invariant is enforced by the entity that owns it instead of relying on every caller to remember to route through a separate operation object.

## Controller examples

> Only two controller violations were verified for this topic. Additional controllers were searched; fabrication/padding to reach three was intentionally avoided.

### Example 1: `ShopifyExtensions::InitController#order_activity` (domain query + ownership rule in controller)

`app/controllers/shopify_extensions/init_controller.rb:116-151`

```ruby
def order_activity
  param! :external_order_id, String, required: true
  param! :email, String, required: auth_context.guest?
  raise Errors::UnauthorizedError if !auth_context.guest? && !auth_context.customer?

  orders = Order.all
  orders = policy_scope(orders) if auth_context.customer?
  orders = orders.where(account_id: identified_integration.account_id) if auth_context.guest?
  order = orders.where(external_id: params[:external_order_id]).take!

  raise Errors::NotFoundError if params[:email].present? && params[:email] != order.customer.email

  activities = Activity.all
  activities = policy_scope(activities) if auth_context.customer?
  activities = activities.where(account_id: identified_integration.account_id) if auth_context.guest?
  activities = activities.joins(activity_rule_matches: :reward_fulfillment)
    .includes(activity_rule_matches: :reward_fulfillment)
    .where(activity_type: "shopify_order", external_id: order.external_id)
  activities = activities.where.not(activity_rule_matches: {rewarded_at: nil})
    .or(activities.where.not(reward_fulfillments: {scheduled_fulfillment_at: nil}))

  respond_with(activities.first!, ...)
end
```

Why this violates the principle: The whole application-specific operation "find the reward-bearing activity for a given order" is implemented in the action: the ownership rule (404 if the supplied email doesn't match the order's customer) and a non-trivial domain query (activities joined to `reward_fulfillments`, filtered to those that were `rewarded_at` or have a `scheduled_fulfillment_at`) are both expressed in raw ActiveRecord in the controller. This is business logic smeared across the delivery mechanism instead of living in a use case / query object or on the `Order`/`Activity` domain, and the definition of "a rewarded order activity" is duplicable and bypassable.

Why fizzy's version doesn't excuse this: fizzy controllers resolve params into a domain object and make exactly one use-case call (`column = ...find(params[:column_id]); @card.triage_into(column)`); they never assemble multi-join domain queries or enforce record-ownership rules inline — and note smile-core itself has a query-object layer (`app/queries`) it simply isn't using here.

What good would look like: Extract a `RewardedOrderActivityForCustomerQuery` (or an `Order#rewarded_activity_for` domain method) that encapsulates the join/filter and the email-ownership check, and reduce the action to param parsing + one call + `respond_with`.

### Example 2: `Partners::UsersController#email` (multi-step domain invariants inline)

`app/controllers/partners/users_controller.rb:59-115` (rules at `:64`, `:78`, `:92`; persistence at `:106`). Contrast sibling: same file `:21-57` (`#password` delegates to `update_with_password`). Model lacks any email-change use case: `app/models/partner_user.rb` (no `change_email`; has `valid_password?`, `update_with_password`, `verification_credentials_match?:81`).

```ruby
def email
  param! :id, Integer, required: true
  partner_user = partner_user_from_id
  old_email = partner_user.email

  unless partner_user.valid_password?(email_update_params[:password])
    # ...audit log...
    respond_with_validation_error(message: "Password is incorrect")
    return
  end

  if partner_user.email.downcase == email_update_params[:email].downcase
    # ...audit log...
    respond_with_validation_error(message: "New email cannot be the same as the current email")
    return
  end

  if email_update_params[:email_confirmation] != email_update_params[:email]
    # ...audit log...
    respond_with_validation_error(message: "Email confirmation does not match")
    return
  end

  partner_user.update!(email: email_update_params[:email])
  # ...audit success...
end
```

Why this violates the principle: The enterprise rule "a partner user may change their email only if (a) they re-authenticate with their current password, (b) the new email differs from the current one, and (c) the confirmation field matches" is smeared across the controller action rather than living on a domain object. The three invariants are computed inline against framework data (`email_update_params`), and persistence (`partner_user.update!`) happens in the controller. There is no `PartnerUser#change_email` method and no `Partners::Users::ChangeEmail` operation, so the use case has no delivery-agnostic home: a console script, a job, or a second endpoint could call `partner_user.update!(email:)` and bypass the password re-auth and sameness/confirmation checks entirely. The rules know they are HTTP (they return early with `respond_with_validation_error` and emit request-scoped `AuditLogger` events), which is exactly the inversion the topic warns against.

Why fizzy's version doesn't excuse this: This is NOT fizzy-idiomatic and the file itself proves it: the sibling `#password` action one method up (`:25`) hands the entire credential rule to a single domain method, `partner_user.update_with_password(...)`, and merely maps the model's errors onto a response — the canonical "controller calls one use case, branches on its plain return value" shape from the fizzy doc's `AssignmentsController` example. The codebase also already concentrates other `PartnerUser` credential rules on the model (`verification_credentials_match?`, `valid_password?`), so the email-change rules being inlined is a deliberate deviation, not the house style. fizzy's email-confirmation controllers re-check ownership but delegate the state change to a model; none of them enumerate multi-step domain invariants inline before persisting.

What good would look like: Move the three invariants and the persistence behind one verb-named use case — e.g. `partner_user.change_email(new_email, confirmation:, current_password:)` on the model (mirroring `update_with_password`), or a `Partners::Users::ChangeEmail` operation — that raises a domain validation error on each failed rule; the controller then makes one call and maps the outcome to a response, just like `#password` does.

## Job examples

### Example 1: `KafkaConsumerJobs::ShopifyFlowActivityReceived::ShopifyFlowActivityJob` (use case lives in the job)

`app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:7-58,:80-155`

```ruby
def perform(message)
  @payload = message.with_indifferent_access
  return if integration.blank?
  return if activity_definition.blank?

  @customer = sync_customer if is_customer_activity?
  if is_order_activity?
    @order = sync_order
    @customer = @order.try(:customer)
  end
  return unless meets_activity_requirements?

  activity = Activity.new(
    activity_type: activity_definition.activity_type,
    account_id: activity_definition.account_id,
    integration: integration, activity_definition: activity_definition,
    customer: @customer, data_json: build_activity_data_json,
    external_id: @payload[:action_run_id])

  Activity::Create.run(activity: activity, auth_context: auth_context)
end
```

Why this violates the principle: Although it ends in `Activity::Create.run`, the job IS the use case: it decides whether the payload is a customer- vs order-triggered activity (`is_customer_activity?`/`is_order_activity?` against `ActivityDefinition` trigger-type constants), syncs the right external record, enforces the requirement rules (`meets_activity_requirements?`), normalizes Shopify gid formats (`normalize_id` regex), and constructs the `Activity` entity field-by-field including its `data_json`. All of this "how to turn a Shopify Flow message into an Activity" enterprise logic lives in the delivery mechanism rather than in a use case taking plain request data and returning plain data.

Why fizzy's version doesn't excuse this: fizzy jobs are pure transport — `perform(record, mentioner:) { record.create_mentions(mentioner:) }` — selecting entities and calling one domain method; this job instead computes activity-type branching, requirement rules, id normalization, and entity assembly itself, which fizzy never does in a job.

What good would look like: Introduce an `Activity::CreateFromShopifyFlowMessage` use case that takes the plain payload and owns the trigger-type branching, syncing, requirement checks, and `Activity` construction; the job should only parse the message and make that single call.

### Example 2: `CustomerNotification::DeliverPointsExpiryReminderJob` (eligibility rules in the job)

`app/jobs/customer_notification/deliver_points_expiry_reminder_job.rb:8-48`

```ruby
def perform(customer_notification_id, customer_id)
  return unless Flipper[:points_expiry_notifications].enabled?
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  customer = Customer.includes(:customer_locale_preference).find_by(id: customer_id) || return

  return unless customer_notification.is_enabled?
  return unless customer.email.present?
  # best proxy we have for points earned through explicit customer action
  return unless customer.points_transactions.with_source_type(PointsTransaction::SOURCE_TYPE_REWARD_FULFILLMENT).any?
  # Do not send notifications to customers who never placed an order
  return unless customer.orders.any?

  SmileI18n.with_locale(**locale_params_for(customer)) do
    affordable_points_product = PointsProductsCustomerCanAfford.new.call(customer).take
    template_data_object = CustomerNotifications::BuildTemplateDataObject.run(...)
    notification_data = CustomerNotifications::Render.run(...)
    CustomerNotifications::Deliver.run(...)
  end
end
```

Why this violates the principle: The job owns the enterprise rule for WHO is eligible to receive a points-expiry reminder: must have an email, must have earned points specifically via reward fulfillment, and must have placed at least one order. That "is this customer eligible for this notification" policy is application business logic that should live in a use case / on the domain, not be encoded as a series of guard clauses in the background worker. The job both decides eligibility and orchestrates build+render+deliver, so the policy can't be reused or tested outside the job and isn't enforced for any other delivery path.

Why fizzy's version doesn't excuse this: fizzy concentrates the "when not to act" policy in the entity (`Webhook#trigger` does `deliveries.create!` unless `account.cancelled?`) and the job merely iterates and calls `trigger`; here the eligibility policy is the opposite — hard-coded into the job's guard clauses rather than owned by a domain object.

What good would look like: Move the eligibility rules into a `CustomerNotifications::PointsExpiryReminder` eligibility predicate (or scope) on the domain and have the job select eligible customers / call one deliver use case, so the policy is reusable and enforced independently of the worker.

### Example 3: `KafkaConsumerJobs::CustomerStateChangeCreated::CancelReferralsJob` (state-transition rule in the job)

`app/jobs/kafka_consumer_jobs/customer_state_change_created/cancel_referrals_job.rb:7-51` (sibling: `cancel_pending_reward_fulfillments_job.rb:14-69`)

```ruby
def perform(message_payload)
  payload = message_payload.with_indifferent_access
  customer_state_change = payload.dig(:customer_state_change)
  return unless transitioning_from_member?(customer_state_change)
  return if account(customer_state_change).blank?

  customer_id = customer_state_change[:customer_id]
  return if customer_id.nil?
  customer = Customer.find_by(id: customer_id) || return
  return unless customer_has_relevant_referrals?(customer_id, account_id)

  trackable_task = TrackableTask::CancelBlockedAndPendingReferralsForCustomer.new(
    customer_id: customer.id,
    created_at_limit: customer_state_change.dig(:created_at),
    cancel_description: "The advocate was removed from the program.")
  TrackableTasks::CreateAndStart.run(trackable_task: trackable_task, auth_context: AuthenticatedContext.new(system: true))
end

def transitioning_from_member?(customer_state_change)
  customer_state_change.dig(:exited_state).to_s == Customer::STATE_MEMBER.to_s
end
```

Why this violates the principle: The enterprise rule "when a customer stops being a member, cancel their pending and blocked referrals (with the reason \"the advocate was removed from the program\")" is expressed entirely in the job: interpreting the state-change transition (`transitioning_from_member?`), the pre-check query for relevant referrals, and even the human-facing cancellation description string are all in the consumer. The job is not a delivery shell around a domain operation — it is the policy. Its sibling `CancelPendingRewardFulfillmentsJob` duplicates the exact same shape (`transitioning_to_disabled?` + an `exists?` guard + `new TrackableTask`), confirming this is a pattern of consequence-of-state-change rules living in jobs.

Why fizzy's version doesn't excuse this: fizzy entities decide what their state changes imply (the model emits `track_event` / enqueues follow-up via `after_*_commit` callbacks; jobs just transport), whereas here the job inspects the transition and decides the downstream consequence — a rule fizzy would keep on the `Customer`/`Referral` domain, not in a Kafka consumer.

What good would look like: Express "losing membership cancels pending/blocked referrals" as a domain reaction (e.g. a `Customer` state-machine callback or a `Referrals::CancelForDepartedAdvocate` use case) that the consumer simply triggers with the parsed state-change, so the consequence and its wording live in the domain and are shared with the disabled-customer path.

### Example 4: `CustomerNotification::DeliverPointsEarnedNotificationJob` (whole notification workflow reassembled in the job)

`app/jobs/customer_notification/deliver_points_earned_notification_job.rb:9-61`; bypassed use case: `app/operations/customer_notifications/deliver/points_earned.rb:1-8` and `app/operations/customer_notifications/deliver.rb:22-48`; domain query `app/queries/points_products_customer_can_afford.rb:1`; domain rule `app/models/account.rb:688`

```ruby
def perform(customer_notification_id, reward_fulfillment_id)
  auth_context = AuthenticatedContext.new(system: true)
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  reward_fulfillment = RewardFulfillment.includes(customer: :customer_locale_preference).find_by(id: reward_fulfillment_id) || return

  reward_fulfillment.with_lock("FOR NO KEY UPDATE") do
    if reward_fulfillment.points_earned_notification_delivery_id.present?
      log_customer_notification_already_sent(reward_fulfillment)
      return
    end
    customer = reward_fulfillment.customer
    return unless customer.present? && customer.email.present?
    SmileI18n.with_locale(**locale_params_for(customer)) do
      affordable_points_product_available = PointsProductsCustomerCanAfford.new.call(customer).exists?
      template_data_object = CustomerNotifications::BuildTemplateDataObject.run(...)
      notification_data = CustomerNotifications::Render.run(...)
      customer_notification_delivery = CustomerNotifications::Deliver.run(
        customer_notification: customer_notification, customer: customer,
        notification_data: notification_data, auth_context: auth_context,
        notify_candidate: customer.account.candidates_can_earn?)
      if customer_notification_delivery.present?
        reward_fulfillment.update(points_earned_notification_delivery_id: reward_fulfillment.id)
      end
```

Why this violates the principle: The job reassembles an entire notification workflow in the outer (Sidekiq) ring rather than expressing it as one cohesive use case: it acquires the row lock, owns the idempotency rule against the schema column `points_earned_notification_delivery_id`, computes the affordability business decision (`PointsProductsCustomerCanAfford`), computes the candidate-earning eligibility rule (`account.candidates_can_earn?`), sequences `BuildTemplateDataObject` -> `Render` -> the generic `Deliver`, and then persists the idempotency state back to the table. Business policy and a multi-step domain orchestration thus live in the job, with the data crossing the boundary (the delivery-id column read/write) dictated by the schema rather than encapsulated by a use case. (The write-back `reward_fulfillment.update(points_earned_notification_delivery_id: reward_fulfillment.id)` even stores the fulfillment's own id instead of the delivery's id — the sibling `DeliverReferralAdvocateRewardedNotificationJob:57` correctly stores `customer_notification_delivery.id` — the kind of defect that hides when orchestration leaks into a job instead of one cohesive use case.)

Why fizzy's version doesn't excuse this: fizzy's delivery jobs are pure one-line delegators to a single domain verb — `NotifyRecipientsJob#perform` is just `notifiable.notify_recipients`, `Notification::PushJob` is `notification.push`, `Webhook::DeliveryJob` is `delivery.deliver`; the recipient selection, dedup, suppression and "whether to send" rules all live inward on `Notifier`/`Notification`, never in the job. The fizzy doc states explicitly there is no business logic embedded in any in-scope job. Here, by contrast, the eligibility rule, the affordability decision, the idempotency guard, and the persistence write-back are all in the job, so it is not the accepted Rails baseline.

What good would look like: Collapse the job to a single inward call — `perform` should resolve the records and invoke one cohesive deliver use case (e.g. `CustomerNotifications::Deliver::PointsEarned.run(reward_fulfillment:, customer_notification:, auth_context:)`), moving the lock, the `points_earned_notification_delivery_id` idempotency guard, the affordability/candidate decisions, and the template/render/deliver sequencing (plus the correct delivery-id write-back) into that operation so the job only supplies queueing, locale, and retry/rate-limit infrastructure.

## Takeaways

- A trailing `Operation.run` does not make a job a delivery shell: if the job parses the payload, branches on domain state, enforces eligibility/idempotency, normalizes ids, and assembles the entity, the job *is* the use case — collapse it to one inward call.
- Watch for the god-object-plus-anemic pairing: a sprawling model whose interesting predicates all delegate out to a parallel `SomeNamespace::*` operations layer and memoize the result is both too big and too empty; the rule belongs on a focused concern that owns and executes it.
- A header that forbids direct mutation and a controller that enumerates invariants inline before `update!` are the same disease — the invariant has no delivery-agnostic home and any other caller can bypass it. Put the rule on the entity (or one verb-named use case) so the delivery mechanism physically cannot do the wrong thing.
- Duplicated rule shapes across sibling jobs (the two `CustomerStateChange` consumers) are a tell that a domain reaction is missing; consolidate the consequence — and its human-facing wording — onto the `Customer`/`Referral` domain so every trigger path shares it.

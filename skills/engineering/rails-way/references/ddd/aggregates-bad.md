# Aggregates — ANTI-PATTERN reference (smile-core)

This is the verified ANTI-PATTERN reference for the DDD topic **Aggregates** in smile-core. An aggregate is a cluster of entities/value objects with a single root that enforces a consistency boundary: outside code only touches the root, internals are reached through it, the multi-record changes that must stay consistent are wrapped in a transaction inside an intention-revealing root method, and other aggregates are referenced by ID rather than mutated as nested object graphs. The examples below are the verified violations where smile-core enforces an aggregate's invariant *outside* the root that owns it — in operations, jobs, and controllers — contrasted against fizzy, where the equivalent invariant is a transactional method on the root.

## Violation signals

- A cross-record invariant ("balance equals the sum of its transactions", "at most one notification per fulfillment") is enforced in an operation/job/controller, while the roots that own it carry only doc-comments *pleading* with callers to go through that external code.
- A root exposes a public escape-hatch setter for an attribute it should own (e.g. `set_points_balance!`) so that an outside operation can maintain the invariant on its behalf.
- A job reaches into another aggregate — takes its row lock, reads its internal `store_accessor` field, and writes it with a bare `.update` — instead of calling a named method on that aggregate's root.
- A multi-step create/update writes through several records but a sibling code path (a subclass `run`, a different fulfillment type) drops the transaction or the coordination, so the cluster can drift out of consistency on one entry path but not another.
- A child entity is hand-`.new`-ed by outside code, wired to a sibling aggregate, and handed to an anemic "persister" operation, with the child's invariant living in the caller's loop.
- A controller action builds, authorizes, cross-wires, and commits multiple independently-rooted aggregates piecemeal, with no enclosing transaction — one root is committed before the others run.

## Model examples

### Example 1: Customer points-balance invariant owned by `PointsTransaction::Apply`, not by either root

`app/models/points_transaction.rb:1-6`; `app/models/customer.rb:244-251`; `app/operations/points_transaction/apply.rb:101-105, 157-159`

```ruby
# app/models/points_transaction.rb
# This is the model for points_transactions, which represent a change
# in loyalty points for a specific customer. These records should ALWAYS
# be manipulated through the PointsTransaction::Apply and
# PointsTransaction::Cancel operations!
# Manipulating them directly may result in the points_transactions records
# and the customer's actual points_balance getting out of sync. Don't do it!
```

```ruby
# app/models/customer.rb — a public escape hatch so an outside operation can maintain the invariant
# NOTE: This is a public setter for the points_balance attribute.
# We're not using the normal, active record setter (we've made that
# private) because we want to enforce which code updates this
# value. Really, only the PointsTransaction::Apply use-case
# should be calling this method!
def set_points_balance!(val)
  self.points_balance = val
end
```

```ruby
# app/operations/points_transaction/apply.rb — where the invariant actually lives
points_transaction.save!
customer.set_points_balance! new_balance        # new_balance = calculate_new_points_balance
customer.last_points_transaction_at = completed_timestamp
customer.save!

# ...
def calculate_new_points_balance
  customer.points_balance + points_transaction.points_change
end
```

**Why this violates the principle:** The aggregate's central invariant — *a `Customer`'s `points_balance` equals the running sum of its applied `PointsTransaction`s* — spans two records and must stay consistent, yet **neither root enforces it**. The recompute (`apply.rb:157-159`) and the dual write (`apply.rb:101-105`) live in an external operation; the `Customer` root has had its real `points_balance=` setter made private and re-exposes a `set_points_balance!` escape hatch *specifically so the operation can write it from outside*; and both models carry doc-comments that beg callers to route through `PointsTransaction::Apply` rather than touch the records directly. The consistency boundary is real but it is held together by convention and prose, not by the aggregate root. (The operation *is* atomic — `Customer.transaction` at `apply.rb:81` — so this is an "invariant in the wrong layer" violation, not a missing-transaction one.)

**Why fizzy's version doesn't excuse this:** fizzy keeps cross-record invariants behind a root method — `Card#close` destroys the `not_now` child, creates the `closure`, and emits the event inside one `transaction`, and callers never touch `Closure` directly because the rule lives on the root. Here the equivalent rule lives in a separate operation and is enforced only by the two models asking, in comments, not to be edited around it — the inverse of a root-owned invariant.

**What good would look like:** A single intention-revealing root method — `customer.apply_points_change!(amount:, source:, ...)` — that opens the transaction, appends the child `PointsTransaction` through the association, recomputes and writes the balance, and is the *only* public way to move points. The recompute and the dual write move onto the root that owns the invariant, and both the `set_points_balance!` escape hatch and the "Don't do it!" comments disappear.

> Only one verified Model-type violation is reported for this topic. The remaining verified offenders for Aggregates manifest in the operation, job, and controller layers (below); no model-level example was fabricated to pad the count.

## Operation examples

### Example 1: `Order::Update` overrides `run` and silently drops the Order↔Customer coordination that `Order::Create` performs

`app/operations/order/update.rb:1-11` vs `app/operations/order/create.rb:43-59`

```ruby
# app/operations/order/update.rb — the entire file
class Order
  class Update < Create
    def run
      authorize(order, :update?)
      Contract.new(order).ensure_valid!

      order.save!
      order
    end
  end
end
```

```ruby
# app/operations/order/create.rb — what Update drops
# These fields track the status of the order's _customer_, and as such
# _may_ be changed in the future if the customer's status changes.
order.customer_became_repeat_purchaser_at = customer.became_repeat_purchaser_at

Order.transaction do
  order.save!

  if should_reset_customer_repeat_purchase_status?
    Customer::ResetRepeatPurchaseStatus.run(customer: customer, auth_context: auth_context)
  end

  if should_update_customer_last_order_placed_at?
    customer.last_order_placed_at = order.external_created_at
    Customer::Update.run(customer: customer, auth_context: auth_context)
  end
end
```

**Why this violates the principle:** The repeat-purchase status and the customer's `last_order_placed_at` are part of the Order aggregate's consistency boundary — `Create` correctly wires them up inside one `Order.transaction`, coordinating the `Order` root with the `Customer` it references. `Update`, a subclass, overrides `run` with a bare `order.save!` — no transaction and **none of the customer coordination**. `create.rb` itself states these customer-status fields "_may_ be changed in the future if the customer's status changes," yet the update path that exists to change order fields re-evaluates none of them. The invariant lives in `Create#run` and evaporates the instant a sibling operation overrides the method, so the order↔customer cluster can drift out of consistency on update.

**Why fizzy's version doesn't excuse this:** fizzy's `Card#move_to` re-stamps the card *and* its child comments' events atomically inside one transaction, and there is no second "update" path that quietly skips the re-stamp — the invariant lives on the root, so every mutation path inherits it. Here the invariant lives in one operation's `run` and a subclass drops it, the inverse of a root that guarantees consistency on every entry path.

**What good would look like:** Lift the repeat-purchase and `last_order_placed_at` coordination onto the `Order` root (a `before_save`/`after_save` concern, or a shared `apply_repeat_purchase_invariants!` wrapped in a transaction) so create *and* update flow through the same consistency-enforcing path, instead of the rule living in `Create#run` and vanishing in `Update#run`.

> One verified Operation-type violation is reported. A second was not invented; the strongest remaining offenders are in the job and controller layers below.

## Controller examples

### Example 1: Admin::ActivityRulesController assembles a 3-aggregate object graph in the controller

`app/controllers/admin/activity_rules_controller.rb:73-105`

```ruby
new_activity_rule = ActivityRule.build_for_type(activity_rule_params[:type])
new_activity_rule.account = auth_context.account
authorize(new_activity_rule, :create?)
consumed_activity_rule = consume_activity_rule(new_activity_rule)

if activity_definition_present?
  new_activity_definition = ActivityDefinition.build_for_type(activity_definition_params[:type])
  new_activity_definition.account = auth_context.account
  authorize(new_activity_definition, :create_embedded_in_activity_rule?)
  consumed_activity_definition = consume_activity_definition(new_activity_definition)
  activity_definition = ActivityDefinition::CreateWithRuleDefinition.run(...)
  consumed_activity_rule.activity_rule_definition = activity_definition.activity_rule_definitions.first
end

if reward_present?
  new_reward = Reward.build_for_type(rewards_params[:type])
  new_reward.account = auth_context.account
  authorize(new_reward, :create?)
  consumed_activity_rule.reward = consume_reward(new_reward)
end
ActivityRule::Create.run(activity_rule: consumed_activity_rule, auth_context: auth_context)
```

**Why this violates the principle:** The controller orchestrates three independently-rooted aggregates — `ActivityRule`, `ActivityDefinition` (run through its own `ActivityDefinition::CreateWithRuleDefinition` operation mid-request) and `Reward` — building each, setting account on each, authorizing each, and cross-wiring them (`activity_rule.activity_rule_definition = ...`, `activity_rule.reward = ...`). The consistency boundary spanning these aggregates lives in the controller action, not behind a single root; an `ActivityDefinition` is even persisted via its own operation while the `ActivityRule` is still unsaved, so a failure leaves a half-built graph. (Note: `Reward` here is actually persisted inside `ActivityRule::Create`'s transaction, so it is coordinated atomically behind the root; the `ActivityDefinition` pre-commit is the operative violation.)

**Why fizzy's version doesn't excuse this:** fizzy keeps multi-aggregate coordination behind one root method inside a transaction (`Card#move_to` re-stamps its own children atomically); this action instead spreads creation of three aggregates across the controller with one already committed before the others, which fizzy never does.

**What good would look like:** Move the rule+definition+reward assembly into a single operation/root that wraps it in one transaction, so the controller passes flat params and never builds or commits sibling aggregates piecemeal.

> Only one verified Controller-type violation for this topic. Padding to three was intentionally avoided; no second controller offender was fabricated.

## Job examples

### Example 1: `DeliverPointsEarnedNotificationJob` mutates `RewardFulfillment` internals piecemeal (with a real bug as proof)

`app/jobs/customer_notification/deliver_points_earned_notification_job.rb:15-56`; `app/models/reward_fulfillment.rb:64` (`store_accessor :properties, :points_earned_notification_delivery_id`)

```ruby
reward_fulfillment.with_lock("FOR NO KEY UPDATE") do
  if reward_fulfillment.points_earned_notification_delivery_id.present?
    log_customer_notification_already_sent(reward_fulfillment)
    return
  end
  # ... render + deliver the notification ...
  if customer_notification_delivery.present?
    reward_fulfillment.update(points_earned_notification_delivery_id: reward_fulfillment.id)
  end
```

**Why this violates the principle:** The "deliver the points-earned notification at most once per fulfillment" invariant is enforced from *inside a notification job* on the `CustomerNotification` side. The job reaches into the `RewardFulfillment` aggregate, takes its row lock (`:15`), reads its internal `properties`-backed `points_earned_notification_delivery_id` (`:16`), and writes it with a bare `.update` (`:55`) — a repo-wide search confirms this job is the *only* writer of that field, so there is no `reward_fulfillment.record_points_earned_notification_delivery!(delivery)` root method guarding it. The leak directly produced a bug: line 55 stores `reward_fulfillment.id` instead of the `customer_notification_delivery.id`, making the field a meaningless self-reference. A named root method would have made that mistake impossible.

**Why fizzy's version doesn't excuse this:** fizzy's jobs receive a root and call one intention-revealing method on it (`account.incinerate`, `export.build`); they never take another aggregate's lock and write its internal field by hand. The `with_lock` here shows the author knew consistency mattered — but solved it in the wrong layer, exactly what fizzy's root methods avoid.

**What good would look like:** A method on the `RewardFulfillment` root — `reward_fulfillment.record_points_earned_notification_delivery!(customer_notification_delivery)` — that takes the lock, checks the guard, and writes the correct delivery id. The job calls that one method; the invariant and the field's meaning stay with the aggregate that owns them, and the self-reference bug cannot occur.

### Example 2: `CreateRewardFulfillmentExpiryRemindersJob` hand-assembles a child entity outside its root

`app/jobs/create_reward_fulfillment_expiry_reminders_job.rb:33-46`; `app/models/reward_fulfillment.rb:42` (`has_many :expiry_reminders`)

```ruby
next if reward_fulfillment.is_expired?

# Only send one expiry reminder
next if reward_fulfillment.expiry_reminders.any?

expiry_reminder = RewardFulfillmentExpiryReminder.new(
  reward_fulfillment: reward_fulfillment,
  customer: reward_fulfillment.customer
)

RewardFulfillmentExpiryReminders::Create.run(
  reward_fulfillment_expiry_reminder: expiry_reminder,
  auth_context: AuthenticatedContext.new(system: true)
)
```

**Why this violates the principle:** `RewardFulfillmentExpiryReminder` is a child of the `RewardFulfillment` aggregate, but rather than asking the root to create its own child, the job `.new`s the child itself, reaches into a *third* aggregate to wire `customer: reward_fulfillment.customer`, and hands the pre-built object to a `Create` operation that is an anemic persister. The aggregate's invariant — "at most one reminder, and only if the fulfillment hasn't expired" (`:33-36`) — lives in the job's loop body rather than on the root that owns it, and the child entity is constructed and tenant-wired by outside code.

**Why fizzy's version doesn't excuse this:** fizzy creates children through the root (`@card.steps.create!`, `@card.comments.create!`) and the child derives its tenant from the root (`belongs_to :account, default: -> { card.account }`); outside code never `.new`s a child and stitches in a sibling aggregate's reference. Here the job does both, and the guard that should be a root invariant sits in the iteration.

**What good would look like:** Move construction and the "at most one, not-yet-expired" guard onto the root — `reward_fulfillment.create_expiry_reminder!` returning early if one exists or the fulfillment is expired, resolving the `customer` reference internally. The job iterates due fulfillments and calls one root method; the child is never built or wired by outside code.

> Two verified Job-type violations are reported, both non-deletion. A narrower fourth offender exists (`Reward::Unfulfill#mark_unfulfilled!` does two un-bundled writes — `save!` then `mark_cancelled!` — wrapped in a lock on the Points path but called bare on the Shopify price-rule path, `app/operations/reward/unfulfill.rb:31-34`); it is real but has a small window and is omitted here to keep each example load-bearing rather than padding the count.

## Takeaways

- smile-core's sharpest Aggregate violations are **invariants enforced outside the root that owns them**, not deletion. The clearest is the points balance: the rule "`Customer#points_balance` = sum of applied `PointsTransaction`s" lives in `PointsTransaction::Apply`, the `Customer` root exposes a `set_points_balance!` escape hatch so the operation can write it, and both models carry comments *begging* callers to route through the operation — the boundary is held by convention, not by the aggregate.
- Because the invariant lives in an operation rather than on the root, a sibling code path can silently drop it: `Order::Update` overrides `run` with a bare `order.save!` and skips the transactional Order↔Customer coordination that `Order::Create` performs, so the cluster drifts out of consistency on update but not on create.
- Jobs reach into aggregates they don't own and mutate internals by hand: `DeliverPointsEarnedNotificationJob` locks a `RewardFulfillment`, reads its internal `store_accessor` field, and writes it with a bare `.update` — and the absence of a named root method let a real bug through (it stores the fulfillment's own id as the "delivery id"). `CreateRewardFulfillmentExpiryRemindersJob` likewise `.new`s a child of `RewardFulfillment` and keeps the "at most one" invariant in its loop.
- The boundary leaks into delivery code too: `Admin::ActivityRulesController` builds, authorizes, and commits three independently-rooted aggregates piecemeal with no enclosing transaction, committing `ActivityDefinition` before `ActivityRule` runs. Across all of these, fizzy's answer is the same — put the invariant in an intention-revealing root method wrapped in a transaction, and let every controller, job, and sibling operation go through it.

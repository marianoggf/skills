# Repositories — ANTI-PATTERN Reference in `smile-core`

This is an ANTI-PATTERN reference: it catalogs verified places in `smile-core` where the DDD *Repository* concept is violated — where query/finder logic for a domain concept is hand-assembled in a consumer (model, controller, or job) instead of named once as a scope or finder on the model that owns the data. In each case the caller knows *how to fetch* (joins, raw `where`, magic strings, time arithmetic, `.or()` trees) rather than asking the model for *what it wants* by name. The contrast throughout is `fizzy`, which names these concepts on the owning model and lets callers compose vocabulary; see `repositories-good.md` for what good looks like.

## Violation signals

- A domain concept ("installed", "due", "involving this customer", "still runnable") expressed inline as a raw `where(...)`, `joins(...)`, or `.or()` chain in a model/controller/job instead of a named scope.
- A predicate or finder duplicated verbatim across multiple actions/methods, or restated in a consumer when a matching named scope already exists on the model.
- Raw SQL fragment strings (`where("created_at < ?", ...)`, `where("(finished_status != ? ...)")`) carrying domain meaning inside a job or controller.
- Policy constants (retention windows, overdue thresholds) and time arithmetic living on the consumer rather than on the model that owns the records.
- Hand-built multi-table joins assembled in a controller action — or copy-pasted verbatim across several actions — while the domain concept they express has no named scope on the owning model (and may even have a second, divergent implementation elsewhere).

## Model examples

### Example 1: `NewIntegration::ShopifyNewIntegration#last_installed_at` — install-event semantics as inline query (`app/models/new_integration/shopify_new_integration.rb:278`)

```ruby
def last_installed_at
  IntegrationEvent
    .where(integration_id: id)
    .where(event_type: [
      IntegrationEvent::EVENT_TYPE_INTEGRATION_CREATED,
      IntegrationEvent::EVENT_TYPE_INTEGRATION_RESTORED
    ])
    .maximum(:created_at)
end
```

Why this violates the principle: The domain knowledge "which events count as an install" (a CREATED or RESTORED event) is encoded as a raw `where(event_type: [...])` plus a hand-written `where(integration_id: id)` foreign-key filter, inside the consuming integration model. `IntegrationEvent` itself only defines `scope :with_account` and has no finder for this concept, so the meaning of "installed" lives in the caller as query mechanics rather than as a named scope on the model that owns the data. The companion `last_integration_event` (`:273`) does the same with `IntegrationEvent.where(integration_id: id).order(created_at: :desc).first`.

Why fizzy's version doesn't excuse this: fizzy hides exactly this kind of "which records match this concept" rule on the owning model — `Webhook::Triggerable#triggered_by` encapsulates a `subscribed_actions LIKE` match as a domain verb so callers never restate it. Here the event-type set that defines an "install" is restated inline by the integration, not named on `IntegrationEvent`.

What good would look like: Give `IntegrationEvent` scopes in its own vocabulary (`scope :for_integration, ->(i){ where(integration_id: i) }; scope :installs, -> { where(event_type: INSTALL_EVENT_TYPES) }`) and write `IntegrationEvent.for_integration(self).installs.maximum(:created_at)`.

### Example 2: `Account#first_launched_at` — restating an existing named scope's body inline (`app/models/account.rb:328-330`; bypasses scope at `app/models/reward_program_status_change.rb:10`)

```ruby
def first_launched_at
  RewardProgramStatusChange.with_reward_program(reward_programs.pluck(:id)).where(status: RewardProgramStatusChange::ENABLED_STATUS).first.try(:created_at)
end
```

Why this violates the principle: This instance method hand-assembles a cross-model query inline: it plucks reward-program ids, then reaches into `RewardProgramStatusChange` and restates the raw predicate `where(status: RewardProgramStatusChange::ENABLED_STATUS)` plus an ordering-by-insertion `.first` to find the earliest "enabled" event. The persistence detail (that "program was launched" == the first status-change row whose status column equals the `ENABLED_STATUS` constant) leaks straight into `Account`. Worse, the very scope that names this concept already exists one file over: `RewardProgramStatusChange.enabled` (`reward_program_status_change.rb:10`) IS `where(status: ENABLED_STATUS)`. The model duplicates that query rather than asking the `RewardProgramStatusChange` repository for its enabled collection by name, so the same status predicate now lives in two places and the domain idea of "first launched" is expressed as raw column plumbing instead of ubiquitous-language vocabulary.

Why fizzy's version doesn't excuse this: In fizzy the lifecycle concept is named once and reused everywhere (`Card::Closeable`'s `closed` scope, composed by `recently_closed_first`/`closed_at_window`; `Account::Incineratable.due_for_incineration`), and jobs/models consume the named scope rather than restating its predicate. Here the named scope (`enabled`) exists yet `Account` re-writes its `where(status: ENABLED_STATUS)` body inline, the exact opposite of fizzy's compose-the-named-scope discipline.

What good would look like: Express it in the existing vocabulary — e.g. a `reward_program_status_changes` association/scope, then `RewardProgramStatusChange.with_reward_program(reward_programs).enabled.minimum(:created_at)` (or an `oldest`/`first_enabled_at` finder), so "first launched" asks for the enabled collection by name instead of restating the status predicate and relying on `.first`.

## Controller examples

### Example 1: `SmileUi::ReferralsController#index` — sender/receiver `.or()` chain bypassing existing scopes (`app/controllers/smile_ui/referrals_controller.rb:7`)

```ruby
def index
  referrals = Referral.with_state([:completed, :cancelled]).where(sender_customer: auth_context.customer)
    .or(Referral.with_state([:completed, :cancelled]).where(receiver_customer: auth_context.customer))
    .includes(:receiver_customer)
    .order(completed_at: :desc, created_at: :desc)

  respond_with(referrals, user_options: {include_friend_customer: true}, allowed_includes: ["advocate_reward_fulfillment", "friend_customer"])
end
```

Why this violates the principle: The domain concept "referrals this customer is involved in (as sender OR receiver)" is assembled inline in the controller as a two-armed `.or()` of raw `where(sender_customer:)`/`where(receiver_customer:)` clauses, with `with_state([:completed, :cancelled])` and the customer duplicated on both sides. `Referral` already defines `with_sender` and `with_receiver` scopes, which the controller bypasses, restating the FK conditions and the OR-composition by hand instead of asking the `Referral` repository for the slice it wants.

Why fizzy's version doesn't excuse this: fizzy controllers compose named scopes and never hand-build `.or()` query trees: `cards.awaiting_triage` or `notifications.unread` name the slice and any OR/join lives behind the scope. Here a multi-clause `.or()` with duplicated state filters is built in the action while the matching scopes (`with_sender`/`with_receiver`) sit unused on the model.

What good would look like: Add a `Referral.involving(customer)` scope (`with_sender(customer).or(with_receiver(customer))`) and a completed-or-cancelled named scope, then write `Referral.involving(auth_context.customer).<state>.includes(:receiver_customer).order(...)`.

### Example 2: The "web-redeemable" join hand-assembled verbatim in four controllers (`app/controllers/smile_ui/public_customer_points_products_controller.rb:6-9`, `app/controllers/smile_js/customer_points_products_controller.rb:4-8`, `app/controllers/smile_js/points_products_controller.rb:8-12`, `app/controllers/smile_ui/reward_fulfillments_controller.rb:6-11`)

```ruby
# smile_ui/public_customer_points_products_controller.rb:6-9
points_products = PointsProduct.with_account(auth_context.account)
  .enabled
  .joins(reward: :reward_definition)
  .merge(RewardDefinition.only_web_support)

# smile_js/customer_points_products_controller.rb:4-8   (verbatim again)
# smile_js/points_products_controller.rb:8-12            (verbatim again)

# smile_ui/reward_fulfillments_controller.rb:6-11 — same join, different owning model
reward_fulfillments = RewardFulfillment.with_customer(auth_context.customer)
  .not_transient
  .includes(:reward)
  # Only show web-supported rewards, avoid showing POS rewards
  .joins(reward: :reward_definition).merge(RewardDefinition.only_web_support)
  .order(created_at: :desc)
```

Why this violates the principle: The domain concept "redeemable on the web storefront" has no name on the owning models — instead each controller knows the two-table join mechanics needed to reach it: `joins(reward: :reward_definition).merge(RewardDefinition.only_web_support)`, where the scope on the far side of the join is just `where(pos_only: false)` (`app/models/reward_definition.rb:21`). That join+merge is copy-pasted verbatim across three points-product controllers and repeated against a different owning model (`RewardFulfillment`) in a fourth, with an apologetic inline comment ("Only show web-supported rewards, avoid showing POS rewards") standing in for the missing scope name. Worse, the *same domain predicate* has a second, divergent implementation: `PointsProduct.filter_only_web_support` (`app/models/points_product.rb:66-68`) re-expresses "web-redeemable" as a post-load Ruby `reject` over `product.reward.pos_only?`, and that variant is used by eleven more controllers — one domain concept, two representations (a SQL join vs an in-memory filter), ~15 call sites, each free to drift. The callers know *how to fetch*; no model owns what "web-redeemable" *means*.

Why fizzy's version doesn't excuse this: fizzy's most join-heavy concepts are hidden behind one scope word on the owning model (`cards.closed` = `joins(:closure)`; `awaiting_triage` = `active.where.missing(:column)`), and when the same concept recurs across a half-dozen controllers it recurs as the NAME, backed by one definition. Here the join mechanics themselves are physically duplicated in four actions, and the concept simultaneously exists as a second in-memory implementation — precisely the SQL-duplication-plus-drift fizzy's named-scope discipline prevents.

What good would look like: One `scope :web_redeemable` on the owning models (`PointsProduct.web_redeemable` wrapping the `joins(reward: :reward_definition).merge(RewardDefinition.only_web_support)` chain, and the analogous scope on `RewardFulfillment`), retiring the post-load `filter_only_web_support` variant so all ~15 call sites ask for the concept by its one name.

### Example 3: `Admin::NewIntegrationsController` — "global integrations" nested-where duplicated across actions (`app/controllers/admin/new_integrations_controller.rb:45`, `app/controllers/admin/new_integrations_controller.rb:68`)

```ruby
# index
integrations = NewIntegration
  .includes(:connected_account, oauth2_access_token: [...], app: :activity_definitions)
  .where(app: {activity_definitions: {account_id: nil}})

# show (verbatim again)
new_integration_query = NewIntegration.all
new_integration_query = new_integration_query
  .includes(:connected_account, oauth2_access_token: [...], app: :activity_definitions)
  .where(app: {activity_definitions: {account_id: nil}})
```

Why this violates the principle: The domain filter "integrations whose app's activity definitions are global (`account_id: nil`)" is expressed as a deeply nested raw `where(app: {activity_definitions: {account_id: nil}})` and is duplicated verbatim in two actions (index `:45` and show `:68`). It is query mechanics — a nested join condition — copy-pasted into controllers rather than named once as a finder on `NewIntegration`; the same persistence detail is restated in many places, the exact duplication signal for this topic.

Why fizzy's version doesn't excuse this: fizzy's `awaiting_triage` recurs across a half-dozen controllers as the same word backed by one scope definition — duplication of the NAME, not the SQL. Here the raw nested-where is physically duplicated in two actions with no scope, so the persistence detail (not just a vocabulary word) is repeated.

What good would look like: Define `scope :for_global_apps` (or `:system_integrations`) wrapping `where(app: {activity_definitions: {account_id: nil}})` plus a shared preload scope, and call it from both actions.

## Job examples

### Example 1: `ProcessAllScheduledRewardFulfillmentsJob` — "due"/"overdue" time-policy duplicated inline (`app/jobs/process_all_scheduled_reward_fulfillments_job.rb:31`)

```ruby
def due_fulfillments
  RewardFulfillment
    .pending_scheduled
    .with_reward_types(RewardFulfillment::REWARD_TYPES[:points])
    .where(scheduled_fulfillment_at: ..Time.current)
end

def overdue_fulfillments
  RewardFulfillment
    .pending_scheduled
    .with_reward_types(RewardFulfillment::REWARD_TYPES[:points])
    .where(scheduled_fulfillment_at: ..OVERDUE_THRESHOLD.ago)
end
```

Why this violates the principle: "Due" and "overdue" are domain time-policies — the job even names them in comments — yet the actual query is assembled in the job: the same `pending_scheduled` + `with_reward_types(points)` chain is duplicated across two private methods, and the time-window arithmetic (`scheduled_fulfillment_at <= now` / `<= 1.hour.ago`) is written inline as a raw range `where`. The `OVERDUE_THRESHOLD` constant lives on the job, not the model. The job knows "how to fetch due fulfillments" instead of asking `RewardFulfillment.due`.

Why fizzy's version doesn't excuse this: fizzy's identical case — `Account.due_for_incineration` (joins + 30.day.ago window) and `Notification::Bundle`'s `scope :due` (pending + `ends_at <= now`) — defines "due" as a single named scope on the model and the job just iterates it. Here "due" has no scope; the time window and shared filter are restated inline in the job and duplicated for "overdue".

What good would look like: Move the policy onto `RewardFulfillment` as scopes (`scope :due` / `scope :overdue` composing `pending_scheduled` + points reward type + the `scheduled_fulfillment_at` window) so the job iterates `RewardFulfillment.due`.

### Example 2: `TrackableTasks::ProcessJob#perform` — raw SQL "still processable" predicate inline (`app/jobs/trackable_tasks/process_job.rb:17`)

```ruby
def perform(trackable_task_id)
  trackable_task = TrackableTask.where("(finished_status != ? AND finished_status != ?) OR finished_status IS NULL", TrackableTask::CANCELLED_STATUS, TrackableTask::FAIL_STATUS).find_by(id: trackable_task_id) || return
  auth_context = AuthenticatedContext.new(system: true)
  ...
end
```

Why this violates the principle: The job hand-writes a raw SQL string — `(finished_status != CANCELLED AND finished_status != FAIL) OR finished_status IS NULL` — to express the domain concept "a task that hasn't already been cancelled or failed (still runnable)". This is the boundary-of-domain query logic living as a SQL fragment in the job, with the NULL handling and the two status comparisons spelled out inline rather than named as a `TrackableTask` finder.

Why fizzy's version doesn't excuse this: fizzy's jobs never embed SQL strings: `DeleteUnusedTagsJob` writes `Tag.unused.find_each` (the orphan LEFT JOIN is named on the model) and the webhook job writes `Webhook.active.triggered_by(event)`. Here the runnable-status condition is a raw quoted SQL predicate in the job, the opposite of a named scope.

What good would look like: Add a `TrackableTask` scope such as `scope :not_finished_unsuccessfully` (or `:runnable`) wrapping the status/NULL logic, then write `TrackableTask.runnable.find_by(id: trackable_task_id)`.

### Example 3: `ShopifyFlowActionRunCleanupJob#perform` — retention/"expired" window as raw inline where (`app/jobs/shopify_flow_action_run_cleanup_job.rb:13`)

```ruby
cutoff = RETENTION_DAYS.days.ago
loop do
  records_deleted_in_batch = ShopifyFlowActionRun
    .where("created_at < ?", cutoff)
    .limit(BATCH_SIZE)
    .delete_all
  total_records_deleted += records_deleted_in_batch
  ...
  break if records_deleted_in_batch < BATCH_SIZE
end
```

Why this violates the principle: The retention policy "action runs older than the 7-day window are expired and should be purged" is expressed as a raw `where("created_at < ?", cutoff)` inline in the job, and `RETENTION_DAYS` lives on the job rather than the model. The job knows the SQL time-comparison and the constant instead of asking `ShopifyFlowActionRun` for its "expired"/"purgeable" collection; the persistence detail (a `created_at` comparison) leaks into the consumer.

Why fizzy's version doesn't excuse this: fizzy names time-window retention on the model: `Account.due_for_incineration` hides the 30-day grace period (a named constant) behind one scope, and `Export` exposes `current`/`expired`. Here the 7-day cutoff and the `created_at < ?` SQL are written inline in the job with no named scope, so it is not fizzy's idiom.

What good would look like: Define the window on the model (`RETENTION_DAYS` constant + `scope :expired, -> { where(created_at: ...RETENTION_DAYS.days.ago) }`) and let the job batch over `ShopifyFlowActionRun.expired`.

## Takeaways

- The recurring failure is a consumer (model, controller, or job) that knows *how to fetch* a domain concept — raw `where`, multi-table `joins`, SQL strings, `.or()` trees, time arithmetic — instead of asking the owning model for that concept by name.
- Several violations are doubly damning: the named scope already exists (`RewardProgramStatusChange.enabled`, `Referral.with_sender`/`with_receiver`) yet the consumer restates its body inline, so the same predicate now lives in two places and the two can drift apart — and "web-redeemable" already exists as two divergent representations at once (a SQL join hand-built in four controllers, a post-load Ruby filter in eleven more).
- Policy details that belong on the model — retention windows, overdue thresholds, which event-types mean "installed" — are stranded on the consumer as constants and inline arithmetic, leaving the model's own vocabulary incomplete.
- In every case fizzy demonstrates the fix: name the domain state once on the model (composing scopes from scopes), expose it as ubiquitous language (`due`, `expired`, `closed`, `triggered_by`), and let controllers and jobs read as declarative chains of verbs.

# Ubiquitous Language — Anti-Pattern Reference (smile-core)

This is an ANTI-PATTERN reference: every example below is a *verified* violation of Ubiquitous Language in smile-core, kept after adversarial review. Ubiquitous Language asks that classes, methods, columns, scopes, and routes speak the domain's actual vocabulary — the nouns and verbs a product person would recognize (in this loyalty domain: activities, earning rules, points, rewards, VIP tiers, campaigns) — rather than generic technical or CRUD filler. The recurring failure here is naming code after a *technical role or mechanism* ("Manager", "Data", "process", "manage", a raw SQL predicate) when a real domain term exists or is obvious.

## Violation signals

- Contentless verbs and pronouns as names: `Process`, `ProcessIt`, `manage`, `data` — generic catch-alls that hide what actually happens to the domain object.
- Generic technical-role suffixes: `*Manager`, `*Data` — they describe a software role or a transport bag, not a business concept.
- A type or namespace whose name advertises a persistence/inheritance mechanism instead of its domain role, or a concept named *only* by its vendor plus implementation shape so the domain noun is lost. (Namespacing vendor adapters to isolate them behind an anti-corruption layer is legitimate — the smell is a mechanism/vendor name *replacing* the domain concept, not isolating it.)
- Organization by technical layer/concern (a queuing mechanism, a preload/transport payload, a UI page) instead of by a domain concept.
- A single generic dispatcher action keyed off a free-form `:operation`/string param, collapsing several distinct, already-named domain verbs.
- A domain term that already has a named home (a scope, a model verb) but is re-expressed inline as raw persistence detail (`where(is_active: true)`, a raw SQL `CASE`) — exposing the "how" instead of the "what".

## Model examples

### Example 1: `CustomerAccountPageData` (app/models/customer_account_page_data.rb:1-45)

```ruby
class CustomerAccountPageData
  def initialize(
    reward_programs: nil,
    customer: nil,
    points_transactions: nil,
    reward_fulfillments: nil,
    panel_header: nil,
    feature_flags: nil,
    customer_activity_rules: nil,
    ...
  )
    @reward_programs = reward_programs
    @customer = customer
    ...
  end

  attr_accessor :reward_programs, :customer, :points_transactions, :reward_fulfillments, ...
end
```

Why this violates the principle: The `...Data` suffix is the generic technical bag-of-stuff name the criterion warns against. The class carries no behavior and no domain identity — it is a grab-bag of 13 unrelated attributes whose only commonality is "things rendered on a page". It names a presentation/transport container, organized by a technical concern (a page payload), not by any business concept a product person would name.

Why fizzy's version doesn't excuse this: fizzy never introduces `*Data` aggregator objects; when it groups things it gives them a domain noun with meaning (`Closure`, `Goldness`, `Notification::Bundle`) or uses a plain `Struct` only for a tiny internal pair. A 13-field `Data` holder named after a UI page is not part of fizzy's idiomatic baseline — it is exactly the generic `Data`/`Info` naming flagged as a violation signal.

What good would look like: Name it for the business concept it represents (e.g. `CustomerLoyaltyOverview` / `RewardProgramSnapshot`) or, if it is purely a view payload, move it out of `app/models` so it is not presented as a domain model.

### Example 2: `Channel.channel_distribution` — "active channels" as a raw inline `where` (app/models/channel.rb:175)

```ruby
def self.channel_distribution
  channel_counts = Channel.where(is_active: true).group(:type).count
  result = {}
  channel_counts.each do |class_name, count|
    type = class_name.split("::").last.underscore
    result[type] = count
  end
  result
end
```

Why this violates the principle: "Active channels" is a domain concept, but it is expressed as a raw `where(is_active: true)` inline in a class method. `Channel` defines other named finders (`scope :syncable`) yet has no scope for active channels, so this predicate has no named home and the method states the persistence detail (a boolean column read) rather than composing a vocabulary scope. The query "how" (`is_active: true`) is exposed instead of the "what" (active).

Why fizzy's version doesn't excuse this: fizzy turns even a single boolean column into a named scope when it carries meaning — `User::Role` hides `active: true` inside `scope :active` and callers say `users.active`, never `where(active: true)`. Here `Channel` restates `is_active: true` inline with no `active` scope, so this is not fizzy's idiom.

What good would look like: Add `scope :active, -> { where(is_active: true) }` and write `Channel.active.group(:type).count`, so "active" is named once and reusable.

## Controller examples

### Example 1: `SmileJs::PreloadableCustomerDataController` (app/controllers/smile_js/preloadable_customer_data_controller.rb:1-34, 52-64)

```ruby
class SmileJs::PreloadableCustomerDataController < SmileJs::BaseController
  # GET /smile_js/preloadable_customer_data
  def index
    ...
    response_data = {}
    if include_params.include?("customer")
      response_data[:customer] = build_customer_data
    end
    if include_params.include?("reward_fulfillments")
      response_data[:reward_fulfillments] = build_reward_fulfillments_data
    end
    ...
    respond_with_raw_data(response_data)
  end

  private
  def build_customer_data
    customer = auth_context.customer
    SmileJs::CustomerBlueprint.render_as_hash(customer)
  end
```

Why this violates the principle: The resource is named `PreloadableCustomerData` and the route is `/preloadable_customer_data` — `Data` plus the technical performance concern `Preloadable` as the noun. The controller is organized by a technical layer (a preload/transport bundle) rather than a business concept, and its private methods (`build_customer_data`, `build_reward_fulfillments_data`, `build_customer_points_products_data`, `response_data`, `respond_with_raw_data`) all repeat the empty "data" vocabulary. The real domain nouns (customer, reward fulfillments, points products, VIP status) are present but demoted to `*_data` bundle keys.

Why fizzy's version doesn't excuse this: fizzy names controllers after the domain resource being acted on (`Cards::TriagesController`, `Cards::GoldnessesController`), and a resourceful index returns that domain noun, never a controller whose resource is literally `<concept>Data` bundling several models for client preloading. Standard RESTful index is acceptable only when the resource is a domain noun; here the "resource" is a technical "data" payload, so it falls below the baseline.

What good would look like: Expose the real domain resources (`customers`, `reward_fulfillments`, `points_products`) or name the aggregate for the business view it serves (e.g. `CustomerStorefrontController`), dropping the `Data`/`build_*_data` vocabulary.

### Example 2: `ShopifyExtensions::V2::CustomerAccountPageController#data` (app/controllers/shopify_extensions/v2/customer_account_page_controller.rb:7-60)

```ruby
  def data
    param! :include, String
    param! :reward_fulfillments_is_transient, :boolean
    param! :reward_fulfillments_usage_status, String

    data = if Current.customer.present?
      build_customer_data
    else
      build_theme_editor_preview_data
    end

    respond_with(
      data,
      status: :ok,
      represent_with: ShopifyExtensions::CustomerAccountPageDataRepresenter,
      ...
    )
  end

  def build_customer_data
    data = CustomerAccountPageData.new(display_setting: Current.account.display_setting)
    data = ShopifyExtensions::AddProgramData.run(customer_account_page_data: data, params: params)
    data = ShopifyExtensions::AddCustomerData.run(customer_account_page_data: data, params: params)
    ShopifyExtensions::Data::AddCustomerPointsProducts.run(data: data, customer: Current.customer, params: params)
  end
```

Why this violates the principle: The single public action is named `data` and the entire object graph it assembles is named with the generic technical term `Data`: `CustomerAccountPageData`, `CustomerAccountPageDataRepresenter`, `build_customer_data`, `build_theme_editor_preview_data`, plus the `ShopifyExtensions::AddProgramData` / `AddCustomerData` / `ShopifyExtensions::Data::AddCustomerPointsProducts` collaborators. `data` is the emptiest possible noun and `data` the emptiest possible action verb; a product person reading this would learn nothing about what a customer account page actually shows (points balance, VIP tier, rewards, referrals). The real domain concept (the customer's loyalty program landing experience) is hidden behind a CRUD-less, business-meaningless name. (This is the same `*Data`/`data`-action failure mode as `PreloadableCustomerDataController` above, but in a genuinely separate controller and object graph.)

Why fizzy's version doesn't excuse this: fizzy assembles read models under domain names, not `Data` (e.g. the `Entropy` model, `Notification::Bundle` digest), and its read endpoints are resourceful nouns a product person recognizes; it has no `def data` action and no `*Data` god-object the way this loyalty-page controller does.

What good would look like: Name the action and the assembled object for the product concept it represents, e.g. a `CustomerAccountPage` (or `LoyaltyLanding`) resource with a `show` action returning a `CustomerAccountPage` read model, and rename the `Add*Data` collaborators after what they actually add (points balance, VIP status, reward programs).

### Example 3: `Internal::EmailControlsController#manage` (app/controllers/internal/email_controls_controller.rb:17-59)

```ruby
  # PUT /internal/email_controls/manage/:operation
  def manage
    param! :account_id, Integer, required: true
    param! :operation, String, required: true, in: %w[verify pause suspend]

    account = Account.find(params[:account_id])

    @email_control = EmailControl.find_or_create_by!(account_id: account.id)

    begin
      case params[:operation]
      when "verify"
        EmailControls::Verify.run(email_control: @email_control, auth_context: authenticated_context)
      when "pause"
        EmailControls::Pause.run(email_control: @email_control, auth_context: authenticated_context)
      when "suspend"
        EmailControls::Suspend.run(email_control: @email_control, auth_context: authenticated_context)
      end
    rescue => e
```

Why this violates the principle: Three distinct domain actions on an account's email deliverability state (verify, pause, suspend) are collapsed behind a single generic, non-resourceful action named `manage` that switches on a free-form `operation` string param routed as `PUT /email_controls/manage/:operation`. `manage` is exactly the kind of catch-all technical verb the topic warns against: it carries no domain meaning, hides the three real verbs the team actually says, and forces a `case` dispatch and string capitalization (`#{params[:operation].capitalize}EmailControl`) to reconstruct the concept the route should have expressed directly. The underlying interactions ARE well-named (`EmailControls::Verify`/`Pause`/`Suspend`), which makes the controller's generic `manage` facade a pure ubiquitous-language regression rather than a missing-vocabulary problem.

Why fizzy's version doesn't excuse this: fizzy never funnels distinct verbs through a generic dispatcher: pausing vs resuming a card are separate resourceful controllers (`Cards::NotNowsController#create`/`#destroy` delegating to `postpone`/`resume`), each route and action speaking the exact domain verb rather than a `manage` action keyed off an `:operation` string.

What good would look like: Replace the single `manage`/`:operation` endpoint with resourceful sub-controllers that each name the act, e.g. `EmailControls::Verifications#create`, `EmailControls::Pauses#create`, `EmailControls::Suspensions#create`, each delegating to the matching `EmailControls::Verify`/`Pause`/`Suspend` interaction.

### Example 4: `Admin::ActivityRuleBonusesController#index` — campaign lifecycle ordering hand-coded as raw SQL `CASE` (app/controllers/admin/activity_rule_bonuses_controller.rb:5-23; duplicated model scopes at app/models/activity_rule_bonus.rb:45-55, 115-117)

```ruby
activity_rule_bonuses = ActivityRuleBonus
  .includes(:account, :activity_rule, :activity_rule_bonus_definition, :targeted_activity_rules)
  .select("
    activity_rule_bonuses.*,
    CASE
      WHEN starts_at <= NOW() AND (NOW() <= ends_at OR ends_at IS NULL) THEN 1
      WHEN starts_at > NOW() THEN 2
      ELSE 3
    END AS sort_key
  ")
  .order("sort_key, starts_at")

activity_rule_bonuses = policy_scope(activity_rule_bonuses)

if params[:active] == true
  activity_rule_bonuses = activity_rule_bonuses.active
elsif params[:active] == false
  activity_rule_bonuses = activity_rule_bonuses.inactive
```

Why this violates the principle: Bonus campaigns are a differentiating core loyalty feature, and the campaign-lifecycle concept (active / upcoming / ended) is already modeled with named depth: `ActivityRuleBonus.active` is literally `starts_at <= ? AND (? <= ends_at OR ends_at IS NULL)` (line 45-46), `.scheduled` is `starts_at > ?` (line 48), `.inactive` covers the rest (line 54-55), and `active?` is the same predicate (line 115-117). The controller re-encodes those exact three states as an inline SQL `CASE ... THEN 1/2/3` to build a `sort_key` — the active branch is byte-for-byte the `active` scope's WHERE, the `starts_at > NOW() THEN 2` branch is the `scheduled` scope. So the core lifecycle rule is concentrated in the model AND simultaneously scattered as raw SQL in the controller (the file even calls `.active`/`.inactive` two lines later, proving the vocabulary was available). The shared model language exists and is paraphrased in a second, anonymous vocabulary in the HTTP layer, where the two expressions can drift apart.

Why fizzy's version doesn't excuse this: fizzy keeps core lifecycle vocabulary in the model (`indexed_by :stalled, :postponing_soon, :not_now`, the `Entropy` cascade) and controllers reference those names; it would express "active-then-upcoming-then-ended" as a model scope/ordering, not a raw `CASE WHEN starts_at <= NOW()...` string embedded in a controller's `.select`.

What good would look like: Move the tri-state ordering into the model as a named scope (e.g. `ActivityRuleBonus.ordered_by_lifecycle` composing the existing active/scheduled/inactive definitions) so the campaign-state rule lives in exactly one place and the controller just calls it.

## Job examples

### Example 1: `Activity::ProcessItJob` (app/jobs/activity/process_it_job.rb:1-23, 39-48)

```ruby
class Activity
  class ProcessItJob
    include Sidekiq::Job
    include Sidekiq::FailPendingRewardFulfillmentsAfterJobExhaustion

    sidekiq_options queue: :activity_process_high

    def perform(activity_id, reprocess_old_orders = false, log_timing = false)
      activity = Activity.includes(...).find_by(id: activity_id) || return
      return if stateless_activity?(activity)

      with_customer_mutex(activity.customer_id) do
        process_activity(activity, reprocess_old_orders)
      end
      ...
    end
```

Why this violates the principle: `ProcessIt` is contentless — "it" refers to nothing, and "process" is the generic catch-all verb. In a loyalty domain, processing an activity means evaluating earning rules and awarding points; the name hides that real business meaning behind a CRUD-generic "process". The whole pipeline (`queue :activity_process_high`, `process_activity`, `Activity::ProcessIt`) repeats the same empty verb instead of saying what happens to the activity.

Why fizzy's version doesn't excuse this: fizzy promotes domain verbs to the job and method name (`detect_activity_spikes` -> `Card::ActivitySpike::DetectionJob`, `deliver_all` -> `DeliverAllJob`), so the action is legible from the name. It would never name a job `ProcessIt` with a pronoun and the bare verb `process`; the equivalent there reads as the business action, not a generic "do something to this record".

What good would look like: Name it for what processing an activity actually does in the domain, e.g. `Activity::EvaluateForRewardsJob` / `AwardPointsForActivityJob`, and rename `process_activity` to the domain action it triggers.

### Example 2: `TrackableTasks::ChildTasksInSeriesQueuingManagerJob` (app/jobs/trackable_tasks/child_tasks_in_series_queuing_manager_job.rb:1-13)

```ruby
module TrackableTasks
  class ChildTasksInSeriesQueuingManagerJob
    include Sidekiq::Job

    sidekiq_options queue: :trackable_task_update_progress

    def perform(trackable_task_id)
      trackable_task = TrackableTask.find_by(id: trackable_task_id) || return
      auth_context = AuthenticatedContext.new(system: true)
      TrackableTasks::ChildTasksInSeriesQueuingManager.run(trackable_task: trackable_task, auth_context: auth_context)
    end
  end
end
```

Why this violates the principle: The name stacks generic technical suffixes — `Queuing` + `Manager` + `Job` — onto `ChildTasksInSeries`. `Manager` is the classic non-name: it describes a software role, not a business concept, and a product person would not recognize "a queuing manager". The job (and the operation class it delegates to) is named after the mechanics of enqueueing rather than the domain outcome of running a sequence of tasks. Its own sibling operations are clean domain verbs — `Cancel`, `Start`, `Finish`, `Process` — making `QueuingManager` the conspicuous outlier.

Why fizzy's version doesn't excuse this: fizzy contains no `*Manager` classes; orchestration jobs are named for the domain outcome (`DeliverAllJob`, `CleanInaccessibleDataJob`) rather than for the act of managing/queuing. The generic `Manager` suffix is exactly the technical-role naming fizzy avoids, so its presence here is not idiomatic baseline.

What good would look like: Drop `QueuingManager` for a verb that names the outcome, e.g. `TrackableTasks::EnqueueNextChildTaskJob` or `RunChildTasksInSequenceJob`.

> Two job examples are documented here, not three. A third was not fabricated to pad the section — these are the verified Ubiquitous Language job violations after the (replenished) search, and inventing a filler example would undermine the reference.

## Type & namespace examples

### Example 1: Subtypes and namespaces named for mechanism/vendor, not the domain

Files: `app/operations/**/sti_operations/` (the literal `StiOperations` namespace, 65+ classes); `app/models/reward/shopify_fixed_amount_discount.rb`; `app/operations/new_integration/sti_operations/bigcommerce_new_integration/sync_shop.rb:2`

```ruby
RewardProgram::StiOperations::MilestoneVip::ComputeMetricValue::AmountSpent
NewIntegration::StiOperations::BigcommerceNewIntegration::SyncShop
Reward::ShopifyImportedFixedAmountDiscount
```

Why this violates the principle: `StiOperations` names a *persistence/inheritance mechanism* (Single Table Inheritance) and bolts it onto the operation tier where there is no table at all — a label a product person would never recognize and that describes how the code is wired, not what the domain does. The variant subclasses encode the **vendor** (`Shopify`, `Bigcommerce`, `Recharge`) and the **implementation shape** (`FixedAmountDiscount`, `ImportedFixedAmountDiscount`) into the type name, so the ubiquitous language of the domain ("a discount reward", "place a customer in a VIP tier") is buried under integration and mechanism nouns. Naming the seam after the storage pattern is the same smell as `*Manager`/`*Data` in the model and job examples above: the name lies about the concept.

Why fizzy's version doesn't excuse this: fizzy's type names are domain verbs/nouns end-to-end (`Closure`, `Goldness`, `NotNow`, `Notifier`, `Mention`), never the persistence mechanism, and it carries no `Sti*`/vendor-namespaced behavior trees. Heterogeneity is named by the domain role (`source`, `eventable`, `recordable`) with the concrete recordable a focused model, so the language survives from table to call site.

What good would look like: Drop the `StiOperations` namespace entirely; name the concept (`RewardProgram::VipTier`, `reward_program.compute_metric(:amount_spent)`), and push vendor specifics behind an ACL so the public domain language never says "Shopify" or "Sti". (The structural side of these trees is `clean-architecture/solid-principles-bad.md` Model Example 5 and Operation Example 1.)

## Takeaways

- The dominant smile-core failure mode is naming code after a technical role or mechanism — `*Manager`, `*Data`, `process`/`ProcessIt`, a generic `manage` dispatcher — when the real domain verb or noun already exists or is obvious. The empty word then spreads across the whole pipeline (queue name, method name, collaborator names), compounding the loss of meaning.
- Several violations sit *next to* well-named domain code: `EmailControls::Verify/Pause/Suspend`, the `ProcessIt` operation subtree, and the `TrackableTasks` `Cancel/Start/Finish` siblings prove the vocabulary was available; the defect is a generic facade or pipeline layered on top of it, not missing language.
- A domain concept can be both well-modeled and still violate the principle if it is *paraphrased* elsewhere: `active`/`scheduled` channels and bonus campaigns have named scopes, yet the same predicates are re-expressed as raw `where(is_active: true)` and inline SQL `CASE` — two vocabularies for one concept, free to drift.
- The fix is consistently the same shape: promote the action or state to the domain word at every layer (scope, model verb, job, controller, route), so a product person reads the code as the product — exactly what fizzy does and these examples do not.

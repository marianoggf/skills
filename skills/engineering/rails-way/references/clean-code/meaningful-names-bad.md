# Meaningful Names — ANTI-PATTERN Reference (smile-core)

This is an **anti-pattern reference**: a catalogue of verified naming violations in `smile-core`, each adversarially reviewed against the `fizzy` "what good looks like" baseline before being kept. Every example below is copied from real source with exact `file:line` refs — nothing here is fabricated or padded. Use it as a checklist of the specific naming mistakes that recur in this codebase, and the idiomatic fix for each.

## Violation signals

- **Boolean named without a `?` predicate** (Java-style `is_*`/`are_*` with no Ruby `?`), so a call site can't tell the value is a boolean — `is_over_order_limit_current_month`.
- **Redundant `is_` prefix on a `?` predicate** — the `?` already marks it; `is_` is noise (`is_valid_customer_state_change?` beside bare-predicate siblings).
- **Relative time-words baked into a permanent name** (`_new`, `_old`) that invert meaning every cycle — `client_secret_new` becomes "current" after the next rotation.
- **Type encoded in the name** (Hungarian-style `_string`, `_str`, `_data_object`) instead of the purpose the value serves.
- **Name lies about the return type or shape** — a boolean-shaped `is_*` name returning a query-condition object (`is_pos_condition`), or a `batches_*` name returning a plain relation of single records.
- **Pronoun/placeholder verbs that withhold the subject** — `ProcessItJob`, or an action named after the bare HTTP verb (`def get`).
- **Stuttered concept word across namespace and class** — `SmileUi::SmileUiCustomersController`.
- **One concept spelled two ways** — `_str` wrapper next to its `_string` contract method; or the async-job concept dropping its `Job` suffix exactly once across 108 jobs.
- **A name that needs a comment to be understood** — the comment is the symptom; the uninformative name is the defect.

## Model examples

### Example 1: `Account#is_over_order_limit_current_month` / `is_in_order_limit_grace_period` / `is_past_order_limit_grace_period`
`app/models/account.rb:617-627` (compare `on_smile_plus_plan?` at 613, `trial_eligible?` at 645)

```ruby
  def on_smile_plus_plan?
    chargeable_billing_subscription&.base_plan_slug&.include?("plus")
  end

  def is_over_order_limit_current_month
    order_limit_flags[:over_order_limit_current_month]
  end

  def is_in_order_limit_grace_period
    order_limit_flags[:in_order_limit_grace_period]
  end

  def is_past_order_limit_grace_period
    order_limit_flags[:past_order_limit_grace_period]
  end
```

**Why this violates the principle:** These three methods return booleans but are named with a Java-style `is_` prefix and, critically, no Ruby `?` predicate suffix. A reader scanning call sites cannot tell they are booleans, so they don't read as predicates — and one is in fact consumed as a plain boolean inside another predicate at `account.rb:610`. The inconsistency lives in the same file: `on_smile_plus_plan?` and `trial_eligible?` a few lines away use the idiomatic bare-predicate-with-`?` form, so the same concept (a yes/no state) is named two different ways within one model.

**Why fizzy's version doesn't excuse this:** fizzy names every boolean state-reader as a bare predicate with a `?` and no `is_` prefix (`active?`, `closed?`, `postponed?`, `should_detect_activity_spikes?`), and `active?` is even composed from other predicates so it reads as English; it never ships an `is_*_period` method with no `?` alongside `?`-suffixed siblings.

**What good would look like:** Rename to `over_order_limit_this_month?`, `in_order_limit_grace_period?`, `past_order_limit_grace_period?` so they read as predicates and match the file's own `on_smile_plus_plan?`/`trial_eligible?` convention.

### Example 2: `OAuth2Application#generate_client_secret_new` / `client_secret_new` (+ schema column)
`app/models/oauth2_application.rb:32-53`; column `client_secret_new` in `db/structure.sql:3920-3922`

```ruby
  def generate_client_secret
    self.client_secret ||= Smile::Key.generate_base64(length: CLIENT_SECRET_RAW_SIZE)
    self.client_secret_created_at ||= DateTime.now
  end

  def generate_client_secret_new
    self.client_secret_new ||= Smile::Key.generate_base64(length: CLIENT_SECRET_RAW_SIZE)
    self.client_secret_new_created_at ||= DateTime.now
  end

  def rotate_client_secrets
    self.client_secret = self.client_secret_new
    self.client_secret_created_at = self.client_secret_new_created_at
    self.client_secret_new = nil
    self.client_secret_new_created_at = nil
  end
```

**Why this violates the principle:** The concept being named is a secret-rotation staging slot — the incoming/pending secret that will be promoted by `rotate_client_secrets`. But it is named `client_secret_new` (method, column, and the `_new_created_at` column). "new" is a relative, temporal adjective baked permanently into a name: today's `_new` secret is tomorrow's current secret, so the name will be actively misleading after every rotation. The name communicates nothing about its role (pending/incoming rotation candidate); you must read `rotate_client_secrets` to understand what `_new` means.

**Why fizzy's version doesn't excuse this:** fizzy carries one stable concept word per role across layers (closure/Closeable, postpone/not_now, incinerate/incineration) and never names a permanent attribute with a relative time-word like "new"; a rotation slot in fizzy would get a role name (e.g. `pending_*`), not a label that flips meaning each cycle.

**What good would look like:** Rename to `pending_client_secret` / `next_client_secret` (and `pending_client_secret_created_at`) with `generate_pending_client_secret`, so the name states its rotation role rather than a transient temporal relationship.

### Example 3: `ActivityRuleDefinition::ShopifyOnlineOrder#is_pos_condition`
`app/models/activity_rule_definition/shopify_online_order.rb:54-61` (contrast the sibling `rewardable_sales_channel_condition` at 63-70)

```ruby
  def is_pos_condition
    Condition::AttributeComparison.new(
      attribute_definition: order_is_pos_attribute_definition,
      operator: "==",
      value: true,
      not_matched_reason: "Customer was not awarded because the order is not from Shopify POS."
    )
  end

  def rewardable_sales_channel_condition(activity:)
    Condition::AttributeComparison.new(
      attribute_definition: rewardable_sales_channel_attribute_definition,
      operator: "include?",
      value: activity.rewardable_sales_channels,
      not_matched_reason: "Customer was not awarded because the order source is not awardable."
    )
  end
```

**Why this violates the principle:** `is_pos_condition` is shaped exactly like a Java-style boolean predicate ("is the condition POS?") but actually builds and returns a `Condition::AttributeComparison` object — the name lies about both the return type and the purpose (it constructs the award condition that requires the order to come from Shopify POS). The fix is demonstrated four lines below in the same file: the sibling `rewardable_sales_channel_condition` builds the identical kind of object and names the noun it returns, with no `is_` prefix. So one concept — "a condition-builder for this rule" — is named two different ways inside one private block, and the misleading variant reads as a boolean at every call site.

**Why fizzy's version doesn't excuse this:** fizzy reserves the `is_`/predicate shape strictly for booleans — a grep of fizzy `app/` finds zero `def is_*` methods anywhere — and names object-returning builders for the noun they produce (`system_user` returns a User, `create_with_owner` returns the created Account); it would never give a condition-factory a boolean-shaped `is_*` name beside a correctly noun-named sibling.

**What good would look like:** Rename to `pos_condition` (or `order_is_pos_condition`, matching the `order_is_pos_attribute_definition` it wraps) so all the condition-builders in the file share the sibling's noun-shaped convention, leaving the boolean-predicate shape reserved for `?` methods.

### Example 4: `CustomerAttributeDefinition#value_string_from_activity` / `value_string_from_customer` (+ `AbstractAttributeDefinition#attribute_value_string_from_object`)
`app/models/customer_attribute_definition.rb:34-50`; `app/models/abstract_attribute_definition.rb:36-40`

```ruby
  def value_from_activity(activity)
    return vip_tier_id_at_activity_time(activity) if vip_tier_lookup_on_activity?(activity)
    attribute_value_from_object(activity.customer)
  end

  def value_string_from_activity(activity)
    attribute_value_string_from_object(activity.customer)
  end

  def value_from_customer(customer)
    attribute_value_from_object(customer)
  end

  def value_string_from_customer(customer)
    attribute_value_string_from_object(customer)
  end
```

**Why this violates the principle:** The `_string` suffix is a Hungarian-style type encoding embedded in the name: `value_from_customer` returns the typed value while `value_string_from_customer` returns the formatted string version of the same thing. The distinction (raw vs display-formatted) is the intent that matters, but the name leaks the return type ("string") instead of the purpose ("formatted"/"display"). The pattern propagates through the abstract parent (`attribute_value_string_from_object` vs `attribute_value_from_object`), so the type-in-name encoding is repeated across the hierarchy — and the same files already use intent-based names for the formatted concept (`formatted_value`, `attribute_value_description`), making `_string` the inconsistent outlier.

**Why fizzy's version doesn't excuse this:** fizzy names by intent and never encodes the return type into the method name; a 'display' value in fizzy would be named for its purpose (e.g. a formatted/description reader), not suffixed with the primitive type it returns.

**What good would look like:** Rename `value_string_from_customer` → `formatted_value_for(customer)` (or `display_value_from_customer`) so the name states the intent — display formatting — rather than the String type.

### Example 5: `ActivityRule#value_description_template_data_object` / `value_description_data_object` / `reward_template_data_object`
`app/models/activity_rule.rb:130-167` (sibling type-encoded family in `reward.rb:204`, `points_product.rb:94`, `vip_tier.rb:92`, `abstract_attribute_definition.rb:53`)

```ruby
  def value_description_template_data_object
    if reward.present?
      reward_name_renderer = Tilt["handlebars"].new { reward.name_template.to_s }
      reward_name = reward_name_renderer.render(reward_template_data_object)
    else
      reward_name = nil
    end
    value_description_data_object.new(
      reward_value_type == REWARD_VALUE_TYPE_FIXED,
      reward_name,
      step, multiplier, min, max,
      account.currency.symbol, account.currency.iso_code
    )
  end

  def value_description
    renderer = Tilt["handlebars"].new { value_description_template }
    renderer.render value_description_template_data_object
  end
```

**Why this violates the principle:** The `_data_object` / `_template_data_object` suffix is a type encoding ("this returns a data object / Struct") that says nothing about purpose. `value_description_template_data_object` is a 5-word name whose only meaningful content is `value_description`; the rest encodes plumbing. Worse, the same `data_object` token names different kinds of thing in one file: `value_description_data_object` (`activity_rule.rb:312`) returns a Struct *class* (the caller does `.new(...)` on it at line 153), while `reward_template_data_object` and `value_description_template_data_object` return built *instances* — so the reader must trace each method to learn whether it yields a class or an instance.

**Why fizzy's version doesn't excuse this:** fizzy's template/render concepts are named for what they render (`name_template` usage, `value_description`), never with a generic `_data_object`/`_template_data_object` type suffix; one concept word is reused verbatim across layers rather than three near-identical `_data_object` variants. (fizzy has no Handlebars/Tilt templating at all — its only render path is ActionView — so there is no shared idiom to lean on.)

**What good would look like:** Name for purpose: e.g. `value_description_template_context` (the variables a template needs) and a clearly-named Struct class; drop the `_data_object` type encoding so the method name states what the data is for, not that it is an object.

## Controller examples

### Example 1: `Oauth2::AuthorizationsController#get`
`app/controllers/oauth2/authorizations_controller.rb:4-12`

```ruby
  skip_before_action :ensure_authenticated!, only: [:get]

  # GET /oauth2/authorize
  #
  # This endpoint is built to comply with the OAuth2 spec for authorization
  # requests and responses.
  # https://tools.ietf.org/html/rfc6749#section-4.1.1
  def get
    param! :response_type, String  # Required
    param! :client_id, String  # Required
    param! :redirect_uri, String  # Optional
```

**Why this violates the principle:** The action is named `get` — the HTTP verb, not the resource or what the action does (and the sibling action is named `post` at line 71). It conveys zero domain intent: it does not say it begins an OAuth authorization (validating the app and redirect_uri before redirecting to consent). A comment (`# GET /oauth2/authorize`, plus a paragraph) is required precisely because the method name communicates nothing — the name needs a comment to be understood. `get` is also a vague verb the codebase mixes with find/fetch/retrieve/lookup elsewhere.

**Why fizzy's version doesn't excuse this:** fizzy lets meaning live in the resourceful controller name (`ClosuresController`, `TriagesController`) with standard REST actions (`create`/`destroy`), or uses an intent verb — it never names a custom action after the bare HTTP method; this isn't the idiomatic index/create/destroy set, it's a hand-named action called `get`.

**What good would look like:** Name the controller/action for the resource and intent — e.g. an `authorize` action (or a resourceful `AuthorizationsController#new`/`#create`) — so the route/action reads as 'begin an OAuth authorization' without a comment.

### Example 2: `SmileUi::SmileUiCustomersController` (redundant doubled namespace word)
`app/controllers/smile_ui/smile_ui_customers_controller.rb:1-9`

```ruby
class SmileUi::SmileUiCustomersController < SmileUi::BaseController
  # GET /smile_ui/smile_ui_customers/me
  def me
    smile_ui_customer = auth_context.customer.becomes(SmileUiCustomer)
    authorize(smile_ui_customer)
    ensure_fresh_vip_tier(smile_ui_customer)
    respond_with(smile_ui_customer, allowed_includes: [...])
  end
```

**Why this violates the principle:** The concept word 'SmileUi' is stuttered: `SmileUi::SmileUiCustomersController`. Inside the `SmileUi` namespace, the `SmileUi` prefix on the class adds no information — the responsibility noun is just 'Customers'. It is not a typo: the controller is named after the STI model `SmileUiCustomer`, and a sibling `SmileUi::CustomersController` already exists, so the doubled name distinguishes by stutter rather than by meaning. The doubling makes the resource name (and the route `/smile_ui/smile_ui_customers/`) read as a typo and dilutes the meaningful part of the name. The action `me` is also a terse non-RESTful name that relies on the URL comment to be understood.

**Why fizzy's version doesn't excuse this:** fizzy uses the namespace path itself as the documentation (`Card::ActivitySpike::DetectionJob`, `Cards::ClosuresController`) and never repeats the namespace word inside the class name; one concept word appears once, not stuttered across module and class.

**What good would look like:** The stutter can't be fixed by dropping the prefix — `SmileUi::CustomersController` already exists and serves the resourceful `show`/`update`. Name the controller for what it actually serves: the *authenticated customer's own profile*, i.e. a singular "me" resource. fizzy's own idiom for this is the `My::` namespace (`app/controllers/my/access_tokens_controller.rb`, `my/identities_controller.rb`, `namespace :my` at fizzy `config/routes.rb:181`): rename to `SmileUi::My::CustomerController#show` (route `GET /smile_ui/my/customer`), which removes both the stuttered class name and the comment-dependent `me` action. The stuttered STI model `SmileUiCustomer` keeps its name; the controller is named for the resource, not the presenter class.

### Example 3: `IncludeParams` concern — `_str` Hungarian truncation duplicating the `_string` contract method
`app/controllers/concerns/include_params.rb:34, 54, 59-61, 64-66` (contrast: the public contract methods spelled `default_respond_with_includes_string` / `default_consume_includes_string` in ~30 controllers, e.g. `app/controllers/admin/panels_controller.rb:53,57`)

```ruby
  def respond_with_includes(allowlist)
    default_includes = csv_to_array(default_respond_with_includes_str)
    custom_includes = csv_to_array(params[:include])
    ...
  end

  def default_respond_with_includes_str
    respond_to?(:default_respond_with_includes_string) ? default_respond_with_includes_string : ""
  end

  def consume_includes(allowlist)
    default_consume_includes_str = respond_to?(:default_consume_includes_string) ? default_consume_includes_string : ""

    default_includes = csv_to_array(default_consume_includes_str)
    custom_includes = csv_to_array(params[:include])
```

**Why this violates the principle:** One concept ('the default include path list') is named two different ways that differ only by a cryptic type-truncation. The public contract method that controllers actually define is `default_respond_with_includes_string`; the concern then introduces `default_respond_with_includes_str` (and a local `default_consume_includes_str`) as thin wrappers. `_str` is a Hungarian-style type encoding (it announces 'this holds a string') and a truncated abbreviation of `_string`, so a reader scanning the concern sees two near-identical names and must stop to figure out which is the overridable hook and which is the internal default-providing wrapper. Even the file's own header comment refers to `default_respond_with_includes_string`, never the `_str` variant, confirming the two names mean the same thing.

**Why fizzy's version doesn't excuse this:** fizzy uses no `_str`/`_string` type-suffix pairs in its controllers at all; when it wraps a value-providing hook it keeps one consistent concept word (e.g. `authenticated_account_access?`, `set_board`) rather than minting a truncated type-encoded twin of an existing method name.

**What good would look like:** Pick one concept word: keep `default_respond_with_includes_string` as the single overridable hook and have the concern call it directly (e.g. `value_or_default(:default_respond_with_includes_string)`), dropping the `_str` wrapper and local entirely so there is exactly one name per concept and no type-suffix abbreviation.

## Job examples

### Example 1: `Activity::ProcessItJob`
`app/jobs/activity/process_it_job.rb:1-9,28-46`

```ruby
class Activity
  class ProcessItJob
    include Sidekiq::Job
    include Sidekiq::FailPendingRewardFulfillmentsAfterJobExhaustion

    sidekiq_options queue: :activity_process_high

    attr_accessor :job_created_at

    def perform(activity_id, reprocess_old_orders = false, log_timing = false)
      activity = Activity.includes(:activity_definition, customer: :customer_locale_preference).find_by(id: activity_id) || return
      # This activity was created internally by Smile. We shouldn't usually be reprocessing these
      return if stateless_activity?(activity)

      with_customer_mutex(activity.customer_id) do
        process_activity(activity, reprocess_old_orders)
      end
```

**Why this violates the principle:** The class name encodes the action with the pronoun placeholder "It" (`ProcessItJob` / `Activity::ProcessIt`) instead of naming the subject and intent. "Process it" tells the reader nothing about what is processed or why — you cannot know from the name that it runs activity-definition processing rules, applies points/rewards, and reprocesses old orders; you must open the body. The vagueness is confirmed by the body needing a comment ("This activity was created internally by Smile...") to explain the `stateless_activity?` guard. The same empty pronoun word is propagated as a deliberate concept across the codebase (`Event::ProcessIt` at `app/jobs/kafka_consumer_jobs/event_received/process_event_job.rb:21`, plus the `Activity::ProcessIt` operation tree), so "it" has been adopted as a vocabulary word standing in for the actual subject.

**Why fizzy's version doesn't excuse this:** fizzy names its action jobs after the concrete subject and operation — `Account::IncinerateDueJob`, `Card::ActivitySpike::DetectionJob`, `Card::RemoveInaccessibleNotificationsJob` — never with a pronoun like "It" that withholds the subject; grep of fizzy/app finds no ProcessIt/RunIt/DoIt naming at all.

**What good would look like:** Rename the job (and the operation tree it delegates to) to name the subject and action, e.g. `Activity::ProcessJob` delegating to `Activity::Process` / a rules-pipeline name, dropping the meaningless "It".

### Example 2: `Account::RecalculateAllRewardsInventory`
`app/jobs/account/recalculate_all_rewards_inventory.rb:1-14`

```ruby
class Account
  class RecalculateAllRewardsInventory
    include Sidekiq::Job

    sidekiq_options queue: :reward_update_inventory

    def perform(account_id)
      account = Account.find_by(id: account_id) || return
      auth_context = AuthenticatedContext.new system: true

      account.rewards.each do |reward|
        Reward::ResetConsumableCodesAvailableCount.run(reward: reward, auth_context: auth_context)
      end
    end
  end
end
```

**Why this violates the principle:** This is a background job (it includes `Sidekiq::Job` and defines `perform`), but its class and file name omit the `Job`/`Worker` suffix that every one of its siblings carries, so the name misleads: `RecalculateAllRewardsInventory` reads as an operation/service object (like the `Reward::ResetConsumableCodesAvailableCount.run` it invokes) rather than something you enqueue. Verified: out of 108 job files in `app/jobs` this is the sole class lacking the `_job`/`_worker` suffix. The misleading is sharpened by a same-domain sibling, `recalculate_all_accounts_reward_inventory_job.rb` (suffixed), which enqueues this one via `Account::RecalculateAllRewardsInventory.perform_async(account.id)` — so within one call chain, two near-identical async-job concepts are spelled inconsistently. "One word per concept used consistently" is broken: the concept "async job" is spelled with a suffix 107 times and silently dropped once.

**Why fizzy's version doesn't excuse this:** fizzy uses the `Job` suffix consistently for every background job (`Account::IncinerateDueJob`, `Storage::ReconcileJob`, `Card::ActivitySpike::DetectionJob`) so the name always discloses that the class is enqueued and run asynchronously; it never names a Sidekiq/ActiveJob class as if it were a synchronous operation.

**What good would look like:** Rename to `Account::RecalculateAllRewardsInventoryJob` (file `recalculate_all_rewards_inventory_job.rb`) so the suffix matches every sibling and the name truthfully signals it is enqueued, not called inline.

### Example 3: `CustomerNotificationSchedules::NightlySchedulerJob#batches_to_queue`
`app/jobs/customer_notification_schedules/nightly_scheduler_job.rb:13-25` (model scope: `app/models/customer_notification_schedule.rb:9`)

```ruby
      batches_to_queue(earliest_time_to_queue, latest_time_to_queue).in_batches(of: BATCH_SIZE) do |batch|
        batch.each do |customer_notification_schedule|
          queue_delivery!(customer_notification_schedule)
        end
      end
    end

    protected

    def batches_to_queue(start_time, end_time)
      CustomerNotificationSchedule.scheduled.
        delivery_between(start_time, end_time)
    end
```

**Why this violates the principle:** The name lies about what the method returns. `batches_to_queue` promises a collection of batches, but the body returns a plain `ActiveRecord::Relation` of individual `CustomerNotificationSchedule` records (`.scheduled.delivery_between(...)` are both scopes returning a relation, verified at `customer_notification_schedule.rb:9`). The batching does not happen here at all — it is the *caller* that turns the relation into batches via `batches_to_queue(...).in_batches(of: BATCH_SIZE) do |batch|`. So the reader is told 'batches' twice (the method name and `.in_batches`) for one act of batching, while the schedules-to-queue concept the method actually represents goes unnamed.

**Why fizzy's version doesn't excuse this:** in fizzy, query-returning methods are named for what they return (scopes like `recently_closed_first`, `closed_at_window` describe the result set), and the only `batch`-named methods (`import_batch(files)`, `sum_blob_bytes_in_batches`) genuinely operate on / produce batches — fizzy never labels a bare relation of records as 'batches'. (fizzy uses the identical `due.in_batches do |batch|` pattern in `notification/bundle.rb:23-28` but names the relation `due` for the records, not "batches".)

**What good would look like:** Rename to describe the records returned (e.g. `schedules_to_queue`) and leave the batching to the caller's `.in_batches`, so the method name matches the relation it returns.

### Example 4: `KafkaConsumerJobs::CustomerStateChangeCreated::CancelPendingRewardFulfillmentsJob#is_valid_customer_state_change?`
`app/jobs/kafka_consumer_jobs/customer_state_change_created/cancel_pending_reward_fulfillments_job.rb:46-69`

```ruby
    def historical_backfill?(customer_state_change)
      created_at = customer_state_change[:created_at]
      return false unless created_at

      Time.zone.parse(created_at.to_s) < CONSUMER_ROLLOUT_AT
    end

    def is_valid_customer_state_change?(customer_state_change)
      transitioning_to_disabled?(customer_state_change) &&
        customer_state_change[:customer_id].present? &&
        Account.exists?(id: customer_state_change[:account_id])
    end

    def transitioning_to_disabled?(customer_state_change)
      customer_state_change[:entered_state].to_s == Customer::STATE_DISABLED.to_s &&
        customer_state_change[:exited_state].to_s != Customer::STATE_DISABLED.to_s
    end

    def customer_has_pending_scheduled_fulfillments?(customer_id, created_at_limit)
```

**Why this violates the principle:** Within one private block this job names its predicates two different ways for the same concept ('a boolean question'). Three of the four predicates read as bare predicates per Ruby idiom — `historical_backfill?`, `transitioning_to_disabled?`, `customer_has_pending_scheduled_fulfillments?` — while `is_valid_customer_state_change?` carries a redundant `is_` prefix. The `?` already marks it as a predicate, so `is_` is noise, and its presence on exactly one of four sibling methods breaks the 'one word per concept, used consistently' rule the reader relies on. All four are called identically in `perform` (`return unless is_valid_...?`, `return if historical_backfill?`), so there is no stylistic justification for the lone odd-one-out.

**Why fizzy's version doesn't excuse this:** fizzy has zero `def is_*?` methods anywhere in `app/` (verified); its predicates are uniformly bare (`closed?`, `postponed?`, `should_detect_activity_spikes?`, `awaiting_triage?`), so it never mixes `is_`-prefixed and bare predicates side by side as this file does.

**What good would look like:** Rename to `valid_customer_state_change?` so all four predicates in the block share the same bare-`?` convention.

## Takeaways

- **A name is a contract about value and behavior.** The worst violations here are names that break that contract — a boolean-shaped `is_pos_condition` returning a `Condition` object, `batches_*` returning a bare relation, a `Job`-less class you still `perform_async`. Make the name tell the truth about what comes back and how it's used.
- **Don't encode the type or a moment in time.** `_string`/`_str`/`_data_object` leak the return type instead of the purpose (formatted/display/context), and `_new` leaks a relative timestamp that inverts after the next rotation. Name the role, not the representation.
- **Pick one word per concept and use it everywhere.** Booleans are bare `?` predicates (no `is_`), async jobs all carry `Job`, and a namespace word appears once — not stuttered (`SmileUi::SmileUiCustomers`) or split into `_str`/`_string` twins.
- **A name that needs a comment to be understood is the defect, not the comment.** `def get` and `ProcessItJob` both signal that the name is doing none of the work; rename for intent (`authorize`, `ProcessActivityJob`) so the comment becomes unnecessary.

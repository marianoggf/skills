# Interface Adapters & Frameworks — ANTI-PATTERN Reference (smile-core)

This document is the **anti-pattern** companion to the fizzy "good" doc for the **Interface Adapters & Frameworks** principle. Every example below is a verified violation in smile-core where an adapter — a controller, a job, or a persistence model — stops being a thin translator and becomes the home of domain logic, framework coupling, or external-wire shaping that belongs one layer inward. Each entry pairs the real snippet with why it breaks the principle, why the corresponding fizzy idiom does not excuse it, and what good would look like.

## Violation signals

- A **controller** computes, branches on, or recomputes a domain rule (balance floors, visibility policy, account-linking, default sort) instead of mapping params↔status and delegating the decision.
- A controller or job opens its own `ActiveRecord::Base.transaction` / `with_lock` to manage an atomicity or idempotency boundary that the use-case already owns.
- A **job's `perform`** is the organizing structure of a domain workflow — locking, eligibility checks, multi-command orchestration, business retry policy, write-backs — rather than one domain call.
- A job-private method encodes a business rule (e.g. "don't reprocess stateless activities") or a concurrency invariant (per-customer mutex) that exists nowhere in the domain.
- A **persistence model** instantiates a third-party client (OAuth token exchange, GraphQL client), embeds raw query strings, or walks a deeply-nested external response shape — making the entity its own HTTP/wire adapter.
- The framework (`Google::Auth`, `ShopifyAPI`, `ShopifyGraphQL`, `Dentaku`, `RedisMutex`, `Rails.cache`, raw Kafka payloads, `Net::HTTP`) is named directly in business code and is the structuring principle, not a plugin called into behind a single seam.

## Model examples

### Example 1: `User::ShopifyIdentity` — AR entity is its own live OAuth client and DTO translator

`app/models/user/shopify_identity.rb:50-77, 94-100` (concern mixed into `User`).

```ruby
def refresh_from_shopify(session_token:)
  return unless should_refresh_from_shopify?
  return if (session = fetch_shopify_session(session_token: session_token)).nil?

  shopify_user = session.associated_user
  attributes = {
    email: shopify_user.email,
    first_name: shopify_user.first_name,
    last_name: shopify_user.last_name,
    last_synced_at: Time.current.utc,
    external_properties: { email_verified: shopify_user.email_verified, account_owner: shopify_user.account_owner, locale: shopify_user.locale, collaborator: shopify_user.collaborator }
  }
  ...
  update!(attributes)
end

def fetch_shopify_session(session_token:)
  ShopifyAPI::Auth::TokenExchange.exchange_token(
    shop: account.platform_integration.connected_account.provider_account_uid,
    session_token: session_token,
    requested_token_type: ShopifyAPI::Auth::TokenExchange::RequestedTokenType::ONLINE_ACCESS_TOKEN
  )
end
```

**Why this violates the principle:** The `User` persistence entity reaches out through the Shopify OAuth framework itself: `fetch_shopify_session` calls `ShopifyAPI::Auth::TokenExchange.exchange_token`, and `refresh_from_shopify` then maps the external `session.associated_user` shape straight onto the AR record's columns and `external_properties`. The model is both the domain entity and the live OAuth client/response translator, so the framework is woven into a persistence model instead of confined to an adapter the domain calls into. The damning detail: smile-core already has the correct seam — `Shopify::ManagedInstall::TokenExchangeGateway` (`app/components/shopify/managed_install/token_exchange_gateway.rb`) wraps `exchange_token`, translates transport errors, scrubs secrets, and returns stable `Data` value objects — and this concern bypasses it.

**Why fizzy's version doesn't excuse this:** fizzy's User-equivalent auth (MagicLink, identities) keeps the external credential exchange behind a dedicated boundary and adapts framework (de)serialization in one seam (`AccountTenanted`); fizzy never has an AR model invoke a third-party OAuth client and copy its DTO onto columns, so this is not the accepted "AR entity" idiom.

**What good would look like:** Move `fetch_shopify_session` and the DTO→attributes mapping into a Shopify identity gateway/adapter that returns a plain value object; `User#refresh_from_shopify` should ask the adapter and assign domain attributes, keeping `ShopifyAPI` named in one place.

### Example 2: `NewIntegration::ShopifyNewIntegration` — AR model is the GraphQL HTTP adapter

`app/models/new_integration/shopify_new_integration.rb:256-271, 324-331`.

```ruby
def able_to_call_api?
  with_shopify_session do
    ShopifyGraphQL::Smile::Client.new.execute(query: "{ shop { name } }")
  end
  true
rescue ExternalServiceUnauthorizedAccess, ExternalServiceForbiddenAccess, ... => e
  Rails.logger.warn("Shopify API health check failed", {...}, e)
  false
end

def published_checkout_profile_id
  return @published_checkout_profile_id if @published_checkout_profile_id.present?
  @published_checkout_profile_id ||= with_shopify_session do
    client = ShopifyGraphQL::Smile::Client.new
    response = client.execute(query: ShopifyGraphQL::Queries::GET_CURRENT_CHECKOUT_PROFILE)
    gid = response["data"]["checkoutProfiles"]["edges"].first["node"]["id"]
    ShopifyGraphQL::Helpers.extract_id_from_graphql_id(gid, "CheckoutProfile")
  end
end
```

**Why this violates the principle:** Same anti-pattern on the integration AR model: it instantiates the GraphQL client (`ShopifyGraphQL::Smile::Client.new.execute`), embeds raw GraphQL query strings, and walks the deeply-nested external response shape (`response["data"]["checkoutProfiles"]["edges"].first["node"]["id"]`) inside model methods. The persistence model is the HTTP adapter, and the brittle external response structure leaks directly into domain code instead of being translated once at a boundary. The codebase itself proves this is an outlier: this is the only model that instantiates the client and the only model anywhere that walks `["edges"]`/`["node"]` response shapes — client instantiation otherwise lives in `lib/shopify_graph_ql`, `components/shopify` gateways, and `operations/`.

**Why fizzy's version doesn't excuse this:** fizzy isolates the external agency to a single method per gateway and never lets a raw response hash structure leak into model logic (`Webhook::Delivery#perform_request`, `Push::Subscription#notification` adapt the wire in one place); here the GraphQL client and response-shape walking recur across multiple methods of an AR model, so it is not covered by fizzy's accepted "AR-as-gateway" idiom.

**What good would look like:** Route these through a Shopify GraphQL gateway that returns typed results (e.g. `checkout_profile_id`, `healthy?`), so the integration model exposes domain predicates and the query strings + response digging live in one adapter.

> Note: only two model-level violations were verified for this topic. Fabrication/padding to reach three was intentionally avoided.

## Controller examples

### Example 1: `Admin::PointsProductsController#index` — filtering, visibility policy and default sort live in the controller

`app/controllers/admin/points_products_controller.rb:30-64`.

```ruby
points_products = PointsProduct.with_default_includes.all
points_products = policy_scope(points_products)
points_products = points_products.with_account(account_id)
# ...plain params-driven filters (exchange_type, is_enabled scope toggle) — baseline Rails, not indicted...
if params[:is_pos]
  points_products = PointsProduct.filter_only_pos_support(points_products)
# Only show web supporting points products, UNLESS authenticated as a user,
# which indicates the call is being made by the merchant on manage
elsif !auth_context.user?                                     # :55-57
  points_products = PointsProduct.filter_only_web_support(points_products)
end
points_products = order_scope(points_products)

# private — :235-241
def order_scope(scope)
  if params[:sort].present?
    super
  else
    scope.sort_by { |product| product.default_sort_order }    # default sort done in Ruby
  end
end
```

**Why this violates the principle:** This controller (Interface Adapters ring) contributes business rules of its own rather than delegating a domain verb: the channel-visibility policy ("show only web-supporting products unless the caller is an authenticated merchant user", `:55-57`) and a default sort performed in Ruby in the controller (`order_scope` does `sort_by { product.default_sort_order }` at `:235-241`, which the file's own comments flag as temporary) are domain decisions encoded outward in the controller. Business logic has migrated out of the entity into the adapter. The plain params-driven filters above them (`with_account`, `where(exchange_type:)`, the `is_enabled` scope toggle) are baseline idiomatic Rails and are not indicted.

**Why fizzy's version doesn't excuse this:** Fizzy's read controllers are thin association scoping (`Current.user.accessible_cards.find`); where a real rule exists it is a named predicate/verb on the entity (`can_administer_card?`). Fizzy never branches visibility policy on `auth_context.user?` or sorts in Ruby inside a controller, so this exceeds the conventional-CRUD baseline fizzy treats as acceptable.

**What good would look like:** Expose the visibility/sort policy as a domain scope or query object (e.g. `PointsProduct.visible_to(auth_context)` with a defined default order) and have the controller call that single intention, contributing only param parsing and the HTTP response.

### Example 2: `ShopifyFlow::AdjustPointsBalanceController#create` — math, entity construction, self-managed transaction, and a re-implemented domain invariant in one action

`app/controllers/shopify_flow/adjust_points_balance_controller.rb:18-53 (balance guard :26-29), 78-84`; the duplicated rule lives inward in `app/operations/points_transaction/apply.rb:60-69,157-159`.

```ruby
def create
  points_change = evaluate_points(params.dig(:properties, :points))
  customer = find_or_create_shopify_customer_from_online_store(...)

  if points_change < 0 && (customer.points_balance + points_change) < 0
    render json: {message: "Cannot remove #{points_change.abs} points — customer only has #{customer.points_balance} points."}, status: :bad_request
    return
  end

  points_transaction = PointsTransaction.new(source_type: PointsTransaction::SOURCE_TYPE_ADJUSTMENT, reference: "shopify_flow_action", customer: customer, account: auth_context.account, points_change: points_change, ...)

  ActiveRecord::Base.transaction do
    ShopifyFlowActionRun.create!(shop_id: params[:shopify_domain], action_run_id: params[:action_run_id], handle: params[:handle])
    PointsTransaction::Apply.run(points_transaction: points_transaction, auth_context: auth_context)
  end

  head :ok
end

def evaluate_points(expression)
  result = Dentaku::Calculator.new.evaluate!(expression)
  raise Errors::ValidationError, "Invalid points value" unless result.is_a?(Numeric)
  result.round
end
```

**Why this violates the principle:** The action holds business logic instead of translating HTTP to a single domain intent: it evaluates a points expression (Dentaku formula math), constructs the `PointsTransaction` entity, and wraps a two-step write (`ShopifyFlowActionRun.create!` + `PointsTransaction::Apply`) in an `ActiveRecord::Base.transaction` it manages itself. The decision of *what* should happen — the math, the idempotency record, the atomicity boundary — lives in the controller, not in a domain object; every other caller of `PointsTransaction::Apply.run` in smile-core is itself an operation in `app/operations/`, never a controller orchestrating it inside a self-managed transaction. On top of that, the controller re-implements a core domain invariant — "a customer's points balance may not go negative" — by computing `customer.points_balance + points_change < 0` inline (`:26-29`). That exact rule already lives inward in `PointsTransaction::Apply` (`apply.rb:65-69`: `new_balance = calculate_new_points_balance; raise Errors::ValidationError if new_balance < 0 && ...`), where it runs under a `RedisMutex` on the customer's balance and reloads the customer first to be race-safe. The controller's copy duplicates business policy outward and is also subtly wrong: it reads a possibly-stale `points_balance` with no lock, before the transaction, so the inner guard and the outer guard can disagree under concurrency.

**Why fizzy's version doesn't excuse this:** fizzy's `WebhooksController#create` and `Sessions::MagicLinksController#create` push the whole decision into the model (`Webhook` validation/`after_create`, `MagicLink.consume`) and the action only branches on a boolean and maps it to status/render; fizzy never opens a transaction or does arithmetic in a controller (a grep for `transaction do` across all fizzy controllers returns zero hits). Nor does any fizzy controller recompute a domain invariant the model/use-case already enforces — the `Authorization` concern asks `Current.user.can_administer_card?(@card)` and `Cards::TriagesController` calls `@card.triage_into(column)`, letting the domain own the rules. This action is worse than fizzy's idiomatic baseline on both axes, not an instance of it.

**What good would look like:** Move the points-eval, the action-run+apply transaction, and the error translation into a single domain command (e.g. `PointsTransaction::ApplyShopifyFlowAdjustment.run(...)`) so the action just consumes params, calls it, and maps results to `head :ok` / 400; drop the inline balance check entirely and let `PointsTransaction::Apply` be the single owner of the negative-balance rule (it already raises `Errors::ValidationError` under lock), translating that error to the Shopify-Flow message in `handle_shopify_flow_error`.

### Example 3: `Admin::ProductExclusionsController#create_batch` — the adapter is the organizing structure of a multi-write domain operation

`app/controllers/admin/product_exclusions_controller.rb:17-44`.

```ruby
def create_batch
  param! :product_exclusions, Array, default: [] do |b|
    b.param! :type, String
    b.param! :operator, String
    b.param! :external_value, String
  end

  exclusions = ProductExclusion.transaction do
    params[:product_exclusions].map do |param|
      product_exclusion = ProductExclusion.build_for_type(param[:type])
      product_exclusion.account_id = auth_context.account_id
      product_exclusion = Default::ProductExclusionRepresenter.new(product_exclusion).from_json({product_exclusion: param}.to_json)

      ProductExclusions::Create.run(product_exclusion: product_exclusion, auth_context: auth_context)
    end
  end

  if params[:include].to_s.include?("external_product")
    exclusions = ProductExclusions::PopulateExternalProduct.run(
      product_exclusions: exclusions,
      auth_context: auth_context
    )
  end

  respond_with(exclusions.reverse, allowed_includes: ["external_product"])
end
```

**Why this violates the principle:** The action owns the all-or-nothing atomicity boundary for the batch: `ProductExclusion.transaction do` wraps the whole loop, and no use-case anywhere owns "create a batch of exclusions atomically" — the only place that rule exists is this HTTP adapter. Inside the loop the controller also constructs the entity per type (`ProductExclusion.build_for_type(param[:type])`), assigns tenancy, and round-trips each record through a JSON representer (`Default::ProductExclusionRepresenter...from_json(...to_json)`) *before* handing it to `ProductExclusions::Create` — so per-item assembly, serialization plumbing, and the batch's transactional semantics are all organized by the adapter, with the use case reduced to a per-row persist. This is violation signal #2 in its purest form: a controller opening its own `transaction` to manage an atomicity boundary the use-case layer should own.

**Why fizzy's version doesn't excuse this:** fizzy controllers never open transactions (a grep for `transaction do` across `fizzy/app/controllers` returns zero hits) and never orchestrate multi-record writes inline — when a request implies bulk work, the controller hands the whole thing to a domain object and a job (`Account::ImportsController#start_import` is `account.imports.create!` + `import.process_later`, `app/controllers/account/imports_controller.rb:34-43`), and entity assembly lives on the domain (`Current.user.draft_new_card_in(@board)`). A batch write whose atomicity matters would be one model/use-case verb in fizzy, never a `.map` inside a controller-managed transaction.

**What good would look like:** Introduce a single batch use case (e.g. `ProductExclusions::CreateBatch.run(exclusion_params:, auth_context:)`) that owns the transaction, per-type construction, and attribute assignment; the action then parses params, calls it once, and renders the result — the representer round-trip collapses into ordinary attribute assignment inside the use case.

### Example 4: `Internal::AdminSessionsController#google_auth` — auth verification, account-linking and token issuance in the action

`app/controllers/internal/admin_sessions_controller.rb:32-86, 90-93`.

```ruby
def google_auth
  param! :token, String, required: true

  payload = Google::Auth::IDTokens.verify_oidc(params[:token], aud: SmileConfig.smile_internal.google_oauth_client_id)

  @admin = Admin.find_by(google_auth_sub: payload["sub"]) ||
    Admin.find_or_initialize_by(email: payload["email"])

  @admin.assign_attributes(first_name: payload["given_name"], last_name: payload["family_name"], email: payload["email"], google_auth_sub: payload["sub"])

  if @admin.new_record?
    @admin.state = :enabled
  end

  @admin.save!
  issue_authentication_token(@admin)
  render :google_auth, status: :created
end

def issue_authentication_token(admin)
  admin.reset_authentication_token!
  Rails.cache.write(admin.smile_internal_last_authenticated_at_cache_key, Time.zone.now, expires_in: Admin::AUTHENTICATION_TOKEN_EXPIRY + 1.minute)
end
```

**Why this violates the principle:** Authentication/provisioning business rules live in the HTTP action: it verifies the Google OIDC token, then implements the account-linking rule (find by `google_auth_sub`, else fall back to `find_or_initialize_by` email — a real domain policy for back-filling unlinked admins), seeds `state` on new records, persists, and issues+caches the auth token. The controller is the home of the auth logic, with the framework (`Google::Auth`, `Rails.cache`) woven directly through it, rather than being a thin translator.

**Why fizzy's version doesn't excuse this:** fizzy's `Sessions::MagicLinksController` delegates the entire auth gesture to `MagicLink.consume(code)` and the action only compares against a cookie and renders — the "what consuming a credential means" rule is in the model; and fizzy's find-or-create provisioning lives in the `Signup` use-case (`Identity.find_or_create_by!`), not the action. Here the equivalent rule (verify token, link-or-create admin, mint token) is inlined in the action, so fizzy's clean controller does not excuse this.

**What good would look like:** Introduce `Admin.authenticate_with_google(token)` (or a `Sessions::GoogleAuth` command) that owns verification, the link-or-create policy, and token issuance; the action then becomes payload-in / session-token-out.

### Example 5: `ShopifyExtensions::InitController#order_activity` — multi-clause ActiveRecord queries built inside the action

`app/controllers/shopify_extensions/init_controller.rb:117-151`.

```ruby
def order_activity
  param! :external_order_id, String, required: true
  param! :email, String, required: auth_context.guest?

  orders = Order.all
  orders = policy_scope(orders) if auth_context.customer?
  orders = orders.where(account_id: identified_integration.account_id) if auth_context.guest?
  orders = orders.where(external_id: params[:external_order_id])
  order = orders.take!

  raise Errors::NotFoundError if params[:email].present? && params[:email] != order.customer.email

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

  respond_with(activities.first!, ...)
end
```

**Why this violates the principle:** The action is built around the ORM query builder as its organizing principle: it assembles two multi-clause ActiveRecord queries (joins/includes across `activity_rule_matches` and `reward_fulfillment`, a "rewarded OR scheduled" `.or()` filter), encodes the domain rule that an order's email must match the request, and decides what counts as a relevant rewarded activity — all SQL-shaped business logic that belongs behind a model scope/query object, not in HTTP translation code.

**Why fizzy's version doesn't excuse this:** fizzy controllers scope only through a single association (`@board.webhooks.new`, `app.webhooks.find`) and let models own anything resembling a query; every `.or()` chain and `joins/includes` scope in fizzy lives in a model (`card/readable.rb`, `event.rb`), never an action. fizzy never hand-builds joins/includes/`.or()` chains or embeds a "rewarded-or-scheduled" domain filter in an action, so this exceeds fizzy's idiomatic strong-params-and-scope baseline.

**What good would look like:** Extract a query object / model scope (e.g. `Activity.rewarded_for_order(order)` and an `Order` finder respecting `auth_context`) so the action resolves the order, applies the email rule via the domain, and asks the model for the activity.

## Job examples

### Example 1: `CustomerNotification::DeliverPointsEarnedNotificationJob` — the queue adapter is where the workflow lives

`app/jobs/customer_notification/deliver_points_earned_notification_job.rb:9-61`.

```ruby
def perform(customer_notification_id, reward_fulfillment_id)
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  reward_fulfillment = RewardFulfillment.includes(...).find_by(id: reward_fulfillment_id) || return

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

      begin
        customer_notification_delivery = CustomerNotifications::Deliver.run(...)
      rescue Smile::Limiters::EmailRateLimiter::EmailsPausedForAccountError
        CustomerNotification::DeliverPointsEarnedNotificationJob.perform_in(2.days, customer_notification_id, reward_fulfillment_id)
      end

      if customer_notification_delivery.present?
        reward_fulfillment.update(points_earned_notification_delivery_id: reward_fulfillment.id)
      end
    end
  end
end
```

**Why this violates the principle:** The queue adapter is where the domain workflow lives. `perform` owns: a DB row lock (`with_lock "FOR NO KEY UPDATE"`) as the idempotency guard, the already-sent check, eligibility (customer present + email present), an affordability sub-query, orchestration of three domain commands (`BuildTemplateDataObject`/`Render`/`Deliver`), the business retry policy (re-enqueue in 2 days on rate-limit), and the idempotency write-back. The job is the organizing structure for sending a notification, not a thin translation of "message dequeued" to one domain call.

**Why fizzy's version doesn't excuse this:** fizzy's `Webhook::DeliveryJob#perform` is literally `delivery.deliver` with all gateway/idempotency/state logic in the model, and retry policy is declarative via `retry_on`/`rescue_from` in a concern, never an imperative `perform_in` re-enqueue. fizzy treats the job purely as a queue plugin; the multi-step locking, eligibility, retry-policy and write-back here are exactly the logic fizzy keeps out of the job, so the thin-job baseline does not cover it.

**What good would look like:** Collapse `perform` to one call (e.g. `reward_fulfillment.deliver_points_earned_notification`) and move the lock/idempotency/eligibility/render/deliver/retry sequence into that domain method or a dedicated command object.

### Example 2: `KafkaConsumerJobs::ShopifyFlowActivityReceived::ShopifyFlowActivityJob` — the consumer owns the full domain orchestration

`app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:7-58, 80-125`.

```ruby
def perform(message)
  @payload = message.with_indifferent_access
  if integration.blank? ... return end
  if activity_definition.blank? ... return end

  if is_customer_activity?
    @customer = sync_customer
  end
  if is_order_activity?
    @order = sync_order
    @customer = @order.try(:customer)
  end

  return unless meets_activity_requirements?

  activity = Activity.new(activity_type: activity_definition.activity_type, account_id: activity_definition.account_id, integration: integration, activity_definition: activity_definition, customer: @customer, data_json: build_activity_data_json, external_id: @payload[:action_run_id])

  begin
    Activity::Create.run(activity: activity, auth_context: auth_context)
  rescue ActiveRecord::RecordNotUnique
    Rails.logger.warn("Attempted to re-process a Shopify Flow activity", ...)
  end
end
```

**Why this violates the principle:** This queue consumer holds a full domain orchestration rather than translating the message into one intent: it looks up the integration and activity definition, branches on trigger-type domain rules (`is_customer_activity?`/`is_order_activity?`), synchronously syncs the customer and/or order from Shopify, evaluates `meets_activity_requirements?`, builds the `Activity` entity, and handles re-processing idempotency. The Kafka framework is the organizing principle for the whole flow, with the domain decisions scattered through the job's private methods.

**Why fizzy's version doesn't excuse this:** fizzy's queue/fan-out jobs (`Webhook::DeliveryJob`, `Event::WebhookDispatch`) translate the dequeued message into a single domain verb and let the model decide what/which/how; fizzy has no Kafka consumers and no job that parses a raw external payload. The trigger-type branching, external sync, requirement checks and entity construction here are domain work fizzy would not place in a job, so it is not idiomatic Rails consumer code.

**What good would look like:** Translate the message to an `EventStruct`/command and call one domain entry (e.g. `ShopifyFlow::IngestActivity.run(payload)`) that owns lookup, sync, requirement rules, and `Activity` creation — mirroring the sibling `BigcommerceProcessWebhookJob` which delegates to `Event::ProcessIt`.

### Example 3: `Activity::ProcessItJob` — domain guard rule and hand-rolled concurrency invariant in the job

`app/jobs/activity/process_it_job.rb:10-37, 82-91`.

```ruby
def perform(activity_id, reprocess_old_orders = false, log_timing = false)
  activity = Activity.includes(...).find_by(id: activity_id) || return
  # This activity was created internally by Smile. We shouldn't usually be reprocessing these
  return if stateless_activity?(activity)

  with_customer_mutex(activity.customer_id) do
    process_activity(activity, reprocess_old_orders)
  end
  ...
rescue RedisMutex::LockError
  self.class.perform_async(activity_id, reprocess_old_orders)
end

def stateless_activity?(activity)
  stateless_activity = activity&.processed_at.present? && activity.external_id.nil?
  if stateless_activity
    Rails.logger.info("Reprocessing stateless activity", {activity: activity}, Exception.new(...))
  end
  stateless_activity
end

def with_customer_mutex(customer_id, &block)
  return yield unless customer_id
  RedisMutex.with_lock("activity_for_customer_#{customer_id}", expire: 1.minute, block: 0, &block)
end
```

**Why this violates the principle:** The job encodes domain rules and concurrency policy instead of being a thin adapter. `stateless_activity?` is a business rule ("an already-processed activity with no `external_id` is internal and should not be reprocessed") expressed as job-private logic that exists nowhere in the model or the `Activity::ProcessIt` operation, and the per-customer `RedisMutex` serialization plus self-re-enqueue on lock contention is a domain concurrency invariant (one activity processed per customer at a time) implemented in the job rather than guaranteed by the domain.

**Why fizzy's version doesn't excuse this:** fizzy's jobs add only framework-facing concerns (`queue_as`, `discard_on`, continuation cursors) and call a single domain method; where it needs serialization it uses the framework hook (`limits_concurrency to: 1, key: ...`) and where it needs locking that lives in the model (`with_lock`), never a job — `RedisMutex` appears nowhere in fizzy. The "don't reprocess stateless activities" rule and the customer-level mutual-exclusion invariant are domain semantics fizzy would keep in the model, so this goes beyond fizzy's thin-job/declarative-concurrency baseline.

**What good would look like:** Push the stateless-skip rule into `Activity::ProcessIt` (or an `Activity` predicate) and make the per-customer serialization a domain guarantee; the job should fetch, optionally re-enqueue on transient lock errors, and call one process command.

## Takeaways

- **Controllers here decide instead of translate.** Across `Admin::PointsProductsController`, `ShopifyFlow::AdjustPointsBalanceController`, `Admin::ProductExclusionsController`, `Internal::AdminSessionsController`, and `ShopifyExtensions::InitController`, the action owns balance floors, visibility policy, batch atomicity and per-type entity assembly, account-linking, Dentaku math, self-managed transactions, and hand-built multi-clause queries — work that belongs to a model scope, query object, or use-case command. The fix is always the same shape: call one domain intention, map the result to HTTP.
- **Jobs here are the workflow, not a queue plugin.** The strongest fizzy contrast is a one-line `perform`; smile-core's notification, Kafka-consumer, and process-it jobs instead host locking/idempotency, external sync, eligibility, multi-command orchestration, imperative retry, and even business guard rules in job-private methods. Collapse `perform` to a single domain call and move the sequence inward.
- **Models here are their own HTTP/OAuth adapters.** `User::ShopifyIdentity` and `NewIntegration::ShopifyNewIntegration` instantiate third-party clients, embed query strings, and walk raw response shapes — even though the codebase already has the correct gateway/value-object seams. Confine the external agency to one boundary that returns typed domain values, and have the entity expose domain predicates.
- **The repeated tell is a framework name in business code.** `Google::Auth`, `ShopifyAPI`, `ShopifyGraphQL::Smile::Client`, `Dentaku`, `RedisMutex`, `Rails.cache`, raw Kafka payloads, and `ActiveRecord::Base.transaction` appearing as the structuring principle inside an adapter all signal logic that has migrated outward — the framework should be a plugin called into behind a single seam, never the organizing structure.

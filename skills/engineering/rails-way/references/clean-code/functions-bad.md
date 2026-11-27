# Clean Code: Functions / Methods — ANTI-PATTERN Reference (smile-core)

This is an **anti-pattern reference**: a catalog of verified Functions/Methods violations in the `smile-core` codebase, each contrasted against how the same concern is handled idiomatically in `fizzy`. Every example below was checked against the live source — the snippets are real, not illustrative. Use this as a "what NOT to do" companion to the fizzy good-examples doc: the recurring failure is methods that do many things at several levels of abstraction instead of orchestrating named helpers one level down.

## Violation signals

- **Long, multi-responsibility bodies** — a single method (predicate, setter, action, or `perform`) runs 40-70 lines doing param coercion, policy decisions, object construction, and persistence/logging all at once.
- **Mixed levels of abstraction** — high-level intent (state guards, domain dispatch) sits in the same body as low-level detail (string munging, `gsub` chains, raw `Hash#delete`, provider wiring).
- **Inlined policy** — eligibility rules, channel whitelists, and platform branches live inline instead of being extracted into intent-revealing named predicates or scopes.
- **Deep nesting instead of guards/dispatch** — three- and four-deep `if`/`elsif`/`else` ladders where dispatch-to-helper or early returns belong.
- **Command-Query Separation violations** — getter-shaped, query-named methods that silently mutate state and back-fill defaults.
- **Flag arguments** — a leading positional boolean that switches the method between doing-something and doing-nothing (the method is really two behaviors).
- **Copy-paste / duplicated plumbing** — near-identical stanzas (`unless flags.key?(...)`) or duplicated logging payloads across success/failure branches that should be one data-driven step or a single declarative wrapper.

## Model examples

### Example 1: `RewardDefinitionListing#available_to_account?` (`app/models/reward_definition_listing.rb:35-94`)

```ruby
def available_to_account?
  return false unless is_enabled?

  if reward_definition.is_a?(RewardDefinition::ShopifyStoreCredit)
    return false unless account.platform_integration.try(:new_customer_accounts?)
  end

  if reward_definition.reward_program_definition.present?
    reward_program_class = RewardProgram.type_from_api(reward_definition.reward_program_definition.reward_program_type).constantize
    return false unless reward_program_class.where(account: account).any?
  end

  return false unless reward_definition.is_configured?
  ...
  platform_integration = NewIntegration.platform_apps.with_account(account).first
  platform_sym = platform_integration.try(:type_for_api).gsub("_new_integration", "").try(:to_sym)
  platform_sym = :custom if platform_sym == :new_integration
  channel_whitelist.any? do |channel_sym|
    if channel_sym == :shopify_plus
      platform_sym == :shopify && platform_integration.is_shopify_plus?
    elsif channel_sym == :shopify_basic
      platform_sym == :shopify
    else
      platform_integration.present? && platform_sym == channel_sym
    end
  end
end
```

**Why this violates the principle:** A 60-line predicate that mixes at least five wildly different levels of abstraction: high-level state guards (`is_enabled?`, `is_configured?`), STI type-sniffing (`is_a?(RewardDefinition::ShopifyStoreCredit)`), runtime class resolution (`type_from_api(...).constantize`), string-munging of integration type names (`gsub('_new_integration','').to_sym`), and a nested whitelist-matching block with its own three-way `if`/`elsif`/`else`. None of the policy decisions (store-credit eligibility, program-installed check, channel-whitelist matching) are extracted into named predicates, so a reader must hold all of it in their head at once.

**Why fizzy's version doesn't excuse this:** fizzy's predicates like `triaged?` are one expression (`active? && column.present?`) composed from smaller named predicates, and policy decisions are pushed into intent-revealing helpers (`should_create_mentions?`, `mentionable?`) one level down; this method inlines five separate policies and a nested matcher into a single body, the exact opposite of that composition.

**What good would look like:** Extract each `return false unless` into a named predicate (`store_credit_supported?`, `required_program_installed?`, `channel_whitelisted?`) and have `available_to_account?` read as a flat conjunction of those queries at one abstraction level.

### Example 2: `CustomerIdentity#tags=` (`app/models/customer_identity.rb:41-63`)

```ruby
def tags=(value)
  if bigcommerce?
    if value.blank?
      if properties.key?(:customer_group_id)
        properties.delete(:customer_group_id)
      end
    else
      properties[:customer_group_id] = Array(value).compact_blank.first
    end
  elsif shopify?
    if value.blank?
      if properties.key?(:customer_tags)
        properties[:customer_tags] = []
      end
    else
      properties[:customer_tags] = Array(value).compact_blank.map { |tag| tag.split(",").map(&:strip) }.flatten
    end
  elsif custom_platform?
    # We don't store tags for custom platforms
  else
    raise "CustomerIdentity#tags= is not implemented for integration: #{platform_integration.class.name}"
  end
end
```

**Why this violates the principle:** A single setter doing four entirely different things selected by a platform branch, with four-deep nesting (platform `if` -> `blank?` `if` -> `key?` `if`). Each branch handles a different property key and a different value transform, so the method has multiple responsibilities and reads at mixed altitude (platform dispatch on the outside, raw `Hash#delete` / `split`/`strip`/`flatten` munging on the inside).

**Why fizzy's version doesn't excuse this:** fizzy keeps per-variant behavior on subclasses or in equally-named private helpers (`assign`/`unassign` dispatched by a one-line `toggle_assignment`) rather than nesting platform conditionals four deep inside one method; nothing in the fizzy doc nests do-it-one-of-four-ways logic inside a single accessor.

**What good would look like:** Dispatch on the platform once (e.g. a per-integration subclass method or a small `case` that delegates) and move each platform's tag-normalization into its own named method, leaving `tags=` as a one-line delegator.

### Example 3: `Account#merchant_behaviour_flags_json` (`app/models/account.rb:645-668`)

```ruby
def merchant_behaviour_flags_json
  flags = super

  unless flags.key?("show_customer_definition_banner")
    flags["show_customer_definition_banner"] = true
  end

  unless flags.key?("merchant_show_range_picker_banner")
    flags["merchant_show_range_picker_banner"] = true
  end

  unless flags.key?("show_delightful_emails_migrated_card")
    flags["show_delightful_emails_migrated_card"] = true
  end

  unless flags.key?("show_html_email_updates_card")
    flags["show_html_email_updates_card"] = true
  end

  flags
end
```

**Why this violates the principle:** A reader (it returns `flags`, named `...json`, looks like a getter) that hides four mutating side effects: it defaults four distinct UI feature flags by writing into the hash. Because `merchant_behaviour_flags_json` is a backing jsonb column, `flags = super` returns a reference to the in-memory AR attribute hash, so the four writes dirty state on every read. This violates Command-Query Separation (the query mutates) and is a copy-paste block of four near-identical `unless flags.key?(...)` stanzas instead of a single data-driven defaulting step. The method name discloses none of this defaulting behavior.

**Why fizzy's version doesn't excuse this:** fizzy's queries (`golden?`, `closed?`) are pure and side-effect free, and its commands disclose mutation in their names; here a json-suffixed reader silently mutates and back-fills defaults, which fizzy never does.

**What good would look like:** Pull the default flags into a constant hash (`DEFAULT_BEHAVIOUR_FLAGS`) and return `DEFAULTS.merge(super)` so the method is a pure query, with no repeated `key?` branches and no hidden mutation.

## Controller examples

### Example 1: `Admin::PointsProductsController#index` (`app/controllers/admin/points_products_controller.rb:12-82`)

```ruby
def index
  param! :account_id, Integer
  param! :is_enabled, :boolean
  ...
  account_id = params[:account_id] || auth_context.account_id || identified_integration.try(:account_id)
  raise Errors::InvalidRequestError.new("Must provide an account to scope to") if account_id.blank?

  points_products = PointsProduct.with_default_includes.all
  points_products = policy_scope(points_products)
  points_products = points_products.with_account(account_id)
  points_products = points_products.where(exchange_type: params[:exchange_type]) if params[:exchange_type]

  if params.key?(:is_enabled)
    points_products = params[:is_enabled] ? points_products.enabled : points_products.disabled
  end

  if params[:is_pos]
    points_products = PointsProduct.filter_only_pos_support(points_products)
  elsif !auth_context.user?
    points_products = PointsProduct.filter_only_web_support(points_products)
  end

  points_products = order_scope(points_products)
  points_products = paginate_collection!(points_products)
  respond_with(points_products, collection_wrap: "points_products", ...)
end
```

**Why this violates the principle:** A 70-line index action that does many things at mixed altitude: param coercion, three-way account-id resolution with an inline `raise`, then eight successive reassignments of `points_products` building a query through conditional `enabled`/`disabled`, POS-vs-web filtering, in-Ruby ordering, and pagination. The whole query-building policy lives inline in the action rather than in a scope or query object, and the reader cannot see the action's intent without reading every reassignment line.

**Why fizzy's version doesn't excuse this:** fizzy's index/show actions stay at the 'load -> respond' altitude and push selection into named scopes (`Tag.unused`, `accessible_cards`) and authorization into `before_action` filters; this action inlines account resolution, multi-branch filtering, and a sort policy that fizzy would express as scopes/helpers.

**What good would look like:** Move account resolution into a `before_action` (`set_scoped_account`), express the enabled/pos/web filters as chainable scopes driven by params, and let `index` read as resolve-scope -> paginate -> respond_with.

### Example 2: `Internal::AdminSessionsController#google_auth` (`app/controllers/internal/admin_sessions_controller.rb:32-86`)

```ruby
def google_auth
  param! :token, String, required: true

  begin
    payload = Google::Auth::IDTokens.verify_oidc(params[:token], aud: SmileConfig.smile_internal.google_oauth_client_id)
  rescue => e
    AuditLogger.log do |l|
      l.failure e.message,
        event: l.Login("Unknown admin", context: "Internal Portal - Google OAuth"),
        auth_context: authenticated_context,
        request: request
    end

    raise Errors::UnauthorizedError.new "Invalid token."
  end

  # Also search by email to handle cases where the admin record exists but hasn't yet been
  # linked to a Google account, meaning google_auth_sub is nil because the admin hasn't
  # logged in with Google before. This will be removed once all admins have logged in with Google.
  @admin = Admin.find_by(google_auth_sub: payload["sub"]) ||
    Admin.find_or_initialize_by(email: payload["email"])

  @admin.assign_attributes(
    first_name: payload["given_name"],
    last_name: payload["family_name"],
    email: payload["email"],
    google_auth_sub: payload["sub"]
  )

  if @admin.new_record?
    @admin.state = :enabled
  end

  begin
    @admin.save!
  rescue => e
    AuditLogger.log do |l|
      l.failure "Save admin: #{e.message}",
        event: l.Login("admin[#{@admin.id}]", context: "Internal Portal - Google OAuth", changes: filtered_admin_changes(@admin)),
        auth_context: authenticated_context,
        request: request
    end

    raise
  end

  AuditLogger.log do |l|
    l.success event: l.Login("admin[#{@admin.id}]", context: "Internal Portal - Google OAuth", changes: filtered_admin_changes(@admin)),
      auth_context: authenticated_context,
      request: request
  end

  issue_authentication_token(@admin)
  render :google_auth, status: :created
end
```

**Why this violates the principle:** A 55-line action doing many things at four or more abstraction levels: OIDC token verification against Google, a dual-lookup account-linking *policy* (find by `google_auth_sub`, fall back to email — with its own "will be removed once…" journal comment), attribute assignment and state defaulting, `save!`, TWO hand-rolled `begin`/`rescue` AuditLogger blocks plus a THIRD success block that duplicates the same Login-event payload (`context: "Internal Portal - Google OAuth"`, `filtered_admin_changes`), token issuance, and rendering. None of the policies (verify, find-or-link, audit) is extracted into a named method, so the one meaningful sequence — verify, resolve admin, issue token — is buried in plumbing. The sibling `local_auth` (:8-30) repeats the shape. (The same action is also cited under other topics — code smells for its duplicated audit blocks — each doc scoring its own dimension of the defect.)

**Why fizzy's version doesn't excuse this:** fizzy's comparable auth action, `Sessions::PasskeysController#create` (fizzy `app/controllers/sessions/passkeys_controller.rb:8-22`), is 15 lines at a single altitude: one seam call (`ActionPack::Passkey.authenticate`), a sign-in, and a `respond_to` — the verification mechanics, credential lookup, and linking policy all live one level down. fizzy also relies on declarative class-level handlers (`rate_limit ... with: :rate_limit_exceeded`, `rescue_from`) rather than per-action `begin`/`rescue`; nothing in fizzy duplicates a logging payload across failure and success branches inside an action.

**What good would look like:** Push verification and find-or-link behind one seam (`Admin.authenticate_by_google_token(token)` owning the OIDC call and the linking policy), route auditing through a single declarative wrapper (the inherited `audit_log` shape), and let the action read verify -> issue token -> render.

### Example 3: `EmailPreviewController#render_customer_notification` (`app/controllers/email_preview_controller.rb:2-49`)

```ruby
def render_customer_notification
  email_template_path = "customer_notifications/emails/#{params[:path]}"

  template_content = Roadie::Document.new(
    RenderController.render(
      template: email_template_path,
      layout: "customer_notification_email"
    )
  )

  filesystem_provider = Roadie::FilesystemProvider.new(Rails.root.join("public").to_s)
  asset_pipeline_provider = Roadie::Rails::AssetPipelineProvider.new(Rails.application.assets)

  template_content.external_asset_providers << Roadie::PathRewriterProvider.new(filesystem_provider) do |path|
    path.sub("#{SmileConfig.smile_asset_base_url}/", "")
  end
  template_content.external_asset_providers << Roadie::PathRewriterProvider.new(asset_pipeline_provider) do |path|
    path.sub("#{SmileConfig.smile_asset_base_url}/assets/", "")
  end

  html_content = template_content.transform.
  gsub("%7B%7B%20", "{{").
  gsub("%20%7D%7D", "}}").
  gsub("{{%20", "{{").
  gsub("%20}}", "}}").
  gsub("&quot;", "'").
  gsub('"{{*', "{{").
  gsub('*}}"', "}};").
  gsub(";;", ";")

  render(html: html_content.html_safe)
end
```

**Why this violates the principle:** This single 47-line action operates at three wildly different levels of abstraction with no extraction. The top reads as high-level intent (build a Roadie document from a rendered template), the middle drops to infrastructure plumbing (instantiating two filesystem/asset-pipeline providers and pushing `PathRewriterProvider` objects with inline `sub` blocks onto a collection), and the bottom plunges into raw byte-level string surgery — an eight-call chained `gsub` that hand-undoes specific URL-encoded entities (`%7B%7B`, `%20`, `&quot;`) and a custom quote/asterisk handlebar-escaping scheme. None of these layers is named: there is no `build_email_document`, no `register_asset_providers`, no `unescape_handlebars` helper. A reader must absorb URL-encoding trivia, Roadie provider wiring, and CSS-handlebars workarounds all in one method body. The `gsub` chain in particular is a distinct unit of meaning (reverse Loofah's escaping so handlebars survive) that screams to be its own intent-revealing method but is inlined into the controller action.

**Why fizzy's version doesn't excuse this:** Fizzy keeps controller actions at one altitude — its longest action is 21 lines (`searches_controller.rb#show`) and its only controller string manipulation is a single one-liner `params.required(:tag_title).strip.gsub(/\A#/, "")` (`cards/taggings_controller.rb:21`); it has zero chained-gsub blocks and never mixes infrastructure wiring with byte-level string repair inside an action, so this is not the idiomatic-Rails content-negotiation/before_action shape the baseline excuses.

**What good would look like:** Extract named helpers — `build_email_document(path)` (render + provider registration) and `restore_handlebars(html)` (the `gsub` chain, named for the Loofah-unescape intent it performs) — so the action reads `render html: restore_handlebars(build_email_document(params[:path]).transform).html_safe`.

## Job examples

### Example 1: `CustomerNotification::DeliverPointsExpiryReminderJob#perform` (`app/jobs/customer_notification/deliver_points_expiry_reminder_job.rb:8-70`)

```ruby
def perform(customer_notification_id, customer_id)
  return unless Flipper[:points_expiry_notifications].enabled?
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  customer = Customer.includes(:customer_locale_preference).find_by(id: customer_id) || return
  return unless customer_notification.is_enabled?
  return unless customer.email.present?
  return unless customer.points_transactions.with_source_type(...).any?
  return unless customer.orders.any?

  SmileI18n.with_locale(**locale_params_for(customer)) do
    affordable_points_product = PointsProductsCustomerCanAfford.new.call(customer).take
    template_data_object = CustomerNotifications::BuildTemplateDataObject.run(...)
    notification_data = CustomerNotifications::Render.run(...)
    CustomerNotifications::Deliver.run(...)
  rescue Errors::InvalidRecordError => e
    Rails.logger.error("PointsExpiryReminders: Failed ... invalid record error", {...}, e)
  rescue Mail::Field::IncompleteParseError => e
    Rails.logger.error("PointsExpiryReminders: Failed ... invalid email address", {...}, e)
  rescue => e
    Rails.logger.error("PointsExpiryReminders: Failed ...", {...}, e)
    raise
  end
end
```

**Why this violates the principle:** A 63-line `perform` doing many things: a feature-flag gate, two find-or-return lookups, four eligibility guards encoding business policy (has earned points, has orders), then an inline build->render->deliver pipeline, plus three rescue branches each with hand-rolled structured logging. The eligibility policy and the delivery orchestration both live in the job at mixed altitude, instead of the job being a one-line bridge to a model/operation.

**Why fizzy's version doesn't excuse this:** fizzy's jobs are one-line delegators (`perform(notifiable) { notifiable.notify_recipients }`) with deleted-record and retry concerns handled declaratively via `discard_on`/`retry_on`; this `perform` inlines eligibility business rules and a three-way rescue ladder that fizzy would never put in a job body.

**What good would look like:** Move the eligibility checks onto a model predicate (`customer_notification.deliverable_to?(customer)`) and the build/render/deliver pipeline into a single Operation, leaving `perform` as a guarded one-liner that delegates and lets `discard_on` handle the invalid-record cases.

### Example 2: `KafkaConsumerJobs::ShopifyFlowActivityReceived::ShopifyFlowActivityJob#perform` (`app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:7-58`)

```ruby
def perform(message)
  @payload = message.with_indifferent_access

  if integration.blank?
    Rails.logger.warn("Shopify Flow - integration not found", {...})
    return
  end

  if activity_definition.blank?
    Rails.logger.warn("Shopify Flow - activity definition not found", {...})
    return
  end

  if is_customer_activity?
    @customer = sync_customer
  end
  if is_order_activity?
    @order = sync_order
    @customer = @order.try(:customer)
  end

  return unless meets_activity_requirements?

  activity = Activity.new(activity_type: ..., customer: @customer, data_json: build_activity_data_json, external_id: @payload[:action_run_id])

  begin
    Activity::Create.run(activity: activity, auth_context: auth_context)
  rescue ActiveRecord::RecordNotUnique
    Rails.logger.warn("Attempted to re-process a Shopify Flow activity", {...})
  end
end
```

**Why this violates the principle:** A 52-line `perform` that parses the payload, does two blank-check branches each with multi-key inline `warn` logging, conditionally mutates two instance variables (`@customer`/`@order`) as side effects of branches, constructs an `Activity` with six attributes inline, then runs and rescues a uniqueness error. Multiple abstraction levels (Kafka payload parsing, structured logging, object construction, domain create) are crammed into one method and state is threaded through `@ivars` rather than returned.

**Why fizzy's version doesn't excuse this:** fizzy's Kafka-equivalent jobs delegate in one line to a record method and rely on `discard_on`/`retry_on` for the deleted/duplicate cases; this `perform` inlines payload parsing, conditional ivar mutation, object building, and per-branch `warn` logging that fizzy keeps out of the job body entirely.

**What good would look like:** Parse and resolve into local variables (no `@ivars`), early-return via guards, and push the build-and-create into a single operation so `perform` reads as resolve -> guard -> delegate; let the uniqueness case be handled declaratively.

### Example 3: `KafkaConsumerJobs::RewardFulfillmentCreated::PerformAndCompleteJob#perform` (boolean flag arg) (`app/jobs/kafka_consumer_jobs/reward_fulfillment_created/perform_and_complete_job.rb:6-34`)

```ruby
def perform(auto_fulfill, reward_fulfillment_id)
  # Skip processing unless auto_fulfill is set to true
  return unless auto_fulfill

  reward_fulfillment = RewardFulfillment.includes(customer: :customer_locale_preference).find_by(id: reward_fulfillment_id) || return

  catch(:abort) do
    SmileI18n.with_locale(account: reward_fulfillment.account_id, customer: reward_fulfillment.customer) do
      RewardFulfillment::PerformAndComplete.run(reward_fulfillment: reward_fulfillment, auth_context: auth_context)
    end
  end
rescue *RewardFulfillment::UNRECOVERABLE_ERRORS => ex
  RewardFulfillment::Fail.run(reward_fulfillment: reward_fulfillment, failure_data: {exception: ex}, auth_context: auth_context)
end
```

**Why this violates the principle:** The first positional argument is a boolean flag (`auto_fulfill`) whose only job is to decide whether the method does anything at all (`return unless auto_fulfill`) — a textbook flag argument that means the job is really two behaviors (fulfill / do-nothing) selected by a leading boolean. It is also positional, so a call site reads `run_job(true, 42)` with no clue what `true` means. The `reward_unfulfillment_created` variant repeats the same `auto_unfulfill` flag pattern.

**Why fizzy's version doesn't excuse this:** fizzy's `perform` signatures take the record (and at most an intent-revealing keyword like `mentioner:`) and never a leading boolean toggle; the fizzy doc explicitly prefers keyword arguments over positional flags, whereas this job leads with a positional boolean that switches the method between doing-something and doing-nothing.

**What good would look like:** Sidekiq `perform` takes JSON-serialized positional args, so a keyword isn't available here — the fix is to gate at the enqueue site. The flag is already known when the Karafka consumer builds the job args (`perform_and_complete_consumer.rb:8` digs `auto_fulfill` out of the payload): have the consumer skip enqueueing entirely when `auto_fulfill` is falsy, so the job's contract is simply `perform(reward_fulfillment_id)` and no do-nothing jobs ever hit the queue. (Same fix for the `reward_unfulfillment_created` twin.)

## Takeaways

- The dominant failure mode is **methods that orchestrate nothing** — they inline policy, infrastructure, and low-level munging into one body instead of delegating to named helpers one level down (the inverse of fizzy's Step-Down Rule).
- **Predicates and getters must stay pure**: `available_to_account?` buries five policies and a nested matcher, and `merchant_behaviour_flags_json` silently mutates while pretending to read — both break the Command-Query Separation that fizzy applies consistently.
- **Jobs and actions should be thin adapters**: every job/controller example here would shrink to a few flat lines if eligibility lived on model predicates, query-building lived in scopes, and error/audit handling were declarative (`discard_on`, `retry_on`, `rescue_from`, the existing `audit_action` wrapper).
- **Flag arguments and duplicated plumbing are signals, not nitpicks**: a leading positional boolean means a method is two behaviors in disguise, and copy-paste `unless key?` / success-vs-failure logging blocks mean the real abstraction (a constant default map, a single audit helper) hasn't been named yet.

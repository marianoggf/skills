# Interface Adapters & Frameworks — Good Examples (fizzy)

This document collects exemplary applications of the **Interface Adapters & Frameworks** principle in the fizzy codebase. Adapters translate between the domain and external agencies (HTTP, the database, push services, third-party chat webhooks), and the framework (Rails, ActiveJob, Net::HTTP, WebPush) stays confined to the outermost layer as a plugin that the domain *calls into* — never the organizing principle. The strongest cases here are the database-dialect search adapter, the outbound webhook delivery gateway, and the pluggable push-target hierarchy.

## Criteria

- **Controllers translate HTTP↔domain and hold no business logic.** Their job is params-in, status/redirect/render-out; the decision of *what* to do lives in the model.
- **Gateways/adapters implement a domain-facing interface.** The domain expresses intent (`deliver`, `process`, `matching`) and an adapter satisfies it by talking to the external agency, swappable without the domain noticing.
- **The framework is a plugin that calls in, not the organizing principle.** Net::HTTP, WebPush, Resolv, the SQL dialect, ActiveJob — all are confined behind a domain method; business code never names them.
- **External-format translation is isolated.** JSON/HTML/mrkdwn/url-encoded payload shaping, SQL dialect quoting, GlobalID (de)serialization live in one place each, not scattered.

## Model examples

### Example 1: `Search::Record` — database-dialect adapter chosen at boot

`app/models/search/record.rb:1-3` and the two dialect implementations `app/models/search/record/trilogy.rb` / `app/models/search/record/sqlite.rb`.

```ruby
class Search::Record < ApplicationRecord
  include const_get(connection.adapter_name)

  belongs_to :searchable, polymorphic: true
  belongs_to :card
```

The domain interface is a small, stable surface — `matching(query, account_id)`, `search_fields(query)`, `for(account_id)`, and the highlight accessors `card_title` / `card_description` / `comment_body`. Two adapters implement it against entirely different full-text engines:

```ruby
# app/models/search/record/trilogy.rb:10-13
scope :matching, ->(query, account_id) do
  full_query = "+account#{account_id} +(#{Search::Stemmer.stem(query)})"
  where("MATCH(#{table_name}.account_key, #{table_name}.content, #{table_name}.title) AGAINST(? IN BOOLEAN MODE)", full_query)
end
```

```ruby
# app/models/search/record/sqlite.rb:13-17
scope :matching, ->(query, account_id) {
  joins("INNER JOIN search_records_fts ON search_records_fts.rowid = #{table_name}.id")
    .where("search_records_fts MATCH ?", query)
}
```

**Why this is a good example:** This is a textbook adapter. The selection — `include const_get(connection.adapter_name)` — picks `Trilogy` (MySQL `MATCH ... AGAINST`, 16 sharded physical tables `search_records_0..15` in `db/schema.rb:472`+) or `SQLite` (an FTS5 virtual table) purely from the framework's connection adapter name. The caller in `Search::Record#search` (`record.rb:35-42`) speaks only `matching` and `search_fields`; it has no idea which engine answers. The SQL dialect and the framework's connection are confined to the outermost layer as a swappable plugin.

### Example 2: `Webhook::Delivery` — outbound HTTP gateway with format translation

`app/models/webhook/delivery.rb:33-45` (domain entry) and `:68-90` (the Net::HTTP boundary).

```ruby
def deliver
  in_progress!

  self.request[:headers] = headers
  self.response = perform_request
  self.state = :completed
  save!

  webhook.delinquency_tracker.record_delivery_of(self)
rescue
  errored!
  raise
end
```

The entire Net::HTTP surface — timeouts, TLS, streaming with a size cap, and the full taxonomy of network exceptions mapped to domain-meaningful symbols — is sealed inside `perform_request`:

```ruby
# app/models/webhook/delivery.rb:80-89
rescue ResponseTooLarge
  { error: :response_too_large }
rescue Resolv::ResolvTimeout, Resolv::ResolvError, SocketError
  { error: :dns_lookup_failed }
rescue Net::OpenTimeout, Net::ReadTimeout, Errno::ETIMEDOUT
  { error: :connection_timeout }
```

**Why this is a good example:** A single domain verb, `deliver`, hides everything about the wire. Outbound-format translation for each external agency is isolated in `payload`/`content_type` (`:131-180`): Slack gets JSON `{ text: ... }`, Campfire gets rendered HTML, Basecamp gets url-encoded form data, everyone else gets JSON. The framework (Net::HTTP, OpenSSL HMAC signing, Resolv) is a plugin invoked by the domain; the state machine (`pending → in_progress → completed/errored`) and the success contract (`succeeded?`) stay in domain terms. SSRF defense is delegated to a dedicated boundary object (`SsrfProtection.resolve_public_ip`), keeping the gateway focused on translation.

### Example 3: `Notification::PushTarget` + `Push::Subscription` — pluggable push gateway

`app/models/notification/push_target.rb:1-17` defines the interface; `app/models/notification/push_target/web.rb` implements it; `app/models/push/subscription.rb:16-25` builds the framework-specific payload.

```ruby
# app/models/notification/push_target.rb
class Notification::PushTarget
  def self.process(notification)
    new(notification).process
  end

  def process
    raise NotImplementedError
  end
end
```

```ruby
# app/models/notification/push_target/web.rb
class Notification::PushTarget::Web < Notification::PushTarget
  def process
    if subscriptions.any?
      Rails.configuration.x.web_push_pool.queue(notification.payload.to_h, subscriptions)
    end
  end
```

**Why this is a good example:** `Notification::Pushable#push` (`pushable.rb:30-34`) iterates registered `push_targets` and calls `target.process(self)` — the domain knows only an abstract gateway interface, and new channels register via `register_push_target`. The WebPush library is named in exactly one place, `Push::Subscription#notification` (`subscription.rb:16-25`), which adapts domain data (unread count, endpoint, keys) into a `WebPush::Notification`. The host-allowlist + SSRF + HTTPS validation (`:39-54`) keeps the external-agency contract at the boundary. The framework is a plugin invoked behind `process`, not the structure of the code.

### Example 4 (honorable mention): `Webhook` — chat-platform translation by URL shape

`app/models/webhook.rb:56-66` detects Slack/Campfire/Basecamp by URL regex (`for_slack?`, `for_campfire?`, `for_basecamp?`), which `Webhook::Delivery` consults to choose content-type and payload format. This is the dispatch half of the Example-2 gateway: the model recognizes which external agency it is talking to, so the delivery adapter can translate the domain event into that agency's format. Worth noting as a clean separation of "which adapter" from "how the adapter talks."

## Controller examples

### Example 1: `WebhooksController` — pure HTTP↔domain translation

`app/controllers/webhooks_controller.rb:18-37`.

```ruby
def create
  @webhook = @board.webhooks.new(webhook_params)

  if @webhook.save
    respond_to do |format|
      format.html { redirect_to @webhook }
      format.json { render :show, status: :created, location: board_webhook_url(@webhook.board, @webhook, format: :json) }
    end
  else
    respond_to do |format|
      format.html { render :new, status: :unprocessable_entity }
      format.json { render json: @webhook.errors, status: :unprocessable_entity }
    end
  end
end
```

**Why this is a good example:** The controller does only HTTP-shaped work: strong-params extraction (`params.expect(webhook: [...])`), scoping through the association, branching on `save`'s boolean, and mapping the two outcomes to HTML redirects or JSON status codes. There is zero domain logic — validation, signing-secret generation, and the delinquency tracker all live in the `Webhook` model and its `after_create`. It even handles two representations (HTML/JSON) symmetrically without leaking either format into the model.

### Example 2: `Sessions::MagicLinksController` — translating an auth gesture into a session

`app/controllers/sessions/magic_links_controller.rb:12-18, 35-41`.

```ruby
def create
  if magic_link = MagicLink.consume(code)
    authenticate magic_link
  else
    invalid_code
  end
end
```

```ruby
def authenticate(magic_link)
  if ActiveSupport::SecurityUtils.secure_compare(email_address_pending_authentication || "", magic_link.identity.email_address)
    sign_in magic_link
  else
    email_address_mismatch
  end
end
```

**Why this is a good example:** The business rule — "consuming a code yields a single-use MagicLink" — lives in `MagicLink.consume`. The controller's job is purely HTTP: pull `code` from params, compare against the pending-authentication cookie, and translate each branch into a redirect or a JSON `session_token` response. Rate limiting and unauthenticated-access policy are declared as framework plugins (`rate_limit`, `require_unauthenticated_access`) at the top, keeping the actions themselves clean translation code.

### Example 3: `QrCodesController` — adapting a signed token into an SVG response

`app/controllers/qr_codes_controller.rb:4-12`.

```ruby
def show
  expires_in 1.year, public: true

  qr_code_svg = RQRCode::QRCode
    .new(QrCodeLink.from_signed(params[:id]).url)
    .as_svg(viewbox: true, fill: :white, color: :black, offset: 16)

  render svg: qr_code_svg
end
```

**Why this is a good example:** The domain concept (a signed, verifiable link) is reconstituted by `QrCodeLink.from_signed` — the controller does not decode or validate the signature itself. It then adapts that domain object into a specific HTTP representation (an SVG body with a one-year public cache header). The QR rendering library is used purely as a presentation-layer plugin at the boundary; nothing about it leaks inward.

> Note: `Public::BaseController` (`app/controllers/public/base_controller.rb`) is also a clean translator — it resolves the public board/card from path params and maps a cancelled account to a `RoutingError` (404), keeping the "is this publicly reachable" policy at the HTTP boundary while delegating lookups to the models.

## Job examples

### Example 1: `Webhook::DeliveryJob` — queue adapter delegating to the domain

`app/jobs/webhook/delivery_job.rb:1-9`.

```ruby
class Webhook::DeliveryJob < ApplicationJob
  queue_as :webhooks

  discard_on ActiveJob::DeserializationError

  def perform(delivery)
    delivery.deliver
  end
end
```

**Why this is a good example:** This is the ideal shape for a job under this principle — a one-line `perform` that translates "a queued message arrived" into a domain call (`delivery.deliver`). All the HTTP gateway logic lives in the model (Example 2 above). The job contributes only framework-facing concerns: queue assignment and the `discard_on` policy for vanished records. ActiveJob is a plugin that calls into the domain; it is not where the work lives. `Storage::MaterializeJob`, `DataExportJob`, `Notification::PushJob`, and `PushNotificationJob` all follow this exact pattern.

### Example 2: `AccountTenanted` — adapting framework (de)serialization to a domain context

`app/jobs/concerns/account_tenanted.rb:20-46`, prepended in `app/jobs/application_job.rb:2`.

```ruby
def serialize
  super.merge({ "account" => @account&.to_gid })
end

def deserialize(job_data)
  super
  @account_gid = job_data["account"]
end

private
  def with_account_context(&block)
    resolve_account!

    if account.present?
      Current.with_account(account, &block)
    else
      yield
    end
  end
```

**Why this is a good example:** This is an adapter sitting exactly on the framework seam. It hooks ActiveJob's `serialize`/`deserialize` to carry the domain's tenancy (the account, as a GlobalID) across the queue boundary, then re-establishes `Current.account` inside an `around_perform`. GlobalID encoding and `ActiveJob::DeserializationError` — both framework concerns — are confined here, so every concrete job runs in the right account context without any of them knowing how that context survived the trip through the queue. The domain (multi-tenancy via `Current`) drives; ActiveJob is the plugin underneath.

### Example 3: `Event::WebhookDispatch` / `Account::DataImportJob` — fan-out and resumable adapters

`app/jobs/event/webhook_dispatch_job.rb:10-17`.

```ruby
def perform(event)
  step :dispatch do |step|
    Webhook.active.triggered_by(event).find_each(start: step.cursor) do |webhook|
      webhook.trigger(event)
      step.advance! from: webhook.id
    end
  end
end
```

**Why this is a good example:** The job translates a single domain event into outbound intent across many webhooks, but the decision of *which* webhooks (`Webhook.active.triggered_by(event)`) and *what* triggering means (`webhook.trigger(event)` → creates a `Delivery`, `triggerable.rb:9-11`) are both domain methods. The job adds only the framework-facing concern of resumable iteration via `ActiveJob::Continuable` (a cursor that survives restarts). `Account::DataImportJob` (`data_import_job.rb:7-19`) is the same shape: the `import` object owns `check`/`process`; the job supplies queue placement, the discard policy for integrity/zip errors, and continuation cursors. The framework's continuation/queue machinery is a plugin wrapped around domain calls.

## Idiomatic-Rails baseline

The following idiomatic Rails patterns are treated as **acceptable** realizations of this principle for fizzy. They are the yardstick the BAD phase contrasts against — deviations *worse* than these are flagged, not these themselves.

- **Models enqueue their own jobs via `after_*_commit` callbacks.** e.g. `Webhook::Delivery` `after_create_commit :deliver_later` (`delivery.rb:23`), `Notification::Pushable` `after_save_commit :push_later` (`pushable.rb:7`), `Searchable`/`Notifiable` concerns enqueueing index/notify jobs. Self-enqueueing keeps the "when" in the domain and the "how it runs" in the job adapter.
- **Thin jobs whose `perform` is one domain call** (`delivery.deliver`, `owner.materialize_storage`, `export.build`). The job is a queue adapter, not a place for logic.
- **ActiveRecord models double as domain entities + persistence adapter.** Active Record is the accepted persistence gateway here; a model holding both behavior and table mapping is fine so long as external-agency concerns (HTTP, push, SQL dialect) are pushed into a sub-object/concern as the examples show.
- **Controllers use `respond_to` + strong parameters + `render`/`redirect_to` as the HTTP translation layer**, delegating decisions to models. Declarative framework plugins at the top of a controller (`rate_limit`, `before_action`, `allow_unauthenticated_access`, `wrap_parameters`) are acceptable and idiomatic.
- **`Current` attributes carry request/tenant context**, set at the controller/job boundary (`set_current_session`, `Current.with_account`), read by the domain. This is the accepted way to thread cross-cutting context inward.
- **Concerns/POROs (`Notifier`, `Notification::PushTarget`, `SsrfProtection`, `Search::Stemmer`) host domain-facing interfaces** that adapters implement — preferred over a god-model, but a plain model method is still acceptable when the boundary is small.

## Takeaways

- The cleanest adapters here name the external agency in exactly **one** method and expose a domain verb to everyone else: `deliver`, `process`, `matching`, `notification`. The framework (Net::HTTP, WebPush, the SQL dialect, GlobalID) is always *called into*, never the organizing structure.
- **Swappability is real, not aspirational** — `Search::Record` selects a MySQL or SQLite full-text implementation from the connection adapter at boot, and `Notification::PushTarget` lets new channels register against a `NotImplementedError` base, both without the domain caller changing.
- **Controllers and jobs are translation layers, not logic homes.** The best examples are nearly content-free: controllers map params↔status/render, jobs map "message dequeued"↔a single domain call, and anything more interesting lives in a model or a dedicated boundary object.
- **External-format and cross-boundary concerns are isolated**: payload shaping per chat platform, SSRF/host-allowlist defense, and account tenancy across the queue each live in one dedicated place, so the domain code reads in domain terms.

# Boundaries & Boundary Anatomy — Good Examples (fizzy)

This document catalogues exemplary architectural boundaries in the `fizzy` codebase: lines where stable policy is separated from volatile detail (external APIs, storage backends, delivery channels, cookies/HTTP) and the separation is enforced by polymorphism. The strongest fits follow Robert Martin's *Humble Object* pattern — a thin, hard-to-test adapter that does only the I/O, wrapping a fat, easily-tested core — and are wired together at a single composition root. Where Rails idiom only loosely realizes a Clean Architecture concept, the closest genuine realization is documented and called out as such.

## Criteria

- **Volatile detail behind an interface the core owns.** An external API, storage service, or delivery mechanism is reached only through an abstraction defined by the application, not the other way around (Dependency Inversion across the boundary).
- **Humble Object split.** The untestable I/O (network sockets, S3 streams, DNS, cookies) is isolated in a thin adapter; the decision logic (what to send, to whom, whether to send at all) lives in a separate testable object.
- **Polymorphic dispatch at the line.** Crossing the boundary selects a concrete implementation by type/config at runtime (`safe_constantize`, `const_get(adapter_name)`, registered targets), so the core never names a concrete detail.
- **Single composition root.** One place wires concrete implementations to the abstraction; the core depends only on the abstraction.
- **Control flow may cross either way, dependencies cross inward.** Detail classes may be *invoked* by the core, but they *depend on* (subclass / conform to) the core's interface — never the reverse.

## Model examples

### Example 1: `Search::Record` — database engine selected polymorphically at the boundary

`app/models/search/record.rb:1-3`, with adapters `app/models/search/record/sqlite.rb` and `app/models/search/record/trilogy.rb`.

```ruby
class Search::Record < ApplicationRecord
  include const_get(connection.adapter_name)

  belongs_to :searchable, polymorphic: true
  belongs_to :card
  # ...
  scope :search, ->(query, user:) do
    query = Search::Query.wrap(query)
    for_query(query, user: user)
      .includes(:searchable, card: [ :board, :creator ])
      .order(created_at: :desc)
      .select(:id, :account_id, :searchable_type, :searchable_id, :card_id, :board_id, :title, :content, :created_at, *search_fields(query))
  end
```

The two adapters implement the same private contract (`matching`, `search_fields`, `for`, `card_title`, `card_description`, `comment_body`) for two completely different full-text engines — SQLite FTS5 (`app/models/search/record/sqlite.rb:13-28`) and MySQL/Trilogy fulltext with 16 physical shard tables (`app/models/search/record/trilogy.rb:10-23`, confirmed by `db/schema.rb:472-485` `search_records_0`…`search_records_15`):

```ruby
module Search::Record::Trilogy
  SHARD_COUNT = 16
  # ...
  class_methods do
    def shard_id_for_account(account_id)
      Zlib.crc32(account_id.to_s) % SHARD_COUNT
    end
    def for(account_id)
      SHARD_CLASSES[shard_id_for_account(account_id)]
    end
```

**Why this is a good example:** This is a textbook boundary. The persistence engine is the most volatile detail imaginable (SQLite locally, sharded MySQL fulltext in production), and the core (`Searchable` concern, `User::Searcher`) reaches it *only* through `Search::Record.for(account_id).search(...)`. The query, highlighting, and indexing policy live in `Search::Record`; the engine-specific SQL lives in the adapter that `const_get(connection.adapter_name)` selects at class-load time. Callers never name SQLite or sharding — the `.for` factory hides whether they get one table or one of sixteen. Dependencies cross inward: each adapter conforms to the contract `Search::Record` owns.

### Example 2: `Notification::Bundle` + `SmtpDeliveryErrorHandling` — the email-digest SMTP boundary

`app/models/notification/bundle.rb:39-49, 76-78`, humble job `app/jobs/notification/bundle/deliver_job.rb:1-11`, failure taxonomy `app/jobs/concerns/smtp_delivery_error_handling.rb:1-35`.

```ruby
# app/models/notification/bundle.rb — testable policy: whether/what to send
def deliver
  user.in_time_zone do
    Current.with_account(user.account) do
      processing!

      Notification::BundleMailer.notification(self).deliver if deliverable?

      delivered!
    end
  end
end

private
  def deliverable?
    user.settings.bundling_emails? && notifications.any? && account.active?
  end
```

The job is a one-line humble delegator that mixes in the entire SMTP failure surface as declarative anatomy:

```ruby
# app/jobs/notification/bundle/deliver_job.rb
class Notification::Bundle::DeliverJob < ApplicationJob
  include SmtpDeliveryErrorHandling
  queue_as :backend
  discard_on ActiveJob::DeserializationError

  def perform(bundle)
    bundle.deliver
  end
end
```

```ruby
# app/jobs/concerns/smtp_delivery_error_handling.rb — vendor failure taxonomy at the queue seam
retry_on Net::OpenTimeout, Net::ReadTimeout, Socket::ResolutionError, wait: :polynomially_longer
retry_on Net::SMTPServerBusy, wait: :polynomially_longer   # 4xx, temporary — patiently retry

rescue_from Net::SMTPSyntaxError do |error|
  case error.message
  when /\A501 5\.1\.3/ then Sentry.capture_exception error, level: :info if Fizzy.saas?  # undeliverable address
  else raise
  end
end
```

**Why this is a good example:** A real volatile detail — SMTP, with remote mailservers, transient 4xx congestion, and permanent 550/552 rejections — sits behind a genuine Humble Object split. The model owns the decision with zero transport knowledge: `Bundle#deliver` handles state transitions and the `deliverable?` policy (user setting on, notifications exist, account active), all plain testable logic. The mailer (`Notification::BundleMailer`) is the thin adapter that renders and hands off to the transport. The job's `perform` is a one-liner, and the whole chaotic SMTP failure surface collapses into declarative anatomy in one concern: transient network faults and `SMTPServerBusy` retry with backoff, undeliverable-address 5xx codes are recorded and dropped, everything else re-raises. Each failure mode is classified once, at the queue seam, instead of leaking into model logic — and no model code names `Net::SMTP` anything. This is also the exact good-side mirror of the bad doc's Model Example 3 (`PartnerUser` running `deliver_now` inside an open transaction): same domain gesture, opposite anatomy.

### Example 3: `Notification::Pushable` + `PushTarget` — delivery channels behind a registry

`app/models/notification/pushable.rb:1-52`, `app/models/notification/push_target.rb:1-17`, `app/models/notification/push_target/web.rb:1-12`.

```ruby
module Notification::Pushable
  included do
    class_attribute :push_targets, default: []
  end
  class_methods do
    def register_push_target(target)
      target = resolve_push_target(target)
      push_targets << target unless push_targets.include?(target)
    end
  end

  def push
    return unless pushable?
    self.class.push_targets.each { |target| push_to(target) }
  end

  def payload
    "Notification::#{payload_type}Payload".constantize.new(self)
  end
```

The abstract `Notification::PushTarget` defines the interface (`process`/`new(notification)`) and the concrete `Web` target is the *only* place that touches the web-push transport:

```ruby
class Notification::PushTarget::Web < Notification::PushTarget
  def process
    if subscriptions.any?
      Rails.configuration.x.web_push_pool.queue(notification.payload.to_h, subscriptions)
    end
  end
```

**Why this is a good example:** Three boundaries in one. (1) Delivery channels are abstracted behind `PushTarget` and registered, not hard-coded — the core iterates `push_targets` it never named. (2) The *message content* is a second polymorphic boundary: `payload` constantizes `EventPayload` / `MentionPayload` / `DefaultPayload` (`app/models/notification/event_payload.rb`, `default_payload.rb`), so the "what to say" policy is testable plain Ruby with no transport. (3) The actual untestable socket work lives behind `web_push_pool`, leaving `Web#process` humble. The wiring happens at a single composition root — `config/initializers/push_notifications.rb` calls `Notification.register_push_target(:web)` — so the model core depends only on the registry abstraction, never on the concrete `:web` channel.

### Example 4: `Webhook::Delivery` — outbound HTTP isolated, decision logic kept testable

`app/models/webhook/delivery.rb:33-103`.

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

private
  def perform_request
    if resolved_ip.nil?
      { error: :private_uri }
    else
      request = Net::HTTP::Post.new(uri, headers).tap { |request| request.body = payload }
      response = http.request(request) { |net_http_response| stream_body_with_limit(net_http_response) }
      { code: response.code.to_i }
    end
  rescue Resolv::ResolvTimeout, Resolv::ResolvError, SocketError
    { error: :dns_lookup_failed }
  # ...maps every network failure mode to a plain symbol...
  end
```

**Why this is a good example:** `perform_request` is the humble object — the only method that touches `Net::HTTP` — and it collapses the entire chaotic surface of outbound HTTP (DNS failure, TLS error, timeout, oversized response, SSRF-blocked private IP) into a small closed set of plain data (`{ code: }` / `{ error: :symbol }`). Everything above the line — state transitions, signing (`signature`), per-vendor payload shaping (`for_slack?`/`for_campfire?`/`for_basecamp?`), delinquency tracking — is pure logic operating on that data and is fully testable without a socket. The SSRF guard is delegated across another boundary to `SsrfProtection.resolve_public_ip` (`app/models/ssrf_protection.rb`), itself a self-contained module that wraps `Resolv::DNS` and exposes only `resolve_public_ip` / `blocked_address?`.

### Example 5: `ZipFile` — storage backend chosen behind a uniform interface

`app/models/zip_file.rb:4-27`, humble I/O adapter `app/models/zip_file/remote_io.rb`.

```ruby
def create_for(attachment, filename:)
  raise ArgumentError, "No block given" unless block_given?
  reflection = attachment.record.class.reflect_on_attachment(attachment.name)
  service_name = reflection.options[:service_name] || ActiveStorage::Blob.service.name
  service = ActiveStorage::Blob.services.fetch(service_name)

  if s3_service?(service)
    create_for_s3(attachment, filename: filename, service: service) { |zip| yield zip }
  else
    create_for_disk(attachment, filename: filename) { |zip| yield zip }
  end
end
```

**Why this is a good example:** `ZipFile.create_for` / `read_from` present one streaming-zip interface to callers (e.g. `Export#build`) while hiding two radically different storage details: S3 multipart `upload_stream` versus a local `Tempfile`. Callers pass a block that writes/reads zip entries and never learn which backend ran. The genuinely untestable, range-request HTTP streaming is pushed all the way down into the humble `ZipFile::RemoteIO < ZipKit::RemoteIO` adapter, whose entire job is `Net::HTTP` range GETs (`app/models/zip_file/remote_io.rb:8-40`). The branch on `s3_service?` is a small composition point local to the boundary.

## Controller examples

> Controllers in `fizzy` are deliberately thin and idiomatic (RESTful actions delegating to models), so "policy vs. detail" boundaries are a looser fit here than in models. The genuine realizations are the concerns that act as Humble Objects over framework/transport mechanics — wrapping cookies, sessions, and HTTP token negotiation so that controller actions and models stay free of that detail.

### Example 1: `Authentication` concern — session/cookie/HTTP detail behind a small vocabulary

`app/controllers/concerns/authentication.rb:44-110`.

```ruby
def require_authentication
  resume_session || authenticate_by_bearer_token || request_authentication
end

def resume_session
  if session = find_session_by_cookie
    set_current_session session
  end
end

def find_session_by_cookie
  Session.find_signed(cookies.signed[:session_token])
end

def set_current_session(session)
  Current.session = session
  cookies.signed.permanent[:session_token] = { value: session.signed_id, httponly: true, same_site: :lax }
end
```

**Why this is a good example:** This concern is the humble adapter for the entire authentication transport. The volatile details — signed cookies, `httponly`/`same_site` flags, HTTP bearer-token negotiation (`authenticate_by_bearer_token`), redirect-to-login flow — are all sealed behind a tiny intention-revealing vocabulary (`require_authentication`, `start_new_session_for`, `terminate_session`). Controller actions and the `Session`/`Identity` models never touch a cookie jar; they consume `Current.identity`. The transport mechanism could change (cookies to headers) without any action or model changing. Control flow crosses outward into the framework; the dependency (on `Session`, `Identity`, `Current`) crosses inward.

### Example 2: `Authentication::ViaMagicLink` concern — env-aware delivery isolated from the link policy

`app/controllers/concerns/authentication/via_magic_link.rb:25-50`.

```ruby
def redirect_to_session_magic_link(magic_link, return_to: nil)
  serve_development_magic_link(magic_link)
  set_pending_authentication_token(magic_link)
  session[:return_to_after_authenticating] = return_to if return_to
  # respond_to html/json...
end

def serve_development_magic_link(magic_link)
  if Rails.env.development? && magic_link.present?
    flash[:magic_link_code] = magic_link.code
    response.set_header("X-Magic-Link-Code", magic_link.code)
  end
end
```

**Why this is a good example:** The "humble" parts — writing a signed `pending_authentication_token` cookie, leaking the code into a header/flash *only* in development, and the `ensure_development_magic_link_not_leaked` after-action guard (`:9-13`) that fails loudly if that detail ever escapes to production — are quarantined in this concern. The `MagicLink` model owns the actual policy (codes, expiry); the concern owns only the transport and the environment-specific delivery seam. The guard is a notable boundary-anatomy touch: it asserts the detail cannot cross the line in the wrong environment.

### Example 3: `Account::ImportsController` / `Users::DataExportsController` — controllers as thin handoff to humble jobs

`app/controllers/account/imports_controller.rb:34-43`, `app/controllers/users/data_exports_controller.rb:16-24`.

```ruby
def start_import(account)
  import = nil
  Current.set(account: account) do
    import = account.imports.create!(identity: Current.identity, file: params[:file])
    import.process_later
  end
  redirect_to account_import_path(import, script_name: account.slug)
end
```

```ruby
def create
  @export = @user.data_exports.create!(account: Current.account)
  @export.build_later
  # respond_to...
end
```

**Why this is a good example:** These are the closest controller-level realization of the Humble-Object boundary, and the realization is genuine: the controller's untestable HTTP responsibility (params, tenancy via `Current.set`, redirect/render) is kept to a handful of lines, and *all* heavy, slow work (parsing an uploaded archive, streaming a multi-megabyte zip) is handed off to a model + background job (`import.process_later`, `@export.build_later`) where it can be tested and retried without an HTTP request. The web layer stays the humble outer ring; the actual policy crosses inward into `Export#build` and `Account::DataImportJob`.

## Job examples

### Example 1: `Webhook::DeliveryJob` — the canonical Humble Object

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

**Why this is a good example:** This is the Humble Object pattern in its purest form. The job is the thin, framework-coupled adapter — it knows about the queue, retry/discard semantics, and serialization — and contains *zero* business logic. All decision-making and the I/O it guards live in `Webhook::Delivery#deliver` (Model Example 4), which is testable directly. The boundary is exactly the `perform` line: control flow crosses outward into the queueing framework, but the dependency points inward to the model. `discard_on ActiveJob::DeserializationError` is correct boundary anatomy — a record deleted between enqueue and run is a benign detail, not a failure to retry.

### Example 2: `Storage::MaterializeJob` / `Storage::ReconcileJob` — humble jobs over a delegated core

`app/jobs/storage/materialize_job.rb:1-10`, `app/jobs/storage/reconcile_job.rb:1-14`.

```ruby
class Storage::MaterializeJob < ApplicationJob
  queue_as :backend
  limits_concurrency to: 1, key: ->(owner) { owner }
  discard_on ActiveJob::DeserializationError

  def perform(owner)
    owner.materialize_storage
  end
end
```

```ruby
class Storage::ReconcileJob < ApplicationJob
  class ReconcileAborted < StandardError; end
  retry_on ReconcileAborted, wait: 1.minute, attempts: 3

  def perform(owner)
    raise ReconcileAborted, "Could not get stable snapshot for #{owner.class}##{owner.id}" unless owner.reconcile_storage
  end
end
```

**Why this is a good example:** Both jobs are humble: they carry only operational policy (`backend` queue, per-owner concurrency limiting, retry/abort semantics) and delegate the entire computation to `owner.materialize_storage` / `owner.reconcile_storage`. The `owner` is reached polymorphically — `Account` and `Board` both respond to the storage interface (`materialize_storage_later`, `reconcile_storage`), so one job class serves multiple owner types. `ReconcileJob` shows clean boundary anatomy: it converts a domain outcome (`reconcile_storage` returned false = no stable snapshot) into an infrastructure concern (raise → retry with backoff), keeping the snapshot logic itself in the model.

### Example 3: `Account::DataImportJob` — orchestration humble, work delegated; resumable across the boundary

`app/jobs/account/data_import_job.rb:1-19`.

```ruby
class Account::DataImportJob < ApplicationJob
  include ActiveJob::Continuable
  queue_as :backend
  discard_on Account::DataTransfer::RecordSet::IntegrityError, ZipFile::InvalidFileError

  def perform(import)
    step :check do |step|
      import.check \
        start: step.cursor,
        callback: ->(record_set:, file:) { step.set!([ record_set.model.name, file ]) }
    end

    step :process do |step|
      import.process \
        start: step.cursor,
        callback: ->(record_set:, files:) { step.set!([ record_set.model.name, files.last ]) }
    end
  end
end
```

**Why this is a good example:** The job owns only the *resumability* infrastructure (`ActiveJob::Continuable` steps and cursors) and the failure taxonomy (`discard_on` for integrity / invalid-file errors that retrying cannot fix). The actual import policy — reading the archive, validating record sets — lives in `import.check` / `import.process`. The cursor callbacks form the boundary contract: the model reports progress as plain data through the callback, the job persists it as a checkpoint. The model never names the job framework; the job never knows how a record set is parsed. Control flow crosses both ways (job → model to do work; model → job via callback to checkpoint) while the dependency stays inward.

### Example 4 (supporting): `Notification::PushJob`, `PushNotificationJob`, `NotifyRecipientsJob` — uniform thin delegators

`app/jobs/notification/push_job.rb:1-5`, `app/jobs/push_notification_job.rb:1-7`, `app/jobs/notify_recipients_job.rb:1-7`.

```ruby
class NotifyRecipientsJob < ApplicationJob
  discard_on ActiveJob::DeserializationError
  def perform(notifiable)
    notifiable.notify_recipients
  end
end
```

**Why this is a good example:** A consistent codebase-wide convention that every job is a one-line humble delegator (`notifiable.notify_recipients`, `notification.push`) reinforces the boundary discipline: jobs are the outer ring that handles deserialization/queueing, and the polymorphic core (`Notifier.for`, `push_targets`) sits one call inward. `notify_recipients` is dispatched polymorphically over any `Notifiable` source, confirming the job depends only on the inward interface.

## Idiomatic-Rails baseline

The following idiomatic Rails patterns are treated as ACCEPTABLE realizations of this topic — they are the contrast yardstick. They are not violations even though they are not "pure" Clean Architecture:

- **Models enqueue their own jobs via `after_*_commit` callbacks** (`Searchable#after_create_commit :create_in_search_index`, `Notifiable#after_create_commit :notify_recipients_later`, `Webhook::Delivery#after_create_commit :deliver_later`, `Notification::Pushable#after_save_commit :push_later`). The model knows the name of its job class — a benign inward-to-outward reference Rails sanctions.
- **`*_later` methods on models that call `SomeJob.perform_later(self)`** (`Export#build_later`, `Notification#push_later`, `Webhook::Delivery#deliver_later`). A thin model-side seam to the queue is acceptable.
- **ActiveRecord models that both hold persistence and own behavior** (no separate entity/gateway split). A model performing I/O *behind a private method that the rest of the class treats as a seam* (e.g. `Webhook::Delivery#perform_request`) counts as a good boundary; the persistence-plus-behavior mixing itself is accepted.
- **Composition root living in `config/initializers/`** (`push_notifications.rb` calling `register_push_target(:web)`, `web_push.rb` building the pool). Initializers are out of the model/controller/job scope but are the idiomatic Rails composition root; in-scope code is expected only to *expose* the registration API (e.g. `Pushable.register_push_target`), not to do the wiring inline.
- **Controllers as RESTful, thin action handlers** that `create!`/`update!` a model and `respond_to`. A controller is "good" for this topic when it hands heavy work to a model/job; it is not expected to define explicit interactor/use-case objects.
- **`Current` attributes (CurrentAttributes) for ambient request context** (account, user, request_id). Reading `Current.*` inside models is accepted as the Rails-idiomatic way to pass request scope across the boundary rather than threading parameters.
- **Polymorphic `belongs_to` (`searchable`, `source`, `recordable`) as the boundary mechanism.** Using DB-level polymorphic associations to let one core serve many concrete types is the accepted Rails realization of polymorphic dispatch across a boundary.

## Takeaways

- The strongest boundaries in `fizzy` live in the **model layer**, and they are real: `Search::Record` (engine + sharding), `Notification::Bundle` (SMTP delivery behind a mailer + declarative failure taxonomy), `Notification::PushTarget` (delivery channel), and `ZipFile` (storage backend) each hide a volatile detail behind an application-owned interface — dispatched polymorphically via `const_get`/`safe_constantize`/a registry, or split humble-object style at the mailer/job seam.
- **Humble Object is applied consistently**: untestable I/O is squeezed into the smallest possible adapter — `Webhook::Delivery#perform_request`, `ZipFile::RemoteIO`, `PushTarget::Web#process`, and every one-line job `perform` — while the surrounding decision logic stays plain and testable.
- **Jobs are the canonical humble outer ring**: nearly every job is a one-line delegator carrying only queue/retry/discard policy, with the real work one call inward; this is the cleanest, most repeatable boundary pattern in the codebase.
- **Controllers are a looser fit** — the genuine realization is concerns (`Authentication`, `Authentication::ViaMagicLink`) acting as humble adapters over cookies/sessions/HTTP, plus controllers that hand off to background jobs; explicit use-case/interactor objects are absent by design and that is idiomatic for this Rails app.

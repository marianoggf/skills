# Dependency Rule & Concentric Circles — Good Examples (fizzy)

Clean Architecture's Dependency Rule says source-code dependencies point only inward: outer rings (Frameworks/Drivers, Interface Adapters) depend on inner rings (Use Cases, Entities), never the reverse. Rails inverts much of this by default — `ActiveRecord` models *are* the framework — so the genuine wins in fizzy are the spots where inner code defines an interface (a port) that outer/lower code implements, where controllers and jobs are pure delegators to domain intentions, and where data crossing a boundary is shaped for the caller's convenience rather than the DB schema. This doc collects the strongest real realizations of that, grouped by Model, Controller, and Job.

## Criteria

- **Dependencies point inward.** Outer code (controllers, jobs, framework adapters) references domain code; domain code never reaches back out to controllers or jobs by name.
- **Inner code owns the interface.** A domain object defines an abstract contract (`process`, `matching`, `calculate_real_storage_bytes`, an explicit "models must implement…" list) and outer/peripheral code supplies the implementation — dependency inversion.
- **Boundary data is shaped for the inner caller.** What crosses a boundary (a payload hash, a value object, an indexable attribute set) is built for the consumer, not dictated 1:1 by a table's columns.
- **Controllers/jobs depend on use cases, not vice versa.** A controller or job names a domain verb (`card.publish`, `notifiable.notify_recipients`) and contributes no business rules of its own.

## Model examples

### Example 1: `Search::Record` adapter port and its database-specific implementations

`app/models/search/record.rb:2`, `app/models/search/record/sqlite.rb`, `app/models/search/record/trilogy.rb`

```ruby
# app/models/search/record.rb
class Search::Record < ApplicationRecord
  include const_get(connection.adapter_name)   # SQLite or Trilogy

  # ...
  scope :search, ->(query, user:) do
    for_query(query, user: user)
      .includes(:searchable, card: [ :board, :creator ])
      .order(created_at: :desc)
      .select(:id, :account_id, :searchable_type, :searchable_id, :card_id,
              :board_id, :title, :content, :created_at, *search_fields(query))
  end
end
```

```ruby
# app/models/search/record/sqlite.rb  — one implementation of the port
class_methods do
  def search_fields(query)
    # ... FTS5 highlight()/snippet() expressions ...
  end

  def for(account_id)
    self
  end
end
```

```ruby
# app/models/search/record/trilogy.rb  — the other implementation
class_methods do
  def for(account_id)
    SHARD_CLASSES[shard_id_for_account(account_id)]   # MySQL fulltext, 16 shards
  end

  def search_fields(query)
    "#{connection.quote(query.terms)} AS query"
  end
end
```

Why this is a good example: `Search::Record` is the inner abstraction — it owns the public contract (`matching`, `search_fields`, `for`, `card_title`, `card_description`, `comment_body`) that the rest of the app calls. The concrete database mechanics (SQLite FTS5 vs. sharded MySQL fulltext) live in interchangeable modules selected at runtime by `const_get(connection.adapter_name)`. This is dependency inversion in the small: the domain depends on the abstraction it defined, and the framework-specific drivers depend on (conform to) that abstraction. Callers never branch on the storage engine.

### Example 2: `Searchable` concern defines the inward interface the indexer needs

`app/models/concerns/searchable.rb:35-62`

```ruby
def search_record_attributes
  {
    account_id: account_id,
    searchable_type: self.class.name,
    searchable_id: id,
    card_id: search_card_id,
    board_id: search_board_id,
    title: search_title,
    content: search_record_content,
    created_at: created_at
  }
end

def search_record_class
  Search::Record.for(account_id)
end

# Models must implement these methods:
# - account_id, search_title, search_content,
# - search_card_id, search_board_id, searchable?
```

Why this is a good example: the concern shapes a deliberate, indexer-convenient hash at the boundary (`search_record_attributes`) rather than handing the raw model over to the search subsystem. Crucially, it declares the contract that *inner* host models (Card, Comment) must satisfy — `search_title`, `search_content`, `searchable?` — so the indexing use case depends on small, intention-named methods, not on each model's column layout. The dependency points from the host model into the `Searchable` abstraction, and the data crossing into `Search::Record` is built for the inner caller.

### Example 3: `Notifier` family — domain decides *who* and *whether*, abstractly

`app/models/notifier.rb:5-13`, `app/models/notifier/card_event_notifier.rb`

```ruby
class Notifier
  def self.for(source)
    case source
    when Event
      "Notifier::#{source.eventable.class}EventNotifier".safe_constantize&.new(source)
    when Mention
      MentionNotifier.new(source)
    end
  end

  def notify
    if should_notify?
      recipients.sort_by(&:id).map do |recipient|
        # ... create/upsert Notification ...
      end
    end
  end
end
```

Why this is a good example: `Notifier` is a pure use-case object — it holds the recipient-selection and de-duplication rules and exposes one verb, `notify`. Subclasses (`CardEventNotifier`, etc.) only fill in the abstract `recipients` hook; the base class never knows which concrete notifier is running. Callers (the `Notifiable` concern and `NotifyRecipientsJob`) depend inward on `Notifier.for(...)` and never embed notification policy themselves. The polymorphic dispatch keeps the business rules in the inner ring.

### Example 4: `Notification::Pushable` + `PushTarget` port (registered by the framework ring)

`app/models/notification/pushable.rb:10-23,36-38`, `app/models/notification/push_target.rb`, `config/initializers/push_notifications.rb:2`

```ruby
# app/models/notification/push_target.rb  — the port
class Notification::PushTarget
  def self.process(notification) = new(notification).process
  def process
    raise NotImplementedError
  end
end

# app/models/notification/pushable.rb  — domain registers/uses targets abstractly
def self.register_push_target(target)
  push_targets << resolve_push_target(target) unless ...
end

def payload
  "Notification::#{payload_type}Payload".constantize.new(self)
end
```

```ruby
# config/initializers/push_notifications.rb  — outer ring plugs in a concrete target
Notification.register_push_target(:web)
```

Why this is a good example: `Notification::PushTarget` defines the delivery contract (`process` / `NotImplementedError`), and `Pushable` consumes targets through that abstraction only — it iterates `push_targets.each { |t| t.process(self) }` without knowing about web push, e-mail, or anything else. The concrete `PushTarget::Web` and its *registration* live in the outer/config ring (`config/initializers`), so adding a channel requires no change to the notification domain. Dependencies flow inward to the port; the framework-aware driver conforms to it.

> The `payload`/`*Payload` objects (`DefaultPayload`, `EventPayload`, `MentionPayload`) reinforce this: `payload.to_h` (`app/models/notification/default_payload.rb:10`) emits a `{ title:, body:, url: }` boundary hash shaped for the push transport, decoupling delivery from the `notifications` table's columns.

## Controller examples

### Example 1: `Cards::TriagesController` — controller speaks domain verbs only

`app/controllers/cards/triages_controller.rb`

```ruby
class Cards::TriagesController < ApplicationController
  include CardScoped

  def create
    column = @card.board.columns.find(params[:column_id])
    @card.triage_into(column)
    respond_to do |format|
      format.html { redirect_to @card }
      format.json { head :no_content }
    end
  end

  def destroy
    @card.send_back_to_triage
    # ...
  end
end
```

Why this is a good example: the controller — squarely in the Interface Adapters ring — carries no triage rules. It resolves the target column, calls the domain intentions `triage_into` and `send_back_to_triage`, and translates the result into an HTTP response. All policy lives inward on `Card`; the dependency arrow points from controller to model and never back. This pattern repeats cleanly in `Cards::PublishesController` (`@card.publish`), `Cards::ClosuresController` (`@card.close` / `@card.reopen`), and `Cards::SelfAssignmentsController` (`@card.toggle_assignment(Current.user)`).

### Example 2: `Cards::GoldnessesController` — zero business rules on every path

`app/controllers/cards/goldnesses_controller.rb:1-21`, backed by `app/models/card/golden.rb:15-21`

```ruby
class Cards::GoldnessesController < ApplicationController
  include CardScoped

  def create
    @card.gild

    respond_to do |format|
      format.turbo_stream { render_card_replacement }
      format.json { head :no_content }
    end
  end

  def destroy
    @card.ungild

    respond_to do |format|
      format.turbo_stream { render_card_replacement }
      format.json { head :no_content }
    end
  end
end
```

```ruby
# app/models/card/golden.rb — the domain owns the idempotency rule
def gild
  create_goldness! unless golden?
end

def ungild
  goldness&.destroy
end
```

Why this is a good example: both actions are nothing but a domain verb plus HTTP translation — `create` calls `@card.gild`, `destroy` calls `@card.ungild`, and the rest is `respond_to` format mapping. Even the "don't double-gild" rule lives inward: `Card::Golden#gild` guards with `unless golden?` (`app/models/card/golden.rb:15-17`), so the controller contributes zero business rules on *every* path, not just one branch. The dependency arrow points strictly from the Interface Adapters ring into the domain concern, which is exactly the litmus for this topic.

### Example 3: `Authorization` concern — policy questions delegated to entities

`app/controllers/concerns/authorization.rb:20-39`, with callers like `app/controllers/cards_controller.rb:66-68`

```ruby
# concern
def ensure_admin
  head :forbidden unless Current.user.admin?
end

def ensure_can_access_account
  unless Current.account.active? && Current.user&.active?
    # respond 403 / redirect
  end
end

# caller
def ensure_permission_to_administer_card
  head :forbidden unless Current.user.can_administer_card?(@card)
end
```

Why this is a good example: the authorization layer asks the domain the *questions* (`Current.user.admin?`, `account.active?`, `user.can_administer_card?(card)`) and only owns the HTTP *reaction* (403 / redirect). The permission predicates live inward on `User`/`Account`; the controller concern depends on them, not the reverse. Board-level checks follow the same shape via `BoardScoped#ensure_permission_to_admin_board` → `Current.user.can_administer_board?(@board)`.

> Most other fizzy controllers are conventional `@scope.find` + `update!`/`destroy!` resource controllers. Those are an acceptable Rails baseline (see below), but the three above are the genuine "controller depends on a use case" fits — they call named domain verbs/predicates and contribute no business rules.

## Job examples

### Example 1: `NotifyRecipientsJob` — one-line delegation to the domain

`app/jobs/notify_recipients_job.rb`, with `app/models/concerns/notifiable.rb:10-21`

```ruby
class NotifyRecipientsJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(notifiable)
    notifiable.notify_recipients
  end
end
```

```ruby
# Notifiable concern — domain owns the verb and the enqueue
def notify_recipients
  Notifier.for(self)&.notify
end

private
  def notify_recipients_later
    NotifyRecipientsJob.perform_later self
  end
```

Why this is a good example: the job is a pure outer-ring mechanism — it provides retry/discard policy and a worker thread, then immediately calls inward to `notifiable.notify_recipients`. All recipient logic is on `Notifier`. The dependency points from job to domain; the domain knows the job only as a deferral mechanism it triggers (`perform_later`), never reaching back into job internals. `Notification::PushJob` (`notification.push`), `Webhook::DeliveryJob` (`delivery.deliver`), `Card::CleanInaccessibleDataJob`, `Board::CleanInaccessibleDataJob`, and `Mention::CreateJob` (`record.create_mentions(mentioner:)`) are all the same shape.

### Example 2: `Event::WebhookDispatchJob` — orchestration via inner ports

`app/jobs/event/webhook_dispatch_job.rb`, with `app/models/webhook/triggerable.rb`

```ruby
class Event::WebhookDispatchJob < ApplicationJob
  include ActiveJob::Continuable
  queue_as :webhooks
  discard_on ActiveJob::DeserializationError

  def perform(event)
    step :dispatch do |step|
      Webhook.active.triggered_by(event).find_each(start: step.cursor) do |webhook|
        webhook.trigger(event)
        step.advance! from: webhook.id
      end
    end
  end
end
```

```ruby
# Webhook::Triggerable — domain owns selection + the trigger rule
scope :triggered_by, ->(event) { where(board: event.board).triggered_by_action(event.action) }

def trigger(event)
  deliveries.create!(event: event) unless account.cancelled?
end
```

Why this is a good example: the job handles only outer concerns — queue assignment, deserialization discard, and resumable iteration (`ActiveJob::Continuable` cursoring). The *which webhooks fire* (`triggered_by`) and *whether to deliver* (`trigger`, including the cancelled-account rule) are domain scopes/methods on `Webhook`. The job depends inward on those; it embeds no subscription-matching or business rules of its own.

### Example 3: `SearchReindexJob` — infrastructure concerns wrap a domain verb

`app/jobs/search_reindex_job.rb:35-49`

```ruby
def perform(batch_size: 100, log_every: 1000, rich_text_limit: 100_000)
  step :cards do |step|
    Card.published
        .left_joins(:rich_text_description)
        .where("action_text_rich_texts.body IS NULL OR OCTET_LENGTH(...) <= ?", rich_text_limit)
        .find_each(start: step.cursor, batch_size: batch_size) do |card|
      safely_reindex(card)            # -> card.reindex (Searchable)
      step.advance! from: card.id
    end
  end
  # ...comments step...
end

def safely_reindex(record)
  record.reindex
rescue StandardError => e
  Rails.error.report(e, context: { record_type: record.class.name, record_id: record.id })
end
```

Why this is a good example: everything the job adds — batching, byte-size safety valves, resumable cursors, per-record error isolation, progress logging — is infrastructure. The actual reindex is the inner verb `record.reindex` (from `Searchable`), which in turn routes through the `Search::Record` port from Model Example 1. The outer job depends entirely inward; reindexing semantics stay in the domain and remain reusable outside this job.

> All in-scope jobs in fizzy are thin delegators or infrastructure wrappers over domain verbs — there is no business logic embedded in a job. This is a strong, consistent realization of "outer ring depends on inner ring."

## Idiomatic-Rails baseline

These idiomatic Rails patterns are treated as ACCEPTABLE for this topic — they do not violate the Dependency Rule in spirit even though they blur Clean Architecture's ring boundaries. The BAD phase should NOT flag these merely for being conventional Rails:

- **Models *are* persistence (ActiveRecord).** Domain entities inheriting `ApplicationRecord` and carrying associations/validations/scopes is the accepted baseline; "entity knows the ORM" is unavoidable in Rails and is fine here.
- **Models enqueue their own jobs via `after_*_commit` callbacks.** e.g. `Searchable` (`after_create_commit :create_in_search_index`), `Notifiable` (`after_create_commit :notify_recipients_later`), `Pushable` (`after_save_commit :push_later`). The model naming a Job class is acceptable because the job is a thin deferral mechanism the domain triggers, and the real logic stays inward.
- **Conventional resource controllers** that do `@scope.find`, `create!`, `update!`, `destroy!` with strong params and `respond_to` (e.g. `WebhooksController`, `Cards::CommentsController`, `NotificationsController`). Driving CRUD straight through ActiveRecord is the accepted baseline; it only becomes a BAD example if business rules leak into the controller.
- **Scoping/authorization through associations** (`Current.user.boards.find`, `Current.user.accessible_cards.find_by!`). Using association scopes to enforce tenancy/authorization is idiomatic and acceptable.
- **`Current` attributes (`CurrentAttributes`) read inside models** (`Current.user`, `Current.account`). This is a framework-blessed ambient context, acceptable as a baseline even though it is technically an outer dependency reached from inner code.
- **Polymorphic associations and concern mixins** (and `delegated_type` for heterogeneous records) as the mechanism for abstraction. Rails idioms (`belongs_to :searchable, polymorphic: true`, `ActiveSupport::Concern`) are the accepted vehicle for ports/contracts here. (STI is dispreferred — fizzy uses none; reach for `delegated_type`/polymorphic associations instead. See `solid-principles-bad.md` Model Example 5.)

## Takeaways

- The clearest Dependency-Rule wins in fizzy are **explicit ports defined by inner code**: `Search::Record` (adapter chosen at runtime), `Notification::PushTarget` (`process`/`NotImplementedError`, registered from an initializer), and the documented "models must implement…" contract in `Searchable`. Outer/driver code conforms to these abstractions.
- **Controllers and jobs are consistently thin.** The strongest controllers call domain verbs (`triage_into`, `publish`, `close`, `gild`/`ungild`, `toggle_assignment`) and predicates (`can_administer_card?`); every in-scope job delegates to a domain method and adds only infrastructure (queues, retries, cursors, error isolation). Business rules do not leak outward.
- **Boundary data is shaped for the consumer**, not the schema: `search_record_attributes` builds an indexer-friendly hash, and `Notification` payload objects emit `{ title:, body:, url: }` for the push transport — both decoupled from their tables' columns.
- The accepted **Rails baseline** (AR models as entities, `after_commit` job enqueues, conventional CRUD controllers, association scoping, `Current`) is where the contrast lives: a BAD example is not "uses Rails," it is business logic migrating outward into controllers/jobs or inner code depending on a concrete outer implementation instead of an abstraction.

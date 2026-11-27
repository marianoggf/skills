# Domain Events — Exemplary Uses in `fizzy`

Fizzy has a textbook Domain Event implementation built around a single immutable `Event` record (a polymorphic, append-only fact log) plus an `Eventable` concern that lets aggregates record events. Events are named in past tense (`card_published`, `card_closed`, `comment_created`), and producers are fully decoupled from consumers: a single `after_create` on `Event` fans out to system comments, notifications, webhooks, and an activity timeline without any of those producers knowing the consumers exist. This is the strongest DDD pattern in the codebase.

## Criteria

- **Past-tense names**: events capture something that already happened (`created`, `published`, `closed`, `moved`/`triaged`, `assigned`).
- **Producer decoupled from consumers**: the aggregate that records the event does not call notifiers, webhooks, or timeline builders directly; consumers subscribe via callbacks / pub-sub.
- **Immutable fact + audit trail**: events are append-only rows carrying `creator`, `created_at`, and a `particulars` payload, queryable as a chronological history.
- **Eventual consistency**: downstream effects (webhook delivery, push notifications) are dispatched asynchronously via jobs after the fact is committed.

## Model examples

### Example 1: The `Event` aggregate and its fan-out (`app/models/event.rb:1`)

```ruby
class Event < ApplicationRecord
  include Notifiable, Particulars, Promptable

  belongs_to :account, default: -> { board.account }
  belongs_to :board
  belongs_to :creator, class_name: "User"
  belongs_to :eventable, polymorphic: true

  has_many :webhook_deliveries, class_name: "Webhook::Delivery", dependent: :delete_all

  scope :chronologically, -> { order created_at: :asc, id: :desc }

  after_create -> { eventable.event_was_created(self) }
  after_create_commit :dispatch_webhooks

  private
    def dispatch_webhooks
      Event::WebhookDispatchJob.perform_later(self)
    end
end
```

**Why this is a good example:** This is the canonical Domain Event record. Each row is an immutable fact tied to a `creator` and `created_at`, carrying an `action` string in past tense and a polymorphic `eventable` aggregate. The producer never names its consumers — the two `after_create` callbacks are the publish step. `event_was_created` notifies the aggregate (in-process), `Notifiable` (mixed in) enqueues notification fan-out, and `dispatch_webhooks` defers external delivery to a job after commit. One write, three independent consumers, zero coupling. The `chronologically` scope and `index_events_on_board_id_and_action_and_created_at` (`db/schema.rb:308`) make the fact stream a first-class, queryable audit trail.

### Example 2: The `Eventable` recorder concern (`app/models/concerns/eventable.rb:1`)

```ruby
module Eventable
  extend ActiveSupport::Concern

  included do
    has_many :events, as: :eventable, dependent: :destroy
  end

  def track_event(action, creator: Current.user, board: self.board, **particulars)
    if should_track_event?
      board.events.create!(action: "#{eventable_prefix}_#{action}", creator:, board:, eventable: self, particulars:)
    end
  end

  def event_was_created(event)
  end

  private
    def should_track_event?
      true
    end

    def eventable_prefix
      self.class.name.demodulize.underscore
    end
end
```

**Why this is a good example:** This is the publish-side API for the whole domain. Any aggregate that includes `Eventable` records facts with `track_event(:past_tense_action, **particulars)`; the prefix derives the namespaced action name (`card_` / `comment_`) automatically, so the vocabulary stays consistent (`card_published`, `comment_created`). `should_track_event?` is the per-aggregate gate (e.g. only `published?` cards, never `system?` comment authors). The producer's only job is to assert "this happened" — it knows nothing about who reacts. `event_was_created` is a hook the aggregate may override to react in-process, keeping that concern out of the consumers below.

### Example 3: Past-tense facts at the call sites (`app/models/card/closeable.rb:31`, `app/models/card/triageable.rb:19`, `app/models/card/assignable.rb:26`)

```ruby
# card/closeable.rb
def close(user: Current.user)
  unless closed?
    transaction do
      not_now&.destroy
      create_closure! user: user
      track_event :closed, creator: user
    end
  end
end

# card/triageable.rb
def triage_into(column)
  transaction do
    resume
    update! column: column
    track_event "triaged", particulars: { column: column.name }
  end
end

# card/assignable.rb
def assign(user)
  assignment = assignments.create assignee: user, assigner: Current.user
  if assignment.persisted?
    watch_by user
    track_event :assigned, assignee_ids: [ user.id ]
  end
end
```

**Why this is a good example:** Every state transition emits a past-tense event in the same transaction as the state change, so the fact log and the aggregate state stay consistent. The names are exemplary domain vocabulary — `closed`, `reopened`, `triaged`, `sent_back_to_triage`, `assigned`, `unassigned`, `published`, `postponed`, `board_changed`, `title_changed`. The `particulars` JSON column captures the business-relevant delta (`{ column: }`, `{ old_title:, new_title: }`, `{ assignee_ids: }`) so the fact is self-describing for later consumers. Note `card/statuses.rb:8` even fires `card_published` from an `after_create` callback — the publish is itself an event.

## Controller examples

> Domain Events in fizzy are produced almost entirely inside model transactions (via `track_event`), not in controllers — controllers call domain methods like `card.close` and the event is recorded as a side effect. As a result there are no controllers that *create* events directly. The genuine controller-side realization is **read-side consumption of the event stream as a queryable audit trail**, which is a legitimate part of the pattern (events as history). Below are the genuine read-side fits; there are fewer than three because the producer side is deliberately kept in the models.

### Example 1: `ActivitiesController` — events as an activity feed (`app/controllers/activities_controller.rb:1`)

```ruby
class ActivitiesController < ApplicationController
  ACTIONS = %w[
    card_assigned card_auto_postponed card_board_changed card_closed
    card_postponed card_published card_reopened card_sent_back_to_triage
    card_title_changed card_triaged card_unassigned comment_created
  ].freeze

  private
    def activities
      Current.user.accessible_events
        .preloaded
        .where(action: ACTIONS)
        .for_creators(params[:creator_ids])
        .for_boards(params[:board_ids])
        .reverse_chronologically
    end
end
```

**Why this is a good example:** This controller treats the `events` table purely as an append-only audit trail — it reads the immutable fact stream and filters it by the past-tense action vocabulary, creator, and board. It is a pure consumer: it never writes, and the whitelist of past-tense `ACTIONS` is exactly the published-event contract. This is the read model that the audit-trail criterion implies.

### Example 2: `EventsController` — per-day timeline of events (`app/controllers/events_controller.rb:1`)

```ruby
class EventsController < ApplicationController
  include DayTimelinesScoped

  def index
    fresh_when @day_timeline
  end
end
```

**Why this is a good example:** Another read-only consumer of the event stream, slicing it into a day timeline (`DayTimelinesScoped`) and supporting HTTP caching via `fresh_when`. Because events are immutable facts with stable `created_at` timestamps, the timeline is cacheable and reproducible — a direct benefit of modeling history as immutable events rather than mutating aggregate state.

## Job examples

### Example 1: `Event::WebhookDispatchJob` — async fan-out to external subscribers (`app/jobs/event/webhook_dispatch_job.rb:1`)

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

**Why this is a good example:** This is the pub/sub fan-out for the event, enqueued by `Event#dispatch_webhooks` (`after_create_commit`). The producer (a card being closed) has no idea any webhooks exist; subscribers register interest via `subscribed_actions`, and `Webhook.triggered_by(event)` (`app/models/webhook/triggerable.rb:5`) matches subscribers by board + past-tense action. Delivery happens asynchronously after commit, giving eventual consistency between the domain fact and external systems. `Continuable` makes the fan-out resumable mid-stream — appropriate for a fact that must reach every subscriber exactly once.

### Example 2: `NotifyRecipientsJob` — async notification fan-out (`app/jobs/notify_recipients_job.rb:1`)

```ruby
class NotifyRecipientsJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(notifiable)
    notifiable.notify_recipients
  end
end
```

**Why this is a good example:** `Event` includes `Notifiable`, whose `after_create_commit` enqueues this job. The job calls back into `notify_recipients`, which dispatches through `Notifier.for(event)` (`app/models/notifier.rb:5`) to the right consumer (`Notifier::CardEventNotifier`, `Notifier::CommentEventNotifier`) based on the eventable type. The event producer never references notifications; the consumer is resolved polymorphically from the event itself, and the work is deferred to a job so the originating request commits immediately. Classic event-driven eventual consistency.

### Example 3: `Card.auto_postpone_all_due` recurring job — events emitted by a scheduler (`config/recurring.yml:10`, `app/models/card/entropic.rb:24`)

```ruby
# config/recurring.yml
auto_postpone_all_due:
  command: "Card.auto_postpone_all_due"
  schedule: every hour at minute 50

# app/models/card/entropic.rb
def auto_postpone_all_due(as_of: Time.now)
  Account.find_each do |account|
    account.boards.includes(:entropy).group_by(&:auto_postpone_period).each do |period, boards|
      account.cards.active
        .where(board_id: boards.map(&:id))
        .where(last_active_at: ..(as_of - period))
        .find_each { |card| card.auto_postpone(user: account.system_user) }
    end
  end
end
```

**Why this is a good example:** This recurring job is a *producer* of domain events with no human actor — `auto_postpone` calls `track_event :auto_postponed` (`app/models/card/postponable.rb:37`), recording the `card_auto_postponed` fact attributed to the account's `system_user`. It demonstrates that the event vocabulary is uniform across human-driven and system-driven transitions: the same fact flows to system comments, notifications ("Moved to Not Now due to inactivity", `app/models/notification/event_payload.rb:47`), and webhooks, with no special-casing on the consumer side. A scheduled background process emitting the same immutable facts as interactive code is a strong sign the event model is the real source of truth.

> Note: `Webhook::DeliveryJob` (`app/jobs/webhook/delivery_job.rb`) is a downstream effect of an event (it delivers a `Webhook::Delivery` created from the event) but operates on the delivery record, not the event itself, so it is one step removed from the pattern.

## Idiomatic-Rails baseline

These idiomatic Rails patterns are treated as ACCEPTABLE realizations of Domain Events for this codebase (the contrast yardstick for the BAD phase):

- **A dedicated immutable record** (`Event`) written via `create!` and never updated, used as an append-only log. This is the strongest form.
- **A recorder concern** (`Eventable#track_event`) that names events in past tense with a consistent prefix and a `particulars` payload — the idiomatic Rails stand-in for an event publisher.
- **`after_create` / `after_create_commit` callbacks as the pub step**, fanning out to consumers without the producer naming them. Acceptable when the consumer is resolved indirectly (polymorphic notifier lookup, subscriber query) rather than hard-coded.
- **Background jobs (`perform_later`) for downstream effects** — webhook delivery, notification fan-out, push — giving eventual consistency after the fact commits.
- **Read-only controllers/scopes over the event table** (`ActivitiesController`, `chronologically`) treating events as a queryable audit trail.
- **Acceptable but weaker**: a plain `after_save`/`after_update` callback that *directly* calls one specific consumer (e.g. `after_update -> { Mailer.x.deliver_later }`) with no recorded fact. It captures "something happened" and decouples via a job, but leaves no immutable audit row and hard-codes a single consumer — score it `thin`, not `drifting`. It becomes a violation when **two or more** infrastructure consumers are named in the callback, or when the transition is money-bearing/audit-relevant and still records no fact.

## Takeaways

- Fizzy's `Event` + `Eventable` is a near-textbook Domain Event implementation: one immutable, past-tense, polymorphic fact record with a `particulars` payload, recorded inside the same transaction as the state change.
- The producer is genuinely decoupled from consumers — a single pair of `after_create` callbacks fans out to system comments, notifications, webhooks, and timelines, none of which the aggregate references.
- Events are produced uniformly by interactive code and by a recurring scheduler (`card_auto_postponed`), proving the event stream — not aggregate mutation — is the source of truth for "what happened."
- Domain events here live in the **models**; controllers and most jobs are *consumers* of the stream, which is exactly the right shape — the BAD phase should flag producers that bypass `track_event` or consumers that the producer hard-codes.

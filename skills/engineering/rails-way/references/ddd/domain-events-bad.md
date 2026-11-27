# Domain Events — ANTI-PATTERN Reference (smile-core)

> This is an **anti-pattern reference**. Every example below is a verified Domain Events violation in smile-core that has been adversarially reviewed and confirmed against the actual source. It is the BAD-phase companion to `domain-events-good.md` (fizzy), which documents what an idiomatic, decoupled, past-tense event model looks like. The contrast yardstick throughout is fizzy's `Event` + `Eventable`: one immutable, past-tense, polymorphic fact recorded inside the same transaction as the state change, with producers fully decoupled from consumers.

The core failures collected here are: aggregates that perform business-significant transitions while recording **no immutable fact**; aggregates that **hard-code named consumers** (a Kafka transport, a metrics sink) inline in a state-machine callback; a generic **untyped `event_received` envelope** that buries the real fact in a payload string; and audit "events" named in the **imperative command mood** rather than as past-tense facts.

## Violation signals

- A business-significant state transition (especially a money-bearing one) mutates the aggregate's `state` column but records **no append-only fact row** — the audit history is lost.
- The genuine domain event consumers depend on is published from an **out-of-scope operation**, not from the aggregate that owns the transition, so a direct caller of the transition produces a state change with zero recorded fact and no published event.
- The aggregate **names its consumers**: it calls `KafkaProducer.publish` / `Metrics.instance.increment` directly inside an AASM callback, so the producer knows exactly who reacts.
- **Partial coverage**: only one transition in a state machine emits a fact; equally business-relevant sibling transitions emit nothing.
- A single **generic, present-tense envelope** (`event_received`) collapses many distinct facts; the real domain topic is stuffed into a payload string, forcing every consumer onto the firehose.
- The "event" is a **mutable Struct rebuilt from raw payload**, dispatched via one hard-coded imperative `build(...).run` rather than typed subscribers reacting to an immutable fact.
- Recorded facts are named as the **command that triggered them** (`CloseAccount`, `RelaunchAccount`) instead of the thing that happened (`AccountClosed`, `AccountRelaunched`).

## Model examples

### Example 1: `RewardFulfillment` — money-bearing lifecycle transitions record no immutable fact (`app/models/reward_fulfillment.rb:53`, `app/models/reward_fulfillment.rb:217-298`)

```ruby
publish_to_kafka on: [:create], payload: :kafka_payload
...
aasm(:state, column: :state, requires_lock: true) do
  state :pending, initial: true
  state :completed
  state :failed
  state :cancelled
  state :voided

  event :mark_completed do
    transitions from: :pending, to: :completed
    transitions from: :failed, to: :completed
  end

  event :mark_failed do
    transitions from: :pending, to: :failed
  end

  event :mark_cancelled do
    transitions from: :pending, to: :cancelled
    transitions from: :failed, to: :cancelled
    transitions from: :completed, to: :cancelled do
      after do
        self.unfulfilled_at = Time.now
      end
    end
  end

  after_all_transitions do
    self.state_changed_at = Time.now
  end
end
```

**Why this violates the principle:** `RewardFulfillment` is the aggregate for issuing a reward — its most business-relevant moments are completed/failed/cancelled/voided. Yet the model records NO immutable fact for any of these. The only fact it emits is a single `:create` Kafka row; every subsequent lifecycle transition just mutates the in-place `state` column and overwrites a `state_changed_at` timestamp, leaving no append-only audit row of what happened or when. The genuine `reward_fulfillment_completed` / `reward_fulfillment_failed` events that consumers depend on are published from out-of-scope operations (`app/operations/reward_fulfillment/complete.rb:74`, `fail.rb:44`), NOT from the aggregate that owns the transition. So a caller that invokes `mark_completed!` directly produces a state change with zero recorded fact and no published event. Direct `mark_cancelled!` callers (`reward_fulfillments/revoke.rb:23`, `reward/unfulfill.rb:33`, the trackable-task cancel job, `perform_and_complete.rb:19`) cancel a money-bearing reward leaving no event and no immutable audit row.

**Why fizzy's version doesn't excuse this:** Fizzy is excused for putting events in the model: `card.close` calls `track_event :closed` inside the same transaction as the state change (`card/closeable.rb:31`), so the fact is unavoidable and atomic. Here the equivalent fact lives outside the aggregate in a separate operation, so the producer of the state change does not record the fact — exactly the coupling fizzy's `Eventable` is designed to prevent. The same codebase even does it right for Customer (`create_state_change!` in `after_all_events`), proving this is a RewardFulfillment-specific omission, not idiomatic Rails.

**What good would look like:** Record the fact where the transition happens — add an after-transition hook (like `Customer#create_state_change!`) that appends an immutable `RewardFulfillmentStateChange` / domain event for completed/failed/cancelled/voided, then let consumers subscribe, instead of relying on each operation to remember to publish.

### Example 2: `Referral#broadcast_completion` — hard-coded inline fan-out for one transition only (`app/models/referral.rb:84`, `app/models/referral.rb:193-208`)

```ruby
state :completed, enter: :set_completed_at, after_enter: :broadcast_completion
...
def broadcast_completion
  ActiveRecord.after_all_transactions_commit do
    topic = "referral_completed"
    payload = {
      referral: {
        id: id,
        sender_customer_id: sender_customer_id,
        reward_program_id: reward_program_id,
        completed_at: completed_at.iso8601(6)
      }
    }
    KafkaProducer.publish(topic, payload, id)

    Smile::Monitoring::Metrics.instance.increment("smile.usage.referral.complete")
  end
end
```

**Why this violates the principle:** The aggregate hard-codes two specific consumers inline in an AASM `after_enter` callback — it names the Kafka transport (`KafkaProducer.publish`) and the metrics sink (`Metrics.instance.increment`) directly, so the producer knows exactly who reacts. Worse, only the `completed` transition broadcasts anything: the equally business-relevant `block`, `cancel`, and `unblock` transitions in the same state machine emit no in-model fact at all (their audit rows are created ad hoc in out-of-scope operations like `referrals/cancel.rb`), so the event coverage is inconsistent and the producer-side fact is not the source of truth.

**Why fizzy's version doesn't excuse this:** Fizzy's `Event#after_create` fan-out is excused because the producer records ONE generic fact and the callback dispatches to consumers resolved indirectly (polymorphic notifier, subscriber query) without naming them. Here the model itself names `KafkaProducer` and the metric, and only for a single transition — it is the hard-coded-consumer / partial-coverage anti-pattern fizzy's `track_event` + decoupled subscribers explicitly avoid.

**What good would look like:** Record a uniform past-tense fact for every transition (`referral_completed`/`blocked`/`cancelled`/`unblocked`) via a recorder concern, and let the Kafka publish and metrics be independent subscribers to that fact rather than inline calls inside the model's state machine.

## Controller examples

### Example 1: `V1::EventsController` — publishes a generic untyped `event_received` envelope, not a named domain fact (`app/controllers/v1/events_controller.rb:6-15`, `app/controllers/v1/events_controller.rb:19-36`)

```ruby
def create
  param! :event, Hash, required: true do |e|
    e.param! :topic, String, in: SUPPORTED_TOPICS, required: true
  end

  publish_event_to_kafka!
  head :accepted
end

private

def publish_event_to_kafka!
  validate_event!
  KafkaProducer.publish(topic, payload, new_integration.id)
end

def topic
  "event_received"
end
```

**Why this violates the principle:** Every inbound integration signal — customer/updated, order/updated, customer/deleted — is collapsed into a single opaque `event_received` topic whose name is present-tense and carries no business meaning; the actual domain fact is buried inside the payload's `event_topic` string. There is no named, past-tense domain event published, so consumers cannot subscribe to a specific fact; they must consume the firehose and re-parse it. The controller also hard-codes the Kafka transport inline. This is even inconsistent with smile-core's own idiomatic publisher, `Smile::PublishToKafka::Publisher`, which emits named past-tense topics (`<model>_created/_updated/_deleted/_touched`) that consumers can subscribe to per-fact.

**Why fizzy's version doesn't excuse this:** Fizzy's read-side event controllers (`ActivitiesController`) operate over a whitelist of explicit past-tense action names (`card_closed`, `comment_created`) — the event vocabulary is first-class and queryable. A generic `event_received` envelope with the real topic stuffed in the payload is the untyped/imperative-naming anti-pattern; fizzy never publishes a catch-all event, it publishes the specific past-tense fact.

**What good would look like:** Publish a specific, past-tense topic per supported event (e.g. `customer_updated_received` or, better, the resolved domain fact) so consumers subscribe to a named fact, and move the publish behind a domain publisher rather than a raw `KafkaProducer.publish` in the controller.

### Example 2: `Internal::Accounts::ClosureController` (and `Internal::AccountsController`) — audit facts named as imperative commands, not past-tense events (`app/controllers/internal/accounts/closure_controller.rb:44-59`, `app/controllers/internal/accounts_controller.rb:96,133,173,216`, `app/controllers/internal/base_controller.rb:49`, `app/lib/audit_logger/event.rb:19-21`)

```ruby
  def close_event(account)
    AuditLogger::Event.new(
      type: "CloseAccount",
      resource: account,
      context: "Internal Portal"
    )
  end

  def relaunch_event(account)
    AuditLogger::Event.new(
      type: "RelaunchAccount",
      resource: account,
      context: "Internal Portal",
      changes: @new_launch_date.present? ? {new_launch_date: @new_launch_date} : nil
    )
  end
```

**Why this violates the principle:** `AuditLogger` is smile-core's audit-trail realization of Domain Events: it records an immutable fact, attributed to an actor (`auth_context`) with a context, AFTER the operation has run in the success branch (the account HAS been closed / relaunched). A Domain Event must be a past-tense fact, but every business-significant audit type here is an imperative command-mood verb-noun: `CloseAccount`, `RelaunchAccount` (`closure_controller.rb:45,53`), `UpdateAccountOwner` (`accounts_controller.rb:173`), `ResetTrialEligibility` (`accounts_controller.rb:216`), and `Reinstall#{controller_name.classify}` synthesized in `base_controller.rb:49`. The recorded fact is named as the command that triggered it rather than the thing that happened (`AccountClosed` / `AccountRelaunched` / `OwnerUpdated`). `Event#message` even titleizes the type verbatim (`event.rb:19-21`), so the audit log literally reads "Close Account:" for an account that is already closed. This is the imperative/present-tense event-naming violation signal directly.

**Why fizzy's version doesn't excuse this:** Fizzy names every recorded fact in past tense without exception — `card_closed`, `card_reopened`, `card_published`, `triaged`, `assigned`, `board_changed` (`card/closeable.rb:31`, `card/triageable.rb:19`, `card/assignable.rb:26`); it never records a fact under the imperative command that caused it, so "CloseAccount" for an already-closed account is precisely the naming fizzy avoids.

**What good would look like:** Name the recorded facts in past tense for the thing that occurred — `AccountClosed`, `AccountRelaunched`, `AccountOwnerUpdated`, `TrialEligibilityReset`, `AppReinstalled` — so the audit trail reads as a log of facts ("Account closed: Internal Portal") rather than a log of commands.

## Job examples

### Example 1: `KafkaConsumerJobs::EventReceived::ProcessEventJob` — imperative dispatch over an untyped envelope (`app/jobs/kafka_consumer_jobs/event_received/process_event_job.rb:7-27`)

```ruby
def perform(message)
  message_hash = message.with_indifferent_access
  payload = message_hash[:payload]
  metadata = message_hash[:metadata]

  event = EventStruct.new(
    payload.dig(:channel, :id),
    payload[:event_topic],
    payload[:data],
    payload.dig(:new_integration, :id)
  )

  processor = begin
    Event::ProcessIt.build(event: event, auth_context: auth_context)
  rescue Smile::Error => e
    Rails.logger.warn("Failed to build a processor for event #{event.topic}", e)
    return
  end

  processor.run
end
```

**Why this violates the principle:** This is the consumer of the generic `event_received` topic, and it inherits the untyped-envelope problem: rather than reacting to a specific named past-tense fact, it reconstructs an ad hoc `EventStruct` from raw payload strings and imperatively builds-and-runs a processor (`Event::ProcessIt.build(...).run`). The "event" here is a mutable Struct (`EventStruct`, `app/models/event_struct.rb`) carrying a present-tense `topic`, not an immutable recorded fact; consumption is a single hard-coded processor invocation (keyed by `topic.parameterize.underscore.camelize`) rather than independent subscribers reacting to a typed event.

**Why fizzy's version doesn't excuse this:** Fizzy's consumers (`Event::WebhookDispatchJob`, `NotifyRecipientsJob`) receive a real immutable `Event` aggregate and resolve behaviour from the event's identity (polymorphic notifier, subscriber match on a past-tense action). Dispatching off a mutable string-keyed Struct rebuilt from a generic envelope is the imperative/untyped-event anti-pattern; fizzy never hand-builds a transient event Struct to drive a processor.

**What good would look like:** Consume specific named past-tense topics (or deserialize into an immutable `DomainEvent` like `app/lib/domain_event.rb` already provides) and let typed handlers subscribe, instead of rebuilding a mutable `EventStruct` from an opaque envelope and invoking one processor imperatively.

> Only one verified job-side violation exists for this topic. No additional examples were fabricated to reach three — padding was intentionally avoided. (Note: most idiomatic event jobs are *consumers* of an immutable fact stream, which fizzy demonstrates is the correct shape; the violation here is specifically that the consumed "event" is an untyped envelope rather than a typed fact.)

## Takeaways

- The recurring root defect is **a missing or mis-shaped immutable fact**: money-bearing transitions (`RewardFulfillment`) that record nothing, and an envelope (`event_received`) that records everything under one meaningless name — both make the event stream useless as a source of truth.
- **Producer-consumer coupling** shows up twice: `Referral` names its Kafka transport and metrics sink inline, and the operations layer (not the aggregate) is where reward events actually get published — the exact coupling fizzy's `Eventable` + decoupled `after_create` fan-out eliminates.
- **Naming matters**: `CloseAccount`/`RelaunchAccount` record a completed fact under the command that caused it; past-tense naming (`AccountClosed`) is what makes an audit log read as history rather than a queue of commands.
- smile-core already contains the right pattern in places (`Customer#create_state_change!`, `Smile::PublishToKafka::Publisher`'s named past-tense topics, `app/lib/domain_event.rb`), so each violation is a localized regression from the codebase's own idiom — not an absence of any good model to follow.

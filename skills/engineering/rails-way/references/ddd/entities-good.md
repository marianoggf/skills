# Entities — Good Examples (fizzy)

Entities are objects defined by a persistent identity that survives attribute and state changes, and that own meaningful domain behavior rather than acting as anemic data bags. In a Rails app the `ApplicationRecord` subclass is the natural home for entities: the primary key (here, UUIDs) supplies stable identity, and the strongest examples concentrate lifecycle transitions and invariants as named, intention-revealing methods on the record itself. This doc collects the fizzy classes that do this well, and then names the idiomatic-Rails baseline that the "bad" phase contrasts against.

## Criteria

- **Persistent identity:** the object is identified by a stable key (UUID PK, or a domain identifier like `Card#number`) that does not change as attributes/state mutate.
- **State + behavior together:** state transitions are expressed as domain methods on the entity, not as raw `update` calls scattered across callers.
- **Rich, intention-revealing behavior:** the entity owns transitions, invariants, and side effects (events, broadcasts, cascades) — it is more than CRUD.
- **Invariant enforcement:** the entity guards its own consistency (transactions, guard clauses, validations) so it cannot be left in a contradictory state.

## Model examples

### Example 1: `Card` (lifecycle owner)

`app/models/card.rb:54-94`, with transitions defined across its concerns.

```ruby
def to_param
  number.to_s
end

def move_to(new_board)
  transaction do
    card.update!(board: new_board)
    card.events.update_all(board_id: new_board.id)
    Event.where(eventable: card.comments).update_all(board_id: new_board.id)
  end
end

# ...
private
  def assign_number
    self.number ||= account.increment!(:cards_count).cards_count
  end
```

And the close/reopen transition in `app/models/card/closeable.rb:30-49`:

```ruby
def close(user: Current.user)
  unless closed?
    transaction do
      not_now&.destroy
      create_closure! user: user
      track_event :closed, creator: user
    end
  end
end
```

**Why this is a good example:** `Card` is the archetypal entity here. Its identity is a UUID primary key, plus a stable per-account `number` (`db/schema.rb:226,231`, unique on `[account_id, number]`) exposed as the URL identity via `to_param`. That number is assigned once at creation and never changes, while title, board, column, closure, and postponement state all churn around it. Crucially, every meaningful transition — `move_to`, `close`/`reopen`, `postpone`/`resume`, `triage_into`/`send_back_to_triage` — is a named method that wraps its multi-record changes in a transaction, emits a domain event (`track_event`), and enforces guards (`unless closed?`, board-membership checks). The behavior lives with the state, satisfying every criterion.

### Example 2: `Webhook::Delivery` (state machine with behavior)

`app/models/webhook/delivery.rb:18,36-49,62-68`

```ruby
enum :state, %w[ pending in_progress completed errored ].index_by(&:itself), default: :pending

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

def succeeded?
  completed? && response[:error].blank? && response[:code].between?(200, 299)
end
```

**Why this is a good example:** a `Webhook::Delivery` row is a single attempt with a persistent UUID identity. Its `state` enum moves `pending -> in_progress -> completed/errored` over the object's life, and `deliver` owns that whole transition: it flips state, performs the HTTP request, persists the result, records delinquency, and guarantees an `errored!` terminal state on any exception. Derived domain questions (`succeeded?`, `failed?`) interpret the persisted attributes rather than forcing callers to re-derive them. State and behavior are inseparable.

### Example 3: `Account` (aggregate-root entity)

`app/models/account.rb:23-50`

```ruby
class << self
  def create_with_owner(account:, owner:)
    create!(**account).tap do |account|
      account.users.create!(role: :system, name: "System")
      account.users.create!(**owner.with_defaults(role: :owner, verified_at: Time.current))
    end
  end
end

def system_user
  users.find_by!(role: :system)
end

def active?
  !cancelled? && !importing?
end
```

**Why this is a good example:** `Account` has a stable UUID identity plus a separately-assigned `external_account_id` (`assign_external_account_id`) used to derive its public `slug` — both fixed for life while users, boards, cards, and cancellation/import state evolve underneath. It owns construction invariants (an account is never valid without a system user and an owner — `create_with_owner`), and answers lifecycle questions (`active?`, `importing?`) from its own state. The `incinerate` method (`app/models/account/incineratable.rb`) is a real terminal transition with callbacks. This is an entity acting as an aggregate root.

> Honourable mentions in the same vein: `Identity` (`app/models/identity.rb`) owns `send_magic_link` and a `deactivate_users` destroy cascade; `Webhook` (`app/models/webhook.rb`) owns `activate`/`deactivate` plus URL-scheme validation; `MagicLink` (`app/models/magic_link.rb`) owns `consume` and code generation. All are genuine entities by the same criteria.

## Controller examples

Controllers are not where entity *behavior* lives — but the exemplary controllers in fizzy demonstrate the entity pattern from the consumer side: they resolve a record by its persistent identity and then delegate the transition to a single domain method, keeping the entity authoritative. The pattern of one nested controller per transition (`Cards::Closures`, `Cards::NotNows`, `Cards::Boards`, `Cards::Triages`) is itself evidence that the behavior is centralized on the entity.

### Example 1: `Cards::ClosuresController`

`app/controllers/cards/closures_controller.rb:4-23`

```ruby
def create
  capture_card_location
  @card.close
  refresh_stream_if_needed
  # ...
end

def destroy
  @card.reopen
  refresh_stream_after_reopen
  # ...
end
```

**Why this is a good example:** the controller does not touch `closure` rows, emit events, or destroy `not_now` itself — it calls `@card.close` / `@card.reopen` and lets the entity own the transaction, the event, and the cascade. The card is fetched by its stable identity (`find_by!(number:)`) before any state change. State stays with the entity; the controller only translates an HTTP verb into a domain verb.

### Example 2: `Cards::BoardsController`

`app/controllers/cards/boards_controller.rb:12-19`

```ruby
def update
  @card.move_to(@board)

  respond_to do |format|
    format.html { redirect_to @card }
    format.json { render "cards/show" }
  end
end
```

**Why this is a good example:** moving a card between boards is a multi-record operation (the card, its events, its comments' events) that must be atomic. The controller delegates the entire thing to `@card.move_to(@board)`, so the cross-record invariant is enforced inside the entity's transaction rather than reconstructed in the request handler. The card's identity is unchanged by the move; only its `board_id` attribute changes.

### Example 3: `Cards::TriagesController`

`app/controllers/cards/triages_controller.rb:4-21`

```ruby
def create
  column = @card.board.columns.find(params[:column_id])
  @card.triage_into(column)
  # ...
end

def destroy
  @card.send_back_to_triage
  # ...
end
```

**Why this is a good example:** the controller hands the column to `@card.triage_into(column)`, and the entity enforces the invariant ("The column must belong to the card board"), runs the transition in a transaction, and records the `triaged` event. The controller never reaches into `column_id =`. This is the consumer-side signature of a well-designed entity: callers express intent, the entity guarantees consistency.

> Also exemplary: `Boards::PublicationsController` (`@board.publish` / `@board.unpublish`) and `Account::CancellationsController` (`Current.account.cancel`) follow the identical delegate-to-entity-transition shape.

## Job examples

Jobs in fizzy are deliberately thin: each one deserializes an entity (by its persistent identity via GlobalID) and invokes a single rich domain method on it. This is the strongest possible evidence of entity-owned behavior — the asynchronous boundary carries an *identity reference*, re-loads the live entity, and trusts it to do the work.

### Example 1: `Webhook::DeliveryJob`

`app/jobs/webhook/delivery_job.rb`

```ruby
class Webhook::DeliveryJob < ApplicationJob
  queue_as :webhooks

  discard_on ActiveJob::DeserializationError

  def perform(delivery)
    delivery.deliver
  end
end
```

**Why this is a good example:** the job receives a `Webhook::Delivery` by GlobalID, re-loads it by identity, and calls `delivery.deliver`. All the state-machine logic (state transitions, HTTP, error handling) lives on the entity (Model Example 2); the job is just a scheduling shell. `discard_on ActiveJob::DeserializationError` makes the identity-resolution failure explicit — if the entity no longer exists, the work is meaningless.

### Example 2: `Account::IncinerateDueJob`

`app/jobs/account/incinerate_due_job.rb`

```ruby
def perform
  step :incineration do |step|
    Account.due_for_incineration.find_each do |account|
      account.incinerate
      step.checkpoint!
    end
  end
end
```

**Why this is a good example:** the job selects accounts by a domain scope and calls `account.incinerate` — the terminal lifecycle transition the `Account` entity owns (`Account::Incineratable#incinerate`, which runs callbacks and suppresses storage recording while destroying). Each account is acted on as an identity-bearing aggregate root; the job adds only batching and checkpointing.

### Example 3: `Card::CleanInaccessibleDataJob` / `Card::RemoveInaccessibleNotificationsJob`

`app/jobs/card/clean_inaccessible_data_job.rb`, `app/jobs/card/remove_inaccessible_notifications_job.rb`

```ruby
class Card::CleanInaccessibleDataJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(card)
    card.clean_inaccessible_data
  end
end
```

**Why this is a good example:** these jobs are spawned from `Card#handle_board_change` precisely because the card's identity persists across a board move while its accessibility implications must be reconciled asynchronously. The job re-loads the same `Card` by identity and delegates cleanup back to a method the entity owns. (`NotifyRecipientsJob`, `Storage::MaterializeJob`, `Storage::ReconcileJob`, `DataExportJob`, and `Notification::PushJob` all follow the same "deserialize entity, call one domain method" shape.)

## Idiomatic-Rails baseline

These idiomatic-Rails patterns are ACCEPTABLE realizations of the Entities concept and should not be flagged as bad in the contrast phase:

- An `ApplicationRecord` subclass whose UUID/integer primary key is its identity — this *is* the standard Rails entity; persistence and identity come for free.
- Using a stable domain identifier (e.g. `Card#number` via `to_param`) for public-facing identity while the PK stays internal.
- State transitions expressed as named instance methods (`close`, `postpone`, `publish`, `deliver`) that wrap multi-record writes in a transaction and emit events — even when implemented via callbacks and `enum`.
- Thin controllers/jobs that resolve a record by identity (`find`, `find_by!`, GlobalID deserialization) and delegate to one entity method.
- Lifecycle/derived predicates (`active?`, `closed?`, `succeeded?`) that interpret persisted attributes, and class-level factory methods that enforce construction invariants (`Account.create_with_owner`).
- Splitting an entity's behavior across `ActiveSupport::Concern` mixins (e.g. `Card::Closeable`, `Card::Postponable`) — still one entity, organized.

## Takeaways

- The best entities here (`Card`, `Webhook::Delivery`, `Account`) pair a stable identity (UUID PK, plus domain keys like `number`/`external_account_id`) with named transition methods that own their transactions, events, and invariants.
- Identity persistence is most visible at the async boundary: jobs carry a GlobalID reference, re-load the live entity, and call one rich method — they never re-implement the transition.
- The "one nested controller per transition" convention is a tell that behavior is centralized on the entity, not smeared across callers; controllers translate HTTP verbs into domain verbs.
- The Rails baseline (an `ActiveRecord` model with transition methods + transactions + events) is a perfectly good entity; the bad-phase contrast is the anemic variant where callers mutate raw attributes and reconstruct invariants outside the model.

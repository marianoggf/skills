# Entities & Use Cases — Good Examples (fizzy)

Clean Architecture's innermost circles are *Entities* (enterprise-wide business rules that don't know how they're invoked) and *Use Cases* (one application-specific operation each, taking plain data and returning plain data). In a Rails app the entity layer lives in the models/concerns and the "use case" is most often realized as a single intention-revealing domain method that a controller or job merely calls. fizzy is unusually disciplined here: ActiveRecord models carry the business rules (`close`, `triage_into`, `postpone`, `incinerate`), and controllers/jobs are thin shells that translate a request into one such call.

## Criteria

- Domain methods apply business rules without knowing HTTP, Turbo, or jobs exist (no `params`, `request`, `render`, or job classes referenced inside the rule).
- One operation per method/object — each public domain method represents a single application-specific intention.
- Inputs/outputs are POROs/domain objects (a `User`, a `Column`, a keyword arg), not framework objects (`params`, `request`).
- Business rules concentrate in the domain layer; controllers and jobs delegate rather than compute.
- The same domain method is reusable across delivery mechanisms (controller, job, console) unchanged.

## Model examples

Entities are the strongest fit in this codebase. Each card behavior is isolated in its own concern, exposes one verb-named operation, and wraps multi-step rules in a transaction while emitting domain events — all without any awareness of how it was triggered.

### Example 1: `Card::Closeable#close` / `#reopen`

`app/models/card/closeable.rb:31`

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

def reopen(user: Current.user)
  if closed?
    transaction do
      closure&.destroy
      track_event :reopened, creator: user
    end
  end
end
```

Why this is a good example: `close` encodes the enterprise rule "closing a card discards its postponement, records who closed it, and tracks a `closed` event" — atomically and idempotently (`unless closed?`). The input is a plain `User` (defaulting to `Current.user`), not `params`; there is no `render`, no HTTP status, no job reference. The exact same method is reusable from a controller, a console, or another model. This is a textbook single-operation use case expressed as a domain method.

### Example 2: `Card::Triageable#triage_into`

`app/models/card/triageable.rb:19`

```ruby
def triage_into(column)
  raise "The column must belong to the card board" unless board == column.board

  transaction do
    resume
    update! column: column
    track_event "triaged", particulars: { column: column.name }
  end
end
```

Why this is a good example: The business invariant — *a card may only be triaged into a column on its own board* — lives in the entity and is enforced before any state changes. The method takes a domain `Column` object (not a `column_id` string from the request) and orchestrates exactly one operation: resume the card, move it, record the event. The controller's only job is to look the `Column` up and hand it in; the rule itself is delivery-agnostic.

### Example 3: `Card::Postponable#postpone` / `#resume`

`app/models/card/postponable.rb:31`

```ruby
def postpone(user: Current.user, event_name: :postponed)
  transaction do
    send_back_to_triage(skip_event: true)
    reopen
    activity_spike&.destroy
    create_not_now!(user: user) unless postponed?
    track_event event_name, creator: user
  end
end

def resume
  transaction do
    reopen
    activity_spike&.destroy
    not_now&.destroy
  end
end
```

Why this is a good example: "Postponing" is a real enterprise rule that touches four sub-states (triage, closure, activity spike, not-now record) and must be atomic. It composes other entity operations (`send_back_to_triage`, `reopen`) rather than reaching into the database directly, and `auto_postpone` (line 27) reuses the very same logic with a different event name — demonstrating one operation, many callers. No framework type crosses the boundary: the only input is a `User`.

### Example 4: `Card::Assignable#toggle_assignment`

`app/models/card/assignable.rb:13`

```ruby
def toggle_assignment(user)
  assigned_to?(user) ? unassign(user) : assign(user)
end

private
  def assign(user)
    assignment = assignments.create assignee: user, assigner: Current.user

    if assignment.persisted?
      watch_by user
      track_event :assigned, assignee_ids: [ user.id ]
    end
  rescue ActiveRecord::RecordNotUnique
    # Already assigned
  end
```

Why this is a good example: The public surface is a single intention (`toggle_assignment(user)`) returning a plain boolean-ish result the caller can branch on, while the rules "assigning also makes the assignee watch the card" and "assigning emits an `assigned` event" are encapsulated privately. It accepts a `User` entity, handles the uniqueness race internally, and never mentions HTTP. The controller (Example below) just passes the looked-up user and reacts to the return value.

### Example 5: `Webhook::Triggerable#trigger`

`app/models/webhook/triggerable.rb:9`

```ruby
def trigger(event)
  deliveries.create!(event: event) unless account.cancelled?
end
```

Why this is a good example: A small but pure entity rule: *a webhook produces a delivery for an event unless its account is cancelled.* The input is a domain `Event`; the output is a created `Delivery`. The dispatching job (Job Example 2) iterates webhooks and calls `trigger` — the policy about *when not to deliver* lives in the entity, not in the job. This is the right concentration of business rules.

## Controller examples

Controllers here are exemplary precisely because they contain almost no business logic. Each action resolves request data into domain objects, invokes exactly one entity use case, and then only chooses a response representation.

### Example 1: `Cards::ClosuresController`

`app/controllers/cards/closures_controller.rb:4`

```ruby
def create
  capture_card_location
  @card.close
  refresh_stream_if_needed

  respond_to do |format|
    format.turbo_stream
    format.json { head :no_content }
  end
end

def destroy
  @card.reopen
  refresh_stream_after_reopen
  # ...respond_to...
end
```

Why this is a good example: The entire "close a card" use case is one line — `@card.close`. The controller knows nothing about closures, not-now records, or events; it owns only delivery concerns (stream refresh, response format). Closing via `POST /closures` and reopening via `DELETE` map cleanly to two distinct entity operations. The boundary is clean: request in, `respond_to` out, domain rule untouched by HTTP.

### Example 2: `Cards::TriagesController`

`app/controllers/cards/triages_controller.rb:4`

```ruby
def create
  column = @card.board.columns.find(params[:column_id])
  @card.triage_into(column)

  respond_to do |format|
    format.html { redirect_to @card }
    format.json { head :no_content }
  end
end
```

Why this is a good example: This is the canonical "translate request data into a domain object, then call the use case" shape. The controller converts the raw `params[:column_id]` into a `Column` entity and hands that to `triage_into`. The board-ownership invariant is *not* re-checked here — it lives in the entity — so the controller can't accidentally bypass it. One action, one use case, plain-object handoff.

### Example 3: `Cards::AssignmentsController#create`

`app/controllers/cards/assignments_controller.rb:10`

```ruby
def create
  if @card.toggle_assignment @board.users.active.find(params[:assignee_id])
    respond_to do |format|
      format.turbo_stream
      format.json { head :no_content }
    end
  else
    respond_to do |format|
      format.turbo_stream
      format.json { head :unprocessable_entity }
    end
  end
end
```

Why this is a good example: The controller looks up an active `User` and passes that entity to a single use case, then maps the use case's plain return value onto HTTP status codes (`:no_content` vs `:unprocessable_entity`). All the "watch on assign / emit event / ignore duplicates" logic stays in the model. The controller's responsibility is purely the request/response boundary — exactly what the use-case layer wants from its delivery mechanism.

> Note: `Cards::GoldnessesController` and `Cards::NotNowsController` follow the same pattern (`@card.gild` / `@card.postpone`), so the three above are representative rather than the only fits.

## Job examples

Jobs in fizzy are background *delivery mechanisms* for use cases, not homes for business rules. The strongest examples reduce to "select the relevant entities, then call one domain method per entity" — the job owns batching/queueing concerns and nothing else.

### Example 1: `Account::IncinerateDueJob`

`app/jobs/account/incinerate_due_job.rb:6`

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

Why this is a good example: The job knows *when* to run (queue, continuable checkpoints) and *which* accounts (`due_for_incineration`, a domain scope), but the *what* — `account.incinerate` — is a use case fully defined on the entity (`Account::Incineratable#incinerate`, `app/models/account/incineratable.rb:12`), including its callbacks and the storage-recording suppression rule. Swap the job for a rake task and the business operation is unchanged. The grace-period policy lives in the model's scope, not the job.

### Example 2: `Event::WebhookDispatchJob`

`app/jobs/event/webhook_dispatch_job.rb:10`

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

Why this is a good example: The selection of *which* webhooks fire (`active.triggered_by(event)`) is expressed as domain scopes, and the *delivery decision itself* (`unless account.cancelled?`) lives inside `Webhook#trigger` (Model Example 5). The job contributes only resumable batching. Input is a plain `Event` entity; the job calls one use case per webhook and holds no policy of its own.

### Example 3: `Mention::CreateJob` / `Card::ActivitySpike::DetectionJob` / `DeleteUnusedTagsJob`

`app/jobs/mention/create_job.rb:4`, `app/jobs/card/activity_spike/detection_job.rb:4`, `app/jobs/delete_unused_tags_job.rb:2`

```ruby
# Mention::CreateJob
def perform(record, mentioner:)
  record.create_mentions(mentioner:)
end

# Card::ActivitySpike::DetectionJob
def perform(card)
  card.detect_activity_spikes
end

# DeleteUnusedTagsJob
def perform
  Tag.unused.find_each { |tag| tag.destroy! }
end
```

Why this is a good example: Each of these is a one-line delegation to an entity use case. `create_mentions`, `detect_activity_spikes` (which itself defers to a `Card::ActivitySpike::Detector` service, `app/models/card/stallable.rb:28`), and the `Tag.unused` scope all live in the domain. The jobs accept plain entities/keyword args and add only the async wrapper plus `discard_on` retry policy. They are pure delivery shells around use cases.

## Idiomatic-Rails baseline

These idiomatic Rails patterns are treated as ACCEPTABLE realizations of "Entities & Use Cases" for this codebase, and are the yardstick the BAD phase contrasts against:

- **Business rules live on ActiveRecord models/concerns rather than separate `UseCase`/`Interactor`/`Command` PORO classes.** A verb-named domain method (`close`, `triage_into`, `postpone`) is the accepted "use case" unit. We do NOT require a dedicated service-object layer.
- **`Current.user` as an ambient default** (`def close(user: Current.user)`) is acceptable, because the operation still accepts an explicit `User` and works without the global when one is passed.
- **Controllers resolving `params` into domain objects** (`@card.board.columns.find(params[:column_id])`) before calling the use case is the correct place for that translation.
- **Models enqueue their own follow-up jobs via `after_*_commit` callbacks** (e.g. `after_update_commit :detect_activity_spikes_later` in `card/stallable.rb`) — the entity decides *that* async work is needed; the job is just the transport.
- **Domain operations emitting events via `track_event`** inside the same transaction is the accepted way to record enterprise-wide side effects without coupling to a delivery mechanism.
- **Multi-step rules wrapped in `transaction do ... end` on the model** is the accepted atomicity boundary for a use case.
- **Slim concerns that mix persistence (associations/scopes) and behavior** are acceptable; the dependency rule is considered satisfied as long as no HTTP/job/view types leak into the rule.

## Takeaways

- The cleanest realization of "use case" in this Rails app is a single, intention-revealing, transactional domain method on a focused concern — controllers and jobs that contain only one such call are the goal, not the exception.
- Inputs crossing into the domain are entities and keyword args (`User`, `Column`, `Event`), never `params` or `request`; that single discipline keeps the rules reusable across controller, job, and console.
- Invariants belong in the entity (`triage_into`'s board check, `trigger`'s cancellation check), so no delivery mechanism can bypass them — the controller physically cannot do the wrong thing.
- Jobs are delivery mechanisms: they own queueing, batching, and retry policy, and select entities via domain scopes, but they delegate the actual operation to a use-case method on the model.

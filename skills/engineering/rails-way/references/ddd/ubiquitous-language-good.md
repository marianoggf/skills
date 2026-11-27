# Ubiquitous Language — Good Examples (fizzy)

Ubiquitous Language is a shared vocabulary between developers and domain experts, used consistently in code, table names, and conversation. fizzy is unusually strong here: a product person looking at a Kanban board would recognize almost every class, column, scope, and route name. The domain's *verbs* (triage, gild, postpone, incinerate, reconcile) and *nouns* (Closure, Goldness, NotNow, ActivitySpike, Entropy) are first-class names rather than generic CRUD/technical terms.

## Criteria

- Domain-specific naming (business-meaningful classes/methods/columns) over generic/technical terms.
- Organization by business concept, not technical layer.
- Code reads like the domain a product person would recognize — verbs and nouns the team actually says out loud.
- Consistency: the same word means the same thing in the table, the model method, the scope, and the route.

## Model examples

### Example 1: `Card::Closeable` — "close/reopen" instead of a boolean flag (app/models/card/closeable.rb:1-49)

```ruby
module Card::Closeable
  extend ActiveSupport::Concern

  included do
    has_one :closure, dependent: :destroy

    scope :closed, -> { joins(:closure) }
    scope :open, -> { where.missing(:closure) }
    scope :closed_by, ->(users) { closed.where(closures: { user_id: Array(users) }) }
  end

  def closed?
    closure.present?
  end

  def close(user: Current.user)
    unless closed?
      transaction do
        not_now&.destroy
        create_closure! user: user
        track_event :closed, creator: user
      end
    end
  end
end
```

Why this is a good example: "Closing" a card is a real product action, and the domain models it as a first-class noun — a `Closure` record (who closed it, when) — rather than a `closed_at`/`closed: boolean` column on `cards`. The verbs `close`/`reopen` and the predicates `closed?`/`open?` mirror what a user does and says. `closed_by` returns the *person*, not an id. The vocabulary is consistent end-to-end: the `closures` table (db/schema.rb:243), the `closed`/`open` scopes, and the `Cards::ClosuresController` route all use the same word.

### Example 2: `Card::Golden` — "gild / ungild / golden" (app/models/card/golden.rb:1-22)

```ruby
module Card::Golden
  extend ActiveSupport::Concern

  included do
    has_one :goldness, dependent: :destroy, class_name: "Card::Goldness"

    scope :golden, -> { joins(:goldness) }
    scope :with_golden_first, -> { left_outer_joins(:goldness).prepend_order("card_goldnesses.id IS NULL").preload(:goldness) }
  end

  def golden?
    goldness.present?
  end

  def gild
    create_goldness! unless golden?
  end

  def ungild
    goldness&.destroy
  end
end
```

Why this is a good example: This is a product-coined metaphor ("golden cards" — the important ones) carried verbatim into code. The state is a `Goldness` model (table `card_goldnesses`, db/schema.rb:198), the predicate is `golden?`, and the actions are the deliberately whimsical-but-precise verbs `gild`/`ungild`. A generic codebase would have called this `important: boolean` with `mark_important`/`unmark_important`; fizzy instead preserves the exact word the team uses, so the code reads like the product.

### Example 3: `Card::Postponable` + `Card::NotNow` — postpone / resume / "not now" (app/models/card/postponable.rb:1-48)

```ruby
module Card::Postponable
  extend ActiveSupport::Concern

  included do
    has_one :not_now, dependent: :destroy, class_name: "Card::NotNow"

    scope :postponed, -> { open.published.joins(:not_now) }
    scope :active, -> { open.published.where.missing(:not_now) }
  end

  def postponed_by
    not_now&.user
  end

  def auto_postpone(**args)
    postpone(**args, event_name: :auto_postponed)
  end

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
    ...
  end
end
```

Why this is a good example: "Not now" is exactly how a user defers a card, and the domain promotes that phrase to a model class (`Card::NotNow`, table `card_not_nows`, db/schema.rb:207). The verbs `postpone`/`resume`/`auto_postpone` and the `active`/`postponed` scopes describe a card's lifecycle in product terms. Notice `active` is defined as "open, published, and not postponed" — a business definition, not a database column. The route (`Cards::NotNowsController`) and the drag-and-drop `columns/cards/drops/not_nows_controller.rb` reuse the same word.

> Honorable mentions in the same vein: `Card::Triageable` (`triage_into`, `send_back_to_triage`, `awaiting_triage?`; app/models/card/triageable.rb), `Card::Stallable` (`stalled?`, `ActivitySpike`, `STALLED_AFTER_LAST_SPIKE_PERIOD`; app/models/card/stallable.rb), `Account::Incineratable` (`incinerate`, `due_for_incineration`, `INCINERATION_GRACE_PERIOD`; app/models/account/incineratable.rb), `Account::Cancellable` (`cancel`/`reactivate`, `Cancellation`; app/models/account/cancellable.rb), and `Card::Assignable` (`assignee`/`assigner`, `toggle_assignment`; app/models/card/assignable.rb). The `Entropy` model (app/models/entropy.rb) even names the *concept of cards going stale* with the domain's word, "entropy", and exposes `auto_postpone_period`.

## Controller examples

### Example 1: `Cards::TriagesController` — triage as a resource (app/controllers/cards/triages_controller.rb:1-22)

```ruby
class Cards::TriagesController < ApplicationController
  include CardScoped

  def create
    column = @card.board.columns.find(params[:column_id])
    @card.triage_into(column)
    ...
  end

  def destroy
    @card.send_back_to_triage
    ...
  end
end
```

Why this is a good example: The HTTP resource is "a triage", a domain event, not a generic update to a `column_id` field. `create` means "triage this card into a column"; `destroy` means "send it back to triage". The controller is organized by the business concept (triaging) rather than by the technical operation (PATCH cards), and it delegates to the same-named model verb `triage_into`. Route, controller, and model all speak "triage".

### Example 2: `Cards::GoldnessesController` — gild/ungild over the wire (app/controllers/cards/goldnesses_controller.rb:1-21)

```ruby
class Cards::GoldnessesController < ApplicationController
  include CardScoped

  def create
    @card.gild
    ...
  end

  def destroy
    @card.ungild
    ...
  end
end
```

Why this is a good example: Marking a card golden is modeled as creating/destroying a `Goldness` resource, and the controller delegates directly to the domain verbs `gild`/`ungild`. The URL path, the controller name, the model, and the table (`card_goldnesses`) are the same word — there is zero translation between the layer a developer touches and the word a product person uses.

### Example 3: `Cards::SelfAssignmentsController` and `Cards::WatchesController` — domain actions, not flags (app/controllers/cards/self_assignments_controller.rb:1-17, app/controllers/cards/watches_controller.rb:1-25)

```ruby
class Cards::WatchesController < ApplicationController
  include CardScoped

  def create
    @card.watch_by Current.user
    ...
  end

  def destroy
    @card.unwatch_by Current.user
    ...
  end
end
```

Why this is a good example: "Watching" a card and "self-assigning" are distinct user intentions, so they get distinct resourceful controllers (`watches`, `self_assignments`) rather than being folded into a generic card update with a boolean param. The controller delegates to `watch_by`/`unwatch_by` and `toggle_assignment` — the exact verbs the models expose. The naming distinguishes self-assignment from general assignment (`Cards::AssignmentsController`), capturing a real product distinction in the route structure itself.

> Strong sibling controllers worth noting: `Cards::PublishesController` (`@card.publish`, with the drafted/published lifecycle), `Cards::NotNowsController` (`@card.postpone`), `Account::CancellationsController` (`Current.account.cancel`), and the drop controllers under `columns/cards/drops/` (`closures`, `not_nows`, `columns`) that model drag-and-drop targets as named domain resources.

## Job examples

### Example 1: `Account::IncinerateDueJob` — incinerate accounts past the grace period (app/jobs/account/incinerate_due_job.rb:1-14)

```ruby
class Account::IncinerateDueJob < ApplicationJob
  include ActiveJob::Continuable

  queue_as :incineration

  def perform
    step :incineration do |step|
      Account.due_for_incineration.find_each do |account|
        account.incinerate
        step.checkpoint!
      end
    end
  end
end
```

Why this is a good example: "Incineration" is the team's word for permanently destroying a cancelled account after its grace period, and it is used consistently as the job name, the queue name (`:incineration`), the step name, the scope (`Account.due_for_incineration`), and the model verb (`account.incinerate`). The job reads as the business rule it enforces: find accounts due for incineration and incinerate them.

### Example 2: `Card::ActivitySpike::DetectionJob` — detect activity spikes (app/jobs/card/activity_spike/detection_job.rb:1-8)

```ruby
class Card::ActivitySpike::DetectionJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(card)
    card.detect_activity_spikes
  end
end
```

Why this is a good example: "Activity spike" is a domain concept (bursts of activity that keep a card from being considered stalled), modeled as a `Card::ActivitySpike` record with its own `Detector`. The job is namespaced under the concept (`Card::ActivitySpike::`), named for the business action (`Detection`), and delegates to the matching model verb `detect_activity_spikes`. A product person reading the queue would understand exactly what this background work does.

### Example 3: `Notification::Bundle::DeliverAllJob` — deliver bundled notifications (app/jobs/notification/bundle/deliver_all_job.rb:1-9)

```ruby
class Notification::Bundle::DeliverAllJob < ApplicationJob
  queue_as :backend

  discard_on ActiveJob::DeserializationError

  def perform
    Notification::Bundle.deliver_all
  end
end
```

Why this is a good example: A "notification bundle" (table `notification_bundles`, db/schema.rb:389) is the product feature of grouping a user's notifications into a digest over a `starts_at`/`ends_at` window. The job is organized under the concept (`Notification::Bundle::`) and named for the domain verb `deliver_all`, which it delegates straight to the model. The hierarchy itself documents the feature.

> Other jobs that read like the domain: `Event::WebhookDispatchJob` (`Webhook.active.triggered_by(event)` then `webhook.trigger(event)`; app/jobs/event/webhook_dispatch_job.rb), `DeleteUnusedTagsJob` (`Tag.unused.find_each`; app/jobs/delete_unused_tags_job.rb), `Storage::ReconcileJob` (`owner.reconcile_storage`, with a `ReconcileAborted` domain error; app/jobs/storage/reconcile_job.rb), and `Board::CleanInaccessibleDataJob`.

## Idiomatic-Rails baseline

The following idiomatic Rails patterns are ACCEPTABLE for this topic — they are not violations of ubiquitous language, just the neutral Rails baseline against which the strong examples above stand out. The BAD phase should flag deviations *below* this line, not these:

- Standard Rails framework/infrastructure names that have no domain meaning: `ApplicationRecord`, `ApplicationController`, `ApplicationJob`, `Current`, Active Storage / Action Text tables (`active_storage_blobs`, `action_text_rich_texts`).
- Conventional Rails timestamp and counter columns: `created_at`, `updated_at`, `*_count` caches (e.g. `cards_count`).
- Standard RESTful controller actions (`index`/`show`/`create`/`update`/`destroy`) — acceptable *as long as* the resource being acted on is a domain noun. A resourceful `create` that means "open a Closure" is good; a generic `update` that flips an opaque flag is not.
- Join tables named by Rails convention (`taggings`, `assignees_filters`) — acceptable when the join itself carries a domain word (`Tagging`, `Assignment`).
- Polymorphic interface columns (`*_id`/`*_type`, `eventable_type`, `reactable_type`) and the `-able` concern naming (`Searchable`, `Eventable`) — idiomatic, and here they happen to also be domain-meaningful.
- Generic CRUD verbs (`create`, `update`, `destroy`) on a model are acceptable when no richer domain verb exists; they become a *smell* only when a real domain verb (close, gild, triage, postpone) is available and instead the code exposes a bare boolean setter or `update(status: ...)`.

## Takeaways

- fizzy consistently promotes domain *states* to first-class records (`Closure`, `Goldness`, `Card::NotNow`, `Card::ActivitySpike`) instead of boolean/enum columns, so the vocabulary survives in table names, associations, and scopes — not just in comments.
- The same word is used at every layer: table → model method → scope → controller → route → queue. "Triage", "gild", "postpone", and "incinerate" each appear unchanged across the stack, eliminating translation between developer-speak and product-speak.
- Even playful, team-specific coinages ("golden", "not now", "entropy", "incinerate") are preserved verbatim rather than sanitized into generic technical terms — the strongest signal that the code captures the language people actually speak.
- Controllers and jobs are organized by business concept (namespaced under `Card::ActivitySpike::`, `Notification::Bundle::`, `Cards::Triages`) rather than by technical layer, so the file tree itself reads as a map of the domain.

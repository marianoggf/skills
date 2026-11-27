# Aggregates — Good Examples (fizzy)

An Aggregate is a cluster of entities and value objects with a single root entity that enforces a consistency boundary: outside code only ever touches the root, internals are reached through it, lifecycle cascades from it, and other aggregates are referenced by ID rather than held as object graphs. In fizzy the `Card` is a textbook aggregate root — a small, well-bounded cluster (`Step`, `Comment`, `Closure`, `Assignment`, `Tagging`, `Watch`, `Pin`) created, mutated, and destroyed through the card — and `Account` is the larger tenant-root aggregate whose entire object graph cascades on a single lifecycle operation. This doc collects the strongest in-scope realizations across models, controllers, and jobs.

## Criteria

- **Small aggregate**: a root plus a minimal cluster of dependents, not a sprawling object graph.
- **Internals through the root**: dependents are created/modified/queried via the root's associations and intention-revealing methods (`close`, `toggle_tag_with`, `watch_by`), never reached directly from outside.
- **Cascading lifecycle**: `dependent: :destroy`/`:delete_all`/`:nullify` and transactional methods make the root own its parts' creation and deletion.
- **Other aggregates referenced by ID**: cross-aggregate links are `belongs_to`/`uuid` foreign keys (e.g. `creator_id`, `account_id`, `board_id`), not nested ownership.
- **Immediate consistency within, eventual between**: the root wraps multi-record changes in a `transaction`; cross-aggregate effects are pushed to background jobs (`perform_later`).

## Model examples

### Example 1: `Card` as aggregate root with a bounded dependent cluster

`app/models/card.rb:1-20`

```ruby
class Card < ApplicationRecord
  include Accessible, Assignable, Attachments, Broadcastable, Closeable, Colored, Commentable,
    Entropic, Eventable, Exportable, Golden, Mentions, Multistep, Pinnable, Postponable, Promptable,
    Readable, Searchable, Stallable, Statuses, Storage::Tracked, Taggable, Triageable, Watchable

  belongs_to :account, default: -> { board.account }
  belongs_to :board
  belongs_to :creator, class_name: "User", default: -> { Current.user }

  has_many :reactions, -> { order(:created_at) }, as: :reactable, dependent: :delete_all
  has_one_attached :image, dependent: :purge_later

  has_rich_text :description

  before_save :set_default_title, if: :published?
  before_create :assign_number

  after_save   -> { board.touch }, if: :published?
```

The dependent cluster is assembled across small concerns, each declaring one part of the aggregate with its lifecycle attached to the root:

```ruby
# app/models/card/multistep.rb
has_many :steps, dependent: :destroy
# app/models/card/commentable.rb
has_many :comments, dependent: :destroy
# app/models/card/closeable.rb
has_one :closure, dependent: :destroy
# app/models/card/assignable.rb
has_many :assignments, dependent: :delete_all
# app/models/card/taggable.rb
has_many :taggings, dependent: :destroy
# app/models/card/watchable.rb
has_many :watches, dependent: :destroy
# app/models/card/pinnable.rb
has_many :pins, dependent: :destroy
```

**Why this is a good example:** `Card` owns a small, cohesive cluster — steps, comments, closure, assignments, taggings, watches, pins, reactions — each declared `dependent: :destroy`/`:delete_all` so the parts share the root's lifecycle and cannot outlive it. Cross-aggregate links (`account`, `board`, `creator`) are held purely by ID via `belongs_to`, exactly the "reference other aggregates by identity" rule. The `Step`/`Comment`/`Closure` entities reciprocate with `belongs_to :card, touch: true` and `belongs_to :account, default: -> { card.account }`, so they derive their tenant from the root and re-stamp it on change — the cluster is self-contained and reached only through the card.

### Example 2: `Card#close` / `#reopen` — invariants enforced transactionally through the root

`app/models/card/closeable.rb:5` and `:31-49`

```ruby
has_one :closure, dependent: :destroy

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

**Why this is a good example:** Closing a card is an aggregate-level invariant ("a closed card has no `not_now` postponement and has exactly one closure"). The root method `close` enforces it inside a single `transaction` — destroying the `not_now` child, creating the `closure` child, and recording the event atomically — so the cluster is never observed half-closed. Callers never `Closure.create` directly; they ask the root to close itself. This is immediate consistency within the aggregate boundary, with the guard (`unless closed?`) making the operation idempotent.

### Example 3: `Card#toggle_tag_with` and `move_to` — multi-record writes routed through the root

`app/models/card/taggable.rb:9-23` and `app/models/card.rb:58-64`

```ruby
def toggle_tag_with(title)
  tag = account.tags.find_or_create_by!(title: title)

  transaction do
    if tagged_with?(tag)
      taggings.destroy_by tag: tag
    else
      taggings.create tag: tag
    end
  end
end

# card.rb
def move_to(new_board)
  transaction do
    card.update!(board: new_board)
    card.events.update_all(board_id: new_board.id)
    Event.where(eventable: card.comments).update_all(board_id: new_board.id)
  end
end
```

**Why this is a good example:** `toggle_tag_with` treats the `Tagging` join row as an internal part of the card aggregate — created and destroyed only through the root and wrapped in a transaction — while the `Tag` itself (a separately rooted aggregate, scoped to the account) is referenced by identity via `account.tags.find_or_create_by!`. `move_to` shows the root coordinating a consistency boundary that spans its own cluster: re-pointing the card and re-stamping its child comments' events atomically, so denormalized `board_id` columns stay consistent within the aggregate. Both are intention-revealing root methods rather than leaking association manipulation to callers.

## Controller examples

### Example 1: `Cards::StepsController` — child created and destroyed only through the root association

`app/controllers/cards/steps_controller.rb:12-18`, `:36-43`, `:49-51`

```ruby
def create
  @step = @card.steps.create!(step_params)
  # ...
end

def destroy
  @step.destroy!
  # ...
end

private
  def set_step
    @step = @card.steps.find(params[:id])
  end
```

Backed by `CardScoped` (`app/controllers/concerns/card_scoped.rb`):

```ruby
def set_card
  @card = Current.user.accessible_cards.find_by!(number: params[:card_id])
end
```

**Why this is a good example:** The controller never loads a `Step` globally — `set_step` scopes the lookup to `@card.steps`, and creation goes through `@card.steps.create!`. The aggregate root is the only entry point to its internals, so a step can never be addressed or mutated outside the card that owns it. The root itself is reached through the authorization-scoped `Current.user.accessible_cards`, keeping the whole interaction inside one consistency-and-permission boundary.

### Example 2: `Cards::ClosuresController` — mutating a child by telling the root to do it

`app/controllers/cards/closures_controller.rb:4-25`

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

**Why this is a good example:** A "closure" is a child entity, but the controller never touches the `Closure` table. It expresses intent against the root (`@card.close` / `@card.reopen`), delegating the transactional invariant (destroy `not_now`, create/destroy `closure`, emit event) to the aggregate. The controller's job is reduced to capturing UI location and refreshing the stream — all consistency lives behind the root method. This is the cleanest possible separation between the aggregate boundary and the delivery mechanism.

### Example 3: `Cards::TaggingsController` and `Cards::CommentsController` — root-mediated cluster access

`app/controllers/cards/taggings_controller.rb:10-18` and `app/controllers/cards/comments_controller.rb:13-15`, `:51-53`

```ruby
# taggings_controller.rb
def create
  @card.toggle_tag_with sanitized_tag_title_param
  # ...
end

# comments_controller.rb
def create
  @comment = @card.comments.create!(comment_params)
  # ...
end

def set_comment
  @comment = @card.comments.find(params[:id])
end
```

**Why this is a good example:** Both controllers reach cluster members exclusively through the `@card` root. `TaggingsController` doesn't even construct the join row — it calls the root's `toggle_tag_with`, which owns the find-or-create-tag-then-toggle-tagging invariant. `CommentsController` scopes every lookup to `@card.comments`, so a comment is only ever found within its owning card. The controllers stay thin precisely because the aggregate root absorbs the consistency rules.

## Job examples

### Example 1: `Account::IncinerateDueJob` — cascading destruction of the whole aggregate via the root

`app/jobs/account/incinerate_due_job.rb` and `app/models/account/incineratable.rb:12-16`

```ruby
# job
def perform
  step :incineration do |step|
    Account.due_for_incineration.find_each do |account|
      account.incinerate
      step.checkpoint!
    end
  end
end

# Account::Incineratable
def incinerate
  run_callbacks :incinerate do
    Storage::Entry.suppressing_recording { account.destroy }
  end
end
```

With `Account`'s ownership declared on the root (`app/models/account.rb:5-13`):

```ruby
has_many :users,   dependent: :destroy
has_many :boards,  dependent: :destroy
has_many :cards,   dependent: :destroy
has_many :columns, dependent: :destroy
# ...
```

**Why this is a good example:** The job never enumerates child tables. It calls one root method, `account.incinerate`, and the entire object graph — users, boards, cards, columns, tags, webhooks, exports — cascades through `dependent: :destroy` declared on the root. This is the aggregate's lifecycle boundary at its purest: destroying the root destroys the whole cluster, and the job's only responsibility is selecting which roots are due and checkpointing between them. Each account is processed independently (eventual consistency between tenants), while the destruction of one account's graph is atomic-by-cascade through its root. Strictly, a tenant-wide `Account` → users/boards/cards graph is a deletion-cascade convenience, not an Evans/Vernon consistency boundary — the true aggregates are the small clusters (`Card` + its children). The example stands for lifecycle ownership (`incinerate` cascades in one place), not for "make aggregates big".

### Example 2: `Card::CleanInaccessibleDataJob` — eventual consistency between aggregates, dispatched by the root

`app/jobs/card/clean_inaccessible_data_job.rb` and `app/models/card/accessible.rb:12-27`

```ruby
# job
def perform(card)
  card.clean_inaccessible_data
end

# Card::Accessible
def clean_inaccessible_data
  accessible_user_ids = board.accesses.pluck(:user_id)
  pins.where.not(user_id: accessible_user_ids).in_batches.destroy_all
  watches.where.not(user_id: accessible_user_ids).in_batches.destroy_all
end

private
  def clean_inaccessible_data_later
    Card::CleanInaccessibleDataJob.perform_later(self)
  end
```

Triggered from the root's lifecycle (`app/models/card.rb:75-85`):

```ruby
def handle_board_change
  # ... transactional in-aggregate changes ...
  remove_inaccessible_notifications_later
  clean_inaccessible_data_later
end
```

**Why this is a good example:** When a card moves between boards, the in-aggregate changes (resetting the column, granting access, emitting the event) happen synchronously in a transaction, but the cleanup that depends on the *other* aggregate (the board's access list) is deferred to a job. The job receives the root and calls `card.clean_inaccessible_data`, which prunes the card's own `pins` and `watches` (cluster members) based on data referenced by ID from the `board`/`Access` aggregate. This is the canonical "immediate consistency within, eventual consistency between aggregates" split, with the root owning both halves.

### Example 3: `Board::CleanInaccessibleDataJob` and `DataExportJob` — one root, one method, work delegated to the aggregate

`app/jobs/board/clean_inaccessible_data_job.rb` and `app/jobs/data_export_job.rb`

```ruby
# Board::CleanInaccessibleDataJob
def perform(user, board)
  board.clean_inaccessible_data_for(user)
end

# DataExportJob
def perform(export)
  export.build
end
```

**Why this is a good example:** Both jobs are deliberately empty of domain logic — they take an aggregate root (a `Board`, or an `Account::Export` root) and invoke a single intention-revealing method on it. The `Board` job passes a `User` (another aggregate) by reference so the board can prune the dependent data it owns for that user; the consistency rules stay inside the root. `DataExportJob` hands the entire export-building workflow to `export.build`, keeping the job a thin async trigger and the aggregate the sole owner of its internal state transitions. This is the idiomatic Rails realization of "operations on an aggregate are expressed as methods on its root."

## Idiomatic-Rails baseline

These idiomatic Rails patterns are treated as ACCEPTABLE realizations of Aggregates in this codebase, and form the contrast yardstick for the BAD phase:

- A root model owning its parts with `has_many`/`has_one ... dependent: :destroy | :delete_all | :nullify`, so lifecycle cascades from the root.
- Cross-aggregate links expressed as `belongs_to`/foreign-key columns (`*_id`) rather than nested object ownership — referencing other aggregates by identity.
- Child models scoping their tenant/parent from the root, e.g. `belongs_to :account, default: -> { card.account }` and `belongs_to :card, touch: true`.
- Multi-record mutations wrapped in `transaction do ... end` inside an intention-revealing root method (`close`, `move_to`, `toggle_tag_with`).
- Controllers reaching children only through the root's association (`@card.steps`, `@card.comments`), and scoping the root through an authorization finder (`Current.user.accessible_cards`).
- Background jobs that receive an aggregate root and call a single method on it (`account.incinerate`, `export.build`), deferring cross-aggregate effects via `perform_later`.
- Concerns (`Card::Closeable`, `Card::Taggable`) that bundle one slice of a part's behavior onto the root, keeping the aggregate's surface area cohesive without a separate orchestration object.
- For roots referenced by high-volume data (an `Account` or `Reward` with millions of associated rows), `dependent: :destroy`/`:delete_all` is not an option — it opens one unbounded transaction the database can never complete. Soft-delete (`acts_as_paranoid`) plus batched, externally-executed teardown is the correct realization of cascading lifecycle at that scale, and it honors the aggregate rule as long as the *root owns the trigger* through one intention-revealing method (`Account#delete_associated_data` enqueuing the batched task series) — callers still say "destroy this root" and never enumerate child tables themselves. Judge teardown by trigger ownership, not by the mechanics.

## Takeaways

- `Card` is the standout aggregate: a small, bounded cluster (steps, comments, closure, assignments, taggings, watches, pins) reached only through root methods, with every other aggregate (`account`, `board`, `creator`, `tag`) referenced purely by ID.
- The consistency boundary is enforced where DDD expects it — root methods wrap in-cluster changes in a `transaction` (`close`, `move_to`, `toggle_tag_with`), so the aggregate is never observed in a half-applied state.
- The "immediate within / eventual between" rule is visible in `handle_board_change`: in-aggregate edits are synchronous and transactional, while effects depending on a sibling aggregate (board access) are pushed to `Card::CleanInaccessibleDataJob`.
- Lifecycle ownership cascades cleanly: `Account::IncinerateDueJob` destroys an entire tenant graph through one `account.incinerate` call backed by `dependent: :destroy`, and thin jobs/controllers consistently delegate to a single root method rather than touching child tables directly.

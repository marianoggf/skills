# Component Principles — Good Examples (fizzy)

Component Principles are about cohesion (REP/CCP/CRP — what belongs in a unit) and coupling (ADP/SDP/SAP — how units depend on each other). In a Rails monolith there are no compiled deliverables, so the "component" is read as a **namespace / module / concern** boundary: a `Card::*` directory, a `Search::*` model family, a `Cards::*` controller suite. fizzy is unusually disciplined here — capability is grouped into single-responsibility concerns and namespaced models, and the dependency direction consistently flows from volatile, per-aggregate code toward small stable abstractions.

## Criteria

- **CCP (Common Closure):** things that change for the same reason live together; one concern/namespace = one axis of change.
- **CRP (Common Reuse):** a unit exposes a tight set of capabilities that are used together; consumers don't drag in things they don't use.
- **REP (Reuse/Release Equivalence):** the reusable unit is the granule of release — a self-contained concern with a documented contract.
- **ADP (Acyclic Dependencies):** the module dependency graph has no cycles; namespaces depend downward, not back on themselves.
- **SDP (Stable Dependencies):** volatile modules depend toward stable ones (concrete aggregate code → small generic abstraction, never the reverse).
- **SAP (Stable Abstractions):** the most-depended-on modules are abstract (interface-like concerns with documented "implement these" contracts), so they can be stable without being rigid.

## Model examples

### Example 1: `Card` as a composition of single-axis concerns

`app/models/card.rb:1-4`

```ruby
class Card < ApplicationRecord
  include Accessible, Assignable, Attachments, Broadcastable, Closeable, Colored, Commentable,
    Entropic, Eventable, Exportable, Golden, Mentions, Multistep, Pinnable, Postponable, Promptable,
    Readable, Searchable, Stallable, Statuses, Storage::Tracked, Taggable, Triageable, Watchable
```

The `Card` aggregate is decomposed into ~24 concerns under `app/models/card/`, each one a single capability. `Card::Closeable` (`app/models/card/closeable.rb:1-49`) owns *everything* about closing — the `closure` association, the `closed`/`open` scopes, and the `close`/`reopen` state transitions:

```ruby
module Card::Closeable
  extend ActiveSupport::Concern

  included do
    has_one :closure, dependent: :destroy
    scope :closed, -> { joins(:closure) }
    scope :open, -> { where.missing(:closure) }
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
```

**Why this is a good example:** This is CCP applied to a single model. Everything that changes when "closing a card" changes — the column, the scopes, the transition logic, the event — lives in one file; touching close behavior never means editing `card.rb` or any sibling concern. Each concern also satisfies CRP: a reader of `Closeable` gets the close vocabulary and nothing about tagging or assignment. The base class stays a thin manifest of which capabilities compose the aggregate.

### Example 2: Two-layer `Eventable` — stable abstraction + volatile adapter

`app/models/concerns/eventable.rb:1-25` and `app/models/card/eventable.rb:1-38`

```ruby
# app/models/concerns/eventable.rb  (the STABLE, generic unit)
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
  def event_was_created(event); end          # extension hook
  private
    def should_track_event? = true            # overridable policy
end
```

```ruby
# app/models/card/eventable.rb  (the VOLATILE, card-specific adapter)
module Card::Eventable
  extend ActiveSupport::Concern
  include ::Eventable
  def event_was_created(event)
    transaction do
      create_system_comment_for(event)
      touch_last_active_at unless was_just_published?
    end
  end
  private
    def should_track_event? = published?      # cards only track when published
end
```

**Why this is a good example:** Clean SDP and SAP. The generic `::Eventable` is the stable, depended-on unit — it defines the contract (`event_was_created`, `should_track_event?`) and the persistence mechanics. The per-aggregate `Card::Eventable` is the volatile unit and it depends *toward* the abstraction (`include ::Eventable`), overriding only the hooks. The arrow never points the other way: `::Eventable` knows nothing about cards, comments, or "published". That is exactly "abstract = stable, concrete = volatile, depend toward stable."

### Example 3: `Search::Record` family — a cohesive, self-releasing namespace

`app/models/search/record.rb:1-23` (siblings: `Search::Query`, `Search::Result`, `Search::Stemmer`, `Search::Highlighter`)

```ruby
class Search::Record < ApplicationRecord
  include const_get(connection.adapter_name)   # adapter-specific FTS module
  belongs_to :searchable, polymorphic: true
  belongs_to :card

  class << self
    def upsert!(attributes) ... end
    def card_join = "INNER JOIN #{table_name} ON #{table_name}.card_id = cards.id"
  end

  scope :for_query, ->(query, user:) do
    query = Search::Query.wrap(query)
    if query.valid? && user.board_ids.any?
      matching(query.to_s, user.account_id).where(account_id: user.account_id, board_id: user.board_ids)
    else
      none
    end
  end
end
```

**Why this is a good example:** The entire search capability — the index row (`Record`), the query value object (`Query`), the rendered hit (`Result`), tokenization (`Stemmer`, `Highlighter`) — is grouped under one `Search::` namespace that backs the `search_records` table (`db/schema.rb`). It is a REP/CRP unit: callers that need search use these classes together, and `Search::Record.for(account_id)` is the single entry point. Adapter volatility (MySQL vs SQLite full-text) is isolated to `include const_get(connection.adapter_name)` — the rest of the namespace depends on a stable internal interface, not on a specific database. Note the dependency direction: `Card::Searchable` depends on `Search::Record`; `Search::Record` has no compile-time knowledge of `Card` (it reaches cards only polymorphically), keeping the graph acyclic.

## Controller examples

### Example 1: `Cards::*` — one controller per card sub-resource

`app/controllers/cards/closures_controller.rb:1-23`

```ruby
class Cards::ClosuresController < ApplicationController
  include CardScoped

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
    ...
  end
end
```

**Why this is a good example:** The `Cards::` namespace (~19 controllers: closures, triages, assignments, pins, watches, readings, reactions, taggings, steps…) follows CCP: each card capability that changes for its own reason gets its own controller, mirroring the `Card::*` concern that implements it (`ClosuresController` ↔ `Card::Closeable`). Changing close UX touches exactly one controller. This also avoids the "fat resource controller" anti-pattern — there is no `CardsController#close`, `#triage`, `#pin` grab-bag. The controller layer's namespace boundaries track the model layer's, so the two change together.

### Example 2: `CardScoped` — shared, stable loading/authorization unit

`app/controllers/concerns/card_scoped.rb:1-31`

```ruby
module CardScoped
  extend ActiveSupport::Concern
  included do
    before_action :set_card, :set_board
  end
  private
    def set_card
      @card = Current.user.accessible_cards.find_by!(number: params[:card_id])
    end
    def set_board = @board = @card.board
    def refresh_stream_if_needed
      if @was_in_stream
        set_page_and_extract_portion_from @board.cards.awaiting_triage.latest.with_golden_first.preloaded
      end
    end
end
```

**Why this is a good example:** SDP at the controller layer. The 19 volatile `Cards::*` controllers all depend *toward* this one small, stable concern for record loading, scoping (`accessible_cards` enforces authorization), and the shared turbo-stream refresh helpers. The dependency is one-directional — `CardScoped` knows nothing about closures or triages. It is the stable hub the leaf controllers point at, so common-reuse helpers (CRP) live in exactly one place instead of being copy-pasted across the suite.

### Example 3: Deep namespacing follows the URL/aggregate hierarchy

`app/controllers/boards/columns/cards_controller.rb` and `app/controllers/columns/cards/drops/` and `app/controllers/events/day_timeline/columns_controller.rb`

```text
boards/columns_controller.rb
boards/columns/cards_controller.rb
boards/columns/closeds_controller.rb
boards/columns/not_nows_controller.rb
boards/columns/streams_controller.rb
columns/cards/drops/...
events/day_timeline/columns_controller.rb
```

**Why this is a good example:** The controller tree is namespaced to match resource containment (board → column → cards → drops). Cohesion is by *position in the domain hierarchy*, so a feature touching "cards within a column on a board" has an obvious, single home, and the dependency direction follows nesting (the deeper controller scopes through its parent, never the reverse). This keeps the graph acyclic and makes the namespace itself the documentation of which capabilities belong together.

## Job examples

### Example 1: Namespaced jobs as thin delegators to their owning model

`app/jobs/card/clean_inaccessible_data_job.rb:1-7`, `app/jobs/storage/materialize_job.rb:1-10`, `app/jobs/mention/create_job.rb:1-7`

```ruby
class Card::CleanInaccessibleDataJob < ApplicationJob
  discard_on ActiveJob::DeserializationError
  def perform(card)
    card.clean_inaccessible_data
  end
end
```

```ruby
class Storage::MaterializeJob < ApplicationJob
  queue_as :backend
  limits_concurrency to: 1, key: ->(owner) { owner }
  discard_on ActiveJob::DeserializationError
  def perform(owner) = owner.materialize_storage
end
```

**Why this is a good example:** Jobs are namespaced to the aggregate they serve (`Card::`, `Storage::`, `Mention::`, `Notification::`, `Event::`, `Webhook::`), so the async unit lives next to the capability that triggers it (CCP). Each job carries only async concerns — queue, concurrency, retry/discard policy — and delegates the *what* back to the domain model (`owner.materialize_storage`). That is correct SDP: the job depends on the model's stable method, not the model on the job's internals. Business logic stays out of the job class, so changing the logic never means re-reading the job.

### Example 2: `Notification::PushJob` + `Notification::Pushable` — cohesive push family

`app/jobs/notification/push_job.rb:1-5` and `app/models/notification/pushable.rb:26-33`

```ruby
# app/jobs/notification/push_job.rb
class Notification::PushJob < ApplicationJob
  def perform(notification) = notification.push
end
```

```ruby
# app/models/notification/pushable.rb
def push_later
  Notification::PushJob.perform_later(self)
end

def push
  return unless pushable?
  self.class.push_targets.each { |target| push_to(target) }
end
```

**Why this is a good example:** The push capability is one cohesive cluster under the `Notification::` namespace: the `Pushable` concern owns the registry (`register_push_target`), the policy (`pushable?`), and enqueue (`push_later`); the `PushJob` is the async boundary; `Notification::PushTarget::*` are the pluggable sinks. New delivery channels are added by registering a target, not by editing the job — so the stable units (job, concern) stay closed while the volatile units (targets) are open for extension. The dependency flows job → `notification.push` → registered targets, with no back-edge, satisfying ADP.

### Example 3: `Event::WebhookDispatchJob` — capability grouped with its trigger

`app/jobs/event/webhook_dispatch_job.rb:1-18`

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

**Why this is a good example:** The job lives in `Event::` because an event firing is what *triggers* dispatch (it changes together with event semantics — CCP), while the per-delivery mechanics live one level down in `Webhook::DeliveryJob` (`app/jobs/webhook/delivery_job.rb`) which just calls `delivery.deliver`. The dispatch job depends on stable model interfaces (`Webhook.active.triggered_by`, `webhook.trigger`) and owns only orchestration concerns (queue, resumable cursor via `Continuable`). Volatile webhook-delivery logic sits behind `webhook.trigger`, so the dependency arrow points from the job toward the stable model API — and the `Event → Webhook` namespace dependency is one-directional.

> The `AccountTenanted` job concern (`app/jobs/concerns/account_tenanted.rb`), `prepend`-ed into `ApplicationJob`, is a fourth genuine fit worth noting: it is the single stable unit that every job depends on for account-scoping. Cross-cutting tenancy lives in one place and all jobs depend toward it (SDP), rather than each job re-implementing `Current.with_account`.

## Idiomatic-Rails baseline

These idiomatic Rails patterns are treated as **acceptable** for this topic — they are not violations of Component Principles, and the BAD phase should not flag them merely for being conventional Rails:

- **Models enqueue their own jobs via `after_*_commit` callbacks** (e.g. `Searchable` enqueues index updates; `Notification::Pushable#push_later`). The model→job direction is the expected coupling.
- **`ApplicationRecord` / `ApplicationController` / `ApplicationJob` as the shared stable base.** Every unit depending on the framework base class is fine — that is the intended stable dependency.
- **`ActiveSupport::Concern` as the module/component mechanism.** Cohesion expressed as concerns (rather than separate gems/engines) is the idiomatic granule of reuse in a monolith.
- **Thin sub-resource controllers (`Cards::ClosuresController`) over RESTful routes** delegating to a model method — the normal way Rails expresses one-capability-per-controller cohesion.
- **Polymorphic associations (`eventable`, `searchable`, `source`) to invert dependency direction** so a generic unit (`Event`, `Search::Record`, `Notification`) doesn't hard-depend on each concrete owner.
- **`Current` attributes for request/account context** read inside models/jobs. This is an accepted ambient dependency in this codebase, not a coupling smell, *provided* it flows one way.

## Takeaways

- The strongest realization of Component Principles here is the **two-layer concern pattern**: a small generic abstraction (`::Eventable`, `::Searchable`, `Storage::Tracked`) that is stable and documented, plus per-aggregate adapters (`Card::Eventable`, `Card::Searchable`) that depend *toward* it — clean SDP + SAP without any framework ceremony.
- **Namespacing is used as the component boundary** consistently across all three layers: `Card::*` concerns, `Cards::*` controllers, and `Card::*`/`Storage::*`/`Notification::*` jobs line up so that things changing for the same reason sit together (CCP) and the dependency graph stays acyclic (ADP).
- **Jobs are deliberately thin**: queue/retry/concurrency policy in the job, business logic delegated back to the owning model. This keeps the volatile-logic unit and the stable-async-boundary unit separable and one-directionally coupled.
- The contrast yardstick for the BAD phase is **direction and cohesion**, not the use of callbacks or concerns themselves: look for cycles (model ↔ job ↔ model), grab-bag modules that change for many reasons, or stable units reaching back into volatile concretes.

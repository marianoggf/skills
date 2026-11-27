# Strategic Design & Distillation — Good Examples (fizzy)

Strategic Design asks where a team should *concentrate* its modeling effort: the Core Domain (the differentiator) gets the deepest, most expressive model; Supporting subdomains exist to enable the core; Generic subdomains are kept standard and off-the-shelf. fizzy is unusually disciplined here — the **Card lifecycle** (triage, postpone/"not now", auto-postpone via *entropy*, stall detection, gilding) is modeled with conspicuous depth, while authentication, attachments, and search are kept deliberately thin or delegated to libraries. The clearest single signal is structural: `app/models/card/` holds ~28 files, whereas `Session` is three lines.

## Criteria

- A clearly identifiable **Core Domain** modeled with the most depth (richest vocabulary, most behavior, most satellite tables).
- **Supporting subdomains** that exist primarily to enable the core (entropy config, columns, events/notifications, webhooks).
- **Generic subdomains** kept standard / off-the-shelf (auth, passkeys, sessions, Active Storage).
- Modeling depth **correlates with strategic importance** — effort is spent where it differentiates the product, not spread evenly.

## Model examples

### Example 1: The Card lifecycle as the Core Domain — `app/models/card.rb:1`

```ruby
class Card < ApplicationRecord
  include Accessible, Assignable, Attachments, Broadcastable, Closeable, Colored, Commentable,
    Entropic, Eventable, Exportable, Golden, Mentions, Multistep, Pinnable, Postponable, Promptable,
    Readable, Searchable, Stallable, Statuses, Storage::Tracked, Taggable, Triageable, Watchable
```

The single `Card` aggregate composes **22 concerns**, each a distinct facet of the product's value proposition: `Triageable`, `Postponable`, `Entropic`, `Stallable`, `Golden`, `Closeable`. The `scope :preloaded` (line 26) enumerates the satellites a card carries — `closure`, `goldness`, `activity_spike`, `not_now`, `board: [:entropy]` — every one of which is its own table in `db/schema.rb` (`closures`, `card_goldnesses`, `card_activity_spikes`, `card_not_nows`, `entropies`).

**Why this is a good example:** This is the textbook signature of a Core Domain: the concept the business competes on receives an order of magnitude more modeling than anything else in the system. The breadth of concerns, the dedicated satellite tables, and the rich `indexed_by` vocabulary (`stalled`, `postponing_soon`, `maybe`, `not_now`, `golden`) show effort concentrated exactly where fizzy differentiates — opinionated, time-aware Kanban — rather than spread evenly across the schema.

### Example 2: "Entropy" — a domain-invented concept given a first-class model — `app/models/entropy.rb:1`

```ruby
class Entropy < ApplicationRecord
  DEFAULT_AUTO_POSTPONE_PERIOD_IN_DAYS = 30
  AUTO_POSTPONE_PERIODS_IN_DAYS = [ 3, 7, 30, 90, 365, 11 ].freeze
  AUTO_POSTPONE_PERIODS_IN_SECONDS = AUTO_POSTPONE_PERIODS_IN_DAYS.map { |n| n.day.in_seconds }.freeze

  belongs_to :container, polymorphic: true
  validates :auto_postpone_period, inclusion: { in: AUTO_POSTPONE_PERIODS_IN_SECONDS }

  private
    def default_auto_postpone_period_in_days
      if container.is_a?(Board)
        container.account.entropy.auto_postpone_period_in_days
      else
        DEFAULT_AUTO_POSTPONE_PERIOD_IN_DAYS
      end
    end
end
```

`Entropy` is not a generic CRUD entity — it is a *coined* domain term for "how quickly idle cards decay toward auto-postponement," modeled as a polymorphic config that cascades Account → Board → Card. The fallback logic encodes a real business rule (a board inherits its account's entropy when unset).

**Why this is a good example:** Inventing a named model for a concept that has no off-the-shelf equivalent is the hallmark of deep Core-Domain modeling. fizzy spends design effort building vocabulary (`entropic?`, `auto_postpone_period`, the cascade) that mirrors how the team *thinks* about card decay, rather than reusing a generic "settings" bag. The depth here directly supports the differentiating feature.

### Example 3: Generic & supporting models kept deliberately shallow — `app/models/session.rb:1`, `app/models/magic_link.rb:1`

```ruby
# app/models/session.rb  — Generic subdomain (authentication)
class Session < ApplicationRecord
  belongs_to :identity
end
```

```ruby
# app/models/magic_link.rb — Generic subdomain, standard one-time-code pattern
class MagicLink < ApplicationRecord
  CODE_LENGTH = 6
  EXPIRATION_TIME = 15.minutes
  scope :active, -> { where(expires_at: Time.current...) }
  def self.consume(code) = active.find_by(code: Code.sanitize(code))&.consume
  def self.cleanup = stale.delete_all
end
```

Authentication is a Generic subdomain: `Session` is three lines, `MagicLink` is a textbook expiring-code with `consume`/`cleanup`, and passkeys are delegated to the `ActionPack::Passkey` library (see Controller Example 3). There is no invented vocabulary, no satellite tables, no lifecycle.

**Why this is a good example:** The *contrast* is the point. fizzy refuses to over-engineer the generic parts — auth, sessions, and one-time codes stay standard and small — which is precisely what frees modeling budget for the Card core. Distillation is visible as an explicit allocation choice: shallow where it doesn't differentiate, deep where it does. (`MagicLink` is cited in entities-good.md for owning `consume` — rich for its size; here it illustrates that its total footprint stays deliberately small. Depth-per-concept and overall thinness are compatible.)

## Controller examples

### Example 1: A controller per Card-lifecycle verb — `app/controllers/cards/triages_controller.rb:1`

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
  end
end
```

The Card core gets ~20 dedicated controllers under `app/controllers/cards/` — `triages`, `not_nows`, `goldnesses`, `closures`, `publishes`, `pins`, `watches`, `assignments`, and more. Each maps a *domain verb* (`triage_into`, `send_back_to_triage`) onto a thin REST resource and delegates straight to the aggregate.

**Why this is a good example:** Splintering the core into one controller per lifecycle transition is investment of structural effort proportional to strategic importance — every card behavior gets a named, first-class HTTP surface. The controllers stay thin because the *depth lives in the model*; the controller layer's job is just to expose the rich domain vocabulary.

### Example 2: Supporting subdomain config gets a focused controller — `app/controllers/boards/entropies_controller.rb:1`

```ruby
class Boards::EntropiesController < ApplicationController
  wrap_parameters :board, include: [ :auto_postpone_period_in_days ]
  include BoardScoped
  before_action :ensure_permission_to_admin_board

  def update
    @board.update!(entropy_params)
    respond_to do |format|
      format.turbo_stream
      format.json { render "boards/show", status: :ok }
    end
  rescue ActiveRecord::RecordInvalid
    head :unprocessable_entity
  end
end
```

Entropy configuration — a Supporting subdomain that *enables* the core auto-postpone feature — gets its own admin-gated controller scoped under the board, rather than being folded anonymously into a generic board-settings update.

**Why this is a good example:** Supporting subdomains earn their own surface when they directly enable the core. Entropy is not the differentiator itself, but it tunes the behavior that is, so it gets a dedicated, permission-guarded endpoint — a level of attention deliberately *not* given to generic concerns.

### Example 3: Generic auth delegated to a library — `app/controllers/sessions/passkeys_controller.rb:1`

```ruby
class Sessions::PasskeysController < ApplicationController
  include ActionPack::Passkey::Request

  disallow_account_scope
  require_unauthenticated_access
  rate_limit to: 10, within: 3.minutes, only: :create, with: :rate_limit_exceeded

  def create
    if credential = ActionPack::Passkey.authenticate(passkey_authentication_params)
      start_new_session_for credential.holder
      ...
    end
  end
end
```

WebAuthn/passkey authentication is handled by the off-the-shelf `ActionPack::Passkey` mixin and helper; the controller only wires the library to fizzy's session creation and applies a standard rate limit.

**Why this is a good example:** This is "buy/borrow, don't build" applied to a Generic subdomain. Authentication is hard but undifferentiated, so fizzy leans on a library and writes almost no domain logic — the opposite of the bespoke, multi-file treatment the Card core receives. The asymmetry is the strategic-design decision made visible.

## Job examples

### Example 1: The core auto-postpone routine — `app/models/card/entropic.rb:24` + `config/recurring.yml`

```ruby
# Card::Entropic.auto_postpone_all_due — invoked hourly by config/recurring.yml:
#   auto_postpone_all_due:
#     command: "Card.auto_postpone_all_due"
#     schedule: every hour at minute 50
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

The scheduled engine behind the product's signature behavior — idle cards automatically decaying to "not now" — lives in the core model and is even hand-optimized (grouping boards by effective entropy period so the query rides an existing index, per the in-code comment).

**Why this is a good example:** The job that powers the differentiating feature gets real engineering attention — a custom batching strategy, a per-account `system_user` actor, entropy-period grouping. Compare this with the generic cleanup jobs below. Effort tracks strategic value: the core's background processing is bespoke and tuned, not a naive `find_each`.

### Example 2: Stall detection backing the "stalled" core concept — `app/jobs/card/activity_spike/detection_job.rb:1` + `app/models/card/activity_spike/detector.rb`

```ruby
class Card::ActivitySpike::DetectionJob < ApplicationJob
  discard_on ActiveJob::DeserializationError
  def perform(card)
    card.detect_activity_spikes
  end
end
```

```ruby
# Card::ActivitySpike::Detector#has_activity_spike? — the real depth
def has_activity_spike?
  card.entropic? && (multiple_people_commented? || card_was_just_assigned? || card_was_just_reopened?)
end
```

The thin job triggers a dedicated `Detector` PORO that encodes a genuine domain heuristic ("a spike is 3+ comments from 2+ people, or a fresh assignment/reopen, within a fraction of the entropy period"). This feeds the `stalled` scope in `Card::Stallable`, another differentiating concept.

**Why this is a good example:** The job itself is minimal, but it exists *only* to serve a deeply modeled core concept (activity spikes → stall detection → the "stalled" board view). Spinning up a namespaced job + detector + satellite table (`card_activity_spikes`) for a single product behavior is depth invested precisely where the product differentiates.

### Example 3: Generic / operational jobs kept trivial — `app/jobs/delete_unused_tags_job.rb:1`, `app/jobs/webhook/delivery_job.rb:1`

```ruby
class DeleteUnusedTagsJob < ApplicationJob
  def perform
    Tag.unused.find_each { |tag| tag.destroy! }
  end
end
```

```ruby
class Webhook::DeliveryJob < ApplicationJob
  queue_as :webhooks
  discard_on ActiveJob::DeserializationError
  def perform(delivery)
    delivery.deliver  # one-line delegation; logic lives in the supporting model
  end
end
```

Generic maintenance (`DeleteUnusedTagsJob`, `MagicLink.cleanup`, `Export.cleanup`, `Webhook::Delivery.cleanup` — all in `config/recurring.yml`) and supporting-subdomain delivery jobs are one-liners that delegate or run a naive `find_each`. No batching strategy, no custom actor, no tuning.

**Why this is a good example:** These jobs are intentionally boring. The same team that hand-optimized `auto_postpone_all_due` writes a literal `Tag.unused.find_each { destroy! }` for tag cleanup, because tag GC is generic and low-stakes. The deliberate gap in sophistication between the core job (Example 1) and these is exactly the distillation principle in action.

## Idiomatic-Rails baseline

For this topic, the following idiomatic Rails patterns are treated as ACCEPTABLE realizations of strategic design / distillation — they are the yardstick the BAD phase contrasts against:

- **Concerns as the unit of core-domain depth.** A core aggregate (`Card`) composing many small `ActiveSupport::Concern` modules, each one a named domain facet, is the legitimate Rails way to model depth — there is no separate "domain layer" to expect.
- **Satellite tables / `has_one` records for lifecycle facets** (`closures`, `card_goldnesses`, `card_not_nows`, `card_activity_spikes`) rather than boolean/enum columns, when the facet is part of the core vocabulary.
- **Thin, RESTful, single-verb controllers** that delegate to rich model methods — depth belongs in the model, not the controller. One controller per core lifecycle transition is acceptable (even desirable) structural investment.
- **One-line jobs that delegate** to a model/PORO method (`delivery.deliver`, `card.detect_activity_spikes`); business logic in the model, orchestration in the job.
- **Leaning on libraries/engines for Generic subdomains** (`ActionPack::Passkey`, Active Storage, Solid Queue) and keeping their wrapper models/controllers minimal.
- **Naive `find_each` + `recurring.yml` for generic cleanup** is fine; bespoke batching/tuning is reserved for core paths.
- A Generic-subdomain model being **just `belongs_to` + a scope or two** (e.g. `Session`, `MagicLink`) is the *correct* amount of effort, not under-modeling.

## Takeaways

- The Core Domain is unmistakable structurally: `Card` composes 22 concerns and owns ~28 model files, ~20 controllers, and a handful of dedicated satellite tables — an order of magnitude more than anything else in the system.
- fizzy invents domain vocabulary where it differentiates (`Entropy`, "goldness", "not now", activity spikes, "stalled") and gives each its own model/table, while generic auth (`Session`, passkeys) stays three-line-thin or library-delegated.
- Depth correlates with strategic value even in background work: the auto-postpone job is hand-optimized with a per-account batching strategy, whereas generic cleanup jobs are deliberately naive one-liners.
- Distillation here is a visible *allocation* decision — Core gets bespoke modeling, Supporting (entropy config, webhooks) gets focused-but-modest surfaces, Generic (auth, storage, tag GC) is kept standard and off-the-shelf.

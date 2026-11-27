# Meaningful Names — Good Examples (fizzy)

The `fizzy` codebase consistently picks names that state intent, so the reader rarely needs a comment to understand a method, scope, or class. Booleans read as predicates, methods read as verb+noun phrases, and domain concepts (closure, postpone, triage, activity spike, incineration) keep one word per concept across models, controllers, and jobs. This doc collects genuine, copied examples from `app/models`, `app/controllers`, and `app/jobs` (plus their concerns) and the `db/schema.rb`.

## Criteria

- Names answer **why / what / how-used**, not just type.
- Booleans read as predicates: `active?`, `closed?`, `verified?`, `postponed?`, `should_detect_activity_spikes?`.
- Methods are verb+noun: `track_board_change_event`, `assign_external_account_id`, `detect_activity_spikes`.
- Classes are responsibility nouns (`Closure`, `Notification::Bundle`, `Card::ActivitySpike::DetectionJob`).
- Longer/visible scope earns longer, more descriptive names; tiny local scope can be terse.
- One word per concept used consistently (e.g. "postpone"/"not_now", "incinerate", "triage").

## Model examples

### Example 1: `Card::Closeable` — predicate + verb pairs that need no comment
`app/models/card/closeable.rb:1-48`

```ruby
module Card::Closeable
  extend ActiveSupport::Concern

  included do
    has_one :closure, dependent: :destroy

    scope :closed, -> { joins(:closure) }
    scope :open, -> { where.missing(:closure) }

    scope :recently_closed_first, -> { closed.order(closures: { created_at: :desc }) }
    scope :closed_at_window, ->(window) { closed.where(closures: { created_at: window }) }
    scope :closed_by, ->(users) { closed.where(closures: { user_id: Array(users) }) }
  end

  def closed?
    closure.present?
  end

  def open?
    !closed?
  end

  def close(user: Current.user)
    unless closed?
      ...
```

**Why this is a good example:** Every name maps to one domain concept. The state-reading methods `closed?`/`open?` are predicates; the state-changing methods `close`/`reopen` are verbs; the metadata readers `closed_by`/`closed_at` say exactly what they return. Scopes like `recently_closed_first` and `closed_at_window` describe the query result in plain language, so no comment is needed to know what comes back. The concern name `Closeable` is a responsibility adjective, and the backing class `Closure` is a responsibility noun — one word per concept throughout.

### Example 2: `Card::Postponable` — a single deliberate concept word ("postpone") carried consistently
`app/models/card/postponable.rb:1-48`

```ruby
module Card::Postponable
  extend ActiveSupport::Concern

  included do
    has_one :not_now, dependent: :destroy, class_name: "Card::NotNow"

    scope :postponed, -> { open.published.joins(:not_now) }
    scope :active, -> { open.published.where.missing(:not_now) }
  end

  def postponed?
    open? && published? && not_now.present?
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
```

**Why this is a good example:** The domain verb "postpone" is used uniformly across the predicate (`postponed?`), the metadata readers (`postponed_at`, `postponed_by`), and both actions (`postpone`, `auto_postpone`). `active?` composes lower-level predicates (`open?`, `published?`, `postponed?`) so the definition reads like its English meaning. The variant `auto_postpone` names *how* it differs from `postpone` (automatic vs. user-driven) instead of leaking the difference into a boolean flag at the call site.

### Example 3: `Card::Stallable` — names disambiguate the "remember now / act later" split
`app/models/card/stallable.rb:1-43`

```ruby
module Card::Stallable
  extend ActiveSupport::Concern

  STALLED_AFTER_LAST_SPIKE_PERIOD = 14.days

  included do
    has_one :activity_spike, class_name: "Card::ActivitySpike", dependent: :destroy

    scope :stalled, -> { open.active.with_activity_spikes.where(...) }

    before_update :remember_to_detect_activity_spikes
    after_update_commit :detect_activity_spikes_later, if: :should_detect_activity_spikes?
  end

  def detect_activity_spikes
    Card::ActivitySpike::Detector.new(self).detect
  end

  private
    def remember_to_detect_activity_spikes
      @should_detect_activity_spikes = published? && last_active_at_changed?
    end

    def detect_activity_spikes_later
      Card::ActivitySpike::DetectionJob.perform_later(self)
    end
```

**Why this is a good example:** The named constant `STALLED_AFTER_LAST_SPIKE_PERIOD` replaces a magic `14.days` and explains the threshold's meaning. The callback trio reads as a sentence of intent: `remember_to_detect_activity_spikes` (capture decision before save), `should_detect_activity_spikes?` (the remembered predicate), and `detect_activity_spikes_later` (enqueue async). The `_later` suffix is a consistent convention signalling "this goes to a background job," distinguishing it from the synchronous `detect_activity_spikes`.

### Example 4: `Account` — verbs and predicates that match the business vocabulary
`app/models/account.rb:23-55`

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

  def importing?
    imports.where(status: %i[pending processing failed]).exists?
  end

  private
    def assign_external_account_id
      self.external_account_id ||= ExternalIdSequence.next
    end
```

**Why this is a good example:** `create_with_owner` states both what it makes and the relationship it establishes; the keyword args `account:`/`owner:` make the call site self-documenting. `active?` is defined in terms of other predicates, so its body reads like its definition. `assign_external_account_id` is a precise verb+noun for a `before_create` hook — you know exactly what mutates and onto which column without reading the body. (One blemish worth noting in a naming doc: the `account:` keyword holds an attributes Hash, and `.tap do |account|` rebinds that same name to the created record — two values sharing one name in four lines. A stricter version would take `attributes:`/`owner_attributes:` keywords, or name the block variable for the record, so each name maps to exactly one thing.)

## Controller examples

### Example 1: `Authorization` concern — intent-revealing filter and class-method names
`app/controllers/concerns/authorization.rb:1-44`

```ruby
module Authorization
  extend ActiveSupport::Concern

  included do
    before_action :ensure_can_access_account, if: :authenticated_account_access?
  end

  class_methods do
    def allow_unauthorized_access(**options)
      skip_before_action :ensure_can_access_account, **options
    end

    def require_access_without_a_user(**options)
      skip_before_action :ensure_can_access_account, **options
      before_action :redirect_existing_user, **options
    end
  end

  private
    def ensure_admin
      head :forbidden unless Current.user.admin?
    end

    def authenticated_account_access?
      Current.account.present? && authenticated?
    end
```

**Why this is a good example:** `ensure_*` is a consistent prefix for guard filters that halt the request (`ensure_can_access_account`, `ensure_admin`, `ensure_staff`), so a reader instantly knows these are gatekeepers. The DSL-style class methods `allow_unauthorized_access` and `require_access_without_a_user` read as declarations in the controllers that call them. The `?` predicate `authenticated_account_access?` names the guard condition, keeping the `before_action :if` line readable as English.

### Example 2: `BoardScoped` concern — scope-setup and permission names say what, not how
`app/controllers/concerns/board_scoped.rb:1-18`

```ruby
module BoardScoped
  extend ActiveSupport::Concern

  included do
    before_action :set_board
  end

  private
    def set_board
      @board = Current.user.boards.find(params[:board_id])
    end

    def ensure_permission_to_admin_board
      unless Current.user.can_administer_board?(@board)
        head :forbidden
      end
    end
end
```

**Why this is a good example:** The concern name `BoardScoped` describes the capability it confers on any controller that includes it. `set_board` follows the idiomatic Rails `set_<resource>` convention so its purpose as a `before_action` is unambiguous. `ensure_permission_to_admin_board` plus the model predicate `can_administer_board?` form a clear permission vocabulary — the guard reads like the policy it enforces, no comment required.

### Example 3: `Cards::ClosuresController` — REST verbs paired with descriptive private helpers
`app/controllers/cards/closures_controller.rb:1-31`

```ruby
class Cards::ClosuresController < ApplicationController
  include CardScoped

  def create
    capture_card_location
    @card.close
    refresh_stream_if_needed
    ...
  end

  def destroy
    @card.reopen
    refresh_stream_after_reopen
    ...
  end

  private
    def refresh_stream_after_reopen
      if @card.awaiting_triage?
        set_page_and_extract_portion_from @board.cards.awaiting_triage.latest.with_golden_first.preloaded
      end
    end
end
```

**Why this is a good example:** Closing a card is modelled as creating a `Closure` resource, so the controller is named `ClosuresController` and uses standard `create`/`destroy` actions — the resource name carries the meaning. The private helpers `capture_card_location`, `refresh_stream_if_needed`, and `refresh_stream_after_reopen` name the side effects precisely, so `create`/`destroy` read top-to-bottom like a description of the request. `@card.awaiting_triage?` is a predicate that names the branch condition in domain terms.

### Example 4: `Cards::TriagesController` — domain verb methods on the model keep the action thin
`app/controllers/cards/triages_controller.rb:1-22`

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

**Why this is a good example:** "Triage" is a single concept word used as the resource (`TriagesController`) and as the model verbs `triage_into(column)` and `send_back_to_triage`. The action names tell you the direction of the operation, and the local `column` variable is named for the domain object it holds rather than `c` or `col`. The thin controller leans on well-named model methods so the HTTP layer stays declarative.

## Job examples

### Example 1: `Account::IncinerateDueJob` — class name encodes subject, action, and selection
`app/jobs/account/incinerate_due_job.rb:1-14`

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

**Why this is a good example:** The class name reads as a full clause — incinerate the accounts that are *due*. The scope `Account.due_for_incineration` names exactly which records are selected, the model verb `account.incinerate` matches the queue name `:incineration`, so one concept word ("incinerate"/"incineration") threads through the job, scope, and queue. Nothing here needs a comment to explain what it processes or why.

### Example 2: `Card::ActivitySpike::DetectionJob` — namespaced name states the full pipeline
`app/jobs/card/activity_spike/detection_job.rb:1-7`

```ruby
class Card::ActivitySpike::DetectionJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(card)
    card.detect_activity_spikes
  end
end
```

**Why this is a good example:** The namespace path `Card::ActivitySpike::DetectionJob` reads top-down as "for a Card, an ActivitySpike, the Detection job" — the location in the hierarchy *is* the documentation. The single delegated call `card.detect_activity_spikes` matches the model concern method exactly (`Card::Stallable#detect_activity_spikes`), so the same concept word is reused rather than renamed. The `param` is named `card`, not `record` or `obj`.

### Example 3: `Card::RemoveInaccessibleNotificationsJob` — long descriptive name for a wide-scope class
`app/jobs/card/remove_inaccessible_notifications_job.rb:1-7` (sibling: `app/jobs/card/clean_inaccessible_data_job.rb:1-7`)

```ruby
class Card::RemoveInaccessibleNotificationsJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(card)
    card.remove_inaccessible_notifications
  end
end
```

**Why this is a good example:** A globally visible job class earns a long, fully-spelled name. `RemoveInaccessibleNotifications` says the verb (remove), the qualifier (inaccessible), and the object (notifications) — you know precisely what the background work does and when it matters (after a card moves boards) without opening the file. Its sibling `CleanInaccessibleDataJob` reuses the same "inaccessible" concept word, keeping the vocabulary consistent across the cleanup jobs that `Card#handle_board_change` enqueues.

### Example 4: `Storage::ReconcileJob` — named error and concurrency key make the body self-explaining
`app/jobs/storage/reconcile_job.rb:1-14`

```ruby
class Storage::ReconcileJob < ApplicationJob
  class ReconcileAborted < StandardError; end

  queue_as :backend
  limits_concurrency to: 1, key: ->(owner) { owner }

  retry_on ReconcileAborted, wait: 1.minute, attempts: 3

  def perform(owner)
    raise ReconcileAborted, "Could not get stable snapshot for #{owner.class}##{owner.id}" unless owner.reconcile_storage
  end
end
```

**Why this is a good example:** The custom exception `ReconcileAborted` names the specific failure mode, so the `retry_on ReconcileAborted` line reads as a policy statement. The block parameter `owner` matches the polymorphic concept used in the model layer, and the message interpolates `owner.class` / `owner.id` for an immediately legible failure. The verb `reconcile_storage` on the model mirrors the job's `Reconcile` name — one concept, one word.

## Idiomatic-Rails baseline

These conventional Rails patterns are treated as ACCEPTABLE (not flaws) for this topic; the BAD phase should not penalize them:

- **`set_<resource>` before_action helpers** (`set_board`, `set_card`) — standard Rails scaffolding vocabulary for assigning the `@resource` ivar.
- **RESTful action names** (`index`, `create`, `update`, `destroy`) carrying meaning via the resourceful controller name (`ClosuresController`, `TriagesController`) rather than a verb in the method.
- **Short DSL-style declarations** at class level (`queue_as`, `discard_on`, `retry_on`, `belongs_to`, `scope`, `validates`) — terse by framework convention.
- **Single-word ActiveRecord scope lambdas** (`active`, `closed`, `open`, `latest`) where the model context supplies the rest of the meaning.
- **`@ivar` controller/view contract names** that are short because their scope is the request and the convention is universal.
- **One-line delegating job `perform(record)`** that simply forwards to a well-named model method — the meaning lives in the class name and the delegated method, which is the intended Rails division of labor.
- **Predicate/bang conventions** (`?` for booleans, `!` for raising/mutating variants like `create!`, `checkpoint!`) — Ruby idiom, expected.

## Takeaways

- Names in fizzy are chosen so the **class/method name plus a one-line body** is the documentation — jobs and controllers stay thin precisely because the model verbs (`incinerate`, `triage_into`, `reconcile_storage`, `detect_activity_spikes`) are named well enough to reuse verbatim.
- A single **concept word is carried across layers** (model method, scope, queue, job class, custom error) instead of being renamed, which is what lets a reader follow a feature without a glossary.
- **Scope size drives name length**: globally registered job classes get long descriptive names (`RemoveInaccessibleNotificationsJob`), while request-scoped locals and ActiveRecord scopes stay short — both are appropriate.
- **Predicates compose**: `active?` is defined from `open?`/`published?`/`postponed?`, so the boolean methods read like their own English definitions and need no comment.

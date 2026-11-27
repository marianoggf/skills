# Repositories — Exemplary Uses in `fizzy`

In a Rails app the DDD *Repository* is realized through named scopes, class-level finder methods, and association proxies that present an in-memory-collection illusion while hiding the SQL/ORM mechanics. `fizzy` is unusually disciplined here: scopes are named in the card-wall ubiquitous language (`open`, `closed`, `postponed`, `awaiting_triage`, `due_for_incineration`), composed from one another, and tucked into per-aspect concerns so the noisy joins never leak into callers. Domain code asks for *what it wants*, not *how to fetch it*.

## Criteria

- Query methods named in ubiquitous language (`pending`, `active`, `for_account`, `awaiting_triage`).
- SQL/ORM details (`joins`, `where.missing`, fulltext, hand-written `LEFT JOIN`) hidden behind well-named finders/scopes.
- Domain code asks for what it wants, not how to fetch it; scopes compose other scopes rather than restating raw conditions.
- Class finder methods that read like a collection lookup, encapsulating batching/iteration policy.

## Model examples

### Example 1: `Card::Closeable` — the lifecycle vocabulary of a card (`app/models/card/closeable.rb:7`)

```ruby
included do
  has_one :closure, dependent: :destroy

  scope :closed, -> { joins(:closure) }
  scope :open, -> { where.missing(:closure) }

  scope :recently_closed_first, -> { closed.order(closures: { created_at: :desc }) }
  scope :closed_at_window, ->(window) { closed.where(closures: { created_at: window }) }
  scope :closed_by, ->(users) { closed.where(closures: { user_id: Array(users) }) }
end
```

Why this is a good example: "Closed" is a domain fact (a card has a `Closure`), not a column — yet callers never know that. `closed` / `open` name the concept directly and hide that the distinction is a `joins(:closure)` vs `where.missing(:closure)`. The derived scopes (`recently_closed_first`, `closed_at_window`, `closed_by`) *compose* `closed` rather than re-joining, so the persistence detail is stated exactly once. A controller writes `@board.cards.closed.recently_closed_first`, which reads like asking an in-memory collection for a filtered, ordered subset.

### Example 2: `Card::Postponable` + `Card::Triageable` — state as composed scopes (`app/models/card/postponable.rb:7`, `app/models/card/triageable.rb:7`)

```ruby
# postponable.rb
scope :postponed, -> { open.published.joins(:not_now) }
scope :active,    -> { open.published.where.missing(:not_now) }

# triageable.rb
scope :awaiting_triage, -> { active.where.missing(:column) }
scope :triaged,         -> { active.joins(:column) }
```

Why this is a good example: A card's "active / postponed / awaiting-triage / triaged" status is a genuine domain invariant spread across three tables (`closures`, `board_publications`, `card_not_nows`, `columns`). Each scope is defined in terms of the *previous* layer of vocabulary — `active` builds on `open` and `published`; `awaiting_triage` builds on `active` — so the meaning of "active" lives in one place and every higher concept inherits it. Crucially the instance predicates (`active?`, `postponed?`, `triaged?`) mirror the scopes exactly, so the in-memory and the query views of the same concept stay aligned. Callers say `cards.awaiting_triage` and never assemble a four-way join by hand.

### Example 3: `User::Role` — role-based collections in ubiquitous language (`app/models/user/role.rb:7`)

```ruby
enum :role, %i[ owner admin member system ].index_by(&:itself), scopes: false

scope :owner,  -> { where(active: true, role: :owner) }
scope :admin,  -> { where(active: true, role: %i[ owner admin ]) }
scope :member, -> { where(active: true, role: :member) }
scope :active, -> { where(active: true, role: %i[ owner admin member ]) }
```

Why this is a good example: The role enum's own auto-generated scopes are deliberately turned off (`scopes: false`) and replaced with finders that encode the *business* meaning: an `admin` collection includes owners; `active` deliberately excludes the `system` pseudo-user. The naming is the domain's own ("owners", "admins", "members"), and the `active: true` predicate — an authorization rule, not just a column read — is hidden inside every scope so no caller forgets it. `account.users.active.alphabetically` reads as a sentence.

### Example 4: `Account::Incineratable` — a time-policy finder (`app/models/account/incineratable.rb:7`)

```ruby
INCINERATION_GRACE_PERIOD = 30.days

scope :due_for_incineration, -> {
  joins(:cancellation).where(account_cancellations: { created_at: ...INCINERATION_GRACE_PERIOD.ago })
}
```

Why this is a good example: "Due for incineration" is operational vocabulary, and the scope hides both the join to `account_cancellations` and the 30-day grace-period arithmetic behind that single name. The grace period is a named constant, so the policy is discoverable and the SQL never restates a magic interval. The incineration job (Example below) consumes `Account.due_for_incineration` and is blissfully unaware of cancellations or thresholds.

> Honorable mentions in the same idiom: `Notification` (`unread` / `read` / `ordered`, `app/models/notification.rb:10`), `Magic::Link` (`active` / `stale` around `expires_at`, `app/models/magic_link.rb:9`), `Export` (`current` / `expired`, `app/models/export.rb:9`), `Webhook::Delivery` (`stale`, `app/models/webhook/delivery.rb:21`), and `Webhook::Triggerable#triggered_by(event)` (`app/models/webhook/triggerable.rb:5`), which hides a `subscribed_actions LIKE` match behind a domain verb.

## Controller examples

### Example 1: `Boards::Columns::ClosedsController` — fetch by vocabulary, not query (`app/controllers/boards/columns/closeds_controller.rb:5`)

```ruby
def show
  set_page_and_extract_portion_from @board.cards.closed.recently_closed_first.preloaded
  fresh_when etag: @page.records
end
```

Why this is a good example: The entire action is a chain of domain verbs — `closed`, `recently_closed_first`, `preloaded` — read off the board's `cards` collection. There is no `where`, no `joins`, no `order`, no `includes` in the controller; persistence and eager-loading strategy are entirely behind the scopes. The controller expresses intent ("the closed cards, most-recently-closed first") and nothing else.

### Example 2: `Notifications::TraysController` — `unread` / `read` as collection slices (`app/controllers/notifications/trays_controller.rb:17`)

```ruby
def unread_notifications
  Current.user.notifications.unread.preloaded.ordered.limit(MAX_ENTRIES_LIMIT)
end

def read_notifications
  Current.user.notifications.read.preloaded.ordered.limit(MAX_ENTRIES_LIMIT)
end
```

Why this is a good example: `unread` and `read` name read-status as a concept; the controller never touches the `read_at IS NULL` predicate that backs them. The chain `notifications.unread.preloaded.ordered` lets the controller compose preloading and ordering policy from named scopes, asking the user's notification collection for exactly the slice it wants to render.

### Example 3: `BoardsController#triage` and the `*_scoped` concerns — `awaiting_triage` everywhere (`app/controllers/boards_controller.rb:93`, `app/controllers/concerns/card_scoped.rb:28`)

```ruby
# boards_controller.rb
cards = @board.cards.awaiting_triage.latest.with_golden_first.preloaded

# concerns/card_scoped.rb
@was_in_stream = @card.awaiting_triage?
# ...
set_page_and_extract_portion_from @board.cards.awaiting_triage.latest.with_golden_first.preloaded
```

Why this is a good example: The triage "stream" is the product's central concept, and a half-dozen controllers (`public/boards_controller`, the column stream controllers, `cards/closures_controller`, the shared `card_scoped` concern) all reach for it via the identical `awaiting_triage.latest.with_golden_first.preloaded` phrase. None of them know it expands to `active.where.missing(:column)` layered over `open.published`. The same word is reused as a controller predicate (`@card.awaiting_triage?`), so the query and the in-memory views of the concept are spelled the same.

> Note: `account.users.active.alphabetically` recurs across many controllers (`users_controller.rb:8`, `boards/accesses_controller.rb:5`, `prompts/users_controller.rb:3`, `account/settings_controller.rb:9`), another clean case of fetching a collection by domain name rather than by `where(active: true).order(...)`.

## Job examples

### Example 1: `Account::IncinerateDueJob` — iterate a named collection (`app/jobs/account/incinerate_due_job.rb:8`)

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

Why this is a good example: The job's domain statement is "incinerate the accounts that are due." It expresses that literally — `Account.due_for_incineration.find_each` — and delegates the join-to-cancellations and the 30-day cutoff to the scope. The job owns only iteration/checkpoint policy; the *definition* of "due" stays in the model where it belongs.

### Example 2: `Event::WebhookDispatchJob` — `active.triggered_by(event)` (`app/jobs/event/webhook_dispatch_job.rb:12`)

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

Why this is a good example: `active.triggered_by(event)` reads as "the live webhooks that this event should fire," composing two scopes — `active` (a boolean flag) and `triggered_by` (which itself filters by board and a `subscribed_actions LIKE` match, `webhook/triggerable.rb:5`). The job never constructs the `LIKE` clause or knows about `subscribed_actions`; it asks the `Webhook` repository for the matching collection and trusts the answer.

### Example 3: `Notification::Bundle::DeliverAllJob` → `Bundle.deliver_all` over the `due` scope (`app/jobs/notification/bundle/deliver_all_job.rb:7`, `app/models/notification/bundle.rb:7`)

```ruby
# deliver_all_job.rb
def perform
  Notification::Bundle.deliver_all
end

# notification/bundle.rb
scope :due, -> { pending.where("ends_at <= ?", Time.current) }

def self.deliver_all
  due.in_batches do |batch|
    jobs = batch.collect { DeliverJob.new(it) }
    ActiveJob.perform_all_later jobs
  end
end
```

Why this is a good example: The job is a one-liner that names intent (`deliver_all`); the *collection-shaped* logic lives in a class finder method that walks the `due` scope in batches. `due` composes the `pending` enum scope with the `ends_at <= now` window, so "due" is a single named concept. The job has zero knowledge of bundle status, windows, or batching — it asks the repository to deliver everything that's due.

> Note: `DeleteUnusedTagsJob` (`app/jobs/delete_unused_tags_job.rb:3`) is a fourth clean fit — `Tag.unused.find_each(&:destroy!)`, where `unused` (`tag.rb:12`) hides a `left_outer_joins(:taggings).where(taggings: { id: nil })` orphan check behind one domain word.

## Idiomatic-Rails baseline

The following idiomatic Rails patterns are treated as ACCEPTABLE realizations of the Repository concept for this codebase. The BAD phase should contrast against these, not flag them:

- **Named `scope` lambdas** on a model/concern, especially when named in domain language (`open`, `due`, `unread`).
- **Class-level finder/aggregate methods** (`self.deliver_all`, `self.auto_postpone_all_due`) that encapsulate iteration/batching over a scope.
- **Association proxies** used as scoped collections (`board.cards.closed`, `Current.user.notifications.unread`, `account.users.active`).
- **Composing scopes from other scopes** (`postponed` from `open.published`; `awaiting_triage` from `active`).
- **`enum` with explicit replacement scopes** when the auto-generated ones don't match the domain (`User::Role` using `scopes: false`).
- A scope wrapping a **necessarily complex query** (hand-written `LEFT JOIN`, fulltext `matching`, `subscribed_actions LIKE`) is still a *good* repository — the point is the messy SQL is named and hidden, not that it is simple (`Card::Entropic.postponing_soon`, `Search::Record.matching`, `Webhook::Triggerable#triggered_by`).

## Takeaways

- The strongest repositories here name a **domain state that spans multiple tables** (`closed`, `postponed`, `awaiting_triage`) and hide the join/`where.missing` mechanics, so callers compose vocabulary instead of SQL.
- **Scopes compose scopes.** A concept like "active card" is defined once (`open.published.where.missing(:not_now)`) and every higher-level scope and the matching `active?` predicate reuse it, keeping the query and in-memory views in sync.
- **Jobs and controllers stay declarative.** They consume `Account.due_for_incineration`, `Webhook.active.triggered_by(event)`, `cards.awaiting_triage.latest` — asking for *what* they want — while batching, joins, and time-policy live in the model.
- A repository can wrap genuinely gnarly SQL and still be exemplary: the test is whether the mess is *named and encapsulated*, not whether it's a one-liner.

# Clean Code: Functions / Methods — Good Examples (fizzy)

This document catalogs exemplary methods in the `fizzy` codebase: small, single-purpose operations that read top-to-bottom at one level of abstraction. The strongest examples cluster in the `Card` domain concerns and the thin Turbo/JSON controllers, where intent-revealing names, guard clauses, and Command-Query Separation are applied consistently. Examples are drawn only from `app/models` (+ concerns), `app/controllers` (+ concerns), and `app/jobs`.

## Criteria

- **Short and focused** — a method does one thing at one level of abstraction.
- **Few arguments** — 0-2 preferred; keyword arguments with sensible defaults instead of positional flags.
- **Single level of abstraction (Step-Down Rule)** — a public method orchestrates; details live in well-named private helpers one level down.
- **Guard clauses for early returns** — handle the "nothing to do" case up front instead of nesting.
- **Command-Query Separation (CQS)** — predicates (`closed?`, `triaged?`) answer questions without side effects; commands (`close`, `triage_into`) perform work.
- **Intent-revealing names that disclose side effects** — `_later` suffix signals async enqueue; `track_event` discloses it writes an event.
- **Logic extracted into well-named helpers** — branching and policy decisions get their own named predicates (`should_create_mentions?`, `mentionable?`).

## Model examples

### Example 1: `Card::Closeable#close` / `#reopen` (`app/models/card/closeable.rb:31-48`)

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

**Why this is a good example:** Each command is guarded by its own state predicate (`unless closed?` / `if closed?`), so calling `close` twice is a harmless no-op — the method is idempotent without any caller ceremony. The body stays at one level of abstraction: every line is a domain verb (`create_closure!`, `track_event`) rather than low-level SQL or attribute juggling. The single keyword argument defaults to `Current.user`, keeping the common call (`card.close`) argument-free while still allowing an explicit actor. The predicates `closed?`/`open?` defined alongside are pure queries (CQS), so the commands read against clean state checks.

### Example 2: `Card::Assignable#assign` (`app/models/card/assignable.rb:13-39`)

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

  def unassign(user)
    destructions = assignments.destroy_by assignee: user
    track_event :unassigned, assignee_ids: [ user.id ] if destructions.any?
  end
```

**Why this is a good example:** `toggle_assignment` is a one-line dispatcher that reads like the sentence it represents, delegating the two outcomes to equally-named private helpers (Step-Down Rule). Each helper does exactly one thing and only fires the side effects (`watch_by`, `track_event`) when the underlying write actually happened — `if assignment.persisted?` and `if destructions.any?` are guard-style conditions that prevent emitting events for no-op operations. The query `assigned_to?` is side-effect-free and drives the branch, a clean separation of asking from doing.

### Example 3: `Card::Triageable#triage_into` / `#send_back_to_triage` (`app/models/card/triageable.rb:11-35`)

```ruby
def triaged?
  active? && column.present?
end

def awaiting_triage?
  active? && !triaged?
end

def triage_into(column)
  raise "The column must belong to the card board" unless board == column.board

  transaction do
    resume
    update! column: column
    track_event "triaged", particulars: { column: column.name }
  end
end
```

**Why this is a good example:** `triage_into` opens with a guard clause that validates the precondition and fails loudly before any state changes, so the happy path inside the transaction reads as three flat domain steps. The command takes a single argument and the surrounding queries (`triaged?`, `awaiting_triage?`) are composed from each other and from `active?` — small predicates building larger ones, all free of side effects. `awaiting_triage?` is literally defined as the negation of `triaged?`, which keeps the two states provably consistent.

### Example 4: `Mentions#create_mentions` and its predicate helpers (`app/models/concerns/mentions.rb:10-39`)

```ruby
def create_mentions(mentioner: Current.user)
  scan_mentionees.each do |mentionee|
    mentionee.mentioned_by mentioner, at: self
  end
end

def scan_mentionees
  mentionees_from_attachments & mentionable_users
end

private
  def should_create_mentions?
    mentionable? && (mentionable_content_changed? || should_check_mentions?)
  end
```

**Why this is a good example:** `create_mentions` operates purely at the level of "for each mentionee, record the mention," while the *how* of finding mentionees is pushed one level down into `scan_mentionees`, which is itself a single readable set intersection. The decision about *whether* to run is extracted into the intent-revealing `should_create_mentions?`, composed from smaller named predicates (`mentionable?`, `mentionable_content_changed?`). The `mentionable?` template method returns `true` by default so subclasses can override policy without touching the orchestration — single responsibility per method, top to bottom.

### Example 5: `Card::Golden` (`app/models/card/golden.rb:11-21`)

```ruby
def golden?
  goldness.present?
end

def gild
  create_goldness! unless golden?
end

def ungild
  goldness&.destroy
end
```

**Why this is a good example:** A textbook Command-Query Separation triple: `golden?` is a pure boolean query, `gild`/`ungild` are commands named with intent-revealing domain verbs. Both commands are idempotent via guard expressions (`unless golden?`, safe-navigated `&.destroy`), so callers never need to check state first. Every method is zero-argument and a single expression — about as small and focused as a method can get while still being meaningful.

## Controller examples

### Example 1: `CardsController` CRUD actions (`app/controllers/cards_controller.rb:35-72`)

```ruby
def update
  @card.update! card_params

  respond_to do |format|
    format.turbo_stream
    format.json { render :show }
  end
end

private
  def set_card
    @card = Current.user.accessible_cards.find_by!(number: params[:id])
  end

  def redirect_if_drafted
    redirect_to card_draft_path(@card) if @card.drafted?
  end

  def ensure_permission_to_administer_card
    head :forbidden unless Current.user.can_administer_card?(@card)
  end
```

**Why this is a good example:** The action stays at one level of abstraction — mutate the resource, then choose a response format — with no business logic inline. Cross-cutting concerns are each extracted into a tiny, intent-revealing `before_action` helper: `set_card` loads, `redirect_if_drafted` guards, `ensure_permission_to_administer_card` authorizes. Each helper is a single guarded statement that discloses its side effect in its name (`redirect_if_`, `ensure_permission_to_`). Authorization scoping is pushed into the query itself (`Current.user.accessible_cards`), so the action never has to think about tenancy.

### Example 2: `Cards::GoldnessesController` (`app/controllers/cards/goldnesses_controller.rb:4-21`)

```ruby
def create
  @card.gild

  respond_to do |format|
    format.turbo_stream { render_card_replacement }
    format.json { head :no_content }
  end
end

def destroy
  @card.ungild

  respond_to do |format|
    format.turbo_stream { render_card_replacement }
    format.json { head :no_content }
  end
end
```

**Why this is a good example:** Each action is two conceptual lines: tell the model to do the domain operation (`gild`/`ungild`), then render. All domain knowledge lives on the model; the controller is a thin transport adapter. The repeated rendering detail is factored out into the shared `render_card_replacement` helper (defined in `CardScoped`), so the action body never drops below the "perform then respond" level of abstraction. Note the controller calls the model's intent-revealing command verbs directly rather than poking at attributes.

### Example 3: `Cards::ClosuresController` with extracted stream helpers (`app/controllers/cards/closures_controller.rb:4-31`)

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

private
  def refresh_stream_after_reopen
    if @card.awaiting_triage?
      set_page_and_extract_portion_from @board.cards.awaiting_triage.latest.with_golden_first.preloaded
    end
  end
```

**Why this is a good example:** `create` reads as a four-step narrative — capture context, perform the close, refresh if needed, respond — with each step named at the same altitude. The conditional, multi-clause query needed to rebuild the triage stream is hidden behind the intent-revealing `refresh_stream_if_needed` / `refresh_stream_after_reopen` helpers (the shared one lives in `CardScoped`), keeping the action free of `if` branches and chained scopes. `capture_card_location` is named for what it captures, disclosing that it stashes state the later refresh depends on.

### Example 4: `Cards::TriagesController` (`app/controllers/cards/triages_controller.rb:4-21`)

```ruby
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

  respond_to do |format|
    format.html { redirect_to @card }
    format.json { head :no_content }
  end
end
```

**Why this is a good example:** The action looks up the dependency, hands off to the model's single domain command (`triage_into`, which internally validates and wraps a transaction), and responds — nothing else. The controller carries no knowledge of *what* triaging entails; that complexity is owned by the model method one layer down. Both actions are symmetric and short, and the side-effecting model calls are named as imperatives.

## Job examples

### Example 1: `DeleteUnusedTagsJob` (`app/jobs/delete_unused_tags_job.rb:2-6`)

```ruby
def perform
  Tag.unused.find_each do |tag|
    tag.destroy!
  end
end
```

**Why this is a good example:** A zero-argument `perform` whose entire body is one declarative loop over a well-named scope (`Tag.unused`). The job doesn't know or care what "unused" means — that predicate lives on the model — so the method stays at a single level of abstraction: iterate the candidates, destroy each. `find_each` is the idiomatic batched-iteration primitive, keeping memory concerns out of the readable intent.

### Example 2: The delegating-perform jobs (`app/jobs/notify_recipients_job.rb`, `app/jobs/mention/create_job.rb`, `app/jobs/push_notification_job.rb`)

```ruby
# notify_recipients_job.rb
def perform(notifiable)
  notifiable.notify_recipients
end

# mention/create_job.rb
def perform(record, mentioner:)
  record.create_mentions(mentioner:)
end

# push_notification_job.rb
def perform(notification)
  notification.push
end
```

**Why this is a good example:** Each job is a one-line bridge from the async boundary to a single, intent-revealing domain method on the record. The job owns exactly one responsibility — translating a background invocation into a model command — and pushes all behavior down to the object that owns it (`notify_recipients`, `create_mentions`, `push`). Arguments are minimal (1-2) and use keyword form where it improves the call site (`mentioner:`). The shared `discard_on ActiveJob::DeserializationError` (omitted above) handles the deleted-record case declaratively, so `perform` never needs a nil guard.

### Example 3: `Account::IncinerateDueJob` (`app/jobs/account/incinerate_due_job.rb:6-13`)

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

**Why this is a good example:** Despite using the `ActiveJob::Continuable` checkpoint DSL, the method reads top-to-bottom as a single sentence: for each account due for incineration, incinerate it and checkpoint. The selection logic is a named scope (`Account.due_for_incineration`) and the actual work is a named model command (`account.incinerate`), so the job body never drops into policy or low-level detail. The interleaved `step.checkpoint!` is the only infrastructural concern, and it stays at the loop's level of abstraction.

### Example 4: `Storage::ReconcileJob` (`app/jobs/storage/reconcile_job.rb:11-13`)

```ruby
def perform(owner)
  raise ReconcileAborted, "Could not get stable snapshot for #{owner.class}##{owner.id}" unless owner.reconcile_storage
end
```

**Why this is a good example:** A single guarded statement: delegate to the model's `reconcile_storage` command and translate a falsy result into a domain-specific error that the declarative `retry_on ReconcileAborted` (declared above the method) knows how to retry. The retry/concurrency policy is expressed as class-level declarations rather than imperative code inside `perform`, so the method body holds only the one meaningful line. The raised message is intent-revealing and includes just enough context to debug.

## Idiomatic-Rails baseline

The following patterns are idiomatic Rails and count as ACCEPTABLE for this topic — they are the contrast yardstick, not violations, even when they technically "do more than one thing" or read at slightly mixed altitude:

- **`respond_to do |format| ... end` blocks** in controller actions that branch on `turbo_stream` / `html` / `json`. This is the conventional way to express content negotiation; it is not a code smell even though it adds a few lines.
- **`before_action` filters** (`set_card`, `set_board`, `redirect_if_drafted`, `ensure_permission_to_*`) as the mechanism for setup, guards, and authorization, rather than inlining those in every action.
- **Thin CRUD controller actions** that load a record, call one model command, and render — including the standard `index/show/new/edit/create/update/destroy` skeleton.
- **`rescue_from` / `head :status` / `redirect_to`** as the controller's terminal response to errors or authorization failures.
- **Short DSL-style class macros** in models and jobs: `scope`, `enum`, `has_many`, `belongs_to`, association callbacks (`after_save`, `after_create_commit`), and job declarations (`queue_as`, `discard_on`, `retry_on`, `limits_concurrency`). These are configuration, not procedural logic, and are expected to be terse.
- **Lambda scopes with a `case` dispatch** (e.g. `Card.indexed_by`, `Card.sorted_by`) — a compact, readable mapping from a string param to a scope is idiomatic and acceptable even though it is one method with several branches.
- **`Current.user` as an implicit default** for keyword arguments (`user: Current.user`, `mentioner: Current.user`). Relying on the request-scoped `Current` attributes is the house style and keeps call sites argument-free.
- **`find_each` batched iteration** in jobs as the standard pattern for scanning a table.
- **One-line delegating `perform` methods** in jobs that simply forward to a model method — this is the desired shape, not under-abstraction.
- **`transaction do ... end` blocks** inside model commands to group writes atomically; the block keeps several writes together but stays at one level of abstraction.

## Takeaways

- The codebase consistently keeps **business logic on the model** as intent-revealing command verbs (`close`, `gild`, `triage_into`, `incinerate`), so controllers and jobs become thin adapters whose `perform`/action bodies read as one or two flat steps.
- **Command-Query Separation is pervasive**: pure predicates (`closed?`, `triaged?`, `golden?`) drive the branches, and the commands that mutate state are guarded by those same predicates to stay idempotent — no caller has to check-then-act.
- **Guard clauses and named helper predicates** (`should_create_mentions?`, `redirect_if_drafted`, `unless closed?`) replace nesting, so the happy path is always the flat, top-to-bottom remainder of the method.
- **Side effects are disclosed in names** — the `_later` suffix for async enqueue, `track_event` for event writes, `ensure_permission_to_*` for authorization — so a reader can predict consequences without opening the method body.

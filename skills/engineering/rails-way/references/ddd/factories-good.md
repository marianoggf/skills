# Factories — Good Examples (fizzy)

In DDD, a Factory encapsulates the knowledge needed to assemble a complex object or aggregate so that what comes out is always a valid, fully-formed whole. The caller states intent ("create an account with an owner", "track this event") and the factory hides the multi-step assembly, default-filling, and invariant-enforcement. In a Rails codebase this surfaces as class-level builder methods (`Account.create_with_owner`), polymorphic dispatch factories (`Notifier.for`, `ZipFile.create_for`), and orchestrating POROs/form objects (`Signup`, `Account::Seeder`) — distinct from the everyday `association.create!` that the framework already provides.

## Criteria

- Used for multi-part assembly (aggregate root plus required children) or complex validation at the moment of creation.
- Enforces invariants so the resulting object is never observable in an invalid state — defaults, generated codes, expirations, and required associations are all filled in before the object escapes.
- Hides construction complexity from callers: controllers/jobs ask for a result, not a recipe.
- Bonus (abstract factory): chooses the concrete class/strategy to instantiate based on the input.

## Model examples

### Example 1: `Account.create_with_owner` — aggregate-root assembly

`app/models/account.rb:24`

```ruby
class << self
  def create_with_owner(account:, owner:)
    create!(**account).tap do |account|
      account.users.create!(role: :system, name: "System")
      account.users.create!(**owner.with_defaults(role: :owner, verified_at: Time.current))
    end
  end
end
```

Why this is a good example: A fizzy `Account` is not usefully alone — its invariants include "every account has a System user and exactly one owner". This factory assembles the whole aggregate in one call: it creates the root, then the two mandatory child `User` records, defaulting the owner's role and `verified_at` so the owner is born verified. Callers (`Signup#create_account`) never see a half-built account with no owner; the construction complexity of "what users must exist for an account to be valid" lives in exactly one place.

### Example 2: `Notifier.for` — abstract factory selecting the build strategy

`app/models/notifier.rb:5`

```ruby
class << self
  def for(source)
    case source
    when Event
      "Notifier::#{source.eventable.class}EventNotifier".safe_constantize&.new(source)
    when Mention
      MentionNotifier.new(source)
    end
  end
end
```

Why this is a good example: This is a textbook abstract factory. Given a polymorphic `source` (an `Event` or a `Mention`), it picks the concrete `Notifier` subclass — `Notifier::CardEventNotifier`, `Notifier::CommentEventNotifier`, or `Notifier::MentionNotifier` — and returns one ready to `#notify`. The `Notifiable` concern just calls `Notifier.for(self)&.notify`; it has no idea which subclass it gets, and adding a new notifiable type means adding a class, not editing the caller. The selection-and-construction logic is fully hidden behind one entry point.

### Example 3: `Eventable#track_event` — building a valid Event from intent

`app/models/concerns/eventable.rb:8`

```ruby
def track_event(action, creator: Current.user, board: self.board, **particulars)
  if should_track_event?
    board.events.create!(action: "#{eventable_prefix}_#{action}", creator:, board:, eventable: self, particulars:)
  end
end
```

Why this is a good example: An `Event` has hard invariants — it must reference a board, a creator, the polymorphic eventable, and an `action` string namespaced by the eventable type. Callers across the codebase say `track_event "title_changed", particulars: {...}` and never assemble the row themselves. The factory derives the prefixed action (`card_title_changed`), defaults the creator to `Current.user` and the board, gates creation on `should_track_event?` (e.g. only `published?` cards emit events), and uses `create!` so a malformed event can never persist silently. Construction knowledge that would otherwise be smeared across every model that emits events is centralized here.

### Example 4 (honorable mention): `Storage::Entry.record` — guarded class-method factory

`app/models/storage/entry.rb:20`

```ruby
def self.record(delta:, operation:, account:, board: nil, recordable: nil, blob: nil)
  return if delta.zero?
  return if account.destroyed?
  return unless recording

  entry = create! \
    account_id: account.id, board_id: board&.id,
    recordable_type: recordable&.class&.name, recordable_id: recordable&.id,
    blob_id: blob&.id, delta: delta, operation: operation,
    user_id: Current.user&.id, request_id: Current.request_id
  account.materialize_storage_later
  board&.materialize_storage_later unless board&.destroyed?
  entry
end
```

Why this is a good example: The factory owns the rules for when a storage entry should and should not exist (skip zero deltas, skip destroyed accounts, respect the recording flag) and stamps in cross-cutting context (`Current.user`, `Current.request_id`) so every entry is born with a consistent provenance. It also triggers the downstream materialization the aggregate needs to stay consistent. Callers just say "record this delta" and never construct the row directly.

> Other model-level factories worth noting that enforce born-valid invariants via callbacks rather than a builder method: `MagicLink` (`app/models/magic_link.rb`) generates a collision-checked unique code and sets an expiration in `before_validation`; `Account::JoinCode` (`app/models/account/join_code.rb`) generates a unique hyphenated code in `before_create`. These are idiomatic-Rails realizations of the same goal (see baseline below).

## Controller examples

> Controllers in fizzy are deliberately thin: most creation is plain `@board.cards.create!` / `@card.comments.create!` (idiomatic Rails, see baseline). The genuine "controller hands off to a factory" pattern appears where creation is too complex for a one-liner — the signup flow — so there is realistically **one** strong controller example plus a supporting one.

### Example 1: `Signups::CompletionsController#create` delegating to the `Signup` factory

`app/controllers/signups/completions_controller.rb:13` and the factory at `app/models/signup.rb:24`

```ruby
# controller
def create
  @signup = Signup.new(signup_params)
  if @signup.complete
    welcome_to_account
  else
    invalid_signup
  end
end

# Signup#complete (app/models/signup.rb:24)
def complete
  if valid?(:completion)
    begin
      @tenant = create_tenant
      create_account            # -> Account.create_with_owner + setup_customer_template
      true
    rescue => error
      destroy_account           # rollback the partially-built aggregate
      handle_account_creation_error(error)
      errors.add(:base, "Something went wrong, ...")
      false
    end
  else
    false
  end
end
```

Why this is a good example: The controller does not assemble anything — it constructs a `Signup` form-object factory and asks it to `#complete`. `Signup` then orchestrates the genuinely complex birth of an account: validating on the `:completion` context, creating an optional tenant, building the account-with-owner aggregate, generating the account name, and seeding a starter board — all inside a begin/rescue that calls `destroy_account` to tear down a partial result on failure. The invariant "a signup either produces a fully-seeded, owner-bearing account or nothing at all" is enforced by the factory, not the controller. This is the textbook DDD division: thin controller, rich factory.

### Example 2 (supporting): `CardsController#create` delegating to `User#draft_new_card_in`

`app/controllers/cards_controller.rb:18` and `app/models/user/accessor.rb:14`

```ruby
# controller
def create
  format.html do
    card = Current.user.draft_new_card_in(@board)
    redirect_to card_draft_path(card)
  end
  # ...
end

# User::Accessor (app/models/user/accessor.rb:14)
def draft_new_card_in(board)
  board.cards.find_or_initialize_by(creator: self, status: "drafted").tap do |card|
    card.update!(created_at: Time.current, updated_at: Time.current, last_active_at: Time.current)
  end
end
```

Why this is a good example: Creating a draft card is not a naive `create!` — it must be idempotent per user (find-or-initialize the user's existing draft on that board), set the right `status`, and stamp three timestamps so the card sorts correctly in activity views. The controller delegates that knowledge to a domain method on `User`, so it cannot accidentally create two drafts or forget `last_active_at`. The complexity of "what a valid new draft looks like" is hidden from the HTTP layer.

## Job examples

> Jobs in fizzy are mostly thin perform-and-delegate shells; the factory logic they invoke lives in the models. The genuine fits are jobs whose `perform` delegates into a domain factory, plus the bundle-creation path triggered from the notification lifecycle. Realistically there are **two** clear examples here.

### Example 1: `User#bundle` — find-or-create factory invoked off the notification lifecycle

`app/models/user/notifiable.rb:11` (driven by `Notification#bundle`, `app/models/notification.rb:59`)

```ruby
def bundle(notification)
  with_lock do
    find_or_create_bundle_for(notification)
  end
end

private
  def find_or_create_bundle_for(notification)
    find_bundle_for(notification) || expand_pending_bundle_for(notification) || create_bundle_for(notification)
  end

  def create_bundle_for(notification)
    notification_bundles.create!(starts_at: notification.updated_at)
  end
```

Why this is a good example: Deciding whether a notification joins an existing bundle, expands a pending one, or spawns a new `Notification::Bundle` is exactly the "complex creation logic" a factory should own. It runs under `with_lock` to keep the invariant that bundles never overlap (enforced again by `validate_no_overlapping` on the model), and the new bundle's window is auto-computed by `set_default_window` so a bundle is never created without a valid `starts_at`/`ends_at`. The notification persistence callback just calls `user.bundle(self)`; all the assembly rules are hidden.

### Example 2: `Account::DataImportJob` delegating reconstruction to `RecordSet`

`app/jobs/account/data_import_job.rb` (factory logic in `app/models/account/data_transfer/record_set.rb`)

```ruby
def perform(import)
  step :check do |step|
    import.check start: step.cursor,
      callback: ->(record_set:, file:) { step.set!([ record_set.model.name, file ]) }
  end

  step :process do |step|
    import.process start: step.cursor,
      callback: ->(record_set:, files:) { step.set!([ record_set.model.name, files.last ]) }
  end
end
```

Why this is a good example: The job is a thin resumable shell; the real reconstruction of domain objects from an export archive is owned by `Account::DataTransfer::RecordSet`. Before inserting anything, `RecordSet#check` enforces strong birth invariants — ID-to-filename match, no missing required fields, no pre-existing record or association conflicts (raising `IntegrityError`/`ConflictError`) — so the import either rebuilds a valid, conflict-free aggregate or aborts. The job's `discard_on Account::DataTransfer::RecordSet::IntegrityError` shows the factory's validation contract surfacing all the way up. This is a factory protecting invariants at creation time, just spread across a job + PORO because the work is batched and resumable.

> A closely related model-as-factory used by export jobs: `ZipFile.create_for` (`app/models/zip_file.rb:5`) is an abstract factory that inspects the attachment's storage service and returns an S3-backed or disk-backed zip builder accordingly — selecting the concrete strategy and hiding it from `Export#build`/`DataExportJob`.

## Idiomatic-Rails baseline

These patterns are the ACCEPTABLE, idiomatic-Rails realizations of "factory" for this codebase. Code that does only these things is fine and should NOT be flagged as a missing-factory smell:

- **`association.create!` / `build` in a controller or model** for a simple object with no required children and no derived state (e.g. `@card.comments.create!(comment_params)`, `Board.create!(board_params)`). The aggregate is trivial; Rails' own constructor is the factory.
- **`before_validation` / `before_create` callbacks** that fill defaults or generate values so the record is born valid (e.g. `MagicLink` code+expiration, `Account::JoinCode` code generation, `Card#assign_number`, `Notification::Bundle#set_default_window`). This is the Rails-idiomatic way to enforce creation invariants without a separate builder.
- **`belongs_to ..., default: -> { ... }`** to guarantee a required association is present at creation (e.g. `Card#account`/`creator`, `Event#account`, `Notification#account`/`card`). Acceptable substitute for a factory that would otherwise wire the parent.
- **`find_or_create_by!` / `create_or_find_by`** for idempotent creation (e.g. `Identity#join`, `Notifier#notify`). A legitimate lightweight factory idiom.
- **`ActiveModel::Model` form objects** (e.g. `Signup`) that wrap multi-step creation with context-specific validations. This is the *preferred* escalation when a one-liner is not enough — it is a factory, just expressed the Rails way.

A construction site only deserves a "missing factory" critique when it goes beyond these: hand-assembling an aggregate's required children inline in a controller/job, duplicating default/derived-state logic across call sites, or leaving an object observable in a half-built/invalid state between successive `update!` calls.

## Takeaways

- fizzy's strongest factories are **class-level builders** (`Account.create_with_owner`), **abstract factories that pick a concrete class** (`Notifier.for`, `ZipFile.create_for`), and **form-object orchestrators** (`Signup`) — each hides genuinely multi-step assembly and guarantees a born-valid result.
- Where creation is simple, fizzy correctly leans on idiomatic Rails (association `create!`, `before_*` callbacks, association defaults) instead of ceremony — so the presence of a bare `create!` is not by itself a defect.
- The clearest tell of a real factory here is **invariant enforcement at birth**: System+owner users for an account, prefixed-and-gated events, non-overlapping bundle windows, integrity-checked imports — the object cannot be created in a broken state.
- Controllers and jobs stay thin and delegate the hard creation to the domain, which is exactly the DDD layering the factory pattern is meant to produce.

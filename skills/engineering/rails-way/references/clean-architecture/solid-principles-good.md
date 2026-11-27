# SOLID Principles — Good Examples (fizzy)

This document catalogs exemplary applications of the five SOLID principles (SRP, OCP, LSP, ISP, DIP) in the `fizzy` codebase, scoped to `app/models` (+ concerns), `app/controllers` (+ concerns), `app/jobs`, and `db/schema.rb`. fizzy is a vanilla-Rails app, so several SOLID principles land as Rails idioms (concerns as role interfaces, polymorphic associations, factory dispatch). Where a principle is a loose fit in Rails, the closest genuine realization is documented and called out as such.

## Criteria

- **SRP** — a class/module has one reason to change / serves one actor.
- **OCP** — new behavior arrives as a new class/strategy that plugs into a stable mechanism, not as an edit to the original. **Prefer the new unit be *composed* (a stateless strategy PORO, a `delegated_type` recordable, a method on the domain object) over a subclass in a behavior-object inheritance tree. OCP met via a type-dispatched service tree still carries the SRP/LSP and composition cost in `solid-principles-bad.md` Operation Example 1 — credit the property, but it does not by itself lift #14 above `thin`.**
- **LSP** — subtypes (or swapped-in modules) honor the base class's published contract; callers don't special-case which concrete type they got.
- **ISP** — focused role interfaces (small concerns/duck-typed protocols) instead of one fat base class everything must satisfy.
- **DIP** — high-level code depends on an injected/resolved abstraction, not a hard-wired concrete class.

## Model examples

### Example 1: `Notifier` factory + polymorphic subclasses (OCP, LSP, DIP)

`app/models/notifier.rb:1` defines a base `Notifier` whose template method `notify` orchestrates recipient resolution and notification creation, deferring `recipients` and `creator` to subclasses. The factory resolves the concrete notifier from the source type:

```ruby
class Notifier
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

  def notify
    if should_notify?
      recipients.sort_by(&:id).map do |recipient|
        notification = Notification.create_or_find_by(user: recipient, card: source.card) do |n|
          n.source = source
          n.creator = creator
          n.unread_count = 1
        end
        # ...
      end
    end
  end
```

The subclasses each supply only their `recipients` rule (`app/models/notifier/card_event_notifier.rb:6`, `comment_event_notifier.rb:5`, `mention_notifier.rb:5`):

```ruby
class Notifier::MentionNotifier < Notifier
  alias mention source

  private
    def recipients
      mention.self_mention? ? [] : [ mention.mentionee ]
    end

    def creator
      mention.mentioner
    end
end
```

**Why this is a good example:** OCP — adding notifications for a new eventable type means writing a new `Notifier::XxxEventNotifier` that the `safe_constantize` dispatch picks up automatically; `notify` and `Notifier.for` never change. LSP — every subclass honors the base contract (`recipients` returns an enumerable of users, `creator` returns a user), so the template `notify` treats them interchangeably. DIP — `Notifiable#notify_recipients` (below) depends on the abstract `Notifier.for(self)`, never on a concrete notifier class.

### Example 2: `Notification::PushTarget` strategy with runtime registration (OCP, LSP, DIP)

`app/models/notification/push_target.rb:1` is an abstract strategy with a `process` contract that raises `NotImplementedError`; `Notification::PushTarget::Web` (`app/models/notification/push_target/web.rb:1`) is the only current concrete target. The host registers targets at boot via the `Pushable` concern (`app/models/notification/pushable.rb:10`):

```ruby
class_methods do
  def register_push_target(target)
    target = resolve_push_target(target)
    push_targets << target unless push_targets.include?(target)
  end
end

def push
  return unless pushable?
  self.class.push_targets.each { |target| push_to(target) }
end

private
  def push_to(target)
    target.process(self)
  end
```

Registration happens in an initializer, not in the model (`config/initializers/push_notifications.rb:2`): `Notification.register_push_target(:web)`.

**Why this is a good example:** OCP — a future `Notification::PushTarget::Email` or `::Sms` is added by writing the class and calling `register_push_target(:email)`; `push`/`push_to` never change. DIP — `push` iterates over `push_targets` (an injected collection of abstractions) and calls the uniform `process(self)` class method, depending on the `PushTarget` contract rather than `Web`. LSP — every target answers `process(notification)` and is invoked identically. The `class_attribute :push_targets` plus initializer registration is genuine dependency injection, not hard-wiring.

### Example 3: `Notification::DefaultPayload` hierarchy (LSP, OCP)

`app/models/notification/default_payload.rb:1` defines the payload contract (`to_h`, `title`, `body`, `url`, `category`, `high_priority?`) with safe defaults. `EventPayload` and `MentionPayload` subclass it and override only the methods that differ (`app/models/notification/event_payload.rb:1`, `mention_payload.rb:1`):

```ruby
class Notification::MentionPayload < Notification::DefaultPayload
  def title
    "#{mention.mentioner.first_name} mentioned you"
  end

  def body
    format_excerpt(mention.source.mentionable_content, length: 200)
  end

  def category = "mention"
  def high_priority? = true

  private
    def mention = notification.source
end
```

The concrete payload is resolved by string-dispatch from `source_type` (`app/models/notification/pushable.rb:36`): `"Notification::#{payload_type}Payload".constantize.new(self)`.

**Why this is a good example:** LSP — `Web#process` calls `notification.payload.to_h` (`push_target/web.rb:5`) and never asks which payload subclass it got; every subtype returns the same `{ title:, body:, url: }` shape, so substitution is total. OCP — a new notification source type just needs a `Notification::XxxPayload < DefaultPayload`; the dispatch in `payload`/`payload_type` and the web-push pipeline stay untouched. The base class supplying working defaults (not just abstract stubs) is what makes the subtypes drop-in safe.

### Example 4: `Search::Record` adapter swap + role interface (DIP, LSP, ISP)

`app/models/search/record.rb:1` mixes in a database-specific module chosen at load time from the connection adapter:

```ruby
class Search::Record < ApplicationRecord
  include const_get(connection.adapter_name)
  # ...
end
```

Both `Search::Record::SQLite` (`app/models/search/record/sqlite.rb:1`) and `Search::Record::Trilogy` (`app/models/search/record/trilogy.rb:1`) implement the **same** role interface — `matching(query, account_id)` scope, `search_fields(query)`, `for(account_id)`, and the instance methods `card_title` / `card_description` / `comment_body`. The `Searchable` concern depends only on that interface (`app/models/concerns/searchable.rb:52`):

```ruby
def search_record_class
  Search::Record.for(account_id)
end
```

`Trilogy#for` returns a sharded subclass; `SQLite#for` returns `self`. Callers never know which.

**Why this is a good example:** DIP — `Searchable` (high-level indexing policy) depends on the abstract `Search::Record.for(...)` and the `matching`/`upsert!` contract, not on any SQLite/MySQL specifics. LSP — the two adapter modules are fully substitutable behind that interface; production (MySQL/Trilogy, sharded) and test (SQLite/FTS5) swap with zero caller changes. ISP — the interface is the narrow set of methods search actually needs, not the full ActiveRecord surface.

### Example 5: `Storage::Totaled` + `calculate_real_storage_bytes` contract (ISP, LSP, DIP)

`app/models/concerns/storage/totaled.rb:1` gives any owner a storage-accounting role interface (`bytes_used`, `bytes_used_exact`, `materialize_storage`, `reconcile_storage`) while declaring one abstract hook (`totaled.rb:85`):

```ruby
def reconcile_storage
  # ... two-cursor consistency check ...
  real_bytes = calculate_real_storage_bytes
  # ...
end

private
  def calculate_real_storage_bytes
    raise NotImplementedError, "Subclass must implement calculate_real_storage_bytes"
  end
```

`Account::Storage` (`app/models/account/storage.rb:14`) and `Board::Storage` (`app/models/board/storage.rb:18`) each `include Storage::Totaled` and supply their own `calculate_real_storage_bytes` — Account delegates to its boards, Board sums blob bytes across cards/comments/embeds.

**Why this is a good example:** ISP — `Totaled` is a small, focused role mixed into exactly the two models that are "storage owners" (Account, Board), rather than bloating `ApplicationRecord`. LSP — `reconcile_storage`/`materialize_storage` are written against the `calculate_real_storage_bytes` contract and work identically for Account and Board. DIP — `Storage::ReconcileJob`/`MaterializeJob` depend on the `Totaled` interface (`owner.reconcile_storage`), not on Account or Board concretely. The explicit `NotImplementedError` publishes the contract that subtypes must honor.

> Note on SRP at the model layer: pure SRP is the weakest SOLID fit for Rails models, which legitimately own persistence + associations + validations. The closest genuine SRP realization here is the use of **per-responsibility concerns** — `Eventable`, `Searchable`, `Notifiable`, `Storage::Tracked`, `Storage::Totaled`, `Webhook::Triggerable` — each of which isolates one collaboration (event tracking, indexing, notifying, storage accounting, webhook firing) into a module with a single reason to change. The "fat model" is decomposed along responsibility seams rather than living as one monolithic class.

## Controller examples

### Example 1: Single-action resource controllers (SRP)

fizzy decomposes card mutations into many tiny controllers, each owning one resource/verb pair: `Cards::ClosuresController` (`app/controllers/cards/closures_controller.rb:1`), `Cards::WatchesController` (`watches_controller.rb:1`), `Cards::PinsController` (`pins_controller.rb:1`), plus assignments, goldnesses, not_nows, triages, taggings, etc.

```ruby
class Cards::WatchesController < ApplicationController
  include CardScoped

  def show
    fresh_when etag: @card.watch_for(Current.user) || "none"
  end

  def create
    @card.watch_by Current.user
    respond_to do |format|
      format.turbo_stream
      format.json { head :no_content }
    end
  end

  def destroy
    @card.unwatch_by Current.user
    # ...
  end
end
```

**Why this is a good example:** SRP — "watch a card" changes for entirely different reasons than "close a card" or "pin a card," and they live in entirely different controllers. There is no `CardsController#watch`/`#close`/`#pin` god-controller accumulating unrelated actions. Each controller has exactly one reason to change. The verbs map cleanly to REST (`create`/`destroy`/`show`) so each class stays a handful of lines.

### Example 2: `Authentication` / `Authorization` concerns as role interfaces (ISP, OCP)

`app/controllers/concerns/authentication.rb:1` and `authorization.rb:1` split the cross-cutting access policy into two focused concerns and expose **class-level extension points** instead of forcing controllers to override methods:

```ruby
# authentication.rb
class_methods do
  def require_unauthenticated_access(**options)
    allow_unauthenticated_access **options
    before_action :redirect_authenticated_user, **options
  end

  def allow_unauthenticated_access(**options)
    skip_before_action :require_authentication, **options
    before_action :resume_session, **options
    allow_unauthorized_access **options
  end
end
```

```ruby
# authorization.rb
class_methods do
  def allow_unauthorized_access(**options)
    skip_before_action :ensure_can_access_account, **options
  end
end
```

**Why this is a good example:** ISP — authentication (who are you) and authorization (may you access this account) are separate concerns a controller can mix in independently, rather than one fat `AccessControl` base. OCP — a controller opts out of the default policy declaratively (`allow_unauthenticated_access only: :show`) without editing the concern; the default-secure `before_action`s and the opt-out DSL are the stable mechanism, the per-controller declaration is the extension.

### Example 3: `*Scoped` concerns inject the lookup abstraction (DIP, SRP)

`BoardScoped` (`app/controllers/concerns/board_scoped.rb:1`) and `CardScoped` (`card_scoped.rb:1`) centralize tenant-safe record loading and expose it as `@board`/`@card`:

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

    def set_board
      @board = @card.board
    end
end
```

**Why this is a good example:** DIP — every action method (`ClosuresController#create`, `WatchesController#create`, etc.) depends on the `@card` abstraction provided by the concern, not on a hand-rolled `Card.find` scattered through each controller; the authorization-aware lookup (`Current.user.accessible_cards`) lives in exactly one place. SRP — "how do we securely resolve the current card/board" is one responsibility, owned by one module, reused by ~15 controllers. Changing the lookup (e.g. tightening access) is a one-file edit.

## Job examples

### Example 1: Thin delegating jobs (SRP, DIP)

Nearly every job is a one-line delegator to a domain object: `Notification::PushJob` (`app/jobs/notification/push_job.rb:1`), `NotifyRecipientsJob` (`notify_recipients_job.rb:1`), `Storage::MaterializeJob`/`ReconcileJob`, `Webhook::DeliveryJob`, `Mention::CreateJob`, `Card::ActivitySpike::DetectionJob`.

```ruby
class NotifyRecipientsJob < ApplicationJob
  discard_on ActiveJob::DeserializationError

  def perform(notifiable)
    notifiable.notify_recipients
  end
end
```

```ruby
class Storage::ReconcileJob < ApplicationJob
  class ReconcileAborted < StandardError; end
  queue_as :backend
  limits_concurrency to: 1, key: ->(owner) { owner }
  discard_on ActiveJob::DeserializationError
  retry_on ReconcileAborted, wait: 1.minute, attempts: 3

  def perform(owner)
    raise ReconcileAborted unless owner.reconcile_storage
  end
end
```

**Why this is a good example:** SRP — the job's single responsibility is the *async/retry/concurrency policy* (queue, `limits_concurrency`, `discard_on`, `retry_on`); the business logic lives in the model. The job changes when scheduling concerns change; the model changes when behavior changes. DIP — `perform` depends on the abstraction `owner.reconcile_storage` / `notifiable.notify_recipients` and works for any object satisfying that duck type (Account or Board for storage; Event or Mention for notify), never on a concrete class.

### Example 2: `AccountTenanted` cross-cutting concern (SRP, ISP, OCP)

`app/jobs/concerns/account_tenanted.rb:1` is `prepend`ed into `ApplicationJob` (`application_job.rb:2`) and transparently captures, serializes, and re-establishes the tenant context around every job:

```ruby
module AccountTenanted
  extend ActiveSupport::Concern

  prepended do
    attr_reader :account
    around_perform :with_account_context
  end

  def initialize(...)
    super
    @account = Current.account
  end

  def serialize
    super.merge({ "account" => @account&.to_gid })
  end

  private
    def with_account_context(&block)
      resolve_account!
      account.present? ? Current.with_account(account, &block) : yield
    end
end
```

**Why this is a good example:** SRP — multi-tenant context propagation is one concern, isolated in one module; no individual job mentions accounts. ISP — it's a focused role (serialize/deserialize/around-perform the account) rather than something baked into a fat base job. OCP — every existing and future job gets tenant-awareness for free via the `prepend` into `ApplicationJob`, with no edits to the jobs themselves; this is behavior extension by composition.

### Example 3: `SmtpDeliveryErrorHandling` opt-in error policy (ISP, OCP)

`app/jobs/concerns/smtp_delivery_error_handling.rb:1` packages a focused retry/rescue policy for mail-delivery jobs, mixed in only where relevant (e.g. `Notification::Bundle::DeliverJob`, `app/jobs/notification/bundle/deliver_job.rb:2`):

```ruby
module SmtpDeliveryErrorHandling
  extend ActiveSupport::Concern

  included do
    retry_on Net::OpenTimeout, Net::ReadTimeout, Socket::ResolutionError, wait: :polynomially_longer
    retry_on Net::SMTPServerBusy, wait: :polynomially_longer

    rescue_from Net::SMTPSyntaxError do |error|
      case error.message
      when /\A501 5\.1\.3/
        Sentry.capture_exception error, level: :info if Fizzy.saas?
      else
        raise
      end
    end
    # ...
  end
end
```

**Why this is a good example:** ISP — only jobs that actually send SMTP mail include this; non-mail jobs aren't burdened with SMTP error semantics they'd never hit, so the base `ApplicationJob` stays lean. OCP — the SMTP retry/classification rules can grow (new 5xx codes) by editing this one concern, and a new mailer job adopts the whole policy with a single `include`, no duplication. SRP — "how do we tolerate flaky mailservers" is one reason to change, captured once.

## Idiomatic-Rails baseline

The following patterns are treated as ACCEPTABLE here — they are the idiomatic-Rails realization of SOLID and should NOT be flagged as violations by the BAD phase:

- **Models enqueue their own jobs via `after_*_commit` callbacks** — e.g. `Searchable` (`after_create_commit :create_in_search_index`), `Notifiable` (`after_create_commit :notify_recipients_later`), `Pushable` (`after_save_commit :push_later`). The model knowing "I should be indexed/notified/pushed after commit" is acceptable; the heavy lifting still lives behind the job → domain-object delegation.
- **Concerns as role interfaces.** Decomposing a model along responsibility seams via `ActiveSupport::Concern` modules (`Eventable`, `Searchable`, `Notifiable`, `Storage::*`, `Webhook::Triggerable`) is the accepted SRP/ISP realization for Rails — not "extract a service object."
- **String/`constantize` factory dispatch** (`"Notifier::#{...}".safe_constantize`, `"Notification::#{payload_type}Payload".constantize`) is accepted as the OCP/DIP plug-in mechanism, in lieu of a registered DI container.
- **Polymorphic associations** (`source`, `searchable`, `eventable`, storage `owner`/`recordable`) are the accepted way to depend on an abstract role rather than a concrete model.
- **Skinny single-verb resource controllers** that mutate via a domain method and `respond_to` (turbo_stream + json) are the accepted SRP shape — controllers are thin, business logic is on the model.
- **`prepend`/`include` of cross-cutting concerns into `ApplicationJob`/`ApplicationController`** (e.g. `AccountTenanted`, `Authentication`) is accepted OCP — global behavior added by composition, not by editing every subclass.
- **A model owning persistence + associations + validations + a few domain methods in one class** is NOT an SRP violation by itself; that is the Active Record pattern. SRP is judged by whether *distinct collaborations* have been pulled into concerns/collaborators, not by line count.

## Takeaways

- fizzy's strongest SOLID wins are **OCP/LSP/DIP via small polymorphic hierarchies behind a factory** (`Notifier`, `PushTarget`, `*Payload`) and **a swappable role interface chosen at load time** (`Search::Record` SQLite/Trilogy adapters) — new behavior is a new class the existing mechanism discovers, never an edit to the orchestrator. **Note all of these are AR-model or model-resolved, shallow, reached *through* the domain model, the base carrying real orchestration, the subtype supplying only a small stateless rule. The same surface built as a standalone, type-dispatched *operation/service tree* — base raising `NotImplementedError`, deep inheritance, the subclass owning the whole operation, `Tree.run(model)` — is the anti-pattern in `solid-principles-bad.md` Operation Example 1, not a win. "Small polymorphic hierarchy behind a factory" is praise for `Notifier`'s *structure*, not a blank cheque for any subclass tree with clean dispatch.**
- **SRP shows up as decomposition, not file count**: per-responsibility concerns on models, single-verb controllers, and one-line delegating jobs that own only the async policy while the domain object owns behavior.
- **ISP and DIP are realized through concerns + duck-typed contracts** (`Storage::Totaled`'s `calculate_real_storage_bytes`, `Searchable`'s documented host interface, `PushTarget#process`) — abstractions are narrow, published (often via `NotImplementedError`), and injected/resolved rather than hard-wired.
- When judging the BAD phase, hold examples against the idiomatic-Rails baseline above: callback-enqueued jobs and Active Record fat-by-design models are acceptable; god-controllers, `case`-on-type dispatch that must be edited for each new type, and concrete-class dependencies where an abstraction already exists are not.

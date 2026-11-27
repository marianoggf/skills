# Code Smells & Heuristics — Exemplary Applications (fizzy)

Code smells are surface indicators of deeper design problems — duplication, feature envy, magic numbers, dead code, shotgun surgery, and bloated responsibilities — that signal where refactoring should be targeted under the Boy Scout Rule. This document catalogs places in the in-scope `fizzy` code (models + concerns, controllers + concerns, jobs) where these smells are conspicuously *absent* because the design actively removes them. Each example is a real, accurately-copied snippet paired with the specific heuristic it honors.

## Criteria

- **Duplication removed via shared helpers / concerns** — one definition reused, not copy-pasted across siblings.
- **Methods live near the data they use** — no feature envy; behavior sits on the object that owns the state.
- **Magic numbers replaced with named constants** — thresholds, durations, and limits given intention-revealing names.
- **Dead / unreachable code removed** — no commented-out logic left "just in case", no never-hit branches.
- **Related logic consolidated** — a single change point, no shotgun surgery across many files.
- **Responsibilities kept narrow** — small objects/methods with one reason to change.

## Model examples

### Example 1: `Webhook::DelinquencyTracker` — named thresholds + narrow responsibility

`app/models/webhook/delinquency_tracker.rb:1-43`

```ruby
class Webhook::DelinquencyTracker < ApplicationRecord
  DELINQUENCY_THRESHOLD = 10
  DELINQUENCY_DURATION = 1.hour

  belongs_to :account, default: -> { webhook.account }
  belongs_to :webhook

  def record_delivery_of(delivery)
    if delivery.succeeded?
      reset
    else
      mark_first_failure_time if consecutive_failures_count.zero?
      increment!(:consecutive_failures_count, touch: true)

      webhook.deactivate if delinquent?
    end
  end

  private
    def delinquent?
      failing_for_too_long? && too_many_consecutive_failures?
    end

    def too_many_consecutive_failures?
      consecutive_failures_count >= DELINQUENCY_THRESHOLD
    end
```

Why this is a good example: The two magic numbers that define "delinquent" (`10` failures, `1.hour` window) are extracted into `DELINQUENCY_THRESHOLD` and `DELINQUENCY_DURATION`, and the boolean logic that uses them is named (`delinquent?`, `failing_for_too_long?`, `too_many_consecutive_failures?`). The whole class has one narrow responsibility — tracking consecutive webhook failures and deciding when to deactivate — and that decision lives on the object that owns the failure counters, with no feature envy reaching into `Webhook` for the data.

### Example 2: `Card::Entropic` — magic-number cutoff named + consolidated query optimization

`app/models/card/entropic.rb:18-36`

```ruby
class_methods do
  # Iterates per account, grouping the account's boards by their effective
  # auto-postpone period (board override, else account default). Each group
  # queries with a single constant cutoff, so `account_id = ? AND
  # last_active_at <= ?` rides the existing index instead of computing the
  # threshold per row across every card in the system.
  def auto_postpone_all_due(as_of: Time.now)
    Account.find_each do |account|
      account.boards.includes(:entropy).group_by(&:auto_postpone_period).each do |period, boards|
        account.cards.active
          .where(board_id: boards.map(&:id))
          .where(last_active_at: ..(as_of - period))
          .find_each do |card|
            card.auto_postpone(user: account.system_user)
          end
      end
    end
  end
end
```

Why this is a good example: The auto-postpone cutoff logic is consolidated into one class method instead of being recomputed at each call site (no shotgun surgery), and the comment documents *why* the per-account grouping exists — so the query uses a constant cutoff that rides an index rather than computing a per-row threshold. The effective period comes from a single delegated source (`auto_postpone_period`), so board-vs-account precedence is decided in one place.

### Example 3: `MagicLink` — named CODE_LENGTH / EXPIRATION_TIME, no duplicated expiry math

`app/models/magic_link.rb:1-43`

```ruby
class MagicLink < ApplicationRecord
  CODE_LENGTH = 6
  EXPIRATION_TIME = 15.minutes

  scope :active, -> { where(expires_at: Time.current...) }
  scope :stale, -> { where(expires_at: ..Time.current) }

  before_validation :generate_code, on: :create
  before_validation :set_expiration, on: :create

  private
    def generate_code
      self.code ||= loop do
        candidate = Code.generate(CODE_LENGTH)
        break candidate unless self.class.exists?(code: candidate)
      end
    end

    def set_expiration
      self.expires_at ||= EXPIRATION_TIME.from_now
    end
```

Why this is a good example: `6` and `15.minutes` are given intention-revealing names (`CODE_LENGTH`, `EXPIRATION_TIME`) and each is referenced exactly once, so changing the code length or the link lifetime is a one-line edit. Expiry semantics are consolidated: the `active`/`stale` scopes and `set_expiration` all derive from the same notion of `expires_at`, removing any chance of two slightly-different definitions of "expired" drifting apart.

### Example 4: `Eventable` — shared concern eliminates per-model event duplication

`app/models/concerns/eventable.rb:1-25`

```ruby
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

  private
    def should_track_event?
      true
    end

    def eventable_prefix
      self.class.name.demodulize.underscore
    end
end
```

Why this is a good example: Event tracking is defined once and mixed into every eventable model rather than copy-pasted (duplication removed via a shared concern). `eventable_prefix` derives the action namespace from the class itself instead of each model hardcoding its own string. `should_track_event?` is a template method with a sane default that subtypes (e.g. `Card::Eventable`) override — so the gate lives in one place and specialization is opt-in, not scattered.

## Controller examples

### Example 1: `CardScoped` — shared scoping + lookup, no duplicated `set_card`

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

    def set_board
      @board = @card.board
    end

    def render_card_replacement
      render turbo_stream: turbo_stream.replace([ @card, :card_container ], partial: "cards/container", method: :morph, locals: { card: @card.reload })
    end
```

Why this is a good example: The many card-nested controllers (comments, assignments, tags, etc.) would otherwise each repeat the same authorized lookup (`Current.user.accessible_cards.find_by!`) and the same Turbo replacement — classic duplication and shotgun surgery. Consolidating them into one concern means the access rule and the replacement markup each have a single change point. The lookup also goes through `accessible_cards`, so authorization lives near the data it scopes rather than being re-derived per action.

### Example 2: `Authorization` — access gates consolidated, no per-action repetition

`app/controllers/concerns/authorization.rb:19-44`

```ruby
private
  def ensure_admin
    head :forbidden unless Current.user.admin?
  end

  def ensure_staff
    head :forbidden unless Current.identity.staff?
  end

  def authenticated_account_access?
    Current.account.present? && authenticated?
  end

  def ensure_can_access_account
    unless Current.account.active? && Current.user&.active?
      respond_to do |format|
        format.html { redirect_to session_menu_path(script_name: nil) }
        format.json { head :forbidden }
      end
    end
  end
```

Why this is a good example: Every "is this person allowed here?" decision (`ensure_admin`, `ensure_staff`, `ensure_can_access_account`) is named and defined once in a single concern rather than re-implemented as ad-hoc `head :forbidden unless ...` lines smeared across controllers — eliminating duplication and shotgun surgery when an authorization rule changes. The class-methods (`allow_unauthorized_access`, `require_access_without_a_user`) give controllers a small declarative vocabulary instead of raw `skip_before_action` calls everywhere.

### Example 3: `CurrentTimezone` — one cookie-parsing helper, memoized, no scattered duplicates

`app/controllers/concerns/current_timezone.rb:1-24`

```ruby
# FIXME: This should move upstream to Rails. It's a good pattern.
module CurrentTimezone
  extend ActiveSupport::Concern

  included do
    around_action :set_current_timezone
    helper_method :timezone_from_cookie
    etag { timezone_from_cookie }
  end

  private
    def set_current_timezone(&)
      Time.use_zone(timezone_from_cookie, &)
    end

    def timezone_from_cookie
      @timezone_from_cookie ||= begin
        timezone = cookies[:timezone]
        ActiveSupport::TimeZone[timezone] if timezone.present?
      end
    end
end
```

Why this is a good example: Reading and validating the timezone cookie is defined exactly once and reused by the around-action, the view helper, and the ETag — three consumers, one parser, memoized so it is computed once per request. Without the concern this cookie-parsing would be duplicated in any controller that cares about timezone. The behavior also lives next to the data it touches (the request cookies), not pulled out into a distant service.

### Example 4: `FilterScoped` — filter construction consolidated behind permitted params

`app/controllers/concerns/filter_scoped.rb:9-28`

```ruby
private
  def set_filter
    if params[:filter_id].present?
      @filter = Current.user.filters.find(params[:filter_id])
    else
      @filter = Current.user.filters.from_params filter_params
    end
  end

  def filter_params
    params.with_defaults(**Filter.default_values).permit(*Filter::PERMITTED_PARAMS)
  end
```

Why this is a good example: The "load a saved filter by id, otherwise build one from request params" branch is written once and shared by every controller that lists cards, removing duplicated filter-construction logic. The permitted attributes and defaults are owned by the `Filter` model (`Filter::PERMITTED_PARAMS`, `Filter.default_values`) rather than re-listed in the controller — so the param whitelist lives next to the model that defines those fields, not envious of it.

## Job examples

### Example 1: `AccountTenanted` — tenant context defined once for every job

`app/jobs/concerns/account_tenanted.rb:7-46`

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
      if account.present?
        Current.with_account(account, &block)
      else
        yield
      end
    end

    def resolve_account!
      if @account_gid
        @account = GlobalID::Locator.locate(@account_gid)
      end
    rescue ActiveRecord::RecordNotFound
      raise ActiveJob::DeserializationError
    end
end
```

Why this is a good example: Every job in the app needs to run inside the right account tenant, and this concern captures, serializes, and restores that context in exactly one place (prepended into `ApplicationJob`) — instead of each job duplicating `Current.with_account(...)` setup. The header comment documents *why* account resolution is deferred to `around_perform` (so a missing account raises `DeserializationError` where `discard_on` can catch it), preventing a subtle bug from being "fixed" repeatedly across jobs.

### Example 2: `SmtpDeliveryErrorHandling` — SMTP failure policy in one named concern

`app/jobs/concerns/smtp_delivery_error_handling.rb:4-35`

```ruby
included do
  # Retry delivery to possibly-unavailable remote mailservers.
  retry_on Net::OpenTimeout, Net::ReadTimeout, Socket::ResolutionError, wait: :polynomially_longer

  # Net::SMTPServerBusy is SMTP error code 4xx, a temporary error.
  retry_on Net::SMTPServerBusy, wait: :polynomially_longer

  # SMTP error 50x.
  rescue_from Net::SMTPSyntaxError do |error|
    case error.message
    when /\A501 5\.1\.3/
      Sentry.capture_exception error, level: :info if Fizzy.saas?
    else
      raise
    end
  end

  # SMTP error 5xx except 50x and 53x.
  rescue_from Net::SMTPFatalError do |error|
    case error.message
    when /\A550 5\.1\.1/, /\A552 5\.6\.0/, /\A555 5\.5\.4/
      Sentry.capture_exception error, level: :info if Fizzy.saas?
    else
      raise
    end
  end
end
```

Why this is a good example: The full policy for which SMTP errors are retried, swallowed, or re-raised is consolidated into one concern instead of being copied into every mailer-sending job — a textbook removal of shotgun surgery, since tuning retry behavior is now a single-file change. Each cryptic SMTP status code is annotated in a comment, turning otherwise-magic regexes (`501 5.1.3`, `550 5.1.1`) into documented intent.

### Example 3: `SearchReindexJob` — explicit limit param replaces a hidden magic threshold

`app/jobs/search_reindex_job.rb:20-32, 50-55`

```ruby
def perform(batch_size: 100, log_every: 1000, rich_text_limit: 100_000)
  step :cards do |step|
    processed = 0
    Card.published
        .left_joins(:rich_text_description)
        .where("action_text_rich_texts.body IS NULL OR OCTET_LENGTH(action_text_rich_texts.body) <= ?", rich_text_limit)
        .includes(:rich_text_description)
        .find_each(start: step.cursor, batch_size: batch_size) do |card|
      safely_reindex(card)
      processed += 1
      log_progress(:cards, processed, card.id) if (processed % log_every).zero?
      step.advance! from: card.id
    end
  end
  # ... comments step mirrors the same shape ...

  private
    def safely_reindex(record)
      record.reindex
    rescue StandardError => e
      Rails.error.report(e, context: { record_type: record.class.name, record_id: record.id })
    end
```

Why this is a good example: Every tuning knob — batch size, log cadence, and the rich-text byte cap — is a named keyword argument with a documented default rather than an inline literal, and the header comment explains *why* `rich_text_limit` exists (a real OOM the team hit). The reindex-and-report and progress-logging behaviors are each extracted into one small private method (`safely_reindex`, `log_progress`) and reused by both the cards and comments steps, so the duplication between the two passes is limited to the query shape, not the error handling.

### Example 4: `Storage::ReconcileJob` — narrow responsibility, named sentinel error

`app/jobs/storage/reconcile_job.rb:1-13`

```ruby
class Storage::ReconcileJob < ApplicationJob
  class ReconcileAborted < StandardError; end

  queue_as :backend
  limits_concurrency to: 1, key: ->(owner) { owner }

  discard_on ActiveJob::DeserializationError
  retry_on ReconcileAborted, wait: 1.minute, attempts: 3

  def perform(owner)
    raise ReconcileAborted, "Could not get stable snapshot for #{owner.class}##{owner.id}" unless owner.reconcile_storage
  end
end
```

Why this is a good example: The job does exactly one thing — delegate to `owner.reconcile_storage` — so the actual reconciliation logic lives on the owner (no feature envy), and the job only owns the orchestration concerns (concurrency limit, retry policy, discard policy). The retryable failure mode is a named class (`ReconcileAborted`) wired to a declarative `retry_on`, instead of a bare `raise "..."` or a magic retry count buried in procedural code.

## Idiomatic-Rails baseline

These conventional Rails patterns are treated as ACCEPTABLE here — they are *not* counted as smells even though they superficially resemble one. They form the contrast yardstick for the BAD phase:

- **`extend ActiveSupport::Concern` mixins** with an `included do ... end` block declaring associations/scopes/callbacks. Repetition of the `module X; extend ActiveSupport::Concern; included do` boilerplate across concerns is framework idiom, not duplication.
- **Thin RESTful controller actions** that load via `before_action`, mutate, and `respond_to`/`render`/`redirect_to` — including the standard `respond_to { |format| format.html ...; format.json ... }` shape. A handful of near-identical CRUD actions is idiomatic, not copy-paste duplication.
- **Short DSL-style declarations** — `belongs_to`, `has_many`, `scope`, `enum`, `validates`, `store`, `delegate`, `queue_as`, `retry_on`, `discard_on`, `limits_concurrency`. These one-liners are configuration, not undersized methods.
- **`head :forbidden` / `head :no_content` guards and small private setters** (`set_board`, `set_card`, `*_params`). Tiny single-purpose controller privates are expected.
- **Template-method hooks with trivial default bodies** (e.g. `should_track_event? = true`, an empty `event_was_created`) — intentional extension points, not dead code.
- **Delegation to the domain model** from controllers/jobs (`@card.destroy!`, `owner.reconcile_storage`, `Notification::Bundle.deliver_all`). A job/controller that mostly delegates is correct altitude, not an anemic shell.
- **Standard Rails durations and AS unit helpers** (`15.minutes`, `100.kilobytes`, `7.days`) assigned to a named constant — the unit literal itself is idiomatic; only an *unnamed, repeated* literal at a call site is a smell.

## Takeaways

- The codebase consistently turns thresholds and durations into named constants (`DELINQUENCY_THRESHOLD`, `STALLED_AFTER_LAST_SPIKE_PERIOD`, `EXPIRATION_TIME`, `MAX_RESPONSE_SIZE`) referenced once, so each policy has a single, intention-revealing change point.
- Cross-cutting behavior (event tracking, mentions, account tenancy, SMTP error policy, controller scoping) is pulled into shared concerns, which is the primary defense against duplication and shotgun surgery here.
- Logic reliably lives on the object that owns the data — jobs and controllers stay thin and delegate to models — so feature envy is rare and responsibilities stay narrow.
- Where a non-obvious decision exists (deferred account resolution, the indexed auto-postpone grouping, the `rich_text_limit` OOM guard), a comment captures the *why*, which is what stops a future maintainer from "cleaning up" working code and reintroducing a bug.

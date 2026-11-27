# Comments & Formatting — Good Examples (fizzy)

This document collects exemplary applications of *Comments & Formatting* in the fizzy codebase (37signals' Kanban tool): strategic comments that explain **why** rather than **what**, paired with formatting that keeps code scannable. Scope is limited to `app/models` (+ concerns), `app/controllers` (+ concerns), `app/jobs`, and `db/schema.rb` — views, helpers, serializers, and assets are excluded. The whole repo is formatted with RuboCop Omakase (`.rubocop.yml` inherits `rubocop-rails-omakase`), so consistent layout — `private` indented one level with its methods nested under it, `\` line continuations, aligned hash assignments — is a baseline you can assume everywhere.

## Criteria

- **Comments explain *why*, not *what*** — rationale, hazards, and history the code can't express on its own.
- **Vertical openness between concepts, density within** — blank lines separate ideas; related lines stay grouped.
- **Variables declared near their use** — no top-of-method clutter for values used much later.
- **High-level methods above details (newspaper metaphor)** — public API and intent read first; helpers sink below.
- **Legal / public-API / interface docs retained** — contracts that callers or subclasses rely on are documented.
- **Consistent formatting** — a single linter/formatter (RuboCop Omakase here) applied throughout.

## Model examples

### Example 1: `Notifier#notify` — inline comments justify two non-obvious lines (`app/models/notifier.rb:15-38`)

```ruby
def notify
  if should_notify?
    # Processing recipients in order avoids deadlocks if notifications overlap.
    recipients.sort_by(&:id).map do |recipient|
      notification = Notification.create_or_find_by(user: recipient, card: source.card) do |n|
        n.source = source
        n.creator = creator
        n.unread_count = 1
      end

      unless notification.previously_new_record?
        # Always include source_type in the update to prevent a race condition between
        # concurrent Event and Mention notifier jobs: without this, Rails' dirty tracking
        # may skip source_type when it hasn't changed from the stale in-memory value,
        # even though another job has since modified it in the database, leaving
        # source_type and source_id mismatched.
        notification.source_type_will_change!
        notification.update!(source: source, creator: creator, read_at: nil, unread_count: notification.unread_count + 1)
      end

      notification
    end
  end
end
```

**Why this is a good example:** Both comments earn their place by explaining *why* lines that look pointless are mandatory. `sort_by(&:id)` looks like cosmetic ordering until the comment reveals it's deadlock avoidance; `source_type_will_change!` looks like a no-op until the comment explains the concurrent-job race it defends against. Neither could be inferred from the code, and removing either line would silently reintroduce a production bug. Density within the loop is high, but the blank line before `notification` and the openness around each commented block keep the two concerns visually separated.

### Example 2: `Storage::Totaled#reconcile_storage` — header comment captures algorithm intent and the caller contract (`app/models/concerns/storage/totaled.rb:14-78`)

```ruby
  # Fast: materialized snapshot (may be slightly stale)
  def bytes_used
    storage_total&.bytes_stored || 0
  end

  # Exact: snapshot + pending entries
  def bytes_used_exact
    create_or_find_storage_total.current_usage
  end

  # ...

  # Reconcile ledger against actual attachment storage.
  #
  # Uses two-cursor approach for consistency: capture cursor before AND after the
  # scan. If they differ, entries were added during the scan and we can't get an
  # accurate diff without risking double-counting or undercounting.
  #
  # Returns true if reconciled successfully, false if aborted due to concurrent
  # writes. Caller (ReconcileJob) handles retries to avoid amplification.
  def reconcile_storage
    cursor_before = storage_entries.maximum(:id)
    real_bytes = calculate_real_storage_bytes
    cursor_after = storage_entries.maximum(:id)
```

**Why this is a good example:** The terse one-liners on `bytes_used` / `bytes_used_exact` are the perfect dose of *why* — "Fast (maybe stale)" vs "Exact" tells a caller which to pick without forcing them to read the bodies. The `reconcile_storage` header documents the two-cursor *strategy* (not the mechanics, which the code shows), states the boolean return contract, and even names the caller (`ReconcileJob`) and *its* responsibility. The three cursor variables are declared exactly where they're used — `cursor_after` appears right after the scan it measures, not pre-declared at the top.

### Example 3: `Storage::Tracked` & `Storage` constant — module/constant docs that act as load-bearing maintenance contracts (`app/models/concerns/storage/tracked.rb:1-9`, `app/models/storage.rb:6-13`)

```ruby
# Storage tracking is a business abstraction - we count what users upload.
# Original upload bytes only; variants/previews/derivatives excluded.
# Physical storage optimizations (deduplication, compression) don't affect quotas.
module Storage::Tracked
  extend ActiveSupport::Concern

  included do
    before_update :track_board_transfer, if: :board_transfer?
  end
```

```ruby
  # Record types that participate in storage tracking (ledger entries created on attach).
  # The no-reuse validation uses this to scope its check.
  #
  # IMPORTANT: Update this constant when adding tracked attachments to new models.
  # If you add a direct attachment (not via RichText embeds) to Comment, Board, or
  # another model with Storage::Tracked, you must add its record_type here or the
  # no-reuse validation won't protect it.
  TRACKED_RECORD_TYPES = %w[Card ActionText::RichText].freeze
```

**Why this is a good example:** The module-level comment establishes the *domain definition* of "storage" (a business abstraction, original bytes only) that nothing in the code could communicate — it's the reason the rest of the storage subsystem makes the choices it does. The constant comment is a true public-API/maintenance contract: it names exactly when a future contributor must touch this line and the silent security consequence (no-reuse validation gap) of forgetting. This is the legitimate use of an `IMPORTANT:` callout — a non-local invariant a reader at the edit site genuinely cannot see.

> Honorable mentions in the same vein: `Card::Commentable` (`app/models/card/commentable.rb:15-17`) explains *why* it streams comments in batches ("Cards can have thousands of comments; most won't have attachments"); `Color.for_value` (`app/models/color.rb:5-15`) documents the legacy-export fallback it has to tolerate.

## Controller examples

### Example 1: `Authentication` concern — newspaper layout, public DSL on top, details below (`app/controllers/concerns/authentication.rb:1-46`)

```ruby
module Authentication
  extend ActiveSupport::Concern

  included do
    before_action :require_account # Checking and setting account must happen first
    before_action :require_authentication
    helper_method :authenticated?
    helper_method :email_address_pending_authentication

    etag { Current.identity.id if authenticated? }

    include Authentication::ViaMagicLink, LoginHelper
  end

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
    # ...
  end

  private
    def authenticated?
      Current.identity.present?
    end
```

**Why this is a good example:** Classic newspaper structure — the `included` block and the public `class_methods` DSL (`require_unauthenticated_access`, `allow_unauthenticated_access`) sit at the top so a reader sees the *vocabulary* the concern offers before any plumbing. The private predicates and session helpers descend below in decreasing altitude. The single inline comment, `# Checking and setting account must happen first`, explains the *why* behind callback ordering — the one thing the line itself can't reveal — without narrating any of the self-explanatory lines around it.

### Example 2: `Notifications::TraysController#show` — comment defends a deliberate caching choice (`app/controllers/notifications/trays_controller.rb:4-13`)

```ruby
  def show
    @notifications = unread_notifications
    if include_read?
      @notifications += read_notifications
    end

    # Invalidate on the whole set instead of the unread set since the max updated at in the unread set
    # can stay the same when reading old notifications.
    fresh_when etag: [ Current.user.notifications, include_read? ]
  end

  private
    def unread_notifications
      Current.user.notifications.unread.preloaded.ordered.limit(MAX_ENTRIES_LIMIT)
    end
```

**Why this is a good example:** `fresh_when etag: [ Current.user.notifications, ... ]` looks like it caches on too broad a scope — a reviewer's instinct would be to narrow it to `.unread`. The comment pre-empts exactly that "optimization" by explaining the staleness bug it would cause (the unread set's max `updated_at` doesn't move when you read old notifications). The action body stays at a high level by delegating to the well-named `unread_notifications` / `read_notifications` / `include_read?` private helpers that follow.

### Example 3: `BlockSearchEngineIndexing` concern — concise *why* for an opaque header (`app/controllers/concerns/block_search_engine_indexing.rb:1-14`)

```ruby
# Tell crawlers like Googlebot to drop pages entirely from search results, even
# if other sites link to it
module BlockSearchEngineIndexing
  extend ActiveSupport::Concern

  included do
    after_action :block_search_engine_indexing
  end

  private
    def block_search_engine_indexing
      headers["X-Robots-Tag"] = "none"
    end
end
```

**Why this is a good example:** `X-Robots-Tag: none` is a cryptic HTTP header most readers won't recognize. The two-line module doc translates it into intent (de-index even when linked from elsewhere) — the *why* and effect — rather than restating the header name. The module is otherwise self-documenting through naming, so it needs no further comments, demonstrating restraint. (Compare `Public::Boards::ColumnsController` at `app/controllers/public/boards/columns_controller.rb:9`, where a one-liner flags that `set_card` is intentionally overridden empty because this controller fetches by `params[:id]` — a comment that prevents a "dead method" deletion.)

## Job examples

### Example 1: `SearchReindexJob` — header documents purpose, idempotency, and a hard-won safety valve (`app/jobs/search_reindex_job.rb:1-20`)

```ruby
# Repair task — reindexes every searchable Card and Comment in the database.
# Intended to be invoked manually after a search-index loss event. Not a recurring job.
#
# Idempotent: Searchable#reindex upserts by (searchable_type, searchable_id).
# Continuable: if the worker is interrupted, the job resumes from the last-processed id.
#
# `rich_text_limit` is a safety valve against unbounded bodies: records whose rich text
# exceeds the limit (in bytes) are filtered out at the SQL level, so they never materialize
# in Ruby. Without it, a single pathological body can stall the batch query or OOM the
# worker during preload, which has happened in practice.
#
# Usage:
#   SearchReindexJob.perform_later
#   SearchReindexJob.perform_later(batch_size: 500, log_every: 100, rich_text_limit: 50_000)
class SearchReindexJob < ApplicationJob
  include ActiveJob::Continuable
```

**Why this is a good example:** Every line of this header is *why*-knowledge a reader can't derive from the code: that it's a manual repair tool (not a cron), that it's safe to re-run (idempotent) and resumable (continuable), and crucially the **rationale** for `rich_text_limit` — an OOM that "has happened in practice." The grouped blank-line sections (purpose / guarantees / safety valve / usage) give vertical openness between distinct concepts, and the runnable `Usage:` examples double as public-API documentation for an operator invoking it from a console.

### Example 2: `AccountTenanted` concern — header explains *why* account resolution is deferred (`app/jobs/concerns/account_tenanted.rb:1-18`)

```ruby
# Serializes the current account into job data so that jobs run
# within the correct account context via Current.with_account.
#
# Account resolution is deferred to an around_perform callback so
# that missing accounts raise DeserializationError inside the
# execution path where discard_on can handle it.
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
```

**Why this is a good example:** The second paragraph is the standout — it explains a subtle *design decision* (resolving the account in `around_perform` rather than `deserialize`) and the exact reason for it: so a missing account raises `DeserializationError` where `discard_on` can catch it. Without this note, a maintainer would "tidy up" by moving resolution into `deserialize` and break the discard path. The two paragraphs are openly separated — one for *what it does*, one for *why it's structured this way*.

### Example 3: `SmtpDeliveryErrorHandling` — vendor failure taxonomy documented at each live policy hook (`app/jobs/concerns/smtp_delivery_error_handling.rb:1-35`)

```ruby
module SmtpDeliveryErrorHandling
  extend ActiveSupport::Concern

  included do
    # Retry delivery to possibly-unavailable remote mailservers.
    retry_on Net::OpenTimeout, Net::ReadTimeout, Socket::ResolutionError, wait: :polynomially_longer

    # Net::SMTPServerBusy is SMTP error code 4xx, a temporary error.
    # Common one we've seen is 452 4.3.1 Insufficient system storage.
    # Patiently retry.
    retry_on Net::SMTPServerBusy, wait: :polynomially_longer

    # SMTP error 50x.
    rescue_from Net::SMTPSyntaxError do |error|
      case error.message
      when /\A501 5\.1\.3/
        # Ignore undeliverable email addresses.
        Sentry.capture_exception error, level: :info if Fizzy.saas?
      else
        raise
      end
    end

    # SMTP error 5xx except 50x and 53x.
    # * 550 5.1.1: Unknown users
    # * 552 5.6.0: Message/headers too large
    rescue_from Net::SMTPFatalError do |error|
      # ... same shape: known-benign codes go to Sentry as info, everything else re-raises
```

**Why this is a good example:** Every comment here is live, fizzy-authored *why*-knowledge attached to a real (not commented-out) policy hook. The SMTP-code semantics can't be inferred from the exception class names ("Net::SMTPServerBusy is SMTP error code 4xx, a temporary error"), the field experience justifies the patient retry ("Common one we've seen is 452 4.3.1 Insufficient system storage"), and the per-branch rationale ("Ignore undeliverable email addresses") explains why exactly one 501 sub-code is downgraded to a Sentry info while every other 50x re-raises. Deleting these comments would genuinely lose knowledge — a maintainer would have to re-derive which SMTP codes are transient versus permanent from RFCs and incident history. The concern sits in `app/jobs/concerns/` beside Example 2's `AccountTenanted`, and the declarative anatomy (`retry_on` / `rescue_from` stanzas, each with its own comment block and vertical separation) keeps every failure class scannable.

> Most jobs in fizzy are deliberately comment-free one-liners (`perform(x) { x.do_thing }`) — see the baseline below. That is correct: a self-explanatory job needs no prose. Only the three jobs above carry genuine *why*-knowledge worth documenting, so the bar is met without padding.

## Idiomatic-Rails baseline

These idiomatic Rails/Omakase patterns are treated as **acceptable** for this topic — they are *not* counted as comment-or-formatting smells in the contrasting BAD phase:

- **No comment on a self-explanatory method.** A one-line job (`def perform(card) = card.clean_inaccessible_data`) or a delegating controller action needs no prose; absence of comments here is good, not a gap.
- **Short DSL-style declarations grouped at the top.** `has_many`, `before_action`, `scope`, `queue_as`, `discard_on`, `validates` etc. stacked in an `included`/`prepended` block or class body — this *is* the high-level summary; it doesn't need narration.
- **Controllers that `rescue_from`/`fresh_when`/`redirect_to` and render** via convention rather than explaining the flow.
- **RuboCop Omakase formatting as the house style:** `private` indented one level with its methods nested beneath it, `\` line continuations for long method calls, aligned `=` in literal hashes (e.g. `Filter::Params#as_params`), two-space indent, `%w[...]` for word arrays. Consistency with this formatter — not any particular brace/spacing preference — is the standard.
- **Interface/contract comments listing required overrides** (e.g. `Searchable`'s "Models must implement these methods:" block, or `# Override if needed` on a default hook) — documenting an extension point for subclasses is a legitimate, retained doc, not noise.
- **`db/schema.rb` is machine-generated** and exempt from comment/formatting judgment; the `# This file is auto-generated` header is the only expected comment.

## Takeaways

- The best comments here answer the question a reader is about to ask — "why is this line here?" or "why is it structured this way?" — for lines that would otherwise look removable or wrong (`sort_by` for deadlocks, `source_type_will_change!` for a race, deferred account resolution for `discard_on`).
- Comment density tracks *surprise*, not line count: dense subsystems (storage, notifier races, search reindexing) carry rich headers, while self-evident jobs and delegating actions carry none — and both are correct.
- Formatting work is largely *delegated to the formatter* (RuboCop Omakase), freeing authors to spend comment budget on rationale; the human-authored structure that remains is the newspaper layout (public API up top, helpers below) seen in `Authentication` and `Storage::Totaled`.
- Maintenance-contract comments (`IMPORTANT: update this constant…`) and runnable `Usage:` blocks turn comments into guard rails and operator docs, extending their value beyond the original author.

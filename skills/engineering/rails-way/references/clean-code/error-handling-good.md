# Error Handling — Good Examples (fizzy)

This document collects exemplary error-handling patterns in the fizzy codebase: code that separates error handling from business logic, uses exceptions instead of return codes, defines clean transaction boundaries with `rescue`, raises specific exception classes carrying full context, and avoids casual `nil` by leaning on Special-Case results, guard-and-`head` responses, and empty collections. Scope is limited to `app/models`, `app/controllers`, `app/jobs`, and `db/schema.rb` (views excluded).

## Criteria

- Exceptions over return codes — failures `raise`, callers don't inspect status flags.
- A `try/rescue` (or `ensure`) block defines a clear transaction/recovery boundary; the happy path reads top-to-bottom without interleaved error checks.
- Specific exception classes are matched to the caller's needs (custom error hierarchies, narrow `rescue Foo`), not a blanket `rescue => e`.
- Errors carry full context: the operation and the offending state (ids, expected vs. actual).
- Never returns/passes `nil` casually — uses empty collections, Null-Object/Special-Case values, or a typed result hash.
- The happy path reads cleanly because recovery is pushed to the bottom of the method.

## Model examples

### Example 1: `Account::DataTransfer::RecordSet` — custom exception hierarchy with full context

`app/models/account/data_transfer/record_set.rb:1-3`, `:86-104`, `:147-151`

```ruby
class Account::DataTransfer::RecordSet
  class IntegrityError < StandardError; end
  class ConflictError < IntegrityError; end
  # ...
  def check_record(file_path)
    data = load(file_path)
    expected_id = File.basename(file_path, ".json")

    unless data["id"].to_s == expected_id
      raise IntegrityError, "#{model} record ID mismatch: expected #{expected_id}, got #{data['id']}"
    end

    missing = attributes - data.keys
    if missing.any?
      raise IntegrityError, "#{file_path} is missing required fields: #{missing.join(', ')}"
    end

    if model.exists?(id: data["id"])
      raise ConflictError, "#{model} record with ID #{data['id']} already exists"
    end

    check_associations_dont_exist(data)
  end
  # ...
  def load(file_path)
    JSON.parse(zip.read(file_path))
  rescue ArgumentError => e
    raise IntegrityError, e.message
  end
end
```

Why this is a good example: It defines a small, intentional exception hierarchy — `ConflictError < IntegrityError` — so callers can rescue at exactly the granularity they need (a generic integrity problem vs. the specific "already exists" conflict). Every raise carries full context: the model, the expected vs. actual id, the offending file path, and the missing field names. `load` translates a low-level `JSON`/`ArgumentError` into the domain's own `IntegrityError`, so a malformed file surfaces as a meaningful domain failure rather than a leaked parser exception. This is exceptions-over-return-codes done well — `check_record` reads as a straight list of invariants, and any violation throws.

### Example 2: `Account::Import` — `rescue` as a transaction boundary that maps exception → state, then re-raises

`app/models/account/import.rb:41-64`

```ruby
def process(start: nil, callback: nil)
  processing!

  ZipFile.read_from(file.blob) do |zip|
    Account::DataTransfer::Manifest.new(account).each_record_set(start: start) do |record_set, last_id|
      record_set.import(from: zip, start: last_id, callback: callback)
    end
  end

  add_importer_to_all_access_boards
  reconcile_cards_count
  reconcile_account_storage

  mark_completed
rescue Account::DataTransfer::RecordSet::ConflictError => e
  mark_as_failed(:conflict)
  raise e
rescue Account::DataTransfer::RecordSet::IntegrityError, ZipFile::InvalidFileError => e
  mark_as_failed(:invalid_export)
  raise e
rescue => e
  mark_as_failed
  raise e
end
```

Why this is a good example: The happy path is a clean, linear sequence of business steps; all recovery is pushed to the bottom. The method consumes the specific exception classes from Example 1 and maps each to a distinct persisted `failure_reason` (`:conflict` vs. `:invalid_export`), then re-raises so the job layer can still retry/discard. This is the textbook pattern: catch specifically, record state, re-raise — never swallow. The fallback `rescue => e` only sets a generic failure and still re-raises, so nothing is silently lost.

### Example 3: `Webhook::Delivery` — typed Special-Case result instead of `nil`, narrow rescues per failure mode

`app/models/webhook/delivery.rb:4`, `:33-45`, `:68-90`

```ruby
class ResponseTooLarge < StandardError; end
# ...
def deliver
  in_progress!

  self.request[:headers] = headers
  self.response = perform_request
  self.state = :completed
  save!

  webhook.delinquency_tracker.record_delivery_of(self)
rescue
  errored!
  raise
end
# ...
def perform_request
  if resolved_ip.nil?
    { error: :private_uri }
  else
    request = Net::HTTP::Post.new(uri, headers).tap { |request| request.body = payload }
    response = http.request(request) { |net_http_response| stream_body_with_limit(net_http_response) }
    { code: response.code.to_i }
  end
rescue ResponseTooLarge
  { error: :response_too_large }
rescue Resolv::ResolvTimeout, Resolv::ResolvError, SocketError
  { error: :dns_lookup_failed }
rescue Net::OpenTimeout, Net::ReadTimeout, Errno::ETIMEDOUT
  { error: :connection_timeout }
rescue Errno::ECONNREFUSED, Errno::EHOSTUNREACH, Errno::ECONNRESET
  { error: :destination_unreachable }
rescue OpenSSL::SSL::SSLError
  { error: :failed_tls }
end
```

Why this is a good example: `perform_request` never returns a bare `nil` — every failure mode is translated into a typed Special-Case result (`{ error: :dns_lookup_failed }`, `{ error: :failed_tls }`, etc.), so downstream code (`succeeded?`, `response_summary`) can reason about *why* a delivery failed without inspecting exception backtraces. The many narrow `rescue` clauses match each network failure to a stable, human-meaningful symbol. Separately, `deliver` uses a `rescue` purely as a state-transition boundary (`errored!`) and immediately re-raises — error *handling* (record the state) is cleanly separated from error *recovery* (let the job retry).

## Controller examples

### Example 1: `My::AccessTokensController` — rescue a specific verifier failure, redirect with a friendly message

`app/controllers/my/access_tokens_controller.rb:10-14`

```ruby
def show
  @access_token = my_access_tokens.find(verifier.verify(params[:id]))
rescue ActiveSupport::MessageVerifier::InvalidSignature
  redirect_to my_access_tokens_path, alert: "Token is no longer visible"
end
```

Why this is a good example: The happy path is a single expressive line — verify the signed, time-limited id and load the token. The only failure the action genuinely cares about (an expired/forged signed id) is caught with its exact class, `ActiveSupport::MessageVerifier::InvalidSignature`, and turned into a clean user-facing redirect. It does not over-catch (a real `RecordNotFound` would still bubble to Rails' default 404 handling), so the rescue is matched precisely to the caller's need.

### Example 2: `Boards::EntropiesController` — `rescue ActiveRecord::RecordInvalid` as the validation boundary

`app/controllers/boards/entropies_controller.rb:8-17`

```ruby
def update
  @board.update!(entropy_params)

  respond_to do |format|
    format.turbo_stream
    format.json { render "boards/show", status: :ok }
  end
rescue ActiveRecord::RecordInvalid
  head :unprocessable_entity
end
```

Why this is a good example: The action uses the bang method `update!` so validation failure becomes an *exception* rather than a `false` return code that must be branched on inline. The happy path (`respond_to` with both formats) reads cleanly, and the single `rescue ActiveRecord::RecordInvalid` is the explicit transaction boundary that maps the domain failure to the correct HTTP status (`422`). The sibling `Account::EntropiesController` (`app/controllers/account/entropies_controller.rb:6-16`) follows the identical pattern, showing it is a deliberate house style.

### Example 3: `JoinCodesController` — guard-and-`head` instead of casual nil propagation

`app/controllers/join_codes_controller.rb:44-54`

```ruby
def set_join_code
  @join_code ||= Account::JoinCode.find_by(code: params.expect(:code), account: Current.account)
end

def ensure_join_code_is_valid
  if @join_code.nil?
    head :not_found
  elsif !@join_code.active?
    render :inactive, status: :gone
  end
end
```

Why this is a good example: `find_by` can legitimately return `nil` (an unknown code), so rather than let that `nil` leak into the action and blow up later, a dedicated `before_action` converts each invalid state into a precise HTTP response: a missing code → `404`, an inactive code → `410 Gone`. The nil-handling is centralized and explicit, the failure states are distinguished (not collapsed into one generic error), and the `create` action body is left to assume a present, valid `@join_code` — a clean happy path.

> Note: fizzy controllers do not use class-level `rescue_from` — there are zero occurrences in `app/controllers`. Instead they prefer per-action inline `rescue` at the exact boundary plus guard `before_action`s, and let unhandled exceptions fall through to Rails' default rendering. The three examples above are the strongest genuine fits; `DayTimelinesScoped#day` (`app/controllers/concerns/day_timelines_scoped.rb:14-23`) is a fourth, rescuing `ArgumentError` from `Time.zone.parse` to `head :not_found`.

## Job examples

### Example 1: `SmtpDeliveryErrorHandling` — declarative retry/rescue policy matched to specific SMTP codes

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
      # Ignore undeliverable email addresses.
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

Why this is a good example: Error policy is fully declarative and separated from the job's business logic — transient failures (`Net::OpenTimeout`, busy server) `retry_on` with backoff, while permanent failures are caught by exact exception class and *further* discriminated by SMTP status code. Crucially, the `else raise` branches mean only the precisely-recognized permanent errors are demoted to `info`-level telemetry; any unrecognized SMTP error still propagates. This matches handling exactly to the caller's need and never blanket-swallows.

### Example 2: `Storage::ReconcileJob` — named exception expresses a domain failure and drives retry

`app/jobs/storage/reconcile_job.rb:1-14`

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

Why this is a good example: Instead of returning a falsey status and hoping a caller checks it, the job converts `reconcile_storage` returning false into a named, context-rich exception (`ReconcileAborted` carrying the owner's class and id). That exception is wired directly to a bounded `retry_on` policy, and the unrecoverable case (`DeserializationError`, e.g. the owner was deleted) is `discard_on`ed. Failure semantics — retry vs. drop — are declared at the top, leaving `perform` a single clean line.

### Example 3: `SearchReindexJob#safely_reindex` — isolate per-record failure, report with context, keep the batch going

`app/jobs/search_reindex_job.rb:50-55`

```ruby
def safely_reindex(record)
  record.reindex
rescue StandardError => e
  Rails.error.report(e, context: { record_type: record.class.name, record_id: record.id })
end
```

Why this is a good example: This is the rare case where swallowing is correct, and it is done carefully. A bulk repair job must not let one pathological record abort the whole reindex, so the `rescue` is scoped to a single record and the error is *reported with full context* (`record_type`, `record_id`) via `Rails.error.report` rather than silently dropped. The boundary is tight (one record), the context is preserved for triage, and the surrounding `find_each` loop's happy path stays clean. The job's class-level comment documents exactly why this isolation exists.

### Example 4: `AccountTenanted` — translate a lookup miss into a discardable exception by design

`app/jobs/concerns/account_tenanted.rb:30-47`

```ruby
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
```

Why this is a good example: The module's header comment makes the intent explicit — account resolution is deferred into the execution path *specifically so* a deleted account raises inside where `discard_on ActiveJob::DeserializationError` can catch it. It rescues the narrow `RecordNotFound` and re-raises it as the framework-meaningful `DeserializationError`, turning a low-level miss into the exact signal the job system needs. It also avoids casual nil: a genuinely account-less job (`@account_gid` nil) cleanly falls through to `yield` rather than crashing.

## Idiomatic-Rails baseline

These idiomatic Rails patterns are treated as ACCEPTABLE for this topic (they are the contrast yardstick the BAD phase uses; their mere presence is not a smell):

- Controllers handling failure with per-action inline `rescue SpecificError` plus a `head :status` / `redirect_to … alert:` response, instead of class-level `rescue_from`. (fizzy deliberately uses no `rescue_from` in controllers.)
- Using bang methods (`update!`, `create!`, `find`, `destroy!`) so validation/lookup failure raises an exception, rather than branching on a boolean return code.
- Letting unhandled exceptions (e.g. an unrescued `ActiveRecord::RecordNotFound`) fall through to Rails' default 404/500 rendering.
- Guard `before_action`s that convert a `nil` `find_by` result or invalid state into an explicit HTTP response.
- Short, DSL-style class-level declarations in jobs (`retry_on`, `discard_on`, `limits_concurrency`) to express error policy declaratively, separate from `perform`.
- Model validations adding to `errors` (e.g. `errors.add :url, "not a URL"`) and a `rescue` around a parse to surface a validation message — the standard ActiveModel validity contract.
- `find_or_create_by!` / `find_or_initialize_by` for idempotent lookups.
- Returning `nil`/`false` from a clearly-named predicate or finder where the contract is understood (`single_board`, `succeeded?`), as opposed to deep in a business-logic chain.

## Takeaways

- The strongest fizzy pattern is `rescue`-as-boundary: a linear happy path with all recovery pushed to the bottom, where each specific exception class maps to a distinct outcome (persisted `failure_reason`, HTTP status, retry vs. discard) — and almost always re-raises rather than swallows.
- Domain code defines its own small exception hierarchies (`IntegrityError`/`ConflictError`, `ReconcileAborted`, `ResponseTooLarge`) and raises them with full context (ids, expected vs. actual, file paths), so callers rescue at exactly the right granularity.
- Casual `nil` is consistently avoided: failures become typed Special-Case results (`{ error: :dns_lookup_failed }`), guard-and-`head` responses, or framework-meaningful exceptions (`ActiveJob::DeserializationError`) — never a bare `nil` left to detonate downstream.
- Swallowing is permitted only when scoped tightly (one record) and paired with context-rich reporting (`Rails.error.report(e, context: …)`), never as a blanket catch-all.

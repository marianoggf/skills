# Error Handling — ANTI-PATTERN Reference (smile-core)

> This is an ANTI-PATTERN reference. Every example below is a VERIFIED error-handling violation in smile-core, kept after adversarial review. Each entry pairs the real snippet with why it violates the principle, why the idiomatic fizzy equivalent does not excuse it, and what a clean fix looks like. Use it as a "what NOT to do" companion to the fizzy GOOD doc.

These violations cluster around one root failure: catching too broadly and then losing or disguising the error — bare classless `rescue` swallowing every `StandardError`, re-labeling genuine defects as user validation messages, and hand-inlining broad catch/log/re-raise boilerplate into action bodies when a clean abstraction already exists.

## Violation signals

- A bare, classless `rescue` **that swallows or relabels** (no re-raise, no narrow class) — catches EVERY `StandardError`, masking real bugs (`NoMethodError`, network/config failures) as the one error the author expected. (A bare rescue whose body re-raises after cleanup is boundary anatomy, not this signal.)
- An empty `rescue` body, or one that silently falls through to a casual `nil` return — no log, no report, no surfaced state; a real defect is indistinguishable from an expected miss.
- Catching arbitrary `StandardError` and re-raising it as a fixed user-facing message string — discarding the original class, message, and backtrace so a 500-class bug is permanently disguised as a 400.
- Hand-inlined `begin/rescue => e/log/raise` blocks copy-pasted into many action bodies, interleaving recovery into the happy path — especially when the codebase already owns a declarative abstraction for that concern.

## Model examples

> No verified error-handling anti-pattern was assigned to the model layer for this topic. The three violations that survived adversarial review are all in controllers. Fabrication/padding was intentionally avoided — no model example is invented here to reach a count.

## Controller examples

### Example 1: `PublishableKeyAndSigningKeyAuthentication#decode_jwt`

`app/controllers/concerns/publishable_key_and_signing_key_authentication.rb:35-48`

```ruby
def decode_jwt(token)
  identified_account.signing_keys.each do |signing_key|
    decoded_jwt = JWT.decode(token, signing_key.key, true, {algorithm: Customer::JWT_ALGORITHM})
    jwt_contents = decoded_jwt.first.deep_symbolize_keys
    return nil if jwt_contents[:aud] != Customer::JWT_AUDIENCE
    return nil if jwt_contents[:exp].blank?
    return jwt_contents
  rescue
    # If decoding fails, try the next signing key
  end

  # If decoding fails with all signing keys, return nil
  nil
end
```

Why this violates the principle: A bare, classless `rescue` with an empty body inside the loop swallows EVERY `StandardError` silently — not just the intended `JWT::DecodeError`/verification failures, but any `NoMethodError`, network error from key loading, or programmer bug — and simply moves to the next key. The method is in the authentication path, yet a real defect is indistinguishable from "wrong key", and on total failure it returns a casual `nil` that every caller must nil-check. No error is logged or surfaced anywhere.

Why fizzy's version doesn't excuse this: fizzy's `My::AccessTokensController#show` (`access_tokens_controller.rb:10-14`) rescues the EXACT verifier failure class (`ActiveSupport::MessageVerifier::InvalidSignature`) so unrelated bugs still bubble to default handling; it never uses a blanket bodyless `rescue` to mask all errors as "try the next key".

What good would look like: Rescue only the specific decode/verification exceptions (e.g. `rescue JWT::DecodeError, JWT::VerificationError`) so unexpected errors still propagate, and report/log when all keys fail instead of returning a silent `nil`.

### Example 2: `ShopifyFlow::AdjustPointsBalanceController#evaluate_points`

`app/controllers/shopify_flow/adjust_points_balance_controller.rb:78-84`

```ruby
def evaluate_points(expression)
  result = Dentaku::Calculator.new.evaluate!(expression)
  raise Errors::ValidationError, "Invalid points value: '#{expression}'" unless result.is_a?(Numeric)
  result.round
rescue
  raise Errors::ValidationError, "Invalid points value: '#{expression}'"
end
```

Why this violates the principle: A bare classless `rescue` catches ANY `StandardError` raised while evaluating the expression and re-labels it as a user-facing `ValidationError, "Invalid points value"`. A genuine bug (a `NoMethodError`, a misconfigured calculator, an internal error inside Dentaku) is masked as "merchant typed a bad expression" — the original exception, class, and backtrace are thrown away, so a 500-class defect is permanently disguised as a 400 validation message and never investigated.

Why fizzy's version doesn't excuse this: fizzy never blanket-rescues to manufacture a message: `RecordSet#load` (`record_set.rb:147-151`) preserves the original error's message when translating (`raise IntegrityError, e.message`), and `Boards::EntropiesController` rescues the precise `ActiveRecord::RecordInvalid` — neither swallows arbitrary `StandardError` into a fixed string that hides the real cause.

What good would look like: Rescue only the calculator's parse/evaluation error class (e.g. `rescue Dentaku::*Error`) and include the underlying message; let unexpected errors propagate so real bugs aren't disguised as validation failures.

### Example 3: `Internal::EmailControlsController#manage` — hand-inlined `begin/rescue => e/log/raise` boilerplate 13 lines below the declarative abstraction

`app/controllers/internal/email_controls_controller.rb:18-59` (`begin` at :26, `rescue` at :35; repeated at `internal/usage_credits_controller.rb:23-44` and `partners/webhooks_controller.rb:30-46, 66-82, 94-109`)

```ruby
around_action :audit_log, only: :destroy     # line 5 — the clean abstraction, used one action away

def manage
  param! :account_id, Integer, required: true
  param! :operation, String, required: true, in: %w[verify pause suspend]

  account = Account.find(params[:account_id])

  @email_control = EmailControl.find_or_create_by!(account_id: account.id)

  begin
    case params[:operation]
    when "verify"
      EmailControls::Verify.run(email_control: @email_control, auth_context: authenticated_context)
    when "pause"
      EmailControls::Pause.run(email_control: @email_control, auth_context: authenticated_context)
    when "suspend"
      EmailControls::Suspend.run(email_control: @email_control, auth_context: authenticated_context)
    end
  rescue => e
    AuditLogger.log do |l|
      l.failure e.message,
        event: l.Event(
          type: "#{params[:operation].capitalize}EmailControl",
          resource: @email_control,
          context: "Internal Portal"
        ),
        auth_context: authenticated_context,
        request: request
    end

    raise
  end

  AuditLogger.log do |l|
    l.success event: l.Event(
      type: "#{params[:operation].capitalize}EmailControl",
      resource: @email_control,
      context: "Internal Portal"
    ),
      auth_context: authenticated_context,
      request: request
  end
end
```

Why this violates the principle: A broad `rescue => e` is hand-inlined into the action body purely to emit a failure audit log, then re-raise — with the identical Event payload duplicated between the failure and success blocks — interleaving error handling into the happy path. The sharpest part is that the same file declares `around_action :audit_log, only: :destroy` at line 5, then hand-rolls the identical catch-log-reraise shape 13 lines later in `manage`. The codebase ALREADY owns the clean abstraction for this exact concern (`Internal::BaseController#audit_log`, `base_controller.rb:30-36`, and `Internal::AuditedAction#run_with_audit`, `audited_action.rb:36-42` — both `yield; log_success; rescue => e; log_failure; raise`), so the inline block is duplicated boilerplate that buries the action's one real line of logic per branch. The same hand-rolled shape recurs in `internal/usage_credits_controller.rb#destroy` and three times over in `partners/webhooks_controller.rb` (`create`/`update`/`destroy`).

Why fizzy's version doesn't excuse this: fizzy keeps recovery OUT of the happy path: `Account::Import#process` (`import.rb:41-64`) puts a single linear sequence of steps up top and all rescues at the bottom, and where cross-cutting policy is needed fizzy uses one declarative hook (job `retry_on`/`rescue_from`) rather than copy-pasting a `begin/rescue/log/raise` block into every action body.

What good would look like: Delete the inline `begin/rescue` blocks and wrap these actions with the existing `audit_action with: …` (`Internal::AuditedAction`) or the `audit_log { … }` helper, so each action body is just its business call and the catch-log-reraise lives in one place.

## Job examples

> No verified error-handling anti-pattern was assigned to the job layer for this topic. After review, the job layer appears genuinely consistent with the idiomatic patterns described in the fizzy GOOD doc (declarative `retry_on`/`discard_on`/`rescue_from`, scoped per-record rescues paired with context-rich reporting). No job example is fabricated here to reach a count.

## Takeaways

- The dominant smile-core anti-pattern is the bare, classless `rescue` (Examples 1 and 2): it catches every `StandardError`, so a real bug becomes indistinguishable from the one expected failure — then either swallows it to a silent `nil` or re-labels it as a fixed user message, losing the class, message, and backtrace.
- Re-labeling arbitrary exceptions as a user-facing validation string permanently disguises 500-class defects as 400s that are never investigated; rescue only the specific parse/verification class and preserve the original message.
- Broad catches inlined into action bodies (Example 3) are a structural smell — recovery woven through the happy path when a declarative abstraction already exists, in the sharpest case declared in the very same file (`around_action :audit_log`) one action away from the hand-rolled copy.
- The fix in every case is to narrow the catch to the specific exception(s), let unexpected errors propagate to default handling, and centralize cross-cutting concerns (audit logging) in the existing abstraction rather than copy-paste blocks.

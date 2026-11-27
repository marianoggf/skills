# Unit Testing — Exemplary Examples (fizzy)

These are the strongest examples in the fizzy test suite of tests held to production-code standards, where the tests double as executable documentation of behavior. Each test states a scenario and an expected outcome, follows a clear Arrange-Act-Assert shape, and leans on shared domain builders (fixtures, sign-in helpers) so the intent stays in the foreground. Scope is limited to tests OF the in-scope models, controllers, and jobs.

## Criteria

- One logical concept per test with a clear Arrange-Act-Assert structure.
- F.I.R.S.T.: Fast, Independent, Repeatable (deterministic time/data), Self-validating, Timely.
- Descriptive names that state the scenario AND the expected behavior.
- Readable domain builders/helpers (fixtures, `sign_in_as`, `untenanted`) over inline setup noise.
- External dependencies isolated (Stripe, storage backends, search shards) via stubs/mocks.
- Branches, boundaries, and failure paths covered — not just the happy path.

## Model examples

### Example 1: Boundary coverage of database column limits — `test/models/column_limits_test.rb:9-44`

```ruby
test "account name rejects strings over 255 characters" do
  account = Account.new(name: "a" * 256)
  assert_raises(*COLUMN_LIMIT_ERRORS) { account.save! }
end

test "account name accepts strings up to 255 characters" do
  account = Account.new(name: "a" * 255)
  assert account.save
end

test "account name accepts 255 emoji characters" do
  account = Account.new(name: "🎉" * 255)
  assert account.save
end

test "step content counts bytes not characters for text columns" do
  # 20000 emoji = 20000 chars but 80000 bytes (over 65535 limit)
  step = Step.new(content: "🎉" * 20000, card: cards(:logo))
  assert_raises(*COLUMN_LIMIT_ERRORS) { step.save! }
end
```

Why this is a good example: This is textbook boundary testing — each test pins one edge (255 vs. 256, 65535 bytes vs. over) as a separate, single-concept case with a name that reads as a spec sentence. The emoji cases document a genuine, easy-to-miss truth (text columns count bytes, not characters), making the test the documentation of *why* the limit exists. The `COLUMN_LIMIT_ERRORS` constant with its comment isolates the test from the underlying database adapter (MySQL vs. SQLite) so the same assertions stay repeatable across environments. Arrange-Act-Assert is compressed to two crisp lines each.

### Example 2: Time-frozen, single-concept range parsing — `test/models/time_window_parser_test.rb:4-63`

```ruby
setup do
  @now = Time.zone.parse("2023-06-15 9am")
  @parser = TimeWindowParser.new(now: @now)
end

test "parse last week" do
  last_week = @now - 1.week

  assert_equal last_week.beginning_of_week..last_week.end_of_week,
    @parser.parse("last week")
end

test "parse with unknown string returns nil" do
  assert_nil @parser.parse("unknown time window")
end

test "returns nil for nil" do
  assert_nil @parser.parse(nil)
end
```

Why this is a good example: The parser is injected a fixed `now` in `setup`, so every case is deterministic and Repeatable — no dependence on the wall clock. Each test covers exactly one window ("today", "this week", "last month", ...) plus the two failure paths (unknown string, nil), giving full branch coverage where each case is independently readable. The expected value is computed from `@now` rather than hard-coded, so the assertion documents the *rule* ("last week" = the week-before's bounds) instead of a magic literal.

### Example 3: URL classification across many concrete inputs — `test/models/webhook_test.rb:60-95`

```ruby
test "for_campfire?" do
  webhook = Webhook.new url: "https://example.com/rooms/123/456-room-name/messages"
  assert webhook.for_campfire?

  webhook = Webhook.new url: "https://campfire.example.com/rooms/999/123-test-room/messages"
  assert webhook.for_campfire?

  webhook = Webhook.new url: "https://campfire.example.com/rooms/999/123/messages"
  assert_not webhook.for_campfire?, "The bot key is missing a token"

  webhook = Webhook.new url: "https://example.com/webhook"
  assert_not webhook.for_campfire?
end
```

Why this is a good example: Each predicate test (`for_slack?`, `for_campfire?`, `for_basecamp?`) is a focused truth table — positive matches and the specific near-miss negatives that would slip past a sloppy regex. The custom assertion message ("The bot key is missing a token") explains *why* a URL that looks valid is rejected, turning the test into documentation of the matching rule's edge. No persistence or external calls are needed (`Webhook.new`, never saved), keeping the test Fast and Independent. The `validates the url` test (lines 12-42) similarly walks every rejection branch and the trailing-space normalization in one well-organized place.

### Example 4: Behavior change verified with `assert_changes` and a guard fixture — `test/models/access_test.rb:84-105`

```ruby
test "pins are destroyed when access is lost" do
  kevin = users(:kevin)
  card = cards(:logo) # Kevin has pinned this card

  other_card = cards(:radio)
  boards(:miltons_wish_list).accesses.grant_to(kevin)
  other_card.pin_by(kevin)

  assert card.pinned_by?(kevin)
  assert other_card.pinned_by?(kevin)

  perform_enqueued_jobs only: Board::CleanInaccessibleDataJob do
    accesses(:writebook_kevin).destroy
  end

  assert_not card.pinned_by?(kevin)
  assert other_card.pinned_by?(kevin), "Pin on other board should not be destroyed"
end
```

Why this is a good example: The test names the scenario (access lost) and the expected outcome (pins destroyed) and proves a real branch boundary — the pin on the *revoked* board disappears while the pin on an *unaffected* board survives, with a labeled assertion explaining that distinction. It drives the asynchronous cleanup through `perform_enqueued_jobs only:`, so the side effect is actually exercised end-to-end rather than asserted on faith. Pre-condition assertions (`assert card.pinned_by?(kevin)`) make the Act meaningful and guard against a fixture that silently stops setting up the scenario.

## Controller examples

### Example 1: HTML and JSON happy/sad paths, plus authorization — `test/controllers/webhooks_controller_test.rb:29-63, 257-271`

```ruby
test "create with valid params" do
  board = boards(:writebook)

  assert_difference "Webhook.count", 1 do
    post board_webhooks_path(board), params: {
      webhook: { name: "Test Webhook", url: "https://example.com/webhook",
                 subscribed_actions: [ "", "card_published", "card_closed" ] }
    }
  end

  webhook = Webhook.last
  assert_redirected_to board_webhook_path(webhook.board, webhook)
  assert_equal [ "card_published", "card_closed" ], webhook.subscribed_actions
end

test "create with invalid params" do
  assert_no_difference "Webhook.count" do
    post board_webhooks_path(boards(:writebook)),
      params: { webhook: { name: "", url: "invalid-url" } }
  end
  assert_response :unprocessable_entity
end

test "non-admin cannot access webhook endpoints as JSON" do
  logout_and_sign_in_as :jz
  get board_webhooks_path(boards(:writebook)), as: :json
  assert_response :forbidden
end
```

Why this is a good example: Every action is split into a valid path and an invalid path (create, update) rather than a single "it works" test, and each format (HTML redirect vs. JSON `:created`/`:unprocessable_entity`) is asserted separately so the test documents both content negotiations. Authorization is covered as first-class behavior — a non-admin gets `:forbidden`, a user with no board access gets `:not_found` — covering the security branches that matter. `assert_difference`/`assert_no_difference` make the side effect (a row created or not) self-validating, and `sign_in_as`/`logout_and_sign_in_as` keep the role setup readable.

### Example 2: Multi-tenant auth flows wrapped in domain helpers — `test/controllers/sessions_controller_test.rb:21-77`

```ruby
test "create for a new user" do
  untenanted do
    assert_difference -> { MagicLink.count }, +1 do
      assert_difference -> { Identity.count }, +1 do
        post session_path,
          params: { email_address: "nonexistent-#{SecureRandom.hex(6)}@example.com" }
      end
    end

    assert_redirected_to session_magic_link_path
    assert MagicLink.last.for_sign_up?
  end
end

test "create with invalid email address" do
  without_action_dispatch_exception_handling do
    untenanted do
      assert_no_difference -> { Identity.count } do
        post session_path, params: { email_address: "not-a-valid-email" }
      end
      assert_redirected_to new_session_path
    end
  end
end
```

Why this is a good example: The `untenanted` and `with_multi_tenant_mode` helpers express tenancy context declaratively, so each test reads as "in this mode, this input produces this outcome" rather than drowning in setup. Distinct branches are isolated into named tests: existing user, brand-new user, new user blocked because single-tenant already has a tenant, and an invalid email. Nested `assert_difference` on both `MagicLink` and `Identity` documents exactly which records the action should (or should not) create. The invalid-email test even carries a comment explaining the deliberate redirect-not-validate choice, making the test the home for that design decision.

### Example 3: Signed-token rendering with content-type assertions — `test/controllers/qr_codes_controller_test.rb:4-15`

```ruby
test "show" do
  join_code = account_join_codes(:"37s")
  account = accounts("37s")
  url = join_url(code: join_code.code, script_name: account.slug, host: "app.fizzy.do")
  signed_token = QrCodeLink.new(url).signed

  get qr_code_path(signed_token)

  assert_response :success
  assert_match %r{image/svg\+xml}, response.content_type
  assert_includes response.body, "<svg"
end
```

Why this is a good example: A small, single-concept test that arranges a real signed token through the production code path (`QrCodeLink.new(url).signed`) rather than faking the token, so it exercises the actual signing contract. The assertions are specific and self-validating — status, content type, and a body marker — which document precisely what a QR endpoint must return. Clean Arrange-Act-Assert with no shared state, keeping it Fast and Independent.

## Job examples

### Example 1: Grace-period boundary on a scheduled incineration job — `test/jobs/account/incinerate_due_job_test.rb:8-66`

```ruby
setup do
  @account = accounts(:"37s")
  @user = users(:david)
  if defined?(Stripe::Subscription)
    Stripe::Subscription.stubs(:update).returns(true)
    Stripe::Subscription.stubs(:cancel).returns(true)
  end
end

test "incinerates each old cancelled account" do
  @account.cancel(initiated_by: @user)
  @account.cancellation.update!(created_at: 31.days.ago)

  assert_difference -> { Account.count }, -1 do
    Account::IncinerateDueJob.perform_now
  end
end

test "only incinerates accounts past grace period" do
  @account.cancel(initiated_by: @user)
  @account.cancellation.update!(created_at: 29.days.ago)

  assert_no_difference -> { Account.count } do
    Account::IncinerateDueJob.perform_now
  end
  assert Account.exists?(@account.id)
end
```

Why this is a good example: The 30-day grace period is the job's core rule, and the tests pin both sides of that boundary (31 days → incinerated, 29 days → spared) as separate, clearly named cases. The Stripe billing dependency is isolated with stubs guarded by `defined?` so the test stays Fast and runs in both SaaS and single-tenant builds. `assert_difference`/`assert_no_difference` make the outcome self-validating, and the "skips recent cancellations" + "only incinerates past grace period" pair guarantees the negative branch can't silently regress.

### Example 2: Idempotency and incremental processing of a ledger job — `test/jobs/storage/materialize_job_test.rb:27-46`

```ruby
test "job is idempotent" do
  Storage::Entry.record(account: @account, delta: 1024, operation: "attach")

  3.times { Storage::MaterializeJob.perform_now(@account) }

  assert_equal 1024, @account.bytes_used
end

test "job processes entries added between runs" do
  Storage::Entry.record(account: @account, delta: 1000, operation: "attach")
  Storage::MaterializeJob.perform_now(@account)

  travel 1.second # ensure UUIDv7 timestamp advances

  Storage::Entry.record(account: @account, delta: 500, operation: "attach")
  Storage::MaterializeJob.perform_now(@account)

  assert_equal 1500, @account.bytes_used
end
```

Why this is a good example: Background jobs must be safe to run repeatedly, and this test asserts that property directly — running three times yields the same total as running once. The incremental case documents the cursor semantics (new entries added between runs are picked up and summed), and `travel 1.second` controls the UUIDv7 timestamp so the test is deterministic rather than racing real time. Each test isolates one property (idempotency, incremental progress, queue name) so a failure points at exactly one behavior.

### Example 3: Reconciliation drift in both directions, plus the failure path — `test/jobs/storage/reconcile_job_test.rb:11-72`

```ruby
test "reconcile_storage corrects drift when ledger undercounts" do
  @card.image.attach io: StringIO.new("x" * 1000), filename: "test.png", content_type: "image/png"
  Storage::Entry.where(board: @board).delete_all

  Storage::ReconcileJob.perform_now(@board)

  entry = Storage::Entry.find_by(board: @board, operation: "reconcile")
  assert_equal 1000, entry.delta
end

test "job raises ReconcileAborted when reconcile fails" do
  board = @account.boards.create!(name: "Abort Test Board", creator: users(:david))

  intercept = Module.new do
    def reconcile_storage = false
  end
  board.singleton_class.prepend(intercept)

  assert_raises Storage::ReconcileJob::ReconcileAborted do
    Storage::ReconcileJob.new.perform(board)
  end
end
```

Why this is a good example: The three reconciliation outcomes — ledger undercounts (positive correction), overcounts (negative correction), and matches reality (no entry written) — are each their own named test, covering the full branch space of the job's purpose. The failure path is exercised by prepending a singleton module that forces `reconcile_storage` to return `false`, isolating the job's error-handling (`ReconcileAborted`) without needing a broken storage backend. Real attachment I/O via `StringIO` keeps the arrange step honest while staying in-memory and Fast.

### Example 4: Smallest-possible single-concept job test — `test/jobs/delete_unused_tags_job_test.rb:4-12`

```ruby
test "deletes tags that are not used by any cards" do
  unused = Tag.create!(title: "unused")

  assert_changes -> { Tag.count }, -1 do
    DeleteUnusedTagsJob.perform_now
  end

  assert_not Tag.exists?(unused.id), "Unused tag should be deleted"
end
```

Why this is a good example: A model of a focused job test — arrange one orphan tag, run the job, assert both the count delta and that the specific orphan is gone (with a labeled assertion). The second assertion guards against a false positive where the count happens to drop for an unrelated reason, so the test is genuinely self-validating about *which* row was deleted.

## Idiomatic-Rails baseline

These idiomatic Minitest/Rails patterns are treated as ACCEPTABLE for this topic and are NOT, by themselves, evidence of poor testing:

- Minitest `test "..." do` declarations and `ActiveSupport::TestCase` / `ActionDispatch::IntegrationTest` / `ActiveJob::TestCase` base classes.
- Rails fixtures (`accounts(:"37s")`, `users(:david)`, `webhooks(:active)`) as the standard domain builder, in preference to ad-hoc inline object construction.
- `assert_difference` / `assert_no_difference` / `assert_changes` / `assert_no_changes` to assert side effects on counts and attributes.
- `assert_response :success/:unprocessable_entity/:forbidden/:not_found`, `assert_redirected_to`, and `@response.parsed_body` for controller assertions.
- `perform_now` (and `perform_enqueued_jobs`) to exercise jobs synchronously in tests.
- `freeze_time` / `travel` / `travel_to` for deterministic time, and a `now:`-injected clock for pure parsers.
- Mocha stubs/mocks (`stubs`, `expects`, `any_instance`) to isolate external services such as Stripe.
- A `setup do` block for shared arrange, and a small `private` section of test-local helpers (e.g. `nuke_search_records`).
- Project-level session helpers (`sign_in_as`, `logout_and_sign_in_as`, `untenanted`, `with_multi_tenant_mode`).

**RSpec equivalents (for scoring RSpec suites; smile-core itself moved to Minitest on 2026-11-13, so its tests now score against the Minitest idioms above):** the following are the neutral RSpec counterparts of the blessed Minitest idioms and must NOT be penalized as smells: `describe`/`context`/`it` structure with `described_class`; `let`/`let!` and `subject` for lazily-built arrange (penalize only walls of interdependent `let!` that obscure the scenario, not the construct); FactoryBot factories as the domain builder (the counterpart of fixtures); verifying doubles — `instance_double`/`class_double` and partial doubles under `mocks.verify_partial_doubles = true` (enabled in smile-core at `spec/spec_helper.rb:89`) — for isolating collaborators; message expectations (`expect(...).to have_received`) on a *delegation-only* method are legitimate London-school style, provided the double is verifying; `travel_to`/`freeze_time` for deterministic clocks; `aggregate_failures` for related assertions on one outcome; and `shared_examples` for contract reuse. The BAD-phase signals remain: non-verifying bare `double`, stubbing the object under test, `rand`/Faker-driven asserted values, and names that promise outcomes the body doesn't assert.

Neutral smile-core anchors of these idioms done well, from the RSpec suite before it was deleted: `spec/jobs/promotion_result_delivery_schedules/nightly_scheduler_job_spec.rb:5-9` (`around { travel_to(Time.current.middle_of_day) }` with a comment explaining the midnight-drift flake it prevents) and `spec/jobs/kafka_consumer_jobs/account_updated/delete_smile_ui_cache_job_spec.rb` (FactoryBot + `shared_examples` + verified stubs). One caveat: `aggregate_failures` has zero uses in smile-core — it is blessed here on principle, not precedent.

## Takeaways

- The best fizzy tests read as specifications: the name states scenario + expected behavior, and the body is a tight Arrange-Act-Assert that proves exactly one concept.
- Boundaries and both directions of every branch are tested explicitly (255 vs. 256 chars, 29 vs. 31 days, under- vs. over-count), so a regression on either side surfaces a distinct, well-named failure.
- Determinism is engineered, not assumed: injected clocks, `freeze_time`/`travel`, stubbed external services, and explicit job execution keep tests Fast, Independent, and Repeatable.
- Labeled assertions and explanatory comments live in the test, turning it into the durable documentation of *why* a rule exists, not just *that* it passes.

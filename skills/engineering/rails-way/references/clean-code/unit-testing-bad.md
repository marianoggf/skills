# Unit Testing — ANTI-PATTERN Reference (smile-core)

This is an ANTI-PATTERN reference for the Clean Code topic "Unit Testing" in smile-core. Every example below was verified against the actual code and adversarially reviewed before being kept. Each entry shows the real snippet, explains why it violates F.I.R.S.T. / tests-as-documentation principles, notes why the idiomatic fizzy baseline does NOT excuse it, and gives a one-line direction for what good would look like.

## Violation signals

- Setup hooks (`before(:all)`) that assign top-level constants or define classes, leaking suite-wide state and breaking Independence/Repeatability.
- Randomized record counts (`rand(...)`) that drive the asserted value, so failures cannot be reproduced from the spec alone.
- Doubles that verify nothing about the collaborator's real interface (bare `double` instead of `instance_double`), so the spec keeps passing when the collaborator's contract changes.
- Tautological assertions that compare a value to its own delegate source (`subject.foo == delegate.foo`), plus test names that promise an outcome the body never checks.
- Wall-clock-dependent boundary cases with no frozen/injected clock, so pass/fail races the real time the example happens to run.
- Specs that exercise only a peripheral hook (e.g. `sidekiq_retries_exhausted`) while leaving the job's `#perform` and its branches entirely untested.

## Model examples

### Example 1: `before(:all)` defining global constants and a class leaks suite-wide state (CustomizableAttributes concern) — `spec/models/concerns/customizable_attributes_spec.rb:2-34`

```ruby
describe CustomizableAttributes do
  before :all do
    BaseStruct = Struct.new(
      :customized_simple_attribute,
      :attribute_with_super_fallback_super_value,
      :customized_attribute_with_super_fallback,
      :customized_attribute_with_lockable_customization,
      :customization_is_available
    ) do
      def attribute_with_super_fallback
        attribute_with_super_fallback_super_value
      end
    end

    class ClassWithCustomizableAttributes < BaseStruct
      include CustomizableAttributes
      customizable_attributes(:simple_attribute)
      ...
    end
  end
```

Why this violates the principle: Top-level constants `BaseStruct` and `ClassWithCustomizableAttributes` are assigned inside `before(:all)`. This mutates the global Ruby namespace as a test side effect: the constants persist after the file runs (polluting other suites), re-running the same group warns `already initialized constant`, and the definitions are evaluated once and shared, so the spec is neither Independent nor cleanly Repeatable. Putting executable class-definition logic in a setup hook also buries the test's domain builder in lifecycle noise instead of stating it plainly.

Why fizzy's version doesn't excuse this: fizzy builds throwaway test doubles inline and per-test (e.g. `Module.new do def reconcile_storage = false end; board.singleton_class.prepend(intercept)` in test/jobs/storage/reconcile_job_test.rb), never assigning a top-level constant from a `before(:all)`, so no state escapes the example.

What good would look like: Define the helper class once at load time under a namespaced constant in a support file (or use an anonymous `Class.new`/`Struct.new` assigned to a `let`), so it is not created as a mutating side effect of a setup hook and does not leak into the global namespace.

### Example 2: Randomized record counts drive the assertions (Webhook.installed_on_account) — `spec/models/webhook_spec.rb:4-48`

```ruby
let(:first_party_app_webhook_count) { rand(3) + 1 }
let(:third_party_app_webhooks_count) { rand(3) + 1 }
let(:total_webhooks_per_account) { first_party_app_webhook_count + third_party_app_webhooks_count }
...
let!(:first_party_app_webhooks) { FactoryBot.create_list(:webhook, first_party_app_webhook_count, account: account, app: first_party_app, new_integration: first_party_new_integration) }
let!(:third_party_app_webhooks) { FactoryBot.create_list(:third_party_webhook, third_party_app_webhooks_count, app: third_party_app) }
...
it "returns the correct number of webhooks" do
  expect(Webhook.installed_on_account(account).count).to eq(total_webhooks_per_account)
end
```

Why this violates the principle: The number of records created (and therefore the asserted count) is chosen by `rand(3) + 1`, so every run exercises a different fixture and a failure cannot be reproduced from the spec alone. It also reads as if the random spread is meaningful when it is not, and it is wrapped in ~18 interdependent `let!` declarations that make the actual scenario (how many webhooks, on which account, in which health state) almost impossible to follow. This violates Repeatable and readable-setup at once.

Why fizzy's version doesn't excuse this: fizzy uses fixed, named fixtures and explicit literal counts (`assert_difference "Webhook.count", 1`, `cards(:logo)`), so the arranged data and the expected number are deterministic and stated in the test rather than generated at runtime.

What good would look like: Use explicit, fixed counts (e.g. create 2 first-party and 1 third-party webhook) and assert against those literals, replacing the wall of `let!` with a small, readable arrange that names the scenario.

### Example 3: Reward delegate predicate tests are named "returns false" but assert tautologically against the delegate target — `spec/models/reward_spec.rb:234-248` (assertions), `app/models/reward.rb:58-62` (delegation)

```ruby
describe "#supports_variable_values?" do
  it "returns false" do
    expect(subject.supports_variable_values?).to eq reward_definition.supports_variable_values?
  end
end

describe "#requires_value_to_fulfill?" do
  it "returns false" do
    expect(subject.requires_value_to_fulfill?).to eq reward_definition.requires_value_to_fulfill?
  end
end

describe "#supports_consumable_codes?" do
  it "returns false" do
    expect(subject.supports_consumable_codes?).to eq reward_definition.supports_consumable_codes?
  end
end
```

Why this violates the principle: Two compounding defects in tests that are supposed to be executable documentation. (1) Each test is named `it "returns false"` yet the body never asserts the value is false — it asserts `subject.<method>` equals `reward_definition.<same method>`. The name states an expected behavior the assertion does not verify, so the spec lies about what it proves. (2) The assertion is tautological: `app/models/reward.rb:58-62` shows `supports_consumable_codes?`, `requires_value_to_fulfill?`, and `supports_variable_values?` are literally `delegate`d to `reward_definition`. Comparing `subject.foo` to `reward_definition.foo` is therefore comparing a value to its own source — it is true whether the real value is true, false, or nil, and can only fail if the delegation is deleted outright. The test is self-validating in form but vacuous in substance: it documents and protects nothing about the actual predicate behavior or its boundaries.

Why fizzy's version doesn't excuse this: Fizzy's named model tests state a concrete expected outcome that the body actually checks against a literal (e.g. `test "account name accepts strings up to 255 characters" do ... assert account.save end` in column_limits_test.rb), and a grep of test/models shows fizzy has zero self-referential `assert_equal x.foo, y.foo` assertions — it never asserts a value against the very delegate it came from, and never names a test for an outcome it doesn't assert.

What good would look like: Either rename the tests to describe the real intent ("delegates to reward_definition") and assert the delegation with a stubbed source value (e.g. `allow(reward_definition).to receive(:requires_value_to_fulfill?).and_return(true); expect(subject.requires_value_to_fulfill?).to eq(true)`), or drop the self-referential comparison and assert the concrete expected literal the name promises (`expect(subject.requires_value_to_fulfill?).to eq(false)`).

## Controller examples

> No controller-level Unit Testing violations were found for this topic. After an exhaustive (replenished) search, controller specs appear genuinely clean in smile-core for this topic. No examples were fabricated to fill this section.

## Job examples

### Example 1: Job tested entirely against a double with assertions packed into one example (ProcessEventJob) — `spec/jobs/kafka_consumer_jobs/event_received/process_event_job_spec.rb:26-61`

```ruby
let(:processor_mock) do
  double.tap do |d|
    allow(d).to receive(:run)
  end
end

before :each do
  allow(Event::ProcessIt).to receive(:run)
  allow(Event::ProcessIt).to receive(:build).and_return(processor_mock)
  ...
end

it "builds a processor" do
  subject.perform(message)
  expect(Event::ProcessIt).to have_received(:build) do |args|
    expect(args[:event]).to be_a EventStruct
    expect(args[:event].channel_id).to eq channel_id
    expect(args[:event].new_integration_id).to eq new_integration_id
    expect(args[:event].topic).to eq topic
    expect(args[:event].data).to eq data
    expect(args[:auth_context]).to eq AuthenticatedContext.new(system: true)
  end
end

it "processes the event" do
  subject.perform(message)
  expect(processor_mock).to have_received(:run)
end
```

Why this violates the principle: `Event::ProcessIt.build` is stubbed to return a bare `double` rather than an `instance_double(Event::ProcessIt)` — the repo enables `mocks.verify_partial_doubles` (`spec/spec_helper.rb:89`) and uses `instance_double` elsewhere, so nothing here fails if `ProcessIt`'s interface changes; the spec pins the conversation but not the contract. Separately, the 'builds a processor' example crams six attribute assertions (channel_id, new_integration_id, topic, data, struct type, auth_context) into one `it`, so a single failure is ambiguous about which mapping broke.

Why fizzy's version doesn't excuse this: fizzy's job tests assert real outcomes — `assert_difference -> { Account.count }, -1`, `assert_equal 1024, @account.bytes_used`, `assert_not Tag.exists?(unused.id)` — exercising the job end-to-end and pinning one concept per test, instead of asserting that a stubbed collaborator was invoked.

What good would look like: Let the job hit a real (or in-memory) processor and assert the resulting persisted effect, and split the single 'builds a processor' example into focused cases (one per mapped field) so each failure names exactly one broken mapping.

### Example 2: NightlySchedulerJob — wall-clock-dependent boundary cases with no frozen clock (flaky / not Repeatable) — `spec/jobs/customer_notification_schedules/nightly_scheduler_job_spec.rb:8, 55, 77, 90-101` (job: `app/jobs/customer_notification_schedules/nightly_scheduler_job.rb:9-11`)

```ruby
let(:deliver_at) { DateTime.now + 2.minutes }
# ...
context "when the record was supposed to be delivered yesterday" do
  let(:deliver_at) { DateTime.now - 23.hours }
# ...
context "when the record was supposed to be delivered two days ago" do
  let(:deliver_at) { DateTime.now - 2.days }
# ...
context "when the record is supposed to be scheduled more than 24 hours from now" do
  let(:deliver_at) { DateTime.now + 25.hours }

  it "does not update the schedule" do
    subject.perform
    expect(CustomerNotificationSchedules::Update).to_not have_received(:run)
  end
```

Why this violates the principle: The job's scheduling window is computed from a fresh wall clock each run — `perform(now = DateTime.now)` builds `earliest = now - 1.day` and `latest = now + 1.day`. The spec pins its boundary fixtures relative to a SECOND, independently-captured `DateTime.now` (the `let` evaluates at fixture-build time; `perform` captures `now` again at call time). The cases that matter are exactly the edges: `-23.hours` (just inside the 1-day lower bound), `+25.hours` (just outside the +1-day upper bound), and `-2.days` (just outside the lower bound). Because no clock is frozen, the two `DateTime.now` captures drift, and an example running near a UTC midnight (or with any non-trivial gap between fixture creation and perform) can push a fixture across a window edge and flip the assertion. This breaks the 'R' in F.I.R.S.T. — the test is not Repeatable; its pass/fail depends on the wall-clock instant it happens to execute. The boundary tests, which are the whole point of the spec, are precisely the ones most exposed to this drift.

Why fizzy's version doesn't excuse this: fizzy engineers determinism rather than assuming it — injected clocks and `freeze_time`/`travel` (e.g. TimeWindowParser's `now:`-injected clock, Storage::MaterializeJob's `travel 1.second`) — so window/boundary tests never race the wall clock. Decisively, this repo's OWN sibling specs (promotion_result_delivery_schedules/nightly_scheduler_job_spec.rb:5-9 and campaign_promotion_schedules/nightly_scheduler_job_spec.rb:5-9) wrap the identical boundary structure in `around { |example| travel_to(Time.current.middle_of_day) { example.run } }` with a comment explaining the exact midnight-drift flake; this spec, structurally identical and equally exposed, simply omits that guard.

What good would look like: Freeze the clock the same way the sibling specs do — `around { |example| travel_to(Time.current.middle_of_day) { example.run } }` (or pass an explicit `now` into `perform` and pin fixtures to it) so the window math and the `deliver_at` offsets share one deterministic instant and the boundary cases stay Repeatable.

### Example 3: SendKlaviyoProfileUpdateJob — spec covers only the dead-job metric hook, leaving the entire #perform (and its Hash-vs-scalar payload branch) untested — `spec/jobs/kafka_consumer_jobs/consumer_updated/send_klaviyo_profile_update_job_spec.rb:1-18` (job: `app/jobs/kafka_consumer_jobs/customer_updated/send_klaviyo_profile_update_job.rb:11-37`)

```ruby
module KafkaConsumerJobs::CustomerUpdated
  describe SendKlaviyoProfileUpdateJob do
    describe "#sidekiq_retries_exhausted" do
      before :each do
        allow(Smile::Monitoring::Metrics.instance).to receive(:increment)
      end

      it "increments dead job count" do
        described_class.sidekiq_retries_exhausted_block.call

        expect(Smile::Monitoring::Metrics.instance).to have_received(:increment).with(
          "smile.kpis.sync_customer_with_integration.dead.count",
          tags: ["integration:klaviyo"]
        )
      end
    end
  end
end
```

Why this violates the principle: The spec's only example exercises the peripheral `sidekiq_retries_exhausted` callback (a one-line metric emission), while the job's actual work — `#perform` — is never run. `perform` has genuine, easy-to-break branching: `set_customer_id` and `set_event_happened_at` each branch on whether the payload is a Hash (extract `payload["customer_id"]`/`payload["event_happened_at"]`) or a bare scalar (use the value directly, with `event_happened_at` left nil). It then dispatches to `AppIntegrations::Klaviyo::CreateOrUpdateProfile.run` with a system `auth_context`. None of that is asserted: not the Hash path, not the scalar path, not the downstream call, not the auth context. This is the textbook 'missing coverage of branches/edge cases' signal — the test passes even if `perform` raises, dispatches the wrong customer_id, or silently drops event_happened_at. The retries-exhausted hook is the only thing held to spec; the load-bearing logic is undocumented by the suite. The identical four-spec cluster (klaviyo/hubspot/mailchimp/dotmailer — same pattern in create_or_update_contact_on_hubspot_job_spec.rb:1-18, add_or_update_list_member_on_mailchimp_job_spec.rb, add_or_update_contact_to_address_book_on_dotmailer_job_spec.rb) shows this is a copied template, not an oversight in one place.

Why fizzy's version doesn't excuse this: Every fizzy job example actually runs the job's real work and asserts its outcome — IncinerateDueJob asserts the Account count change on both sides of the grace boundary, MaterializeJob asserts bytes_used after perform_now, ReconcileJob asserts the written ledger delta, DeleteUnusedTagsJob asserts the orphan row is gone. None of them tests only a peripheral retries-exhausted hook while leaving perform's branches entirely unexercised; fizzy's idiomatic baseline is to drive perform_now and verify the side effect.

What good would look like: Add `#perform` examples that run the job with both a Hash payload (`{"customer_id"=>..., "event_happened_at"=>...}`) and a bare scalar payload, asserting `AppIntegrations::Klaviyo::CreateOrUpdateProfile.run` is called with the correctly-extracted customer_id, the event_happened_at (or nil for the scalar branch), and a system auth_context — then keep the dead-job-metric test as one more case.

## Takeaways

- Determinism must be engineered, not assumed: randomized counts (`rand`) and unfrozen wall clocks make tests un-Repeatable, and this repo's own sibling specs prove the fix (`travel_to(...middle_of_day)`) was already known and simply omitted here.
- A bare, non-verifying `double` — or an assertion against a value's own delegate source — pins nothing about the real contract: nothing fails when the collaborator's interface changes or the delegation's value flips. Use verifying doubles (`instance_double`) and assert observable outcomes or stubbed-source literals.
- Tests are executable documentation: a name that promises "returns false" must actually assert false, and the load-bearing branches of `#perform` must be exercised — testing only a peripheral hook leaves the real logic undocumented and unguarded.
- Setup hooks should not mutate global state: assigning top-level constants or defining classes in `before(:all)` leaks across the suite and breaks Independence; build throwaway doubles inline and per-test.

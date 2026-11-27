# SOLID Principles — Anti-Pattern Reference (smile-core)

This is an ANTI-PATTERN reference: a catalog of verified SOLID violations found in `smile-core`, each adversarially reviewed against the idiomatic-Rails baseline and against how `fizzy` solves the same problem. Every example below is a confirmed defect (SRP, OCP, LSP, or DIP) with the real file:line refs and snippet — not a style nitpick and not a fat-by-design Active Record model. Use it as the negative counterpart to `solid-principles-good.md`: these are the shapes the BAD phase should flag.

## Violation signals

- **God class / god controller**: one class accumulates many unrelated capabilities or non-RESTful custom verbs, each changing for its own reason (SRP).
- **`case`/`when` on a concrete type or string discriminator** that must be hand-edited for every new variant, when a polymorphic abstraction already exists or could (OCP).
- **Subtypes that lie about the base contract** (fake `id`, forced `readonly?`) so callers must branch on `is_a?(ConcreteSubclass)` (LSP).
- **Domain code that hard-references a concrete external SDK/vendor class** instead of an already-available domain abstraction (DIP).
- **Jobs that own orchestration and business rules** instead of delegating to a single domain object — the async layer becomes the place all the logic must change (SRP).
- **Per-type jobs that each re-implement the same pipeline** rather than dropping a new subclass behind one stable mechanism (SRP + OCP).
- **Vendor- or capability-specific behavior welded onto a generic resource** (e.g. a `#klaviyo` action on a generic integrations controller) (SRP/abstraction leak).
- **STI as the default for heterogeneous/vendor variants**: a wide or multi-level subclass tree discriminated by a `type` column, with vendor/mechanism-named subtypes and coupled state on the base, where a delegated-type/polymorphic model fits (OCP/LSP).
- **An inheritance tree of non-AR behavior objects**: a behavior-object base that only declares an entry method and raises not-implemented, holding mutable state its subclasses inherit — inheritance used for code-sharing where composition belongs (SRP/LSP).

## Model examples

### Example 1: `Account` god class serving many actors (SRP)

File: `app/models/account.rb:1-779`

```ruby
class Account < ApplicationRecord
  include Account::EarningRules
  include Account::AppIntegrations
  include Account::PlatformIntegration
  include Account::Billing
  # ...
  def currency_conversion_rate; ...; end       # currency concern
  def stripe_customer; @stripe_customer ||= Stripe::Customer.retrieve(stripe_customer_id); end  # stripe billing
  def platform_type; ...; end                  # platform integration
  def trial_eligible?; trial_eligibility[:eligible]; end  # trialing
  def points_label_singular; ...; end          # loyalty program
  def has_billing_info?; ...; end              # payment provider
  def program_status; ...; end                 # reporting/BI
  def members_count; account_data_set&.total_members.to_i; end  # data-pond analytics
```

**Why this violates the principle:** A single 779-line class owns currency conversion, Stripe customer lifecycle, platform-integration type resolution, trial eligibility, loyalty points labelling, billing-provider selection, data-pond analytics, and program/reporting status. These change for entirely different actors (finance, integrations, growth/trials, BI) and for entirely different reasons. The four included concerns (EarningRules, AppIntegrations, PlatformIntegration, Billing) do not pull these distinct collaborations out — currency, stripe, trial, members_count, program_status all still live directly on the class. Verified: the inline methods sit at currency 540-576, Stripe lifecycle 674-682, platform-type 271-277/750-769, trial eligibility 728-744/776, points labelling 581-587, billing_provider/has_billing_info?/usage_limits 374/608/615, members_count/program_status 336/508, and the included concerns are vestigial (Billing 15 lines, EarningRules 25, AppIntegrations 7, PlatformIntegration 7).

**Why fizzy's version doesn't excuse this:** fizzy's note explicitly says a fat Active Record model is NOT an SRP violation by itself, BUT only because fizzy decomposes distinct collaborations into per-responsibility concerns (Eventable, Searchable, Notifiable, Storage::Totaled). Account does the opposite: its concerns are incomplete and the bulk of cross-actor logic (currency, stripe, trial, analytics) sits inline in one class, so the responsibility seams fizzy relies on are absent. (fizzy's own `app/models/account.rb` is 56 lines and pushes responsibilities into concerns; it never embeds `Stripe::Customer.retrieve` inline on the aggregate the way Account does.)

**What good would look like:** Extract the inline cross-actor logic into focused concerns/collaborators (e.g. `Account::Currency`, `Account::StripeCustomer`, `Account::Trialing`), leaving `Account` with persistence/associations only.

### Example 2: `Account#billing_provider` case-on-STI-subclass (OCP, LSP)

File: `app/models/account.rb:527-541, 667-677`

```ruby
def billing_provider
  return nil if chargeable_billing_subscription.nil? || chargeable_billing_subscription.free?
  case chargeable_billing_subscription
  when BillingSubscription::Shopify
    BillingPaymentMethod::PROVIDER_SHOPIFY
  when BillingSubscription::Stripe
    BillingPaymentMethod::PROVIDER_STRIPE
  when BillingSubscription::Manual
    BillingPaymentMethod::PROVIDER_MANUAL
  else
    raise NotImplementedError.new("Unknown billing_subscription type #{chargeable_billing_subscription.class.name}")
  end
end
```

**Why this violates the principle:** A full STI hierarchy already exists (`BillingSubscription::Shopify`/`Stripe`/`Manual`, all `< BillingSubscription::Paid`). Instead of asking the subscription polymorphically (e.g. `subscription.provider`), Account switches on the concrete subclass. Adding a new subscription type (e.g. a future Paddle/Recharge provider) forces editing this `case` in Account — and the identical case-on-subclass anti-pattern repeats at `platform_type_by_integration` (line 667) switching on `NewIntegration::ShopifyNewIntegration`/`BigcommerceNewIntegration`. The orchestrator must be edited per variant (OCP), and callers/Account special-case which concrete subtype they got (LSP). Verified: none of the subclasses define a `provider` method; the `PROVIDER_*` constants live only in `billing_payment_method.rb` and this `case` is the sole dispatch site, with a trailing `else raise NotImplementedError`.

**Why fizzy's version doesn't excuse this:** fizzy adds notification/payload/push-target variants by writing a new subclass that the existing template method or constantize dispatch discovers automatically (`Notifier.for`, `*Payload`) — the orchestrator never changes. Here the abstraction (the STI subclass) already exists yet Account re-implements the dispatch by hand and must be edited for every new type, which is exactly the OCP failure fizzy avoids. (fizzy's only `case`-on-type is in `app/models/card/exportable.rb` switching on third-party framework classes it does not own — the legitimate use, categorically different from switching on your own STI subclasses.)

**What good would look like:** Define `provider` on each `BillingSubscription` subclass (`Shopify#provider` returns `PROVIDER_SHOPIFY`, etc.) and replace the `case` with `chargeable_billing_subscription.provider`; do the same for `platform_type`. (Asking the subtype polymorphically beats the `case`, but the deeper fix is to model these variants with `delegated_type`/polymorphic associations rather than the existing STI tree — see Model Example 5.)

### Example 3: `GuestCustomer` / `DummyCustomer` break the `Customer` contract (LSP)

Files: `app/models/guest_customer.rb:5-14`, `app/models/dummy_customer.rb:3-9`; callers: `app/models/reward_fulfillment.rb:124`, `points_transaction.rb:98`, `order.rb:28`, `points_purchase.rb:50`, `activity_rule.rb:179`, `activity_rule/signup.rb:5`

```ruby
class GuestCustomer < Customer
  def readonly?; true; end
  def id; @customer_id ||= "guest-customer-id"; end
end

# callers must special-case the subtype:
def self.with_customer(customer)   # reward_fulfillment.rb:123
  if customer.nil? || customer.is_a?(GuestCustomer) || customer.is_a?(DummyCustomer)
    none
  else
    where(customer: customer)
  end
end
```

**Why this violates the principle:** `GuestCustomer`/`DummyCustomer` subclass `Customer` but violate its published contract: `id` returns a String literal (`"guest-customer-id"`/`"null-customer-id"`) instead of the integer PK every other `Customer` returns, and `readonly?` is forced `true` so persistence/association methods no-op or blow up. As a direct consequence, at least six call sites (`reward_fulfillment.rb:124`, `points_transaction.rb:98`, `order.rb:28`, `points_purchase.rb:50`, `activity_rule.rb:179`, `activity_rule/signup.rb:5`) cannot treat these as a normal `Customer` and must branch on `is_a?(GuestCustomer)`/`is_a?(DummyCustomer)`. Substitutability is broken: callers special-case which concrete type they got.

**Why fizzy's version doesn't excuse this:** fizzy's whole SOLID story is that callers never ask which concrete subtype they hold — `Web#process` calls `notification.payload.to_h` and every `*Payload` returns the same shape; the template `notify` treats every `Notifier` subclass interchangeably. Here the opposite is institutionalized: the codebase is littered with `is_a?(GuestCustomer)` guards precisely because the subtypes do not honor `Customer`'s contract, the LSP failure fizzy's hierarchies are designed to prevent. (fizzy's one `readonly?` override, `search/result.rb:26`, is a standalone read-model that does not lie about `id` and is not type-checked by any caller.)

**What good would look like:** Introduce a `guest?` / `persistable?` duck-typed predicate on the `Customer` contract (or a null-object that answers the full query interface) so callers stop branching on concrete class; keep `id` returning `nil` rather than a fake string.

### Example 4: `RewardFulfillment#reward_program` case-on-source_type (OCP)

File: `app/models/reward_fulfillment.rb:133-148`

```ruby
def reward_program
  case source_type
  when "vip_tier_change"
    VipTierChange.includes(:reward_fulfillments).find_by(...).try(:reward_program)
  when "points_purchase"
    PointsPurchase.find_by(reward_fulfillment: self).try(:reward_program)
  when "activity_rule_match"
    ActivityRuleMatch.find_by(reward_fulfillment: self).try(:reward_program)
  when "referral_tracking_reward"
    Referral.find_by(receiver_reward_fulfillment: self).try(:reward_program)
  when "referral_sender_reward"
    Referral.find_by(sender_reward_fulfillment: self).try(:reward_program)
  end
end
```

**Why this violates the principle:** `reward_program` dispatches on a string `source_type`, hard-coding the concrete source model and lookup for each variant. Adding a new fulfillment source means editing this method (and there is no abstraction for the source at all — it is reconstructed by reverse-querying five different tables). This is type-switch-edited-per-variant: the OCP failure, plus a missed polymorphic-association opportunity (`source_type`/`source` could be a true polymorphic `belongs_to`). Verified against `db/structure.sql`: `source_type` is a bare `text` column with NO `source_id` and NO polymorphic `belongs_to :source`, so the source object is reconstructed by querying five tables and a sixth source forces a hand-edit here.

**Why fizzy's version doesn't excuse this:** fizzy depends on abstract roles via polymorphic associations (`source`, `eventable`, `searchable`) and resolves variant behavior through constantize factory dispatch, so a new source type is a new class the mechanism discovers. `RewardFulfillment` instead enumerates each source concretely in a `case` that must be hand-edited, the anti-pattern fizzy's polymorphic source pattern explicitly replaces. (fizzy: `notification.rb:7` / `mention.rb:5` `belongs_to :source, polymorphic: true`, with `Notifier::#{...}EventNotifier`.safe_constantize dispatch.)

**What good would look like:** Make `source` a polymorphic association (`belongs_to :source, polymorphic: true`) and add `reward_program` to each source model, so `reward_program` becomes `source&.reward_program` with no `case`. (Asking the subtype polymorphically beats the `case`, but the deeper fix is to model these variants with `delegated_type`/polymorphic associations rather than the existing STI tree — see Model Example 5.)

### Example 5: STI as the default substrate for heterogeneous/vendor variants (OCP, LSP)

Files: `app/models/reward_definition.rb:1` (+ 24 subclasses); `app/models/reward.rb:1` → `reward/abstract_shopify_discount.rb` → `reward/shopify_fixed_amount_discount.rb` → `reward/shopify_imported_fixed_amount_discount.rb` (3-level); `app/models/reward/shopify_free_product.rb:6-24` vs. base contract `app/models/reward/abstract_shopify_discount.rb:2-19`; `app/models/billing_subscription/stripe.rb:2` (`Stripe < BillingSubscription::Paid < BillingSubscription`)

```ruby
# Vendor/mechanism subclasses discriminated by a `type` column:
class Reward::ShopifyImportedFixedAmountDiscount < Reward::ShopifyFixedAmountDiscount; end
class Reward::ShopifyFixedAmountDiscount        < Reward::AbstractShopifyDiscount;     end
class Reward::AbstractShopifyDiscount           < Reward;                              end

# Base: applies_to_resource / applies_once are writable on every discount
class Reward::AbstractShopifyDiscount < Reward
  attribute :applies_to_resource, :string
  enum :applies_to_resource, { product: "product", custom_collection: "custom_collection", ... }
  store_accessor :data_json, :prefix, :discount_type, ..., :applies_to_resource, :applies_once, ...
end

# Leaf narrows the inherited contract — the setters now raise:
class Reward::ShopifyFreeProduct < Reward::AbstractShopifyDiscount
  def applies_to_resource = "product"
  def applies_once = true

  def applies_to_resource=(val)
    raise Smile::Error.new("You cannot set `applies_to_resource` on Rewards of type `ShopifyFreeProduct`")
  end

  def applies_once=(val)
    raise Smile::Error.new("You cannot set `applies_once` on Rewards of type `ShopifyFreeProduct`")
  end
end

# Another leaf subclass owns mutable cache + a live vendor call (billing_subscription/stripe.rb):
class BillingSubscription::Stripe < BillingSubscription::Paid
  def stripe_subscription
    @stripe_subscription ||= Stripe::Subscription.retrieve(stripe_subscription_id)  # external I/O in a leaf
  end
end
```

**Why this violates the principle:** STI is used as the *default* mechanism for heterogeneous variants discriminated by vendor/mechanism (`reward_definitions.type`, `rewards.type`, `billing_subscriptions.type`), not for a thin shared-table marker. Three compounding defects: (1) **OCP** — the base accumulates scopes/columns/validations that every subtype inherits whether relevant or not, and adding a variant means a new row in one wide table plus base-level conditionals, so the base changes per variant; (2) **LSP** — textbook: the base `Reward::AbstractShopifyDiscount` publishes `applies_to_resource`/`applies_once` as writable attributes (`attribute`/`enum`/`store_accessor`, `abstract_shopify_discount.rb:2-19`) and every sibling accepts them, but `Reward::ShopifyFreeProduct` strengthens the preconditions — its setters raise `Smile::Error` outright and its getters return constants that ignore stored state (`shopify_free_product.rb:6-24`; same pattern in `reward/bigcommerce_free_product.rb:30-32`). Any caller holding a `Reward::AbstractShopifyDiscount` that assigns `applies_once = true` (valid for every other subtype) blows up on this concrete leaf, so substitutability is broken; (3) **coupled base state** — `RewardDefinition`/`ActivityRule`/`Reward` bases carry the union of all subtypes' columns, so unrelated vendor data shares one table and one class. The `Reward` 3-level chain (`ShopifyImportedFixedAmountDiscount < ShopifyFixedAmountDiscount < AbstractShopifyDiscount < Reward`) forces a four-class traversal to understand one record's behavior. A separate coupling/boundary observation (not an LSP break): `BillingSubscription::Stripe` welds live vendor I/O and a mutable `@stripe_subscription` cache into an STI leaf — adding capabilities to a subtype doesn't break substitutability, but fusing the vendor boundary into a persistence leaf is its own defect, and callers do branch on the concrete subtype anyway (the `case chargeable_billing_subscription` at `account.rb:530-540`, Example 2 — an OCP/dispatch failure, not LSP).

**Why fizzy's version doesn't excuse this:** fizzy uses **no STI at all** — every model is a flat `< ApplicationRecord`, and heterogeneity is modeled with **polymorphic associations + concerns** (`belongs_to :source, polymorphic: true`, `belongs_to :eventable, polymorphic: true`, `Notifier.for(source).safe_constantize`). Where the 37signals doctrine needs one container over many record types it reaches for **`delegated_type`** (`references/37signals-backend-patterns.md` §5, §8 — `delegated_type :recordable, types: %w[…]`), keeping each recordable a focused table instead of a shared wide one. So "many subtypes of one concept" has an idiomatic home that is *not* STI — STI here is the dispreferred substrate, chosen by default, with vendor-named subclasses and inherited mutable state fizzy's mechanisms avoid.

**What good would look like:** Replace the STI tree with `delegated_type :reward_definition, types: %w[Points ShopifyStoreCredit …]` (or a polymorphic `belongs_to` + a `safe_constantize` factory) so each variant is its own focused record; keep vendor I/O (the Stripe/Shopify calls) behind a domain object the record owns (`BillingCoupon::Stripe`-style), never inside an STI leaf. Reserve plain `< ApplicationRecord` subclassing for genuinely thin shared-table markers with no per-subtype state.

## Controller examples

### Example 1: `Admin::ActivityRulesController` — lifecycle verbs, an image verb, and three-entity aggregate assembly in one controller (SRP)

File: `app/controllers/admin/activity_rules_controller.rb` (219 lines; `index` :9, `show` :45, `create` :68, `update` :108, `enable` :136, `disable` :146, `remove_image` :157, `destroy` :167)

```ruby
# app/controllers/admin/activity_rules_controller.rb:74-103 (abridged)
new_activity_rule = ActivityRule.build_for_type(activity_rule_params[:type])
new_activity_rule.account = auth_context.account
authorize(new_activity_rule, :create?)
consumed_activity_rule = consume_activity_rule(new_activity_rule)

if activity_definition_present?
  new_activity_definition = ActivityDefinition.build_for_type(activity_definition_params[:type])
  # ...authorize, consume...
  activity_definition = ActivityDefinition::CreateWithRuleDefinition.run(
    activity_definition: consumed_activity_definition, auth_context: auth_context)
  consumed_activity_rule.activity_rule_definition = activity_definition.activity_rule_definitions.first
  consumed_activity_rule.customized_name = consumed_activity_definition.name
else
  new_activity_rule.activity_rule_definition = ActivityRuleDefinition.find(activity_rule_definition_id)
end

if reward_present?
  new_reward = Reward.build_for_type(rewards_params[:type])
  # ...authorize...
  consumed_activity_rule.reward = consume_reward(new_reward)
end

ActivityRule::Create.run(activity_rule: consumed_activity_rule, auth_context: auth_context)
```

**Why this violates the principle:** One controller accumulates several distinct reasons to change. Beyond REST it carries non-REST lifecycle verbs (`enable` :136 / `disable` :146, each calling its own command object) and an image-management verb (`remove_image` :157) — three bolted-on capabilities that change for different reasons (rule lifecycle, asset management) than the resource CRUD does. And the CRUD itself is heavyweight: `create` (:68-106) and `update` (:108-134) *assemble a three-entity aggregate* — an `ActivityRule`, an optional embedded `ActivityDefinition`, and an optional embedded `Reward`, each built via `build_for_type` across three separate STI hierarchies — wiring the graph together and sequencing two command objects (`ActivityDefinition::CreateWithRuleDefinition`, then `ActivityRule::Create`) inside the action. Changing the enable/disable flow, the image handling, or the aggregate-assembly rules all mean editing this one class.

**Why fizzy's version doesn't excuse this:** fizzy splits exactly this kind of capability into one controller per sub-resource: `Cards::ClosuresController` (#create/#destroy) maps to one capability, `Cards::TriagesController`, `Cards::WatchesController`, and `Cards::PinsController` to others — there is no `CardsController#close`/`#enable`/`#remove_image` grab-bag (fizzy's `CardsController` is 73 lines, strictly resourceful, with ~18 sibling sub-resource controllers under `app/controllers/cards/`). And where creation involves related records, the *domain* owns the assembly — `CardsController` calls `Current.user.draft_new_card_in(@board)` (`app/controllers/cards_controller.rb:18`) instead of building and wiring the graph in the action. Multi-entity construction sequenced in a controller is precisely what fizzy's thin-controller shape avoids.

**What good would look like:** Split the lifecycle and image verbs into sub-resource controllers (`Admin::ActivityRules::EnablementsController` with create/destroy, `::ImagesController` with destroy), and push the three-entity assembly into one domain entry point (e.g. `ActivityRule.build_with_definition_and_reward(...)` or a single `ActivityRules::Create` use case that owns the embedded-definition and embedded-reward wiring), leaving `create`/`update` as parse-params → one call → respond.

> Historical footnote: this doc previously cited `Internal::BillingSubscriptionsController` (nine custom verbs, 380 lines) here — it has since been refactored into exactly the sub-resource controllers the doc prescribed (`internal/billing_subscriptions/discounts_controller.rb`, `offers_controller.rb`, `trials_controller.rb`), which validates the reference.

### Example 2: `Admin::NewIntegrationsController` — generic integrations controller with vendor-specific capabilities bolted on (SRP, abstraction leak)

File: `app/controllers/admin/new_integrations_controller.rb:108-209` (257 lines)

```ruby
def create_connected_account ...; end
def exclude_customers_by_tags ...; end
def start_customer_import ...; end
def sync_shop ...; end
def klaviyo ...; end
```

**Why this violates the principle:** Beyond CRUD, this controller grab-bags unrelated capabilities — connected-account creation, customer tag-exclusion, customer import kickoff, shop syncing, and a vendor-specific `#klaviyo` action — into one class. The Klaviyo endpoint especially is a concrete detail welded onto the generic integrations resource; clients touching one capability are coupled to a controller carrying four others they don't use. Verified: the five non-CRUD actions sit at `create_connected_account` :108, `exclude_customers_by_tags` :135, `start_customer_import` :148, `sync_shop` :159, and an explicitly-temporary `klaviyo` redirect :183-208 — the last even forcing a per-action `skip_before_action :ensure_authenticated!` (line 2). The class has many unrelated reasons to change (SRP), with a concrete vendor detail attached to a generic abstraction (DIP/abstraction-leak side).

**Why fizzy's version doesn't excuse this:** fizzy's controller tree is namespaced by capability and by domain-hierarchy position (`Cards::ReactionsController`, `Cards::TaggingsController`), so a vendor- or capability-specific behaviour gets its own home rather than a method on a shared controller. fizzy would never hang a Klaviyo-specific action off a generic resource controller — so this is a cohesion miss, not idiomatic REST. (Verified: fizzy has zero vendor-named controllers and zero vendor-specific action methods — grep for `def klaviyo|stripe|shopify|sync_shop` across `app/controllers` returns nothing.)

**What good would look like:** Move each non-CRUD capability to its own controller (`NewIntegrations::CustomerImportsController`, `NewIntegrations::ShopSyncsController`, `NewIntegrations::ConnectedAccountsController`) and isolate vendor specifics (Klaviyo) behind a dedicated namespaced controller.

## Job examples

### Example 1: `ShopifyFlowActivityJob` holds business logic instead of delegating (SRP)

File: `app/jobs/kafka_consumer_jobs/shopify_flow_activity_received/shopify_flow_activity_job.rb:7-157`

```ruby
def perform(message)
  @payload = message.with_indifferent_access
  if integration.blank?; Rails.logger.warn(...); return; end
  if activity_definition.blank?; Rails.logger.warn(...); return; end
  @customer = sync_customer if is_customer_activity?
  if is_order_activity?; @order = sync_order; @customer = @order.try(:customer); end
  return unless meets_activity_requirements?
  activity = Activity.new(activity_type: activity_definition.activity_type, ..., data_json: build_activity_data_json, external_id: @payload[:action_run_id])
  begin
    Activity::Create.run(activity: activity, auth_context: auth_context)
  rescue ActiveRecord::RecordNotUnique
    Rails.logger.warn(...)
  end
end
```

**Why this violates the principle:** The job owns substantial domain logic, not just async policy: integration lookup, activity-definition resolution, customer-vs-order trigger classification (`is_customer_activity?`/`is_order_activity?`), customer & order syncing, id normalization, activity-requirement validation, payload-to-data mapping, and building the `Activity`. This 157-line job has many reasons to change (Shopify Flow payload shape, trigger-type rules, sync semantics) that have nothing to do with scheduling/retries. SRP for jobs is violated; the domain decision-making should live in a model/interactor. Verified responsibilities: integration lookup 62-67, activity-definition resolution 69-74, trigger classification 80-86, customer+order syncing 88-114, gid-parsing id normalization 139-147, requirement validation 116-125, payload mapping 149-155, Activity construction 39-47.

**Why fizzy's version doesn't excuse this:** fizzy's jobs are one-line delegators (`NotifyRecipientsJob#perform => notifiable.notify_recipients`) whose single responsibility is the async/retry/concurrency policy while the domain object owns behavior. This job inverts that: the orchestration and business rules live in the job and only the leaf operations (`Sync`, `Activity::Create`) are extracted, so the job is the place all the logic must change. Decisively, smile-core's own sibling kafka consumer jobs follow the delegate-to-one-interactor convention (e.g. `prepare_outgoing_webhook_job.rb:7-9` is a single `Webhooks::Prepare::CustomerUpdatedOutgoingWebhook.run`) — this job is the outlier.

**What good would look like:** Move payload interpretation + activity construction into a domain interactor (e.g. `ShopifyFlow::IngestActivity.run(payload:)`) and reduce `perform` to that single delegating call.

### Example 2: `DeleteStripeCouponJob` hard-wired to concrete Stripe client (DIP)

File: `app/jobs/delete_stripe_coupon_job.rb:1-12`

```ruby
class DeleteStripeCouponJob
  include Sidekiq::Job
  sidekiq_options queue: :billing

  def perform(stripe_coupon_id)
    Stripe::Coupon.delete(stripe_coupon_id)
  rescue Stripe::InvalidRequestError => e
    raise unless e.http_status == 404
  end
end
```

**Why this violates the principle:** The job depends directly on the concrete external SDK class `Stripe::Coupon` and on `Stripe::InvalidRequestError`, embedding billing-domain logic (404-means-already-deleted) in the job. High-level scheduling code is coupled to a specific vendor client rather than to an injected billing-gateway abstraction; swapping providers or testing without the real Stripe constant requires editing the job. This is the DIP signal: domain code newing-up / hard-referencing a concrete external client. Verified sharpest at the enqueue site `app/operations/billing_subscriptions/remove_discount/stripe.rb`: the `active?` branch delegates to a domain object (`billing_subscription.stripe_subscription.delete_discount`, line 17), the idiomatic pattern, while the `pending?` branch (line 10) enqueues this job which reaches for `Stripe::Coupon` directly — even though `BillingCoupon::Stripe` (`app/models/billing_coupon/stripe.rb`) already encapsulates exactly this with the identical 404 idiom.

**Why fizzy's version doesn't excuse this:** fizzy's jobs depend on abstractions (`owner.reconcile_storage`, `notifiable.notify_recipients`) and the domain object owns the behavior — the job never reaches for a concrete external collaborator. The contrast is partial: fizzy has no external-API client in scope, so this is flagged specifically as the DIP shape (hard concrete-vendor reference in domain code) rather than as something fizzy does and excuses. Where fizzy does integrate an external provider, it keeps the SDK inside a domain model (`WebPush::Notification.new` in `app/models/push/subscription.rb`; raw `Net::HTTP` in `app/models/webhook/delivery.rb`), with the job just calling `delivery.deliver`.

**What good would look like:** Delegate to a billing-gateway abstraction the model owns (e.g. `coupon.provider_gateway.delete` or `BillingCoupons::Delete.run`) so the job depends on an injected interface, keeping the 404 handling in the gateway.

### Example 3: `CustomerNotification::Deliver*Job` family — per-type delivery jobs duplicating the Build→Render→Deliver pipeline (SRP, OCP)

Files: `app/jobs/customer_notification/deliver_birthday_notification_job.rb:8-42`, `deliver_points_expiry_reminder_job.rb:8-70`, `deliver_referral_advocate_rewarded_notification_job.rb:8-63` (sibling jobs: `deliver_points_earned_notification_job.rb`, `deliver_referral_friend_rewarded_notification_job.rb`, `deliver_referral_offer_notification_job.rb`); abstraction that already exists: `app/models/customer_notification/*.rb` (STI subclasses `birthday.rb`, `points_earned.rb`, `referral_advocate_rewarded.rb`, ...)

```ruby
def perform(customer_notification_id, reward_fulfillment_id)
  auth_context = AuthenticatedContext.new(system: true)
  customer_notification = CustomerNotification.find_by(id: customer_notification_id) || return
  reward_fulfillment = RewardFulfillment.includes(customer: :customer_locale_preference).find_by(id: reward_fulfillment_id) || return
  customer = reward_fulfillment.customer
  return unless customer.present? && customer.email.present?
  SmileI18n.with_locale(**locale_params_for(customer)) do
    affordable_points_product = PointsProductsCustomerCanAfford.new.call(customer).take
    template_data_object = CustomerNotifications::BuildTemplateDataObject.run(customer_notification:, customer:, reward_fulfillment:, affordable_points_product:, auth_context:)
    notification_data = CustomerNotifications::Render.run(customer_notification:, template_data_object:, to_line: {email: customer.email, name: customer.full_name}.compact, auth_context:)
    CustomerNotifications::Deliver.run(customer_notification:, customer:, notification_data:, auth_context:)
  end
end
```

**Why this violates the principle:** Every `CustomerNotification::Deliver*Job` hand-codes the same three-stage delivery pipeline (`BuildTemplateDataObject` -> `Render` -> `Deliver`) plus the same boilerplate (system `auth_context`, `find_by`-or-return, email-presence gate, `with_locale`, `affordable_points_product` lookup). The jobs differ only in (a) which record they resolve, (b) per-type eligibility gates, and (c) which template-data params to pass. That makes each job the *actor* for one notification type AND the owner of the generic delivery orchestration — two reasons to change in one class (SRP). It also breaks OCP: a polymorphic `CustomerNotification` STI hierarchy already exists (`birthday.rb`, `points_earned.rb`, `referral_advocate_rewarded.rb`, ...), yet adding a new notification type means writing yet another fat job that re-implements the whole pipeline rather than dropping a new subclass behind a single stable delivery mechanism. `deliver_points_expiry_reminder_job.rb` goes further, embedding bespoke eligibility business logic inline (`points_transactions.with_source_type(...).any?`, `customer.orders.any?` at :18-21), so domain rules leak into the async layer.

**Why fizzy's version doesn't excuse this:** fizzy keeps delivery polymorphic and the job trivial: `NotifyRecipientsJob#perform` is a one-liner `notifiable.notify_recipients`, and the per-type differences live in the `Notifier`/`*Payload` subclasses behind a factory (`Notifier.for(source)`); a new notification type is a new `Payload`/`Notifier` subclass the existing pipeline discovers, never a new job re-implementing build/render/deliver. (Verified: `app/models/concerns/notifiable.rb:10-12` delegates to `Notifier.for(self)&.notify`; the build/deliver orchestration lives once in `Notifier#notify`, `notifier.rb:15-38`.)

**What good would look like:** Make the deliver job a single thin delegator (e.g. `CustomerNotifications::DeliverJob#perform(customer_notification) { customer_notification.deliver! }`) and resolve the per-type differences (recipient resolution, eligibility, template-data params) through a `delegated_type` recordable (or a polymorphic association + `safe_constantize` factory, fizzy's mechanism) — not by adding another STI subclass. `CustomerNotification` is already STI; the fix is to stop hand-writing the pipeline per job, while migrating the type tree off STI toward `delegated_type`, not to deepen it.

## Operation examples

### Example 1: Type-dispatched operation/service tree — a parallel STI shadow of the model (SRP, LSP, OCP-hollow, composition-over-inheritance)

> **Match on the STRUCTURE, not the class name.** This anti-pattern recurs across `app/operations`
> under many names (`Activity::ProcessIt` +18, `Event::ProcessIt`, `RewardFulfillment::Perform` +28,
> `RewardUnfulfillments::Perform`, every `*/sti_operations/*`, the `ComputeMetricValue` tree below).
> Do not look for a class literally named `StiOperations` — look for the shape.
>
> **Structural signature — flag when ALL four hold, regardless of what the classes are named:**
>
> 1. A **non-AR class** (`include Smile::Operation`/service module, *not* `< ApplicationRecord`) is
>    the **base of an inheritance tree whose job is to hold domain behavior**.
> 2. The concrete subclass is **chosen at runtime by a discriminator that mirrors a model's
>    class/STI/`*_type`** — `"Base::#{record.class.demodulize}".safe_constantize`,
>    `"Base::#{record.some_type}".safe_constantize`, etc. **The service tree's taxonomy is a shadow
>    of the model's type taxonomy** — the same variation axis, modelled twice.
> 3. The **base is abstract for the per-type behavior**: it declares the variant entry point and
>    `raise NotImplementedError` (and/or only owns lock/transaction/error plumbing), delegating the
>    actual business logic down to the subclass.
> 4. That per-type logic **is behavior that belongs on the domain model** (or an object it owns).
>    The model is left anemic for it; the behavior is exiled into the tree and invoked as
>    `Tree.run(model)`, never `model.action`.
>
> **Aggravators (each worsens it; none required to flag):**
> - **The resolver is generic, reusable framework** (`Smile::Operation#build` →
>   `"#{name}::#{model.class.demodulize}".safe_constantize`, used by ~51 operations). This is the
>   worst form: the anti-pattern is *institutionalized* — spawning a parallel type-tree per model is
>   the path of least resistance for the whole codebase, not an isolated lapse.
> - Subclasses hold **mutable `attr_accessor` state** the base/siblings reach into.
> - Leaves **wrap live vendor I/O** (SDK calls) inside the tree, fusing the boundary too.
> - The tree is **multi-level** (`Base → Abstract* → Abstract* → leaf`).
>
> **Why clean dispatch does NOT redeem it.** The `safe_constantize` dispatch genuinely satisfies
> *OCP-the-property* (add a type → add a class, no `case` edited). But that property is purchased by
> (a) splitting one concept's behavior across a parent + N subclasses that **are not the model**,
> (b) **duplicating the model's own type axis** as a second inheritance tree, and (c) requiring
> `Tree.run(model)` instead of `model.action`. The doctrine's name for "many variants of one
> behavior" is **composition** — a small stateless strategy, a `delegated_type` recordable, or a
> method on the domain object. **Clean dispatch into the wrong structure is not composition done
> right.** Score OCP-the-property as met, but the row is `drifting`: the structure loses on SRP
> (logic exiled from its owner), LSP (stateful inherited base), and composition-over-inheritance.
>
> **`Notifier` (good) vs. a type-dispatched operation tree (bad) — the discriminator.** Both share a
> template-method base + `safe_constantize` dispatch; `Notifier` (`solid-principles-good.md`
> Example 1) is the *virtue*, this is the *vice*. Tell them apart WITHOUT routing through the good
> ref:
>
> | | good (`Notifier`) | bad (the tree here) |
> |---|---|---|
> | Where it lives / how reached | an `app/models` class, **through the model** (`Notifiable#notify_recipients`) | a standalone `app/operations` **service tier**, `Tree.run(model)` |
> | What the subclass supplies | a **small, stateless rule** (`recipients`) the model's `notify` orchestrates | the **whole business operation** — logic that is the model's |
> | Base contributes | real shared orchestration (`notify`) | only `NotImplementedError` + plumbing |
> | Base/instance state | none the subtype reaches into | mutable `@ivar`/`attr_accessor` |
> | Depth | shallow (base + one rule level) | deep (`Base→Abstract*→leaf`) |
> | Vendor I/O | behind a model-owned object | inline in the leaves |
> | Service tier at all? | no — fizzy has no `app/operations` | yes — a parallel tree per model type |
>
> The single resolving question: **is this the *model's* behavior, expressed through the model — or
> has it been moved into a standalone, type-dispatched service tree that shadows the model?** The
> latter is this anti-pattern even when the dispatch is immaculate.

Files: `app/operations/reward_program/sti_operations/milestone_vip/compute_metric_value.rb:15` (template base); subclasses `compute_metric_value/amount_spent.rb:2`, `compute_metric_value/points_earned.rb` — *one worked instance of the signature above; the same shape is `Activity::ProcessIt`, `RewardFulfillment::Perform`, et al.*

```ruby
# Abstract base: a template method with NO shared logic — pure interface via inheritance
class RewardProgram::StiOperations::MilestoneVip::ComputeMetricValue
  def initialize(customer:, periods:, auth_context:)
    self.customer = customer
    self.periods  = periods
  end
  def run
    raise(NotImplementedError, "This method must be implemented by the child class")  # :15
  end
end

class …::ComputeMetricValue::AmountSpent < …::ComputeMetricValue
  def run
    return 0 if periods.empty?
    Order.with_customer(customer).paid.sum("grand_total - COALESCE(refunded_amount, 0)")  # reaches into inherited @customer/@periods
  end
end
```

**Why this violates the principle:** This is STI's coupling without STI's one excuse (a persisted `type` column). A non-AR operation base exists *only* to declare `run` and hold the `@customer`/`@periods` instance state its subclasses reach into — inheritance used for code-sharing of mutable state, the exact case "favor composition over inheritance" warns against. The base contributes no behavior (`run` just raises), so it is interface-by-inheritance where a plain object or a lambda would do; the subclasses are coupled to the base's constructor and ivars (LSP/SRP). The naming compounds it: `StiOperations` advertises the smile-core operation tier is *modeled on* its STI hierarchies. Across the four `StiOperations` namespaces (65+ classes) the same shape recurs — operations holding mutable `attr_accessor` state, chaining sibling operations, and wrapping live vendor APIs inside the tree.

**Why fizzy's version doesn't excuse this:** fizzy has **no operation/service tier at all** (`app/operations` does not exist) and **no inheritance trees of behavior objects**. Variant behavior is reached through the domain model and resolved by a factory over a polymorphic association (`Notifier.for(source)`), and shared algorithm shape lives in a **concern mixed into the model** (`Notifiable`, `Eventable`), not a base class subtypes inherit `run` from. A "compute a metric for a customer over periods" calculation would be a method on the reward-program/customer domain object (or a small PORO composed in, not inherited from), so there is no base to couple to and no `NotImplementedError` placeholder.

**What good would look like:** Replace the inheritance tree with composition — a single value/PORO per metric (`AmountSpent.new(customer:, periods:).value`) selected by a factory or a `delegated_type`/polymorphic dispatch, or fold the calculation onto the domain model as a named method. The base's only job (declare `run`, hold `@customer`/`@periods`) is duck typing — it needs no superclass. More broadly, dissolve `StiOperations` namespaces: per-vendor work belongs on the integration domain object behind an ACL, not in a parallel operation hierarchy named after the persistence pattern.

**Scoring.** A service tree matching the structural signature scores **`drifting`** on #14 even when its dispatch is immaculate and edits-free (OCP-the-property met). The OCP win does **not** promote it to `sound`. The signature *is* a named `-bad.md` violation — do not fall through to "carries the good-ref virtue → `sound`". `sound`/`good` on #14 requires the discriminator to land on the *good* side (model-resolved, shallow, the subtype supplies only a small stateless rule), not merely a clean dispatch.

## Takeaways

- **SRP is the dominant failure here**: a 779-line `Account` answering to finance/integrations/growth/BI, a 219-line `ActivityRulesController` mixing lifecycle verbs, image management, and three-entity aggregate assembly, a 157-line Kafka job owning domain orchestration, and six near-identical notification jobs each re-implementing the same pipeline — all "many reasons to change in one class."
- **OCP failures cluster around `case`-on-type dispatch** (`billing_provider`, `platform_type`, `reward_program`) where a polymorphic abstraction already exists or could trivially exist, so every new variant forces an edit to the orchestrator instead of adding a class the mechanism discovers.
- **LSP appears twice, DIP once, each sharply**: `GuestCustomer`/`DummyCustomer` lie about `id`/`readonly?` and force `is_a?` guards across six callers; `Reward::ShopifyFreeProduct` narrows the base's writable contract with setter-raising overrides; `DeleteStripeCouponJob` hard-wires the concrete `Stripe::Coupon` SDK even though `BillingCoupon::Stripe` already wraps it.
- **The fix is consistently "do what fizzy already does"**: split fat controllers into single-verb sub-resource controllers, decompose god models into per-responsibility concerns, replace type-switches with polymorphism the fizzy way — a `safe_constantize` factory over a polymorphic association, or `delegated_type` for heterogeneous records — not STI, which fizzy never uses; and reduce jobs to one-line delegators that own only async policy.

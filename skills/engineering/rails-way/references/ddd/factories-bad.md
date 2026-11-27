# Factories — Anti-Pattern Reference (smile-core)

This is an ANTI-PATTERN reference for the DDD topic **Factories** in smile-core. A Factory's job is to own the knowledge of how a complex object or aggregate is assembled so that what comes out is always a valid, fully-formed whole, and the caller only states intent. The violations below are the inverse of that: creation/assembly knowledge — required children, tenancy invariants, born-valid secrets, kind-defining attributes — leaks out of a single creation point and gets re-stated, hand-patched, or assembled inline at each call site. Every example was adversarially verified against the actual code in both repos and contrasted against fizzy's idiomatic factory usage.

## Violation signals

- A controller (or job) `new`s an aggregate root and then hand-builds and attaches its required child collections inline, so the object is observable half-built between construction and persistence.
- A required tenancy/ownership invariant (`account_id`, `created_by_admin`) is patched at the call site from a separate param path because the strong-params/representer layer deliberately omits it — and the same patch recurs across multiple call sites.
- A hard birth invariant (a complexity-valid password, a generated code) is shipped as a public opt-in method that each caller must remember to invoke, rather than enforced inside one creation point or a `before_validation`/`before_create` callback.
- The same multi-field construction of a specific "kind" of record (fixed `source_type` + required fields) is copy-pasted across controllers/operations, with at least one site `new`-ing the record and patching the kind onto it after the fact.
- Adding a fifth required field to "a valid X of this kind" would force edits at several independent call sites because no single factory owns the recipe.

## Model examples

### Example 1: `PartnerUser#generate_temp_password` — born-valid password invariant exposed as an opt-in step instead of guaranteed

`app/models/partner_user.rb:23, :29-41`; callers at `app/controllers/internal/partner_accounts/partner_users_controller.rb:14` and `app/operations/partner_accounts/generate.rb:37`

```ruby
validate :password_complexity, if: :password_required?

def generate_temp_password
  uppercase = ("A".."Z").to_a.sample
  lowercase = ("a".."z").to_a.sample
  number = ("0".."9").to_a.sample
  special = "!@#$%^&*()_+-=[]{}|;:,.<>?".chars.sample
  remaining = Devise.friendly_token(12).chars

  temp_password = ([uppercase, lowercase, number, special] + remaining).shuffle.join

  self.password = temp_password
  self.password_confirmation = temp_password
  self
end
```

Why this violates the principle: The model declares a hard creation invariant (`password_complexity`) but does not enforce it at birth — it ships a public `generate_temp_password` helper that each caller must remember to invoke. A `PartnerUser.new(email:, partner_accounts:)` is observably invalid until some external code calls `generate_temp_password`, and that knowledge is duplicated across two call sites (the internal controller and `PartnerAccounts::Generate`). The single creation point that should own "a new partner user is born with a complexity-valid password" does not exist; the rule lives wherever someone happens to construct the record.

Why fizzy's version doesn't excuse this: fizzy's models make the equivalent invariant unforgeable by generating the value in a `before_validation`/`before_create` callback (`MagicLink`'s unique code+expiration, `Account::JoinCode`'s hyphenated code), so the object is always born valid regardless of call site. `PartnerUser` instead leaves the password-complexity invariant to be satisfied by callers, which is precisely the anti-pattern, not the callback idiom fizzy treats as acceptable.

What good would look like: Move generation into a `before_validation` that fills a complexity-valid password when none is supplied (or into one `PartnerUsers::Create` factory), so no construction path can produce a password-less `PartnerUser`.

Ownership note: the underlying defect — a record that doesn't enforce its own born-valid secret — is an **Entities** violation (see entities-bad.md Model Example 4, `Oauth2Application`, the same shape); it is kept here only for its call-site evidence: the two duplicated `generate_temp_password` invocations are the assembly-knowledge symptom this topic scores.

### Example 2: `PointsTransaction` — no factory for born-valid "adjustment" transactions; `source_type` + required fields hand-assembled (or patched after `new`) across every controller

`app/models/points_transaction.rb:77` (SOURCE_TYPE_ADJUSTMENT const), `:95` (enum), and no builder among class methods at `:97-113`; callers: `app/controllers/v1/points_transactions_controller.rb:30`; `app/controllers/shopify_extensions/admin/points_transactions_controller.rb:9`; `app/controllers/admin/points_transactions_controller.rb:10-11`; `app/controllers/shopify_flow/adjust_points_balance_controller.rb:32-40`

```ruby
# app/models/points_transaction.rb — only scopes/finders, NO adjustment builder
SOURCE_TYPE_ADJUSTMENT = "adjustment".freeze
enum :source_type, SOURCE_TYPES.inject({}) { |hash,type| hash.merge({type.to_sym => type.to_s}) }
def self.with_customer(customer) ... end   # finders only, no factory

# v1/points_transactions_controller.rb:30
points_transaction = PointsTransaction.new(source_type: PointsTransaction::SOURCE_TYPE_ADJUSTMENT)
consume!(points_transaction, allowed_includes: ALLOWED_INCLUDES)

# admin/points_transactions_controller.rb:10 — object new'd, then patched into "adjustment"-hood afterward
points_transaction = Current.account.points_transactions.new(points_transaction_params)
points_transaction.source_type = PointsTransaction::SOURCE_TYPE_ADJUSTMENT

# shopify_flow/adjust_points_balance_controller.rb:32 — full inline hand-assembly of the same aggregate
points_transaction = PointsTransaction.new(
  source_type: PointsTransaction::SOURCE_TYPE_ADJUSTMENT,
  reference: "shopify_flow_action",
  customer: customer, account: auth_context.account,
  points_change: points_change,
  comment: params.dig(:properties, :description),
  internal_note: params.dig(:properties, :internal_note))
```

Why this violates the principle: The invariant "a manual adjustment transaction has `source_type = SOURCE_TYPE_ADJUSTMENT`" is the defining birth-rule of this kind of `PointsTransaction`, yet `PointsTransaction` owns no factory for it. Instead the rule is re-stated at four separate call sites: three pass `source_type` into `.new` and rely on `consume!`/strong-params to fill `customer`/`points_change`/`comment`, and `admin/points_transactions_controller.rb` `new`s the record then patches `.source_type` onto it after the fact (leaving the object momentarily constructed as the wrong/blank kind before the setter runs). The shopify_flow controller hand-assembles all seven fields inline. If a fifth required field (or a defaulted `reference`) is ever added to an adjustment, every one of these call sites must be edited independently — the classic copy-pasted multi-field construction with no single creation point enforcing the kind's invariants.

Why fizzy's version doesn't excuse this: In fizzy a born-valid domain record of a specific kind is minted by one centralized builder that fills the type/defaults itself — `Eventable#track_event` derives the prefixed action and defaults creator/board before `create!`, and `Storage::Entry.record` stamps the operation+context — so callers state intent ("adjust points") rather than re-specifying `source_type` and re-wiring the same fields at each site; `PointsTransaction` has no equivalent `build_adjustment` factory.

What good would look like: Add a class-level factory, e.g. `PointsTransaction.build_adjustment(account:, customer:, points_change:, comment: nil, internal_note: nil, reference: nil)` that sets `source_type` internally and returns a born-valid adjustment; have all four controllers call it (then `PointsTransaction::Apply.run`) instead of `new`-ing and setting `source_type` themselves.

## Controller examples

### Example 1: `Internal::BillingSubscriptionsController#create` assembles the whole aggregate in the HTTP layer

`app/controllers/internal/billing_subscriptions_controller.rb:9-29, :331-349`; `app/operations/billing_subscriptions/create.rb:39-52`

```ruby
def create
  billing_subscription = BillingSubscription.build_for_type(params.dig(:billing_subscription, :type))

  consumed_billing_subscription = consume_billing_subscription(billing_subscription)
  consumed_billing_subscription.billing_subscription_defaults = consume_billing_subscription_defaults
  consumed_billing_subscription.billing_subscription_items = consume_billing_subscription_items

  # Manually assign account_id because the BillingSubscriptionRepresenter
  # intentionally blocks writing to this field for security.
  consumed_billing_subscription.account_id = params.dig(:billing_subscription, :account_id)

  BillingSubscriptions::Create.run(
    billing_subscription: consumed_billing_subscription,
    billing_coupon_data: billing_coupon_params[:billing_coupon],
    auth_context: auth_context
  )
end
```

Why this violates the principle: A billing subscription is a genuine aggregate: a root plus its defaults and items, scoped to an account. Here the controller is the assembler. It picks the root type, hand-builds each child (`consume_billing_subscription_defaults`/`items` each do `BillingSubscriptionDefault.new` / `BillingSubscriptionItem.new` and map params onto them), attaches the child collections to the root, and patches the security-critical `account_id` invariant by hand. Only then does it hand the fully pre-assembled object to `BillingSubscriptions::Create`, whose `run` just iterates and saves whatever children the caller already attached. The knowledge of what children a valid subscription must have, and that it must be tenant-scoped, lives in the HTTP layer rather than in one creation point — so the aggregate is observable in a half-built, account-less state between `build_for_type` and `Create.run`.

Why fizzy's version doesn't excuse this: fizzy puts exactly this aggregate-assembly inside the factory: `Account.create_with_owner` creates the root then its mandatory System+owner child Users (`account.rb:24`), and `Signup#complete` builds the account-with-owner and seeds the starter board behind one call — the controller only does `Signup.new(params); @signup.complete`. Here the controller does the assembling that fizzy's factory hides, so this is not the thin-controller idiom fizzy demonstrates.

What good would look like: Give `BillingSubscriptions::Create` the raw params (type, items, defaults, coupon, account_id) and let it build the root, its child collections, and stamp `account_id` internally, so a subscription can never exist without its items/defaults/tenant and the controller just states intent.

### Example 2: `Internal::UsageCreditsController#create` patches the tenancy invariant (`account_id`) at the call site

`app/controllers/internal/usage_credits_controller.rb:7-13`; compare `discount_links_controller.rb:21-24`, `billing_subscriptions_controller.rb:18`

```ruby
def create
  @usage_credit = UsageCredit.new(usage_credit_params)
  @usage_credit.account_id = params.dig(:usage_credit, :account_id)
  authorize(@usage_credit)
  UsageCredits::Create.run(usage_credit: @usage_credit, auth_context: authenticated_context)
  render :create, status: :created
end
```

Why this violates the principle: The single most important invariant of a `UsageCredit` is that it belongs to an account. That invariant is enforced here at the call site: the controller `new`s the record from permitted params, then separately patches `account_id` from a different param path because the strong-params/representer layer deliberately omits it. The factory (`UsageCredits::Create`) receives an object that is only valid because this particular caller remembered to set `account_id` first. The same hand-patch of `account_id` recurs in `DiscountLinksController` (`created_by_admin`) and `BillingSubscriptionsController` (`account_id`), so the tenancy-wiring rule is smeared across call sites instead of owned by one creation point.

Why fizzy's version doesn't excuse this: fizzy guarantees the required parent at birth inside the factory/model, not the controller: required associations are filled by `belongs_to default: -> { ... }` or by the builder itself (`Account.create_with_owner` wires the owner; `Storage::Entry.record` stamps account_id/Current context). fizzy controllers never re-attach a tenancy field the params layer stripped — that wiring is never the controller's job there.

What good would look like: Pass `account_id` (or the account) into `UsageCredits::Create` explicitly and have the operation assign it, so every caller gets a tenant-scoped credit by construction and no call site can forget the account.

### Example 3: `Internal::PartnerAccounts::PartnerUsersController#create` runs a born-valid step (password generation) at the call site

`app/controllers/internal/partner_accounts/partner_users_controller.rb:7-19`; duplicated in `app/operations/partner_accounts/generate.rb:37`

```ruby
def create
  partner_account = PartnerAccount.find(params[:partner_account_id])

  @partner_user = PartnerUser.new(
    **partner_user_params.to_h.symbolize_keys,
    partner_accounts: [partner_account]
  )
  @partner_user.generate_temp_password

  PartnerUsers::Create.run(partner_user: @partner_user, auth_context: auth_context)
  @audited_target = @partner_user
  render :show, status: :created
end
```

Why this violates the principle: A `PartnerUser` cannot persist without a complexity-passing password (Devise `:validatable` + `password_complexity` validation). That born-valid requirement is satisfied here by the controller manually calling `generate_temp_password` after `new`, and wiring the required `partner_accounts` link, before handing the object to `PartnerUsers::Create`. The factory does not guarantee the password; the caller does. Tellingly, `app/operations/partner_accounts/generate.rb:37` repeats the exact same `partner_user.generate_temp_password` before its own create — proving the invariant is enforced in scattered call sites rather than one creation point.

Why fizzy's version doesn't excuse this: fizzy enforces this class of born-valid secret/code invariant inside the model via `before_validation`/`before_create` (`MagicLink` generates a collision-checked code + expiration, `Account::JoinCode` generates its code) so the object is always valid no matter who creates it. Here the equivalent step is an explicit method every caller must remember, which is the opposite of fizzy's idiom.

What good would look like: Generate the temp password inside `PartnerUsers::Create` (or a `before_validation` on `PartnerUser`) so a partner user is always created with a valid password and no caller needs to know the recipe.

## Job examples

> No Factories anti-pattern was found in the job layer of smile-core after an exhaustive (replenished) search. Jobs here are thin perform-and-delegate shells that route into operations/models for any complex creation, so the missing-factory smell does not manifest in this type. No example was fabricated to fill this section.

## Takeaways

- The recurring failure mode is **creation knowledge leaking out of one creation point**: required children are attached inline (`BillingSubscriptionsController`), tenancy invariants are hand-patched per call site (`UsageCreditsController`, plus DiscountLinks/BillingSubscriptions), and born-valid secrets are opt-in methods every caller must remember (`PartnerUser#generate_temp_password`).
- The clearest tell is **duplication across sites**: `account_id` patched in three controllers, `generate_temp_password` invoked at two call sites, and `source_type = SOURCE_TYPE_ADJUSTMENT` re-stated at four-plus sites — each duplication is a recipe that should live in exactly one factory.
- Several objects are observable in an **invalid/half-built or wrong-kind state** between construction and `run`/save (account-less subscription, password-less partner user, blank-kind points transaction), which is exactly what a born-valid factory prevents.
- fizzy's idioms (class-level builders, `before_validation`/`before_create`, `belongs_to default:`, form-object orchestrators) are the available fixes — the violations are non-idiomatic relative to fizzy, not shared idioms, so each contrast strengthens rather than excuses the finding.

# Bounded Contexts & Context Mapping — Anti-Pattern Reference (smile-core)

This is an ANTI-PATTERN reference for the DDD topic **Bounded Contexts & Context Mapping** as it manifests in smile-core. Every example below is a verified violation: a place where a context boundary is missing, where a single object or seam "knows about everything," or where a foreign vendor's vocabulary leaks into the core with no Anti-Corruption Layer. Each is contrasted against fizzy, which faces the same pressures but keeps contexts namespaced and shields the core behind translators.

## Violation signals

- A single mutable model wires up dozens of associations into unrelated subsystems (billing, loyalty, integration, analytics) with no namespacing — the "knows about everything" hub.
- A core domain model holds, memoizes, or type-checks a live third-party SDK object (e.g. `Stripe::Customer`) and rescues on the vendor's own error codes — a missing Anti-Corruption Layer.
- A core model or concern hardcodes a `case`/`if`-`elsif` over several external platform contexts and calls each platform's service objects/error classes inline — adding a platform means editing core.
- One shared concern/kernel included across many unrelated controller contexts hardcodes foreign-vendor exception classes, forcing every context to inherit translation for vendors it never touches.
- The controller/request layer calls a foreign vendor gem model directly (`::Bigcommerce::Customer.find`) and hand-stitches the raw vendor hash, when a sibling already proves the ACL service-object pattern exists.
- An un-namespaced auth seam enumerates every principal domain by hand, sniffs token prefixes, and hardcodes a named external partner's token — coupling every context to the auth vocabulary of all the others.

## Model examples

### Example 1: `Account` — the god model that knows every subsystem

`app/models/account.rb:38-122` (associations), `app/models/account.rb:300-309` (platform branching); `db/structure.sql:383` (accounts table).

```ruby
class Account < ApplicationRecord
  has_many :customers
  has_many :channels
  has_many :reward_fulfillments
  has_many :points_products
  has_many :activity_rules
  has_many :nudges
  has_many :orders
  has_many :rewards, -> { with_default_includes }
  has_many :reward_programs, -> { with_default_includes }, inverse_of: :account
  has_one :feature_flag_set, inverse_of: :account
  has_many :trackable_tasks
  has_many :billing_subscriptions
  has_many :billing_payment_methods
  has_one :smile_data_pond_account_order_limit_data_set, class_name: "SmileDataPond::AccountOrderLimitDataSet"
  has_many :customer_notifications
  has_many :connected_accounts
  # ... 53 associations total

  def is_shopify?;     platform_type == "shopify";     end
  def is_bigcommerce?; platform_type == "bigcommerce"; end
  def is_custom_platform?; platform_type == "custom";  end
```

**Why this violates the principle:** `Account` is a single mutable model with 53 associations that reaches directly into nearly every unrelated subsystem at once: rewards, points, activity rules, nudges, billing/subscriptions, feature flags, channels, customer notifications, trackable tasks, the `SmileDataPond` analytics context, and three e-commerce platforms (`is_shopify?`/`is_bigcommerce?`/`is_custom_platform?`). There is no boundary around any of these — the same object is the read/write hub for billing, loyalty, integration, and analytics contexts simultaneously. It is the textbook "a model that knows about everything" anti-pattern: any subsystem touching an account is implicitly coupled to all the others.

> Note: the originally-claimed "~184 columns" is softened here. The physical `accounts` row at `db/structure.sql:383` is closer to ~69 columns; the larger figure conflates physical columns with `store_accessor` JSONb keys on `settings_json`. The 53 associations are confirmed and are the load-bearing evidence.

**Why fizzy's version doesn't excuse this:** Fizzy's `Account` is deliberately thinned by carving owned contexts OUT of it (`Search` with `table_name_prefix "search_"`, `Webhook` with `webhook_*` tables, `Account::DataTransfer`, `Push` with `"push_"` prefix) so each subsystem is a namespaced unit with its own data footprint; smile-core instead funnels every subsystem back through one `accounts` row with 53 associations and no namespacing, which is the opposite of fizzy's owned-table-family approach.

**What good would look like:** Extract cohesive subsystems behind their own namespaced aggregates/contexts (`Billing::*`, `Loyalty::*`, `Integration::*`) each owning their tables, leaving `Account` with only identity/tenancy plus thin references, so a change in billing cannot ripple through rewards or analytics.

### Example 2: `Account#stripe_customer` — a Stripe vendor object held on the core model

`app/models/account.rb:674-686` (also `:191-193`, `:456` for `@stripe_customer` caching).

```ruby
def stripe_customer
  return nil if stripe_customer_id.nil?
  @stripe_customer ||= Stripe::Customer.retrieve(stripe_customer_id)
end

def stripe_customer=(stripe_customer)
  raise ArgumentError unless stripe_customer.is_a?(::Stripe::Customer)
  self.stripe_customer_id = stripe_customer.id
  @stripe_customer = stripe_customer
rescue Stripe::InvalidRequestError => e
  raise unless e.code == 404
  nil
end
```

**Why this violates the principle:** The foreign Stripe vendor model leaks straight into the core `Account` aggregate with no Anti-Corruption Layer. `Account` calls `Stripe::Customer.retrieve` inline, memoizes the live `Stripe::Customer` object as instance state (`@stripe_customer`, reset in `after_find` and `reload`), type-checks `is_a?(::Stripe::Customer)` in its setter, and rescues `Stripe::InvalidRequestError` by inspecting Stripe's `e.code == 404`. The Stripe billing vocabulary now lives inside the core domain model, so `Account` is coupled to Stripe's client object shape and error codes.

**Why fizzy's version doesn't excuse this:** Fizzy keeps foreign vendor shapes behind a translator (`Webhook::Delivery` converts internal `Event`s into Slack/Campfire/Basecamp payloads; `Notifier.for` translates domain facts into the notification context) so `Card`/`Event` never reference a vendor class; and smile-core itself proves the seam exists — `Billing::Stripe.push_email` (`app/jobs/billing/stripe/email_push_job.rb:7`) is a `Billing::Stripe` ACL object — yet `Account` bypasses it to hold a raw `Stripe::Customer`, so this is not idiomatic-Rails-acceptable, it is a leak past an ACL the codebase already has.

**What good would look like:** Route all Stripe access through the existing `Billing::Stripe` context object (or a `Billing::Customer` wrapper) that returns Smile-owned value objects, and store only `stripe_customer_id` on `Account` so no Stripe class is ever referenced or memoized inside the core model.

### Example 3: `Customer::Authentication` — a core concern hardcoding three external platform contexts

`app/models/customer/authentication.rb:55-101`.

```ruby
def find_customer_from_jwt(decoded_jwt, account:)
  type, id = decoded_jwt[:sub]&.split(":")
  case type
  when "SmileCustomer"
    customer = Customer.with_account(account).find_by(id: id)
    if account.is_shopify? && customer.identity.present?
      Shopify::Customers::FindOrCreateFromOnlineStore.new(account: account, shopify_customer_id: customer.identity.distinct_id).run
    else
      customer
    end
  when "ShopifyCustomer"
    Shopify::Customers::FindOrCreateFromOnlineStore.new(account: account, shopify_customer_id: id).run
  when "BigCommerceCustomer"
    find_or_create_bigcommerce_customer(account: account, bigcommerce_customer_id: id)
  when "CustomPlatformCustomer"
    find_or_create_custom_platform_customer(account: account, custom_platform_customer_id: id)
  end
rescue Shopify::CustomerNotFoundError, ExternalServiceConnectionError
  nil
end
```

**Why this violates the principle:** A concern mixed directly into the core `Customer` model encodes a `case` statement over external platform contexts (Shopify, BigCommerce, CustomPlatform), calls `Shopify::Customers::FindOrCreateFromOnlineStore`, inlines `BigcommerceExternalServiceWrapper` + `::Bigcommerce::Customer.find`, and rescues `Shopify::CustomerNotFoundError`. The core `Customer` aggregate now knows the identity-resolution rules of every e-commerce platform Smile integrates with — adding a platform means editing the core model. There is no boundary: the platform integration contexts bleed straight into `Customer`.

**Why fizzy's version doesn't excuse this:** Fizzy's `Identity::Joinable` concern is the seam between exactly two contexts it owns (Identity auth → User tenant) and references no external vendor; smile-core's `Customer` concern instead fans out to three foreign platform service objects and their error classes, so the same word "customer" carries Shopify/BigCommerce/Custom meanings all resolved inside the core model rather than behind a per-platform ACL.

**What good would look like:** Move platform-specific customer resolution behind a single `CustomerResolver`/registry that each platform context registers with, so `Customer::Authentication` dispatches to an interface (`resolve(account, external_id)`) and contains zero references to `Shopify::`/`Bigcommerce::` classes.

## Controller examples

### Example 1: `ErrorHandling` concern — Stripe & Shopify vendor exceptions in the app-wide controller seam

`app/controllers/concerns/error_handling.rb:18-68`; `include`d in 18 base controllers (v1, admin, internal, smile_ui, shopify_extensions, smile_notifications, shopify_flow).

```ruby
rescue_from Errors::RecordExistsError,
  Errors::ValidationError,
  ...
  Smile::Error,
  Stripe::CardError,
  with: :bad_request_error

rescue_from Shopify::ManagedInstall::ShopNotProvisionedError,
  with: :shopify_shop_not_provisioned_error
rescue_from Shopify::ManagedInstall::Provision::Failed,
  with: :shopify_provisioning_failed_error
rescue_from Shopify::ManagedInstall::TokenExchangeGateway::ExchangeFailed,
  with: :shopify_provisioning_exchange_failed_error
rescue_from Shopify::ManagedInstall::TokenExchangeGateway::Unavailable,
  with: :shopify_provisioning_unavailable_error
rescue_from Shopify::ManagedInstall::TokenExchangeGateway::InvalidSubjectToken,
  Shopify::ManagedInstall::SessionToken::InvalidTokenError,
  with: :shopify_provisioning_invalid_session_error
```

**Why this violates the principle:** This single shared concern is included into 18 base controllers across every context (admin portal, internal portal, public v1 API, smile_ui storefront, shopify_extensions, smile_notifications, shopify_flow). Yet it hardcodes foreign-vendor exception vocabularies — `Stripe::CardError` and a whole block of `Shopify::ManagedInstall::*` token-exchange/provisioning errors. Contexts with nothing to do with Stripe billing or Shopify install (e.g. `smile_notifications`, `smile_ui`) still inherit rescues for those vendors' internal exception classes. The cross-context shared kernel "knows about" specific external vendors, so the integration/billing contexts' foreign error shapes leak app-wide with no per-context translation.

**Why fizzy's version doesn't excuse this:** Fizzy isolates foreign-protocol error handling inside the owning context (`Webhook::DeliveryJob` discards `ActiveJob::DeserializationError`; `Account::DataImportJob` discards `Account::DataTransfer::RecordSet::IntegrityError` — each error class belongs to that context's surface) rather than putting Slack/Basecamp vendor exceptions into a global `ErrorHandling` mixin every controller includes; smile-core instead bolts Stripe and Shopify vendor exceptions onto the one concern shared by all seven controller contexts.

**What good would look like:** Keep generic `Smile`/`Errors::` rescues in the shared concern, and move `Stripe::CardError` handling into a Billing-scoped concern and the `Shopify::ManagedInstall::*` rescues into a Shopify-install-scoped concern included only by the controllers in those contexts.

### Example 2: `BigcommerceCustomerFinder` — controller concern reaching into `::Bigcommerce::Customer.find` with no ACL

`app/controllers/concerns/bigcommerce_customer_finder.rb:18-26` (vs sibling `app/controllers/concerns/shopify_customer_finder.rb:8-12`).

```ruby
      integration_customer_hash = BigcommerceExternalServiceWrapper.run(account.platform_integration.connected_account) do |connection|
        ::Bigcommerce::Customer.find(bigcommerce_customer_id, connection: connection)
      end

      customer_identity_attributes = NewIntegration::NormalizeCustomer.run(
        new_integration: account.platform_integration,
        integration_customer_hash: integration_customer_hash,
        auth_context: auth_context
      )

      Customer::Identify.run(
        customer_identity_attributes: customer_identity_attributes,
        account_id: account.id,
        wait_for_lock: SmileConfig.bigcommerce_app.identify_customers_endpoint_lock_timeout,
        auth_context: auth_context
      )
```

**Why this violates the principle:** This controller concern lets a foreign vendor model leak straight into the controller layer: it calls the third-party gem class `::Bigcommerce::Customer.find` inline and then hand-stitches the raw `integration_customer_hash` through find-by/normalize/identify orchestration right here in the request layer. The BigCommerce vendor shape (its customer hash, its connection object, its find semantics) is part of the controller's vocabulary with no translation seam owning it — the antithesis of an Anti-Corruption Layer protecting the core. The same concern is included into the cross-context auth seam, so the vendor model surface bleeds into the shared authentication path.

**Why fizzy's version doesn't excuse this:** When a fizzy controller must resolve an externally-supplied identity object, the vendor model never appears in the controller. `Sessions::PasskeysController#create` hands the raw browser/authenticator response to a single seam — `if credential = ActionPack::Passkey.authenticate(passkey_authentication_params)` — and receives back a domain object, signing in `credential.holder` (an `Identity`) (fizzy `app/controllers/sessions/passkeys_controller.rb:9-10`); every piece of WebAuthn vocabulary stays sealed inside `ActionPack::Passkey` (fizzy `lib/action_pack/passkey.rb:76-78, 84-91`). **And smile-core's own sibling proves the seam is available in-repo:** `ShopifyCustomerFinder` delegates entirely to `Shopify::Customers::FindOrCreateFromOnlineStore.new(...).run` (smile-core `app/controllers/concerns/shopify_customer_finder.rb:8-13`), so the BigCommerce concern is the outlier, not the house pattern.

**What good would look like:** Mirror the Shopify finder — move the `::Bigcommerce::Customer.find` call and the normalize/identify orchestration into a `Bigcommerce::Customers::FindOrCreate` service object (the ACL), leaving the concern to just delegate.

### Example 3: `Authentication` concern — one un-namespaced auth seam that knows every principal context

`app/controllers/concerns/authentication.rb:11-18,33-87,104-124`; `include`d in 6 base controllers spanning unrelated contexts (`admin/base_controller.rb`, `v1/application_controller.rb`, `shopify_extensions/legacy_base_controller.rb`, `shopify_extensions/admin/base_controller.rb`, `shopify_extensions/pos/base_controller.rb`, `smile_notifications/base_controller.rb`).

```ruby
def authenticated_context_from_token(token)
  type, record = nil, nil
  if admin_token?(token)
    type = :admin
    record = Admin.find_by_api_token!(token)
    check_admin_session_timeout(record)
    sign_in(:admin, record)
  elsif user_token?(token) || shopify_session_token_candidate?(token)
    type = :user
    record = user_token?(token) ? User.find_by_api_token!(token) : shopify_user_from_session_token!(token)
    ...
  elsif partner_token?(token)
    type = :partner_user
    record = PartnerUser.find_by_api_token!(token)
  elsif customer_token?(token)
    type = :customer
    record = Customer.find_by_api_token!(token)
  elsif api_key?(token)
    type = :api_key
    record = ApiKey.find_by!(key: token)
  else
    type = :oauth2_access_token
    record = Oauth2AccessToken.find_by_token!(token)
  end
```

**Why this violates the principle:** This single un-namespaced concern is the controller seam that "knows about everything." Within one method it reaches directly into six unrelated principal domains — `Admin` (internal-portal auth), `User` (merchant/Shopify auth), `PartnerUser` (partner portal), `Customer` (storefront/loyalty), `ApiKey` (public API), and `Oauth2AccessToken` (third-party apps) — by hand-rolling token-prefix sniffing (`admin_token?`/`customer_token?`/etc., lines 104-124) and calling `.find_by_api_token!` on each model with no translation layer between the HTTP boundary and the core models. It also bakes context-specific logic into the shared seam: admin-session-timeout enforcement with `AuditLogger` (`check_admin_session_timeout`, lines 126-142), Shopify session-token validation, and a literal hardcoded special case for an external partner — `token == SmileConfig.inkbox_auth_token` with an inline Inkbox rate-limiter (lines 11-18). The same concern is then `include`d into six base controllers that each represent a genuinely different bounded context, so every one of those contexts is forced to depend on the auth vocabulary of all the others through one mutable shared object, with the foreign Inkbox/Shopify shapes leaking straight in.

**Why fizzy's version doesn't excuse this:** Fizzy's `Authentication` concern (`app/controllers/concerns/authentication.rb`) routes the bearer-token path through a single ACL — `Identity.find_by_permissable_access_token(token, method:)` — so the API only ever resolves one type (`Identity`) and the concern never enumerates Admin/User/Partner/Customer/ApiKey/OAuth principals or embeds a named vendor's token; it never sniffs prefixes or hardcodes an external partner into the shared seam.

**What good would look like:** Replace the inline if/elsif principal dispatch with a small registry of per-context token resolvers (one object per principal/context, mirroring how the per-platform customer finders are already split), move the Inkbox token and Shopify-session handling behind their own translation objects, and have the concern only dispatch a normalized token to the matching resolver.

## Job examples

> Only one job-layer example below. No additional job-layer Bounded Contexts violations were verified for this topic, so none were fabricated to reach three — padding was intentionally avoided. The single example surfaces because the leaking ACL object (`Billing::Stripe`) is invoked from a job, but the actual defect lives on the `Account` model it serves.

### Example 1: `Billing::Stripe::EmailPushJob` driving the seam that `Account#stripe_customer` bypasses

`app/jobs/billing/stripe/email_push_job.rb:7` (the ACL entry point), contrasted with `app/models/account.rb:674-686` (the leak documented in Model Example 2).

```ruby
def stripe_customer
  return nil if stripe_customer_id.nil?
  @stripe_customer ||= Stripe::Customer.retrieve(stripe_customer_id)
end
```

**Why this violates the principle:** smile-core already has a proper billing seam — `Billing::Stripe.push_email` (`app/jobs/billing/stripe/email_push_job.rb:7`) is a `Billing::Stripe` ACL object that operates on `stripe_customer_id` and never on a live SDK object. That this seam exists and is driven from the job layer makes the core-model leak worse, not better: the boundary the job respects is the very boundary `Account#stripe_customer` punches through by retrieving and memoizing a raw `Stripe::Customer`. The job layer demonstrates the correct context-mapping pattern (an ACL object as the only path into the Stripe billing context), while the core aggregate bypasses it.

**Why fizzy's version doesn't excuse this:** Fizzy's jobs always depend only on a context's published surface — `Webhook::DeliveryJob` drives the `Webhook::Delivery` ACL, `Account::DataImportJob` depends on `Account::DataTransfer`'s error classes and check/process protocol — and never reach a live vendor object; smile-core has the same shape available in `Billing::Stripe` but lets the core model route around it.

**What good would look like:** Make `Billing::Stripe` (the object the job already uses) the only path into Stripe for every caller, returning Smile-owned value objects, so no core model ever holds a `Stripe::Customer` and the job and the model agree on one boundary.

## Takeaways

- The dominant failure here is **the absent boundary**: `Account` (53 associations), the `Authentication` concern (six principal domains), and `ErrorHandling` (18 controllers) each let one object or seam own many unrelated contexts at once, so a change in one ripples through all.
- The second failure is **the missing Anti-Corruption Layer**: `Account#stripe_customer`, `Customer::Authentication`, and `BigcommerceCustomerFinder` all let a foreign vendor's object shape, service objects, and error codes live inside the core — and in several cases (`Billing::Stripe`, `ShopifyCustomerFinder`) the correct seam already exists in the same codebase and is simply bypassed.
- fizzy faces the identical pressures (auth, billing, integrations, multiple vendors) but consistently namespaces owned contexts and seals foreign vocabularies behind translators — confirming these are smile-core-specific deviations, not unavoidable Rails idioms.
- The cheapest structural wins mirror patterns smile-core already has: route every Stripe call through `Billing::Stripe`, give each platform a `FindOrCreate` finder like Shopify's, and split the shared auth/error kernels into per-context concerns.

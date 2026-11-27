# Boundaries & Boundary Anatomy — ANTI-PATTERN Reference (smile-core)

This document catalogues **verified violations** of boundary anatomy in the `smile-core` codebase: places where stable policy is fused with volatile detail (external SDKs, Redis, SMTP, HTTP webhooks) with no application-owned interface, no humble adapter, and dependencies pointing the wrong way (core entities depending on concrete infrastructure). Each example below was adversarially reviewed against the actual source in both `smile-core` and `fizzy` and kept for this topic. The companion "what good looks like" reference is the fizzy GOOD doc; this is its mirror image — every entry pairs the real smile-core snippet with why fizzy's idiomatic shape does **not** excuse it.

## Violation signals

- **A core model names or returns a concrete external SDK type on its public API** (e.g. `is_a?(::Stripe::Customer)`, returning a raw `Stripe::Customer`), so callers are coupled to the vendor gem.
- **Live external/network/Redis/SMTP I/O performed inline** inside a model callback, controller action, or `perform` method, with no port and no humble adapter between the decision and the detail.
- **The job IS the adapter AND the policy**: transport construction, endpoint/secret, fan-out, and error-handling decisions all live in one outer-ring `perform`.
- **Vendor failure semantics baked into the queue/transport layer** (e.g. `rescue Stripe::InvalidRequestError; branch on e.http_status == 404`), duplicated and untestable without the SDK.
- **Live vendor network I/O inline in a controller action** (e.g. an OIDC verification that fetches signing certificates over HTTPS), with the vendor's failure taxonomy collapsed by a blanket `rescue => e` and auth state written directly to the concrete `Rails.cache` store.
- **A model reaching into another component's concrete storage handle** (e.g. an HTTP middleware's `CACHE_STORE` constant) and reconstructing that component's key format inline.
- **Synchronous `deliver_now` inside an open DB transaction** — volatile delivery fused into model business logic at the worst possible seam.

## Model examples

### Example 1: `Account#stripe_customer` / `stripe_customer=`

`app/models/account.rb:674-686`; `db/structure.sql:391` (`stripe_customer_id`).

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

**Why this violates the principle:** The central, 779-line `Account` model both holds persistence and performs a live Stripe API call, and its public setter type-checks against the concrete vendor class (`is_a?(::Stripe::Customer)`). The boundary points the wrong way: the core depends on a Stripe detail rather than the detail conforming to an interface the core owns. This is the fat-mutable-model-coupled-directly-to-IO signal — a single shared model exposes a raw external-API object on its surface, so anything touching `account.stripe_customer` is coupled to the Stripe SDK.

**Why fizzy's version doesn't excuse this:** fizzy never lets a core model name a concrete external type on its public API — volatile transports sit behind an owned abstraction (`PushTarget` registry, `ZipFile` service branch, `SsrfProtection` module); accepting and returning a raw `::Stripe::Customer` through the most-shared model in the system is exactly the inward-pointing dependency fizzy's boundaries forbid.

**What good would look like:** Move the Stripe lookup behind a gateway returning a plain customer value object; have the model store only `stripe_customer_id` and never accept/return a `::Stripe::Customer` instance, so no caller is coupled to the SDK type.

### Example 2: `ApiRateLimit` — model callbacks write/delete directly into a Rack::Attack middleware's concrete Redis cache store

`app/models/api_rate_limit.rb:6-25`; `lib/rack_attack/v1_api_rate_limiting.rb:8-12` (`CACHE_STORE = ActiveSupport::Cache::RedisCacheStore.new(...)`); `db/structure.sql:1077-1080` (`api_rate_limits.v1_requests_per_second`).

```ruby
class ApiRateLimit < ApplicationRecord
  belongs_to :account

  after_destroy :clear_v1_rate_limit_cache
  after_save :update_v1_rate_limit_cache, if: :v1_requests_per_second_previously_changed?

  private

  def update_v1_rate_limit_cache
    Rack::Attack::V1ApiRateLimiting::CACHE_STORE.write(
      v1_rate_limit_cache_key,
      v1_requests_per_second,
      expires_in: SmileConfig.v1_api_rate_limit.cache_expiry
    )
  end

  def clear_v1_rate_limit_cache
    Rack::Attack::V1ApiRateLimiting::CACHE_STORE.delete(v1_rate_limit_cache_key)
  end

  def v1_rate_limit_cache_key
    "rate_limit:Account#{account_id}"
  end
end
```

**Why this violates the principle:** This is a missing boundary at a high-volatility storage seam. On every save/destroy the model reaches inward-to-outward across the application into a constant owned by an HTTP middleware (`Rack::Attack::V1ApiRateLimiting::CACHE_STORE`) and performs live Redis I/O (`write`/`delete`) inline in an ActiveRecord callback. `CACHE_STORE` is a concrete `ActiveSupport::Cache::RedisCacheStore.new(...)` defined in `lib/rack_attack/v1_api_rate_limiting.rb:8` — so the model is coupled to (a) the Redis transport, (b) the exact cache-key string format the middleware reads with, and (c) the middleware's internal constant. There is no port the core owns: the persistence model directly names and drives the rate-limiter's storage detail, so the testable policy (a rate-limit value changed) and the untestable detail (Redis write to a middleware's store) are fused with no humble adapter between them. The dependency points the wrong way — a domain model depends on an infrastructure middleware's concrete store rather than on an abstraction.

**Why fizzy's version doesn't excuse this:** fizzy never lets a model reach into a middleware's concrete storage handle: volatile storage there sits behind an application-owned uniform interface (`ZipFile.create_for` / `read_from` choosing S3 vs disk, with the raw streaming pushed into the humble `ZipFile::RemoteIO` adapter) or behind a humble job (`Storage::MaterializeJob` delegating to `owner.materialize_storage`). The accepted fizzy baseline is a model enqueuing its OWN named job or using `Current` — not a model synchronously writing to another component's `RedisCacheStore` constant by reconstructing that component's cache-key format inline.

**What good would look like:** Give the rate limiter an application-owned port (e.g. `ApiRateLimit::CacheGateway` / `RateLimitStore` with `write(account_id, value)` / `clear(account_id)` that owns the key format), have BOTH the model callback and the Rack::Attack middleware depend on that abstraction, and keep the actual Redis call inside that one humble adapter so the model's callback contains only the decision (value changed -> sync) and is testable without Redis.

### Example 3: `PartnerUser` — synchronous mailer delivery (`deliver_now`) executed inside a DB transaction

`app/models/partner_user.rb:65-79` (`generate_and_send_verification_code!`), `app/models/partner_user.rb:112-114` (`send_reset_password_instructions_notification`); `db/structure.sql:4444,4461` (`partner_users.email_verification_code`).

```ruby
def generate_and_send_verification_code!
  transaction do
    self.email_verification_code = if Rails.env.development?
      "000000"
    else
      rand(100000..999999).to_s
    end

    self.email_verification_session_token = SecureRandom.hex(32)
    self.email_verification_code_sent_at = Time.current
    save!

    PartnerNotificationMailer.verification_code(self, email_verification_code).deliver_now
  end
end
```

**Why this violates the principle:** The delivery channel (SMTP) is the volatile detail this topic says must sit behind an interface, with a humble adapter doing the I/O. Here it is inlined directly into business logic at the worst possible seam: `deliver_now` performs a synchronous, in-band email send while a DB transaction is held open (`transaction do ... save! ... deliver_now end`). The decision logic (generate a code, persist it) and the untestable I/O (talk to the mail transport) are fused with no port and no job between them, so the slow/failure-prone network send blocks and can roll back or be orphaned relative to the persisted code, and the method cannot be tested without exercising the delivery path. This is exactly 'business logic coupled directly to framework/IO at the seam' — an unbounded delivery seam inside a transaction.

**Why fizzy's version doesn't excuse this:** fizzy keeps delivery behind a humble outer ring: notifications go out via one-line jobs (`NotifyRecipientsJob#perform -> notifiable.notify_recipients`, `Notification::PushJob -> notification.push`) and channels sit behind the `Notification::PushTarget` registry, so the model-side seam is at most an enqueue (`*_later`). fizzy's accepted baseline is `*_later` enqueue, never a synchronous `deliver_now` run in-band inside a model's open transaction — so this is not the idiomatic enqueue Rails sanctions.

**What good would look like:** Move the send out of the transaction and behind the queue: persist the code in the transaction, then enqueue a delivery job (`PartnerNotificationMailer.verification_code(self, code).deliver_later`, or a thin `*_later` seam) after commit, so the transaction commits on pure logic and the mail transport I/O lives in the humble job/mailer adapter rather than blocking inside model business logic.

## Controller examples

### Example 1: `Internal::AdminSessionsController#google_auth` — live vendor network I/O and concrete cache writes inline in the action

`app/controllers/internal/admin_sessions_controller.rb:32-46, 90-93`. (Also cited under Interface Adapters — `interface-adapters-and-frameworks-bad.md` Controller Example 4 — for the domain logic it holds; here the charge is the missing boundary itself.)

```ruby
def google_auth
  param! :token, String, required: true

  begin
    payload = Google::Auth::IDTokens.verify_oidc(params[:token], aud: SmileConfig.smile_internal.google_oauth_client_id)
  rescue => e
    AuditLogger.log do |l|
      l.failure e.message,
        event: l.Login("Unknown admin", context: "Internal Portal - Google OAuth"),
        auth_context: authenticated_context,
        request: request
    end

    raise Errors::UnauthorizedError.new "Invalid token."
  end
  # ...find/link admin, save!, then:
  issue_authentication_token(@admin)
end

def issue_authentication_token(admin)
  admin.reset_authentication_token!
  Rails.cache.write(admin.smile_internal_last_authenticated_at_cache_key, Time.zone.now,
    expires_in: Admin::AUTHENTICATION_TOKEN_EXPIRY + 1.minute)
end
```

**Why this violates the principle:** This is a missing boundary at two volatile seams, fused directly into auth policy. First, `Google::Auth::IDTokens.verify_oidc` performs live network I/O inline in the action — the googleauth gem fetches Google's JWKS signing certificates over HTTPS on cache miss — so the HTTP action's success depends on a third-party endpoint reached with no application-owned port in front of it. Second, the vendor's entire failure taxonomy is collapsed by a blanket `rescue => e`: an expired token, a malformed token, a certificate-fetch timeout, and a genuine Google outage all become "Invalid token." — the distinct failure semantics the boundary should translate are erased at the seam, untestable without the vendor gem. Third, the helper writes auth state directly to the concrete `Rails.cache` store (`:90-93`), coupling session policy to the cache backend and its key format. Volatile detail (vendor SDK, network, cache store) and stable policy (what authenticating an admin means) live in one controller with no humble adapter between them.

**Why fizzy's version doesn't excuse this:** when a fizzy controller must verify an externally-supplied credential, the vendor ceremony never appears in the action. `Sessions::PasskeysController#create` hands the raw authenticator response to one seam — `if credential = ActionPack::Passkey.authenticate(passkey_authentication_params)` — and receives back a domain object (`app/controllers/sessions/passkeys_controller.rb:9-10`); the WebAuthn verification, including its failure semantics, is sealed inside `ActionPack::Passkey` (`lib/action_pack/passkey.rb:76-78, 84-91`), which rescues the *narrow* `ActionPack::WebAuthn::InvalidResponseError` and returns `nil` rather than flattening every fault with a blanket rescue. And fizzy's session state crosses the web seam only through the `Authentication` concern's cookie vocabulary (`start_new_session_for`, `app/controllers/concerns/authentication.rb:96`), never via direct `Rails.cache` writes from an action's helper. The verify-a-credential-and-start-a-session gesture has an idiomatic thin shape in fizzy, and this action is not it.

**What good would look like:** Introduce `Admin.authenticate_with_google(token)` (or a `Sessions::GoogleAuth` command) that owns the OIDC verification behind a seam returning a domain outcome, translates the vendor's failure modes into distinct domain errors, and issues the token through a store the app owns; the action then becomes token-in / session-out, testable without the Google SDK or a network.

### Example 2: `BigcommerceCustomerFinder` concern (`#find_or_create_bigcommerce_customer`)

`app/controllers/concerns/bigcommerce_customer_finder.rb:4-35`; callers `app/controllers/smile_ui/bigcommerce_identify_customer_controller.rb:22`, `app/controllers/concerns/publishable_key_and_signing_key_authentication.rb:82`; contrast `app/controllers/concerns/shopify_customer_finder.rb:4-13` and `app/components/shopify/customers/find_or_create_from_online_store.rb`; wrapper `app/external_service_wrappers/bigcommerce_external_service_wrapper.rb:1-40`.

```ruby
def find_or_create_bigcommerce_customer(account:, bigcommerce_customer_id:)
  raise Errors::ValidationError.new("`account` must not be nil") if account.blank?
  raise Errors::ValidationError.new("`bigcommerce_customer_id` must not be nil") if bigcommerce_customer_id.blank?

  auth_context = AuthenticatedContext.new(new_integration: account.platform_integration)

  customer_identity = CustomerIdentity.find_by(
    account_id: account.id,
    external_id: bigcommerce_customer_id
  )

  if customer_identity.present?
    customer_identity.customer
  else
    integration_customer_hash = BigcommerceExternalServiceWrapper.run(account.platform_integration.connected_account) do |connection|
      ::Bigcommerce::Customer.find(bigcommerce_customer_id, connection: connection)
    end

    customer_identity_attributes = NewIntegration::NormalizeCustomer.run(
      new_integration: account.platform_integration,
      integration_customer_hash: integration_customer_hash,
      auth_context: auth_context
    )

    Customer::Identify.run(...)
  end
end
```

**Why this violates the principle:** This controller concern is not a thin delegator: it inlines the whole find-or-create policy at the web seam. It decides DB-hit vs. miss (`CustomerIdentity.find_by`), and on a miss makes a LIVE external BigCommerce API call (`::Bigcommerce::Customer.find` through `BigcommerceExternalServiceWrapper`) and then chains `NormalizeCustomer` + `Customer::Identify`, all from inside `app/controllers/concerns`. The volatile external-API detail and the multi-step orchestration that depends on it live in the controller layer with no application-owned port in front of them, so the decision logic (when to hit the API, how to normalize, how to identify) cannot be exercised without the controller and is coupled directly to the third-party gem at the boundary.

**Why fizzy's version doesn't excuse this:** fizzy never puts find-or-create-against-an-external-service orchestration in a controller concern; its controller concerns (`Authentication`, `Authentication::ViaMagicLink`) are humble adapters over cookies/HTTP only, and heavy work crosses inward to a model/job. The sibling concerns here prove the same team already knows the right shape: `ShopifyCustomerFinder#find_or_create_shopify_customer_from_online_store` (`shopify_customer_finder.rb:4-13`) and `CustomPlatformCustomerFinder` both forward to a single object (`Shopify::Customers::FindOrCreateFromOnlineStore`, `Customer::Identify`); only the BigCommerce path inlines the DB/API branch and the external call itself, so this is a real divergence, not idiomatic Rails.

**What good would look like:** Extract a single `Bigcommerce::Customers::FindOrCreateFromStorefront` object (mirroring `Shopify::Customers::FindOrCreateFromOnlineStore`) that owns the find-vs-create branch, the external lookup, normalization and identify; the concern then becomes a two-line guard-and-delegate, and the testable policy sits behind one application-owned port instead of in `app/controllers`.

> Only 2 controller violations were verified for this topic. Additional controller examples were intentionally NOT fabricated to reach three — padding was deliberately avoided.

## Job examples

### Example 1: `NotifySlackJob`

`app/jobs/notify_slack_job.rb:6-29`.

```ruby
def perform(message, channels, attachments = {}, icon = nil, bot_name = nil)
  return unless SmileConfig.slack.enabled
  if SmileConfig.slack.key?(:channel_overrides)
    channels = SmileConfig.slack.channel_overrides.split(",")
  end
  Array(channels).each do |channel|
    slack_client = Slack::Notifier.new(
      "https://hooks.slack.com/services/T.../B.../[REDACTED]",
      channel: channel, username: bot_name
    )
    begin
      slack_client.post(text: message, attachments: [attachments], icon_url: icon, mrkdwn: true)
    rescue => e
      Rails.logger.warn("Notify slack failed to post to #{channel}", e)
    end
  end
end
```

**Why this violates the principle:** This is the canonical unbounded-I/O-seam anti-pattern: the job IS the adapter AND the policy. It constructs an HTTP delivery client with a hardcoded webhook URL, performs the live network POST inline, and contains the only copy of the channel-override / multi-channel fan-out / swallow-and-log decision logic. No port sits in front of Slack and no model/object holds the testable 'what to send and where' policy, so none of it can be tested without hitting (or stubbing) the Slack gem, and the delivery secret is embedded in the job body.

**Why fizzy's version doesn't excuse this:** fizzy's delivery jobs are one-line humble delegators (`Webhook::DeliveryJob#perform -> delivery.deliver`) carrying only queue/retry policy, with the transport hidden behind `PushTarget::Web#process` and a composition root; this job inlines the transport, the endpoint, and the policy together — the opposite of fizzy's humble outer ring.

**What good would look like:** Make the job a one-line delegator to a `SlackNotification` model/`PushTarget` that owns recipient/channel policy and reads the webhook URL from config; keep the raw `Slack::Notifier#post` call in a thin adapter that returns plain success/failure.

### Example 2: `DeleteStripeCouponJob`

`app/jobs/delete_stripe_coupon_job.rb:6-10`.

```ruby
def perform(stripe_coupon_id)
  Stripe::Coupon.delete(stripe_coupon_id)
rescue Stripe::InvalidRequestError => e
  # No further action if discount is not found
  raise unless e.http_status == 404
end
```

**Why this violates the principle:** The job makes a live external API call (`Stripe::Coupon.delete`) with no port in front of it and bakes the vendor's HTTP failure semantics (`rescue Stripe::InvalidRequestError`, branch on `e.http_status == 404`) directly into the framework-coupled `perform` method. There is no object one call inward owning the 'deleting a missing coupon is a benign no-op' policy — it lives in the queue adapter, so the rule is untestable without the Stripe SDK and is duplicated yet again (a 4th copy of the 404-is-fine logic seen in the models).

**Why fizzy's version doesn't excuse this:** fizzy expresses 'this failure is benign' as boundary anatomy at the queue layer via declarative `discard_on` (e.g. `discard_on ActiveJob::DeserializationError`) while the actual I/O lives one call inward in a model; here the live HTTP call and the bespoke vendor-error rescue are both inside `perform` with nothing inward, so it fails the humble-object split fizzy maintains everywhere.

**What good would look like:** Delegate to a billing model/gateway method (e.g. `BillingCoupon::Stripe#delete!`) that performs the delete through a Stripe wrapper and maps not-found to a domain outcome; let the job be a one-line delegator carrying only queue config.

> Only 2 job violations were verified for this topic. A third was intentionally NOT fabricated — padding was deliberately avoided.

## Takeaways

- **The dominant smile-core failure mode is a missing port at a volatile seam**: Stripe SDK objects on a core model's API, Redis I/O into a middleware's `CACHE_STORE` constant, synchronous SMTP inside a transaction, live Google/BigCommerce/Slack/Stripe calls inline — in every case decision policy and untestable I/O are fused with no humble adapter between them.
- **Outer-ring objects (jobs and controllers) repeatedly absorb inner-ring work**: jobs that are simultaneously adapter + policy + secret + error-taxonomy, and a controller action that performs live OIDC verification inline, flattens every vendor/network fault into one "Invalid token" response, and writes auth state straight to the concrete cache store.
- **The fixes are uniform and already demonstrated by the team's own better code** (e.g. `ShopifyCustomerFinder` delegating to one object): push the volatile detail behind an application-owned gateway/port, keep one humble adapter for the I/O, and reduce the job/controller/callback to a thin delegator that holds only its layer's concern.
- **fizzy is the contrast yardstick, not an excuse**: its `*_later` enqueues, one-line delegating jobs, `PushTarget`/`ZipFile` interfaces, and cookie-only auth concerns are the idiomatic Rails realizations these smile-core sites violate — none of these findings is the idiomatic pattern fizzy sanctions.

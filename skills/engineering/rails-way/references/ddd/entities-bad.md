# Entities — Anti-Pattern Reference (smile-core)

This is the ANTI-PATTERN companion to the Entities good-examples doc. It collects verified cases in smile-core where an object has a persistent identity and a real lifecycle, but its state transitions and invariants live *outside* the entity — in jobs, controllers, or operation objects — leaving an anemic record that callers must patch into validity or guard from the outside. Each example was adversarially reviewed against the actual code and against fizzy's idiomatic baseline, so none of these is excused by fizzy's accepted thin-job/thin-controller convention.

## Violation signals

- A row lock + read-a-marker + decide + write-the-marker idempotency cycle is hand-assembled in a job or controller instead of being a single method on the entity that owns the marker.
- The same lock-check-mutate transition is copy-pasted across sibling callers — strong evidence the behavior belongs on the entity and has been smeared across its consumers.
- An entity exposes only `store_accessor`/column declarations or read-only predicates (`started?`, `finished?`), while every real transition lives in an operation object, a controller action, or a job.
- A state-flip method exists on the entity but is made deliberately private, forcing callers through an external operation that owns the domain consequences (events, alerts, metrics).
- The exiled transition is not a single operation but a *type-dispatched operation tree* (`Entity::DoIt::<Type>` resolved by `safe_constantize`), so the entity's polymorphic behavior lives as a parallel inheritance hierarchy beside it rather than as the entity's own methods.
- A caller decodes the entity's own invariant by pattern-matching on persistence exceptions (`RecordNotUnique`/`RecordInvalid`) rather than asking the entity a domain-meaningful question.
- A "born-valid" construction recipe (generate id, generate secret, then save) is opt-in and duplicated across callers instead of being enforced by a callback + presence validation on the model.
- A meaningful transition (email change, finish, cancel) ends in a bare `update!`/`update` of raw attributes in the caller, with the guards re-implemented around it.

## Model examples

### Example 1: `ShopifyFlowActionRun`

`app/models/shopify_flow_action_run.rb:1-11`; `app/controllers/shopify_flow/adjust_points_balance_controller.rb:42-47,61-68`

```ruby
class ShopifyFlowActionRun < ApplicationRecord
  validates :action_run_id, presence: true, uniqueness: {scope: :shop_id}
  validates :handle, presence: true, inclusion: {in: HANDLES.values}
end
# controller:
ActiveRecord::Base.transaction do
  ShopifyFlowActionRun.create!(shop_id:..., action_run_id:..., handle:...)
  PointsTransaction::Apply.run(...)
end
rescue ActiveRecord::RecordNotUnique then head :ok  # "already processed"
```

**Why this violates the principle:** `ShopifyFlowActionRun` exists solely as an idempotency identity (unique `action_run_id` per shop) — its whole reason to be is to answer "has this Flow action already run?". But the entity owns zero behavior: the "already processed" decision is reconstructed in the controller by catching `ActiveRecord::RecordNotUnique` / `RecordInvalid` and translating those persistence exceptions into a 200 idempotent response (`handle_shopify_flow_error`). The meaning of the entity's own uniqueness invariant is interpreted by the caller, not the entity.

**Why fizzy's version doesn't excuse this:** fizzy's single-use identity tokens own their semantics on the entity (`MagicLink#consume` guards and burns itself); an action-run token here is a bare validations-only record whose idempotency meaning is decoded via exception-type matching in the controller, which fizzy's entities never offload to callers.

**What good would look like:** give the entity a class method like `ShopifyFlowActionRun.claim!(shop_id:, action_run_id:, handle:)` that returns/raises a domain-meaningful `AlreadyProcessed` result, so the controller asks the entity instead of pattern-matching on `RecordNotUnique`.

### Example 2: `ChannelSync`

`app/models/channel_sync.rb:64-86`; transitions externalized in `app/operations/channel_sync/start.rb:16-47`, `app/operations/channel_sync/finish.rb:13-24,69-81`, `app/operations/channel_sync/cancel.rb:20`; `db/structure.sql:1822-1839` (`started_at`/`finished_at`/`cancelled_at`)

```ruby
  def started?
    started_at.present?
  end

  def finished?
    finished_at.present?
  end

  def cancelled?
    cancelled_at.present?
  end

  def in_progress?
    started? && !(finished? || cancelled?)
  end

  def stale?
    in_progress? && updated_at < DateTime.now.ago(STALE_INTERVAL)
  end
```

**Why this violates the principle:** `ChannelSync` is a persistent-identity entity that models a real lifecycle (pending -> started -> finished/cancelled) via its `started_at`/`finished_at`/`cancelled_at` columns, but the model itself owns ONLY read-only predicates (`started?`, `finished?`, `cancelled?`, `in_progress?`, `stale?`). Every actual state transition AND its invariant guards live outside the entity in operation objects: `ChannelSync::Start#run` sets `started_at`, derives `is_initial_sync`, writes `checkpoint_params_json` and enqueues `ResumeJob` (start.rb:16-47); `ChannelSync::Finish#run` sets `finished_at` and enforces "cannot finish a cancelled/finished/unstarted sync" (finish.rb:13-24,69-81); `ChannelSync::Cancel` sets `cancelled_at` (cancel.rb:20). A caller could write `channel_sync.update!(finished_at: Time.now)` on a cancelled row and corrupt the lifecycle because the entity guards none of its own transitions. State lives on the record; behavior and invariants live elsewhere — the definition of an anemic entity.

**Why fizzy's version doesn't excuse this:** Fizzy's `Webhook::Delivery` (the analogous run-attempt entity) owns its entire state machine on the record: `deliver` flips state `pending->in_progress->completed`, performs the side effect, persists, and guarantees an `errored!` terminal state on any exception (webhook/delivery.rb:36-49) — smile-core's `ChannelSync` is the same kind of single-run lifecycle object but carries none of that behavior or guarding on the entity.

**What good would look like:** move the transitions onto the entity as named methods (`channel_sync.start`, `.finish`, `.cancel`) that set their own timestamp, enforce the state guards (raise unless startable/finishable), wrap multi-record work in a transaction, and emit the run metric — leaving the operation/job as a thin caller that just invokes the entity method.

### Example 3: `ConnectedAccount` (health-state transitions externalized to operations)

`app/models/connected_account.rb:27-64`; `app/operations/connected_account/mark_unhealthy.rb:16-81`; `app/operations/connected_account/mark_healthy.rb:14-33`; callers e.g. `app/operations/channel/shopify/sync.rb:42`, `app/operations/new_integration/destroy.rb:130`, `app/models/new_integration/shopify_new_integration.rb:242-250`

```ruby
aasm(column: :connection_status, requires_lock: true) do
  state :healthy, initial: true
  state :unhealthy
  state :uninstalled

  event :mark_healthy do
    transitions from: :unhealthy, to: :healthy
    transitions from: :uninstalled, to: :healthy
  end

  event :mark_unhealthy do
    transitions from: :healthy, to: :unhealthy
    transitions from: :uninstalled, to: :unhealthy
  end

  after_all_transitions do
    self.connection_status_changed_at = Time.now
  end
end

# Make all the non-bang event methods private...
aasm.events.each do |event|
  private event.name
end
```

**Why this violates the principle:** `ConnectedAccount` has a real identity and a state column, but the meaningful health-state transition is not owned by the entity. The AASM bang events (`mark_unhealthy!`/`mark_healthy!`) are made deliberately private, and the transition's domain consequences live entirely in the `MarkUnhealthy`/`MarkHealthy` operations: flipping state under a lock, emitting an `IntegrationEvent` (connected/disconnected), firing a Slack unhealthy-account alert, and tracking metrics. The entity's own transition callbacks do nothing but stamp `connection_status_changed_at`. Because the rich method is private, every caller (channel sync jobs, new_integration destroy, webhook senders, billing sync, etc.) must reach through the external operation, so the "going unhealthy" behavior is reconstructed outside the entity rather than guarded by it. The model is reduced to a state bit + associations.

**Why fizzy's version doesn't excuse this:** Fizzy's `Webhook::Delivery#deliver` is the opposite: the entity owns the whole transition publicly — it flips state, performs the side effect, and records `webhook.delinquency_tracker.record_delivery_of(self)` all on the record; and `Card#close` wraps `create_closure!` + `track_event` + `not_now.destroy` in a transaction ON the entity. `ConnectedAccount` instead hides its transition and pushes the event/alert/metric side effects out to operations.

**What good would look like:** give `ConnectedAccount` a public domain transition (e.g. `mark_unhealthy!(reason:)` that, inside its own lock/transaction, flips state, records the `IntegrationEvent`, and emits the alert/metric) so callers express intent and the entity owns its invariant — rather than exposing only a private state flip wrapped by an external operation.

### Example 4: `Oauth2Application` (client credentials are an opt-in step, not a born-valid invariant)

`app/models/oauth2_application.rb:28-39` (`generate_client_id` / `generate_client_secret` / `generate_client_secret_new`, no `before_*` wiring, no presence validation); duplicated callers `app/operations/oauth2_applications/create.rb:18-19` and `app/operations/partners/oauth2_applications/create.rb:12-13`

```ruby
class Oauth2Application < ApplicationRecord
  belongs_to :app
  has_and_belongs_to_many :oauth2_permissions
  # ...no before_save / before_validation, no validates :client_id/:client_secret...

  def generate_client_id
    self.client_id ||= Smile::Key.generate_base64(length: CLIENT_ID_RAW_SIZE)
  end

  def generate_client_secret
    self.client_secret ||= Smile::Key.generate_base64(length: CLIENT_SECRET_RAW_SIZE)
    self.client_secret_created_at ||= DateTime.now
  end

  private
  # setter private so an insecure value can't be set...
  def client_id=(value); super; end
  def client_secret=(value); super; end
end

# every creator must remember the exact two-step recipe before save:
# app/operations/oauth2_applications/create.rb
  oauth2_application.generate_client_id
  oauth2_application.generate_client_secret
  Oauth2ApplicationContract.build(oauth2_application).ensure_valid!
  oauth2_application.save!
# app/operations/partners/oauth2_applications/create.rb  -- same two lines copy-pasted
  oauth2_application.generate_client_id
  oauth2_application.generate_client_secret
```

**Why this violates the principle:** An `Oauth2Application`'s core invariant is "it has a secure `client_id` and `client_secret`". But the model makes that invariant opt-in: `generate_client_id` and `generate_client_secret` are public no-callback methods, there is no `before_save`/`before_validation` that fills them, and there is no presence validation forcing them. So an `Oauth2Application` can be `new`'d and (since the only validation lives in an external `Oauth2ApplicationContract` the caller must also remember to run) saved field-by-field into validity by whoever constructs it. The born-valid construction recipe is then copy-pasted across at least two call sites (oauth2_applications/create.rb:18-19 and partners/oauth2_applications/create.rb:12-13) — the classic "multi-step construction logic duplicated across callers / object patched into validity by callers" smell. A new caller that forgets the two lines (e.g. one of the apps/create.rb paths that just does `Oauth2Application.new(app: app)`) gets a credential-less, insecure application. (The real defect is an entity that fails to protect its own born-valid invariant, rather than a missing factory — see the ownership note below.)

**Why fizzy's version doesn't excuse this:** fizzy's equivalent (`MagicLink` code+expiration in `before_validation`, `Account::JoinCode` code in `before_create`) enforces the secret/expiry invariant inside a callback so the object is never observable without it — and this repo's own sibling models prove the point: `Oauth2AccessGrant` (app/models/oauth2_access_grant.rb:16-17) and `Oauth2AccessToken` (app/models/oauth2_access_token.rb:16-18) wire their identical `generate_code`/`generate_token`/`generate_*_expiration` methods into `before_save` with private setters, so they are born valid no matter who saves them; `Oauth2Application` is the lone sibling that pushed that responsibility back onto callers.

**What good would look like:** wire the credential generation into the model so it is born valid: add `before_validation`/`before_create :generate_client_id, :generate_client_secret` (matching the sibling `Oauth2AccessGrant`/`Oauth2AccessToken` `before_save` pattern) plus presence validations on `client_id`/`client_secret`, so every caller just does `Oauth2Application.create!(app:)` and can never produce a credential-less application.

Ownership note: this born-valid-secret shape is scored under Entities (the record fails to guard its own birth invariant; the fix is a model callback). Its sibling occurrence, `PartnerUser#generate_temp_password`, is discussed from the call-site angle in factories-bad.md Model Example 1.

## Controller examples

> Only one controller-level violation was verified for this topic. Additional controller examples were intentionally NOT fabricated to reach three; padding was avoided.

### Example 1: `Partners::UsersController#email` (email-change transition)

`app/controllers/partners/users_controller.rb:59-115`; (entity gap) `app/models/partner_user.rb:1-134`; (fizzy contrast) `app/controllers/users/email_addresses/confirmations_controller.rb:10-11` + `app/models/user/email_address_changeable.rb:7-38`

```ruby
def email
  param! :id, Integer, required: true
  partner_user = partner_user_from_id
  old_email = partner_user.email

  unless partner_user.valid_password?(email_update_params[:password])
    # ...audit log + respond_with_validation_error("Password is incorrect"); return
  end

  if partner_user.email.downcase == email_update_params[:email].downcase
    # ...respond_with_validation_error("New email cannot be the same as the current email"); return
  end

  if email_update_params[:email_confirmation] != email_update_params[:email]
    # ...respond_with_validation_error("Email confirmation does not match"); return
  end

  partner_user.update!(email: email_update_params[:email])
  # ...audit log + respond_with_blueprint(partner_user)
end
```

**Why this violates the principle:** Changing a `PartnerUser`'s email is a meaningful domain transition with its own invariants (re-authenticate with current password, the new email must differ from the current one, the confirmation field must match), yet the entire transition is reconstructed inside the controller action: it re-auths via `valid_password?`, hand-rolls the same-email and confirmation-match guards, and finally mutates the record with a raw `update!(email:)`. `PartnerUser` is otherwise a rich entity that owns its other lifecycle behavior on the model (`generate_and_send_verification_code!`, `verification_credentials_match?`, `clear_verification_code!`, `build_reset_password_link` at partner_user.rb:60-103) and even delegates the sibling password change to an entity method (the `#password` action calls `partner_user.update_with_password`). But there is no `PartnerUser#change_email` / `#request_email_change` method, so the email-change rules live ownerless in the controller rather than on the entity that should guard them.

**Why fizzy's version doesn't excuse this:** fizzy puts this exact transition on the entity: the controller calls `@user.send_email_address_change_confirmation(new_email_address)` and `@user.change_email_address_using_token(token)`, while `User::EmailAddressChangeable#change_email_address` wraps the mutation in a transaction and reconciles the `Identity` (email_address_changeable.rb:33-38). fizzy's controllers only do input-format/uniqueness pre-checks and delegate the actual state change to the entity; smile-core inlines the whole transition and ends in a bare `update!`, so this is not fizzy's idiomatic baseline.

**What good would look like:** add a `PartnerUser#change_email(new_email, current_password:, confirmation:)` (or a request/confirm pair mirroring the existing verification-code methods) that owns the re-auth, same-email guard, confirmation check, and the email write in one transaction; reduce the controller action to `partner_user.change_email(...)` plus HTTP/audit translation.

## Job examples

### Example 1: `CustomerNotification::DeliverPointsEarnedNotificationJob`

`app/jobs/customer_notification/deliver_points_earned_notification_job.rb:15-19,54-56`

```ruby
reward_fulfillment.with_lock("FOR NO KEY UPDATE") do
  if reward_fulfillment.points_earned_notification_delivery_id.present?
    log_customer_notification_already_sent(reward_fulfillment)
    return
  end
  # ... build / render / deliver ...
  if customer_notification_delivery.present?
    reward_fulfillment.update(points_earned_notification_delivery_id: reward_fulfillment.id)
  end
end
```

**Why this violates the principle:** The `RewardFulfillment` entity's "have I already sent the points-earned notification, and mark it sent" invariant is reconstructed entirely inside the job: the job opens the row lock (`with_lock FOR NO KEY UPDATE`), reads the `points_earned_notification_delivery_id` store_accessor, decides idempotency, and writes the marker back with a raw `.update`. The entity (app/models/reward_fulfillment.rb:64 only declares the store_accessor) owns none of this transition. The marker write is even buggy (writes `reward_fulfillment.id` instead of the delivery's id), which is exactly the kind of corruption that happens when a state transition is hand-assembled outside the entity that should guard it. Notably, every OTHER state transition on this entity is rigorously encapsulated via AASM with locking (reward_fulfillment.rb:217-298, 311-337) — the points-earned-notification transition is the lone hand-rolled exception.

**Why fizzy's version doesn't excuse this:** fizzy's `Webhook::DeliveryJob` is a one-line shell (`delivery.deliver`) because `Webhook::Delivery` owns its own locking, state flip and persistence; here the lock/check/mark cycle lives in the job and `RewardFulfillment` exposes no `mark_points_earned_notification_sent!` method, so fizzy's thin-job baseline does not excuse it.

**What good would look like:** add a `RewardFulfillment#record_points_earned_notification!(delivery)` that locks the row, no-ops if already sent, and persists the correct delivery id; the job just deserializes the fulfillment and calls it.

### Example 2: `CustomerNotification::DeliverReferralAdvocateRewardedNotificationJob`

`app/jobs/customer_notification/deliver_referral_advocate_rewarded_notification_job.rb:25-30,56-58`

```ruby
referral.with_lock("FOR NO KEY UPDATE") do
  if referral.advocate_customer_notification_delivery_id.present?
    log_customer_notification_already_sent(referral)
    return
  end
  # ... build / render / deliver ...
  if customer_notification_delivery.present?
    referral.update(advocate_customer_notification_delivery_id: customer_notification_delivery.id)
  end
end
```

**Why this violates the principle:** Same anti-pattern against a different entity: the job owns the `Referral`'s "advocate already notified?" invariant — it takes the row lock, reads `advocate_customer_notification_delivery_id`, decides whether to skip, and writes the delivery id back via raw `.update`. `Referral` has no instance methods for this (app/models/referral.rb only declares the columns at lines 47-49); the entity is a passive data bag whose notification-idempotency lifecycle is assembled by the job.

**Why fizzy's version doesn't excuse this:** fizzy concentrates lifecycle transitions on the entity (`Card#close` wraps its own transaction/guards); here the identical lock-check-mark transition is duplicated across sibling jobs instead of living once on `Referral`, so this is not fizzy's accepted thin-job convention.

**What good would look like:** introduce `Referral#record_advocate_notification!(delivery)` (and a friend counterpart) that locks, guards on the existing delivery id, and persists; let the job call the one method.

### Example 3: `CustomerNotification::DeliverReferralFriendRewardedNotificationJob`

`app/jobs/customer_notification/deliver_referral_friend_rewarded_notification_job.rb:19-22,54`

```ruby
referral.with_lock("FOR NO KEY UPDATE") do
  if referral.friend_customer_notification_delivery_id.present?
    # ... already sent, return ...
  end
  # ... build / render / deliver ...
  referral.update(friend_customer_notification_delivery_id: customer_notification_delivery.id)
end
```

**Why this violates the principle:** Another copy of the same leaked invariant: the friend-side notification idempotency for the `Referral` entity (lock the row, read `friend_customer_notification_delivery_id`, deliver, write the marker) is implemented in the job. That this exact lock+check+update block is copy-pasted across the advocate and friend jobs (and mirrored against `RewardFulfillment` in Example 1) is direct evidence the behavior belongs on the entity and has instead been smeared across callers.

**Why fizzy's version doesn't excuse this:** fizzy never re-implements a transition at the async boundary — its jobs carry an identity reference and call one rich entity method; the duplication here is the inverse of that baseline, so it is a genuine violation rather than idiomatic thin-job code.

**What good would look like:** collapse the copies into entity methods (`Referral#record_friend_notification!` / `#record_advocate_notification!`, `RewardFulfillment#record_points_earned_notification!`) that own the lock, the guard and the write.

## Takeaways

- The recurring failure is an entity that holds state (columns, store_accessors, a status enum) but delegates every meaningful transition and invariant to a job, controller, or operation — the anemic-record shape the good doc warns about.
- Duplication is the tell: when the identical lock-check-mark block appears across three notification jobs, or a born-valid recipe is copy-pasted across two create operations, the behavior obviously wants to live once on the entity.
- Hiding a transition (private AASM events) or decoding an invariant via exception-type matching are both ways of moving the entity's authority to its callers; the fix in every case is a public, intention-revealing method on the entity that owns the lock, the guard, and the write.
- smile-core already demonstrates the right pattern internally (`RewardFulfillment`'s AASM transitions, `Oauth2AccessGrant`/`Oauth2AccessToken` born-valid callbacks, `PartnerUser#update_with_password`), so these violations are inconsistencies to pull back onto the entity, not gaps in the codebase's vocabulary.

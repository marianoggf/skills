# Bounded Contexts & Context Mapping — Good Examples (fizzy)

Fizzy carves several explicit bounded contexts out of a single Rails app using module namespacing (`Search`, `Push`, `Webhook`, `Identity`, `Account::DataTransfer`), per-context table prefixes, and concerns/PORO collaborators that act as Anti-Corruption Layers. The clearest cases are where the same domain noun ("record", "delivery", "identity vs. user") means something different inside a context than outside it, and where the core is shielded from foreign models (Rails framework classes, external chat services, the WebAuthn credential model) by a translation layer — with purely technical dependencies (alternative DB engines) hidden behind a related but distinct adapter seam. This doc collects the strongest in-scope realizations across models, controllers, and jobs.

## Criteria

- **Clear context boundaries** — namespacing/modules/nested dirs, ideally backed by a `table_name_prefix` or an owned set of tables, so the context is identifiable as a unit.
- **Anti-Corruption Layer (ACL)** — a translation seam that keeps a foreign *model of a domain* (framework class, external service, a foreign credential model) from leaking into the core's vocabulary. (A seam over a purely technical dependency — e.g. a persistence engine — is an adapter, not an ACL, but is still an acceptable boundary.)
- **Documented/inferable context relationships** — shared kernel, customer/supplier, conformist, etc., visible from how the contexts depend on one another.

## Model examples

### Example 1: The `Search` context (own tables, adapter seam over two engines)

`app/models/search.rb:1` declares the prefix; `app/models/search/record.rb:1` selects an engine-specific concern at load time; the SQLite vs. Trilogy concerns are the adapter seam.

```ruby
# app/models/search.rb
module Search
  def self.table_name_prefix
    "search_"
  end
end
```

```ruby
# app/models/search/record.rb
class Search::Record < ApplicationRecord
  include const_get(connection.adapter_name)   # SQLite or Trilogy

  belongs_to :searchable, polymorphic: true
  belongs_to :card
  ...
  scope :matching, ... # provided by the adapter concern
```

```ruby
# app/models/search/record/trilogy.rb  (MySQL ACL: sharding + stemming)
module Search::Record::Trilogy
  SHARD_COUNT = 16
  scope :matching, ->(query, account_id) do
    full_query = "+account#{account_id} +(#{Search::Stemmer.stem(query)})"
    where("MATCH(...) AGAINST(? IN BOOLEAN MODE)", full_query)
  end

  def self.for(account_id)            # same signature as SQLite#for
    SHARD_CLASSES[shard_id_for_account(account_id)]
  end
end
```

**Why this is a good example:** `Search` is a fully namespaced context with its own table family (`search_records_0..15`, `search_queries` — `db/schema.rb:460,472`) and its own value objects (`Search::Query`, `Search::Result`, `Search::Stemmer`, `Search::Highlighter`). The `SQLite` and `Trilogy` concerns are a clean **ports-and-adapters seam over infrastructure**: both expose the *same* interface (`matching`, `for`, `search_fields`, `card_title`/`card_description`/`comment_body`) so `Search::Record` and its callers never know whether they sit on FTS5 or MySQL boolean-mode full-text. This is deliberately *not* called an Anti-Corruption Layer — an ACL translates between two *models of a domain*, while a persistence-engine adapter abstracts a technical dependency. Fizzy's genuine ACLs are the translators that guard a foreign domain vocabulary: `Webhook::Delivery` over Slack/Campfire/Basecamp (Job Example 1), `Account::DataTransfer::RecordSet` over the ActiveStorage schema (Model Example 3), and `ActionPack::Passkey` over the WebAuthn credential model (Model Example 4). The relationship to the rest of the app is **conformist/customer-supplier**: it reads `Card`/`Comment` (via `searchable`) but exposes only its own `Search::Result`-shaped surface.

### Example 2: The `Identity` context vs. the `User` context (same person, two meanings)

`app/models/identity.rb:1` plus its concerns `Identity::Joinable` (`app/models/identity/joinable.rb:1`) and `Identity::Transferable`.

```ruby
# app/models/identity.rb
class Identity < ApplicationRecord
  include Joinable, Transferable
  has_passkeys name: :email_address, ...
  has_many :access_tokens, dependent: :destroy
  has_many :users, dependent: :nullify          # one identity -> many account memberships
  has_many :accounts, through: :users

  def self.find_by_permissable_access_token(token, method:)
    if (access_token = AccessToken.find_by(token: token)) && access_token.allows?(method)
      access_token.identity
    end
  end
end
```

```ruby
# app/models/identity/joinable.rb
module Identity::Joinable
  def join(account, **attributes)
    attributes[:name] ||= email_address
    transaction do
      account.users.find_or_create_by!(identity: self) { |u| u.assign_attributes(attributes) }
        .previously_new_record?
    end
  end
end
```

**Why this is a good example:** Fizzy deliberately splits the concept of "person" across two contexts that reuse overlapping terms with different meanings — the **authentication context** (`Identity`: email, passkeys, magic links, access tokens, sessions; global, account-agnostic) and the **tenant/membership context** (`User`: name, role, an account it belongs to). `Identity#join` is the seam that translates a global identity into an account-scoped `User`. This is the canonical "same word, different model in each context" situation that bounded contexts exist to make explicit. The relationship is **customer/supplier**: the tenant context consumes identities but the identity context knows nothing about boards, cards, or admin roles.

### Example 3: `Account::DataTransfer::RecordSet` as an ACL over arbitrary models, and `BlobRecordSet` over the ActiveStorage framework

`app/models/account/data_transfer/record_set.rb:1` is the base translator; `app/models/account/data_transfer/active_storage/blob_record_set.rb:1` is the ACL over a Rails framework model.

```ruby
# app/models/account/data_transfer/active_storage/blob_record_set.rb
class Account::DataTransfer::ActiveStorage::BlobRecordSet < Account::DataTransfer::RecordSet
  def initialize(account)
    super(account:, model: ::ActiveStorage::Blob,
          attributes: ::ActiveStorage::Blob.column_names - %w[service_name])
  end

  private
    def import_batch(files)
      batch_data = files.map do |file|
        load(file).slice(*attributes).merge(
          "account_id"   => account.id,
          "key"          => ::ActiveStorage::Blob.generate_unique_secure_token(...),
          "service_name" => ::ActiveStorage::Blob.service.name)
      end
      model.insert_all!(batch_data)
    end
end
```

**Why this is a good example:** The `Account::DataTransfer` context owns the meaning of "record" for export/import — a JSON file on disk under `data/<table>/<id>.json`, with integrity checks (`IntegrityError`, `ConflictError`) — which is *not* the app's normal ActiveRecord meaning. `RecordSet` is the generic ACL; the `ActiveStorage::*` and `ActionText::*` subclasses (`db`-level framework tables fizzy did not design) are wrapped so their foreign quirks (storage keys, service names, polymorphic attachments) are translated at the boundary rather than leaking. `BlobRecordSet` even regenerates the `key`/`service_name` on import so a foreign environment's storage config can't corrupt the core. The `Manifest` (`app/models/account/data_transfer/manifest.rb:1`) is the **context map made concrete** — an ordered dependency graph of every model the export touches, including the foreign framework models, all funneled through one boundary type.

### Example 4: `ActionPack::Passkey` — a genuine ACL over the WebAuthn credential model

`app/models/identity.rb:4` is the entire domain-side surface; `lib/action_pack/passkey.rb:76-78` is the seam; `app/models/passkey/authenticator.rb:1-5` translates the foreign AAGUID identifier into fizzy's own vocabulary.

```ruby
# app/models/identity.rb — the domain side sees one declaration
has_passkeys name: :email_address, display_name: -> { Current.user&.name || email_address }
```

```ruby
# lib/action_pack/passkey.rb — the seam; all WebAuthn ceremony vocabulary stays inside
def authenticate(passkey)
  find_by(credential_id: passkey[:id])&.authenticate(passkey)
end
```

```ruby
# app/models/passkey/authenticator.rb — foreign AAGUID -> fizzy's own vocabulary
class Passkey::Authenticator < Data.define(:aaguids, :name, :icon)
  class << self
    def find_by_aaguid(aaguid)
      registry[aaguid]
    end
```

**Why this is a good example:** WebAuthn is a foreign system with its own model of "a credential" — attestation objects, clientDataJSON, AAGUIDs, sign counts, challenge ceremonies — and fizzy translates it at exactly one boundary into its own nouns. The domain side is a single declaration (`has_passkeys` on `Identity`), and callers get a domain object back from the seam: `ActionPack::Passkey.authenticate` takes the raw browser/authenticator response and returns the authenticated credential, whose `holder` is an `Identity` — `Sessions::PasskeysController` signs in `credential.holder` without touching a single WebAuthn term (`app/controllers/sessions/passkeys_controller.rb:9-10`). `Passkey::Authenticator` finishes the translation by rehydrating the foreign AAGUID into fizzy vocabulary (a `name` and an `icon` from a config registry, as an attribute-equal `Data.define` value). Unlike the persistence-engine adapter in Example 1, this hits the ACL litmus exactly: it stands between two *models of a domain* — the W3C credential model and fizzy's identity model — and none of the foreign vocabulary escapes the seam. The relationship is **conformist toward the WebAuthn standard** (fizzy implements the ceremony as specified) with the translation confined to one library boundary.

## Controller examples

### Example 1: Authentication concern — the identity↔tenant context boundary

`app/controllers/concerns/authentication.rb:1` (paired with `authorization.rb:1`).

```ruby
# app/controllers/concerns/authentication.rb
before_action :require_account        # tenant context must resolve first
before_action :require_authentication # then global identity

def authenticated?
  Current.identity.present?
end

def authenticate_by_bearer_token
  authenticate_or_request_with_http_token do |token|
    if identity = Identity.find_by_permissable_access_token(token, method: request.method)
      Current.identity = identity
    end
  end
end

def self.disallow_account_scope(**options)   # opt OUT of the tenant context
  skip_before_action :require_account, **options
  before_action :redirect_tenanted_request, **options
end
```

**Why this is a good example:** This concern is the controller-layer realization of the same Identity/Account split seen in the models. `Current.identity` (authentication context) and `Current.account` / `Current.user` (tenant context) are kept distinct, and the class macros `disallow_account_scope` / `allow_unauthorized_access` (in `Authorization`) let each controller declare *which context it lives in*. The bearer-token path routes through `Identity.find_by_permissable_access_token`, the ACL from Example 2 above — the API never touches `User`. The boundary between "who you are" and "which tenant you're acting in" is explicit and enforced before any action runs.

### Example 2: `Public::*` context — anonymous read model, separated from the authenticated app

`app/controllers/public/base_controller.rb:1` and its nested controllers (`app/controllers/public/boards/columns/streams_controller.rb:1`).

```ruby
# app/controllers/public/base_controller.rb
class Public::BaseController < ApplicationController
  allow_unauthenticated_access
  before_action :set_board, :set_card, :set_public_cache_expiration
  before_action :ensure_board_accessible
  layout "public"

  private
    def set_board
      @board = Board.find_by_published_key(params[:board_id] || params[:id])
    end
    def ensure_board_accessible
      raise ActionController::RoutingError, "Not Found" if @board&.account&.cancelled?
    end
end
```

**Why this is a good example:** The `Public::` namespace is a separate bounded context for the published, unauthenticated view of a board. The same nouns (`Board`, `Card`, `Column`) appear, but the model that *applies* is different: lookup is by `published_key` rather than tenant-scoped `Current.user.boards`, only `published`/`awaiting_triage` records are visible, and there is no identity at all. The nested `Public::Boards::Columns::StreamsController` mirrors the internal column controllers term-for-term but resolves through the public base. This is a clean **conformist** relationship — the public context conforms to the core's `Board` model but exposes a strictly narrower, cache-friendly read surface guarded by `ensure_board_accessible`.

### Example 3: `Webhooks::*` controllers — the integration context's admin surface

`app/controllers/webhooks/deliveries_controller.rb:1` and `activations_controller.rb`.

```ruby
# app/controllers/webhooks/deliveries_controller.rb
class Webhooks::DeliveriesController < ApplicationController
  include BoardScoped
  before_action :ensure_admin
  before_action :set_webhook

  def index
    respond_to do |format|
      format.json do
        set_page_and_extract_portion_from @webhook.deliveries.ordered.includes(...)
      end
    end
  end

  private
    def set_webhook
      @webhook = @board.webhooks.find(params[:webhook_id])
    end
end
```

**Why this is a good example:** The `Webhooks::` controller namespace is the inbound/admin face of the `Webhook` outbound-integration context (Example below). It is reached only through `BoardScoped` + `ensure_admin`, keeping the integration context downstream of the board/tenant context (**customer/supplier**, with webhooks as the customer of board events). Delivery records — which mean "an attempt to translate a fizzy event into an external chat message" — never escape this namespace into the general card/board controllers.

> Controller-layer bounded contexts in Rails are mostly expressed through routing namespaces + before-action policy macros rather than dedicated objects. The three above are genuine fits because each owns a distinct model-of-the-world (anonymous read, identity-only auth, admin integration) rather than just grouping CRUD by resource.

## Job examples

### Example 1: `Webhook::DeliveryJob` — driving the outbound-integration ACL

`app/jobs/webhook/delivery_job.rb:1`, delegating to `Webhook::Delivery#deliver` (`app/models/webhook/delivery.rb:1`).

```ruby
# app/jobs/webhook/delivery_job.rb
class Webhook::DeliveryJob < ApplicationJob
  queue_as :webhooks
  discard_on ActiveJob::DeserializationError
  def perform(delivery)
    delivery.deliver
  end
end
```

```ruby
# app/models/webhook/delivery.rb (the ACL it drives)
def content_type
  if    webhook.for_campfire? then "text/html"
  elsif webhook.for_basecamp? then "application/x-www-form-urlencoded"
  else  "application/json"
  end
end

def payload
  if    webhook.for_basecamp? then { content: render_payload(formats: :html) }.to_query
  elsif webhook.for_campfire? then render_payload(formats: :html)
  elsif webhook.for_slack?    then slack_payload   # converts HTML -> Slack mrkdwn
  else  render_payload(formats: :json)
  end
end
```

**Why this is a good example:** The `Webhook` context (own tables `webhook_deliveries`, `webhook_delinquency_trackers` — `db/schema.rb:820,831`; `Webhook::Triggerable` concern) is the integration boundary, and `Webhook::Delivery` is a full **Anti-Corruption Layer translating fizzy's internal `Event` into the foreign vocabularies of Slack, Campfire, and Basecamp** (content types, `convert_html_to_mrkdwn`, signing). The job is the async entry point that keeps that translation and its SSRF protection, timeouts, and response-size limits sealed inside the context. The core domain emits an `Event`; nothing in `Card`/`Comment` knows Slack exists.

### Example 2: `Account::DataImportJob` — orchestrating the DataTransfer context across a boundary

`app/jobs/account/data_import_job.rb:1`, driving `Account::Import` → `Account::DataTransfer::Manifest`.

```ruby
# app/jobs/account/data_import_job.rb
class Account::DataImportJob < ApplicationJob
  include ActiveJob::Continuable
  queue_as :backend
  discard_on Account::DataTransfer::RecordSet::IntegrityError, ZipFile::InvalidFileError

  def perform(import)
    step :check   { |s| import.check   start: s.cursor, callback: ->(record_set:, file:)  { s.set!([record_set.model.name, file]) } }
    step :process { |s| import.process start: s.cursor, callback: ->(record_set:, files:) { s.set!([record_set.model.name, files.last]) } }
  end
end
```

**Why this is a good example:** The job depends only on the context's published surface — its error classes (`Account::DataTransfer::RecordSet::IntegrityError`) and its check/process protocol — never on the foreign formats inside. The two-phase `check` then `process` flow enforces the context's integrity invariants (no ID mismatches, no pre-existing associations) at the boundary before any write, exactly the ACL guarantee the `RecordSet` classes provide. It is a clean **customer of the `Account::DataTransfer` context**, resumable via `ActiveJob::Continuable` cursors keyed by `record_set.model.name`.

### Example 3: `Notification::PushJob` / `Notification::Bundle::DeliverJob` — the notification delivery context

`app/jobs/notification/push_job.rb:1` and `app/jobs/notification/bundle/deliver_job.rb:1`, fed by the `Notifier` strategy hierarchy (`app/models/notifier.rb:1`).

```ruby
# app/jobs/notification/push_job.rb
class Notification::PushJob < ApplicationJob
  def perform(notification)
    notification.push
  end
end
```

```ruby
# app/models/notifier.rb (the boundary translator domain -> notification)
def self.for(source)
  case source
  when Event   then "Notifier::#{source.eventable.class}EventNotifier".safe_constantize&.new(source)
  when Mention then MentionNotifier.new(source)
  end
end
```

**Why this is a good example:** The notification context has its own namespaced tables (`notification_bundles` — `db/schema.rb:389`) and a clear inbound seam: `Notifier.for(source)` is the translation layer that turns core-domain facts (`Event`, `Mention`) into the notification context's own concept of a recipient list and a `Notification`. The jobs (`PushJob` → Web Push via `Push::Subscription`; `Bundle::DeliverJob` → email) are the egress adapters of that context. The `Push` context is itself separately bounded (own `table_name_prefix "push_"`, `PERMITTED_ENDPOINT_HOSTS` allowlist, SSRF resolution) — so a notification flows core → `Notifier` (ACL) → `Notification` → `Push::Subscription` (another ACL over the foreign WebPush protocol), a small but real **context map**.

## Idiomatic-Rails baseline

These idiomatic Rails patterns are ACCEPTABLE realizations of this topic for fizzy, and are the yardstick the BAD phase contrasts against:

- **Module namespacing as a context marker.** A `Foo::Bar` class under `app/models/foo/` is a legitimate (if lightweight) context boundary, especially when paired with `table_name_prefix` or an owned set of tables.
- **Concerns as the seam between contexts.** `include`-style concerns (`Identity::Joinable`, `Webhook::Triggerable`) that hold the cross-context translation logic are the normal Rails way to express a boundary method.
- **`Current.*` attributes for ambient context.** Using `Current.identity` vs. `Current.account`/`Current.user` to distinguish the authentication context from the tenant context is idiomatic and counts as an explicit boundary.
- **Routing/controller namespaces** (`Public::`, `Webhooks::`, `Account::`) that pair with policy macros (`allow_unauthenticated_access`, `disallow_account_scope`) to declare which context a request runs in.
- **A PORO/`ApplicationRecord`-subclass translator** (`Notifier`, `Account::DataTransfer::RecordSet`) standing between the core models and a foreign model/protocol. In Rails this *is* the Anti-Corruption Layer; there is rarely a dedicated `Acl` class, and not having one is fine.
- **Adapter concern chosen by `connection.adapter_name`** to hide the persistence engine is an acceptable infrastructure abstraction even though it lives inside the same class — an adapter seam, not an ACL, since it abstracts a technical dependency rather than translating a foreign domain model.

## Takeaways

- The strongest fizzy contexts combine **three signals at once**: a namespace, an owned data footprint (table prefix or table family), and a translator object — `Search`, `Webhook`, and `Account::DataTransfer` all hit all three.
- The clearest "same word, different meaning" boundary is **`Identity` (auth) vs. `User` (tenant membership)**, made navigable by `Identity#join` and by `Current.identity` vs. `Current.account` in controllers.
- Anti-Corruption Layers here always guard a **foreign domain vocabulary** — Slack/Campfire/Basecamp payloads, WebPush endpoints, the ActiveStorage framework schema, or the WebAuthn credential model — keeping core nouns (`Card`, `Event`) ignorant of the outside world. The persistence-engine adapter under `Search::Record` is a related but distinct seam: an infrastructure abstraction, not an ACL.
- `Account::DataTransfer::Manifest` is the closest thing to an explicit **context map** in the codebase: an ordered, dependency-aware list of every model crossing the export boundary, foreign framework models included.

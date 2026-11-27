# 37signals Backend Patterns — Concept Catalog for Rails Apps

Extracted from the [37signals dev blog](https://dev.37signals.com/), narrowed to **backend / Rails app-code** design concepts that ship with real code examples. Source articles in the same vein as *Fractal journeys*, *Domain driven boldness*, and *Good concerns*.

Frontend (CSS/Hotwire UI), infra (Kamal/Chef), stack/dependency, performance-tuning, and process essays were excluded.

---

## The through-line

Most of these posts are Jorge Manrubia's "Code I like" series plus DHH-lineage Rails doctrine. They converge on one architecture:

> **Rich domain models as the public API. Persistence and behavior blended in the model (Active Record). Complexity managed by slicing models into domain-named *concerns* and pushing heavy logic into *POROs* — never into a separate service/interactor tier.**

The same shape repeats at every level (model → concern → PORO): small symmetric public method orchestrating named private steps.

---

## 1. The four qualities — *Fractal journeys*
URL: https://dev.37signals.com/fractal-journeys/

**Concept:** Good code is a fractal — the same four qualities hold at every abstraction level: **domain-driven**, **encapsulation**, **cohesiveness**, **symmetry** (each method operates at a single level of abstraction). Reading code becomes a "journey" you descend only as far as you need.

**Symmetry — every line at the same altitude, reads like prose:**
```ruby
module Event::Relaying
  def relay_now
    relay_to_or_revoke_from_timeline

    relay_to_webhooks_later
    relay_to_customer_tracking_later

    if recording
      relay_to_readers
      relay_to_appearants
      relay_to_recipients
      relay_to_schedule
    end
  end
end
```

**Model → concern → job → PORO, each layer self-similar:**
```ruby
class Event < ApplicationRecord
  include Relaying
end

module Event::Relaying
  extend ActiveSupport::Concern
  included do
    after_create_commit :relay_later, if: :relaying?
    has_many :relays
  end

  def relay_later = Event::RelayJob.perform_later(self)
end
```

**Apply:**
- Keep each method at one level of abstraction — public method = list of intention-revealing calls.
- Push behavior into a domain-named concern; push "doing" into POROs that have the same public-orchestrator / private-steps shape.
- Defer side effects with `after_create_commit` → job → `*_now` method.

---

## 2. Bold domain naming — *Domain driven boldness*
URL: https://dev.37signals.com/domain-driven-boldness/

**Concept:** Name code after vivid real-domain concepts, not implementation mechanics. `decease`/`Tombstonable` over `soft_delete`. Model behavioral *roles* as concerns connected by a domain join model.

**Lifecycle as named states + vivid metaphor:**
```ruby
module Person::Tombstonable
  def decease
    case
    when deceasable?
      erect_tombstone
      remove_administratorships
      remove_accesses_later
      self
    when deceased? then nil
    else raise ArgumentError, "an account owner cannot be removed. You must transfer ownership first"
    end
  end
end
```

**Roles as concerns joined by a domain model (`Clearance` links `Examiner`↔`Petitioner`):**
```ruby
class User < ApplicationRecord
  include Examiner
end

module User::Examiner
  extend ActiveSupport::Concern
  included do
    has_many :clearances, foreign_key: "examiner_id", class_name: "Clearance", dependent: :destroy
  end

  def approve(contacts) ; end
end
```

**Apply:**
- Names from the domain, not the mechanism.
- Model roles as concerns named after the role; each owns its associations + methods.
- Guard lifecycle with predicate-named states (`deceasable?`, `deceased?`); illegal transitions raise meaningfully.

---

## 3. Concerns as domain traits — *Good concerns*
URL: https://dev.37signals.com/good-concerns/

**Concept:** Concerns are good when they're cohesive domain *traits a model has* — not file-size hacks or dumping grounds. Namespace them under the model (`app/models/recording/completable.rb`). A long `include` list is fine when each name is a real trait.

**Thin concern delegating to POROs:**
```ruby
module Account::Closable
  def terminate
    purge_or_incinerate if terminable?
  end

  private
    def purge_or_incinerate
      eligible_for_purge? ? purge : incinerate
    end

    def purge       = Account::Closing::Purging.new(self).run
    def incinerate  = Account::Closing::Incineration.new(self).run
end
```

**A model reads as a summary of its capabilities:**
```ruby
class Topic < ApplicationRecord
  include Accessible, Breakoutable, Deletable, Entries, Incineratable, Indexed,
          Involvable, Journal, Mergeable, Named, Nettable, Notifiable, Postable,
          Publishable, Preapproved, Recycled, Replyable, Restorable, Sortable, Spam
end
```

**Apply:**
- Name concerns after traits, namespace under the model.
- Keep them thin: tiny public surface, delegate heavy work to POROs.
- Don't fear many concerns — the smell is *incohesive* ones, not the count.

---

## 4. Blend persistence + behavior — *Active Record, nice and blended*
URL: https://dev.37signals.com/active-record-nice-and-blended/

**Concept:** Active Record deliberately blends domain logic and persistence in one class. Don't build a separate repository/data tier. Manage growth via concerns; extract branchy/perf-sensitive query logic into a PORO that composes scopes.

**Concern bundling behavior *and* its associations:**
```ruby
module Contact::Designatable
  extend ActiveSupport::Concern
  included do
    has_many :designations, class_name: "Box::Designation", dependent: :destroy
  end

  def designate_to(box)
    box.imbox? ? undesignate_from(box.identity.boxes) : update_or_create_designation_to(box)
  end

  def designated?(by:) = designation_within(by.boxes).present?
end
```

**Scopes as domain language at the call site:**
```ruby
module Topic::Accessible
  included do
    scope :accessible_to, ->(contact) { not_deleted.joins(:accesses).where accesses: { contact: contact } }
  end
end

# controller
@topics = @collection.topics.active.accessible_to(Acting.contact)
```

**Heavy querying → PORO that composes model scopes** (e.g. `Timeline::Aggregator` with tiered `event_ids_via_optimized_query` fallbacks).

---

## 5. Delegated types — *The Rails Delegated Type Pattern*
URL: https://dev.37signals.com/the-rails-delegated-type-pattern/ *(video transcript — fragments only)*

**Concept:** One shared parent table (`recordings`) holds common metadata and delegates type-specific data to concrete "recordable" tables. Inverts polymorphism: one parent references any child type. Powers cross-type querying, single-query pagination, cheap copy/move, and generic features (comment/export/archive).

```ruby
delegated_type :recordable, types: %w[ Message Comment Document Upload ]

# capability predicates so generic code branches uniformly
def commentable? = true

# query one table, filter by type
bucket.recordings.messages
```

**Apply:**
- Use when many types share lots of common attributes but differ in a little type-specific data.
- Keep recordables "dumb" and immutable — copy/move = new recording row pointing at an existing recordable.
- Shared concerns (events, caching, access) live on the parent; new types need no migration to the shared table.

---

## 6. Pragmatic "sacrileges" — *Globals, callbacks and other sacrileges*
URL: https://dev.37signals.com/globals-callbacks-and-other-sacrileges/

**Concept:** Deliberate use of callbacks, `CurrentAttributes` (request globals), and `Suppressor` to handle orthogonal concerns (audit, request context, creator assignment) without threading context through every method.

**Request-scoped context, consumed as association defaults:**
```ruby
class Current < ActiveSupport::CurrentAttributes
  attribute :account, :person
  attribute :request_id, :user_agent, :ip_address
  def person=(person)
    super
    self.account = person.try(:account)
    Time.zone = person.try(:time_zone)
  end
end

class Project < ApplicationRecord
  belongs_to :creator, class_name: "Person", default: -> { Current.person }
end
```

**Callback-encapsulated auditing + opt-out for bulk ops:**
```ruby
module Bucket::Eventable
  included do
    has_many :events, dependent: :destroy
    after_create :track_created
  end
  def track_event(action, creator: Current.person, **particulars)
    Event.create! bucket: self, creator: creator, action: action, detail: Event::Detail.new(particulars)
  end
end

# skip the callback chain during a copy
Event.suppress { destination_bucket.record(...) }
```

Result: `@project = Current.account.projects.create! create_project_params` — thin controller, implicit context.

**Apply:**
- `CurrentAttributes` for genuinely request-scoped context; populate in a `before_action` concern, consume as defaults.
- Callbacks for orthogonal side effects close to their lifecycle event.
- `Model.suppress { }` to bypass callbacks in narrow copy/move/bulk cases.

---

## 7. Vanilla Rails is the architecture — *Vanilla Rails is plenty*
URL: https://dev.37signals.com/vanilla-rails-is-plenty/

**Concept:** The domain model *is* the facade. No service/interactor layer between controllers and models. Plain CRUD goes straight through; real behavior calls a semantic model method (`@contact.designate_to(@box)`), which hides delegation to operation POROs. Non-AR domain objects use `ActiveModel`.

```ruby
# CRUD straight through
@boost = @boostable.boosts.create!(content: params[:boost][:content])

# behavior = semantic model method, not an Operation class
@contact.designate_to(@box)

module Recording::Incineratable
  def incinerate = Incineration.new(self).run
end

# PORO domain object instead of a "SignupService"
class Project::InvitationToken::Signup
  include ActiveModel::Model
  validate :validate_email_address, :validate_account_within_user_limits
end
```

**Apply:** prefer `model.action` over `ActionClass.execute(model)`; treat POROs and AR models the same in the domain layer; don't add a coordinating layer that only delegates.

---

## 8. Delegated-type modeling for nesting/ordering — *Basecamp project stacks* (backend only)
URL: https://dev.37signals.com/building-basecamp-project-stacks-with-hotwire/

*(Hotwire/Stimulus UI layer omitted — backend modeling kept.)*

**Concept:** Heterogeneous models share one pinnable container via delegated types; per-user ordering/nesting lives on the **join record (the pin)**, via reusable `Positioned` + `Tree` concerns; repositioning happens under a lock.

```ruby
class Bucket < ApplicationRecord
  include Pinnable
  delegated_type :bucketable, types: %w[ Project Stack ]
end

module Tree
  included do |base|
    belongs_to :parent, class_name: base.to_s, optional: true, inverse_of: :children
    has_many :children, class_name: base.to_s, foreign_key: :parent_id, inverse_of: :parent
    scope :roots, -> { where(parent: nil) }
  end
  def adopt(children)
    transaction { Array(children).each { |c| c.update! parent: self } }
  end
end

def reposition_to(position_identifier, new_parent: nil)
  new_position = numeric_position_from(position_identifier, new_parent:)
  with_lock do
    case
    when new_parent && new_parent != parent         then reposition_in_tree new_parent:, new_position: 1
    when new_parent == false && parent              then reposition_in_tree new_parent: nil, new_position:
    when new_position != position                   then update_position new_position
    end
  end
end
```

**Apply:** `delegated_type` to unify heterogeneous models under one container; put sorting/nesting in `Positioned`/`Tree` concerns with position shifts scoped to siblings under the same `parent_id`; attach ordering to the join record so it's per-user; wrap repositioning in `with_lock`.

---

## Cross-cutting principles (no code, backend mindset)

- **Test the real thing, write tests after** — *Pending tests* (https://dev.37signals.com/pending-tests/): skeptical of TDD-driven mocking ("expensive and ineffective"); testable units ≠ good design. Tests pay off most in infrastructure work.
- **"Compared to what?"** — *Compared to what?* (https://dev.37signals.com/compared-to-what/): evaluate a design only against a concrete named alternative, grounded in real production code; principles (low coupling / high cohesion) are context-dependent tradeoffs, not absolutes.

---

## Recurring vocabulary to carry into a Rails app

| Pattern | Mechanism |
|---|---|
| Domain trait | `module Model::Trait` namespaced concern, `include`d on the model |
| Operation | PORO `Thing::Doer.new(record).run`, called from a thin model method |
| Role | concern named after the role + a domain join model |
| Request context | `ActiveSupport::CurrentAttributes` + association `default:` |
| Audit / side effect | `after_*` callback in a concern; `Model.suppress { }` to opt out |
| Polymorphic container | `delegated_type` with capability predicates |
| Per-user org / nesting | data on the join record + `Positioned`/`Tree` concerns under `with_lock` |

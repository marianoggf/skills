# Value Objects — Good Examples (fizzy)

Value Objects are objects defined entirely by their attributes: two instances with equal attributes are equal and interchangeable, they carry no persistent identity, and they are replaced rather than mutated. In a Rails app the cleanest realizations are POROs built on `Struct`/`Data.define`, frozen constant pools, and small wrappers like `ActiveSupport::StringInquirer` or `Range` that stand in for a domain concept. fizzy has a handful of genuinely exemplary value objects in the model layer; the controller and job layers, as expected in Rails, do not host them.

## Criteria

- **No identity**: equality is by attribute value, not by `id` or `object_id` — equal attributes imply equal objects.
- **Immutable**: once constructed the object is not mutated; you create a new one to represent a different value.
- **Interchangeable**: any instance with the same attributes can substitute for another anywhere it is used.
- **Small, focused concept**: models one cohesive idea (a color, a rank, a time range, a status token) rather than an aggregate of behavior + persistence.

## Model examples

### Example 1: `Color` (`app/models/color.rb:1-39`)

```ruby
Color = Struct.new(:name, :value)

class Color
  class << self
    def for_value(value)
      COLORS.find { |it| it.value == value } ||
        extract_from_legacy_export(value)
    end
    # ...
  end

  def to_s
    value
  end

  COLORS = {
    "Blue" => "var(--color-card-default)",
    "Gray" => "var(--color-card-1)",
    # ...
    "Pink" => "var(--color-card-8)"
  }.collect { |name, value| new(name, value) }.freeze
end
```

**Why this is a good example:** `Color` is the canonical value object. Built on `Struct`, it gets attribute-based `==`/`eql?`/`hash` for free, so two `Color`s with the same `name`/`value` are equal and interchangeable — there is no `id` and no row of its own. It models one tiny focused concept (a card/column color). The full set lives in a frozen `COLORS` constant pool, so instances are effectively interned and shared rather than created per-record. Columns persist only the raw CSS string (`db/schema.rb:258` `color` is a `string`), and `Color.for_value` rehydrates the value object on read (`app/models/column/colored.rb:10-12`) — the object is replaced, never mutated. `to_s` returning the bare `value` lets it flow back into storage transparently.

### Example 2: `Passkey::Authenticator` (`app/models/passkey/authenticator.rb:1-23`)

```ruby
class Passkey::Authenticator < Data.define(:aaguids, :name, :icon)
  class << self
    def find_by_aaguid(aaguid)
      registry[aaguid]
    end

    def registry
      @registry ||= Hash.new.tap do |registry|
        all.each do |authenticator|
          authenticator.aaguids.each do |aaguid|
            registry[aaguid] = authenticator
          end
        end
      end
    end

    def all
      Rails.application.config_for(:passkey_aaguids).each_value.map do |attrs|
        new(aaguids: attrs[:aaguids], name: attrs[:name], icon: attrs[:icon])
      end
    end
  end
end
```

**Why this is a good example:** `Data.define` produces a *deeply immutable* value type by design — there are no setters at all, and equality/hashing are attribute-based. An `Authenticator` is fully described by its `aaguids`, `name`, and `icon`; it has no persistent identity of its own (it is loaded from config, not a table) and any two with the same attributes are interchangeable. It models one focused concept — a passkey authenticator make/model — and is looked up by attribute (`find_by_aaguid`) rather than by id. This is the most textbook-correct Value Object in the codebase.

### Example 3: `TimeWindowParser` → `Range` (`app/models/time_window_parser.rb:31-50`, used at `app/models/filter/fields.rb:48-54`)

```ruby
def parse(string)
  case normalize(string)
  when "today"      then now.all_day
  when "yesterday"  then (now - 1.day).all_day
  when "thisweek"   then now.all_week
  when "thismonth"  then now.all_month
  when "thisyear"   then now.all_year
  when "lastweek"   then (now - 1.week).all_week
  when "lastmonth"  then (now - 1.month).all_month
  when "lastyear"   then (now - 1.year).all_year
  end
end
```

```ruby
def creation_window
  TimeWindowParser.parse(creation)
end

def closure_window
  TimeWindowParser.parse(closure)
end
```

**Why this is a good example:** The *product* here is a Ruby `Range` of timestamps — itself a stdlib value object (immutable, compared by endpoints, no identity). The domain concept "a time window" is persisted as a tiny opaque token (`"thisweek"`, `"lastmonth"`) and `TimeWindowParser` deterministically maps that token to a fresh `Range` value every time `creation_window`/`closure_window` is called. The range is never mutated and never stored — it is recomputed and replaced. This is the closest genuine "range" value object in the model layer, with the parser acting as the factory that materializes it.

### Example 4: `StringInquirer` status tokens (`app/models/filter/fields.rb:36-46`, `app/models/event.rb:30-32`)

```ruby
def assignment_status
  super.to_s.inquiry
end

def indexed_by
  (super || default_indexed_by).inquiry
end

def sorted_by
  (super || default_sorted_by).inquiry
end
```

```ruby
def action
  super.inquiry
end
```

**Why this is a good example:** A filter's `indexed_by` / `sorted_by` / `assignment_status` and an event's `action` are small, closed-vocabulary status tokens (`INDEXES = %w[ all closed not_now stalled postponing_soon golden ]`, `SORTED_BY = %w[ newest oldest latest ]`). Wrapping the raw column value in `ActiveSupport::StringInquirer` (`.inquiry`) turns the bare string into an immutable, attribute-equal value with expressive predicates — `indexed_by.closed?`, `assignment_status.unassigned?` (`app/models/filter.rb:27,65`), `event.action.comment_created?` (`app/models/event/description.rb`). The inquirer has no identity beyond its string value, two equal strings produce equal inquirers, and it is created fresh on every read (replaced, never mutated). It is a deliberately lightweight value-object wrapper around a domain status — a very idiomatic-Rails realization of the pattern.

## Controller examples

> Value Objects do not genuinely manifest in the controller layer, and that is correct. Controllers in fizzy translate HTTP params into model calls; the value-like constants they hold (e.g. `ActivitiesController::ACTIONS`, a frozen array of action strings at `app/controllers/activities_controller.rb:2-15`) are configuration lists used for filtering, not domain value objects with attribute-based identity and behavior. The genuine value objects (`Color`, `StringInquirer` status tokens, time `Range`s) are *constructed in the model layer* and merely passed through controllers. Documenting a controller "example" here would be padding; the honest finding is that this concept lives one layer down.

## Job examples

> Value Objects do not genuinely manifest in the job layer either. fizzy's jobs are thin Active Job classes that locate records and invoke model behavior. The closest thing to a value in `AccountTenanted` (`app/jobs/concerns/account_tenanted.rb`) is the serialized account **GlobalID** string — but that is an *identity reference* (it points at a specific persisted account), the exact opposite of a value object. No job defines or owns an attribute-equal, immutable domain value. As with controllers, the value objects used during job execution are produced by the models the job touches.

## Idiomatic-Rails baseline

The following idiomatic-Rails patterns are treated as ACCEPTABLE realizations of "Value Object" for this codebase. The BAD phase should contrast against these, not penalize them:

- **`Struct.new(...)` POROs** with a frozen constant pool of instances (e.g. `Color`). Attribute-based equality comes for free; immutability is by convention (no setters used).
- **`Data.define(...)` value types** (e.g. `Passkey::Authenticator`) — the strongest idiomatic form: enforced immutability + attribute equality.
- **`ActiveSupport::StringInquirer` (`.inquiry`)** wrapping a closed-vocabulary column/string into a predicate-bearing value (e.g. `indexed_by`, `sorted_by`, `assignment_status`, `event.action`).
- **Stdlib value types as the product of a small factory/parser** — `Range` from `TimeWindowParser`, computed-and-replaced rather than stored.
- **Storing the primitive, rehydrating the value object on read** (e.g. column stores the CSS string, `Color.for_value` reconstructs the `Color`). The DB column is the source of truth; the value object is a transient projection.
- **Rails `enum`** as a lightweight value-token mechanism (e.g. `Card::Statuses` `enum :status`) is acceptable as a value-token baseline, though it lives on a persisted record rather than being a standalone value object.

## Takeaways

- The genuine, exemplary value objects in fizzy are concentrated in the model layer and are deliberately tiny: `Color` (`Struct` + frozen pool), `Passkey::Authenticator` (`Data.define`), time `Range`s via `TimeWindowParser`, and `StringInquirer`-wrapped status tokens.
- The strongest fit is `Data.define` (`Passkey::Authenticator`): enforced immutability and attribute equality with zero ceremony. `Struct` (`Color`) is nearly as good but relies on convention to stay immutable.
- A recurring, healthy idiom is *persist the primitive, project the value object on read* — the value object is recomputed/replaced, never mutated or given its own row, preserving "no identity."
- Controllers and jobs legitimately do not host value objects; they construct or pass through values produced by the models. Treat the absence there as correct, not as a gap.

# Comments & Formatting — Anti-Pattern Reference (smile-core)

This is an **ANTI-PATTERN** reference doc: verified, adversarially reviewed violations of *Comments & Formatting* found in smile-core, presented as the contrasting counterpart to the fizzy "what good looks like" doc. Scope is limited to `app/models`, `app/controllers`, and `app/jobs`. Every example below is real — exact file:line refs and snippets are reproduced verbatim; nothing here is invented or padded to fill a quota.

## Violation signals

- **What-comments that restate the code** — a sentence narrating the line directly beneath it, when a well-named method, error string, or RESTful route already says it.
- **Journal / history comments** — incident sagas, "for now we're keeping this endpoint around", and PR-relative notes ("Removed in PR 4") that version control should hold and that rot out of sync with the code.
- **Commented-out (dead) code** left in place, so a reader can't tell whether a workaround is on or off.
- **Speculative comments** — rationale that trails off into "probably... or something", conveying superstition instead of verified knowledge.
- **Stacked / duplicated TODO/HACK chains** that track work-not-done and tag the same intent twice on trivial methods.
- **YARD ceremony around self-evident code** — `@param`/`@return` tags and prose paraphrasing a four-line body.
- **Noise: jokes, asides, and decorative ASCII banners** that cost attention and convey nothing.
- **Copy-pasted comment boilerplate** maintained in parallel across many files, adding zero information at each site.

## Model examples

### Example 1: `Channel#is_api_connection_healthy?` — commented-out code preserved beneath a rotted history comment (`app/models/channel.rb:116-127`)

```ruby
  def is_api_connection_healthy?
    # This is an edge-case hack for channel 17786, http://vidasoleil.com.
    # Something really weird seems to be going on with BigCommerce's API,
    # affecting just this channel, where BigCommerce is returning an array of
    # data to a request for a single order. We've been in contact with
    # Bigcommerce, but they're not being very responsive about what's going on,
    # or when we can expect a fix. For now, manually returing that their
    # channel is not healthy so that we don't have a ton of retrying event jobs
    # in Sidekiq.
    # return false if id == 17786

    return channel_health_json.select { |k,v| [:is_oauth_valid].include?(k.to_sym) && !v.nil? }.all? { |k,v| v }
  end
```

**Why this violates the principle:** This is the textbook double violation: an eight-line journal/history comment narrating a one-off support saga for a single merchant (channel 17786), capped by a line of commented-out code (`# return false if id == 17786`) that has been left in place. The code line is dead — the hack it describes is no longer active — so the comment has rotted out of sync with what the method actually does, and a reader cannot tell whether the workaround is on or off without re-reading the live `return`. Version control already holds this history; the comment and dead line are pure noise that mislead.

**Why fizzy's version doesn't excuse this:** fizzy's only commented-out lines are `rails new` scaffold in `ApplicationJob`; it never leaves an abandoned per-merchant hack with the trigger condition commented out and a 'for now' that never ended.

**What good would look like:** Delete the commented-out `return false if id == 17786` line and the stale incident narrative; if a per-channel disable is still needed, implement it as live code, otherwise rely on git history for the BigCommerce saga.

### Example 2: `Account#name=` — speculative what-comment that guesses instead of explaining (`app/models/account.rb:531-538`)

```ruby
  # Usually not needed, but it seems that rspec's verifying doubles have
  # issues detecting that the model _does_ in fact implement name=,
  # unless I explicitly define it here. Probably something to do with the
  # fact that the method is "name", it's probably reserved or has special
  # abilities or something.
  def name=(val)
    super
  end
```

**Why this violates the principle:** A good comment explains *why* a line that looks removable must stay. This one starts to (rspec verifying doubles), but then degrades into guesswork — 'Probably something to do with... it's probably reserved or has special abilities or something' — which conveys no actual knowledge and reads as stream-of-consciousness rather than rationale. It leaves the next maintainer with a vague superstition instead of a verified reason, and its uncertain tone undermines confidence that the `super`-only override is genuinely required.

**Why fizzy's version doesn't excuse this:** fizzy's defend-the-line comments state a concrete, verifiable mechanism (Notifier's `source_type_will_change!` comment names the exact concurrent-job race; Public::Boards' empty `set_card` override states precisely why it's intentionally blank); none trail off into 'probably... or something'.

**What good would look like:** Either pin down and state the real reason the stub is needed (one sentence on the verifying-double behavior) or, if it's genuinely unknown, link an issue — drop the speculative 'probably reserved or has special abilities' filler.

### Example 3: `PointsTransaction#description` / `#description=` — stacked TODO/HACK journal comments on a long-lived alias (`app/models/points_transaction.rb:161-170`)

```ruby
  # TODO remove this computed property and rename comment to description
  def description
    comment
  end

  # HACK: temporarily override write method
  # TODO: remove when comment renamed to description
  def description=(value)
    self.comment = value
  end
```

**Why this violates the principle:** Three TODO/HACK journal comments across two trivial alias methods, all promising a rename ('temporarily', 'remove when...') that has clearly not happened. 'temporarily override write method' restates exactly what the one-line body does (`self.comment = value`) and adds an aspirational note that has rotted into permanence. These are history/intention comments that track work-not-done rather than explaining the code; the duplicated TODOs add noise without telling a reader anything the method names don't already.

**Why fizzy's version doesn't excuse this:** fizzy carries no aging TODO/HACK chains in its in-scope models; where it documents policy (`SmtpDeliveryErrorHandling`'s SMTP-code rationale) it explains the trade-off at a real decision point rather than narrating a rename that 'should eventually' happen and tagging the same intent twice.

**What good would look like:** If the rename is real work, track it in a ticket and remove the inline TODO/HACK noise; the comment on `description=` should explain *why* `comment` and `description` coexist (legacy column name) if that's non-obvious, not restate the assignment.

## Controller examples

### Example 1: `V1::ApplicationController#ensure_authenticated!` — what-comment restating the method name, copy-pasted across 7 base controllers (`app/controllers/v1/application_controller.rb:121-124`, also `smile_ui/base_controller.rb`, `admin/base_controller.rb`, `smile_js/base_controller.rb`, `shopify_extensions/legacy_base_controller.rb`, `shopify_extensions/admin/base_controller.rb`, `smile_notifications/base_controller.rb`)

```ruby
  # This method is run as a before filter and ensures that all requests are authenticated.
  # This filter can be skipped if needed to make certain endpoints available to logged out
  # users.
  def ensure_authenticated!
    if authenticated_context.guest?
      raise Errors::UnauthorizedError.new "Invalid credentials."
    end
```

**Why this violates the principle:** 'This method is run as a before filter and ensures that all requests are authenticated' restates exactly what the method name `ensure_authenticated!` and its `guest?`-raises-unauthorized body already say — a what-comment that narrates the obvious. Worse, the identical sentence is duplicated verbatim across seven base controllers, so it is boilerplate noise that has to be maintained in parallel and adds zero information at any of the seven sites.

**Why fizzy's version doesn't excuse this:** fizzy's Authentication concern carries no narration on its predicates like `authenticated?` — it lets the name speak and spends its single comment on the non-obvious callback-ordering *why* ('Checking and setting account must happen first'); it never repeats a what-description of an auth filter across files.

**What good would look like:** Delete the restating sentence (the method name carries it); if the skip-for-logged-out behavior is worth noting, keep just that one *why* line, and define it once in a shared concern rather than copying prose into seven controllers.

### Example 2: `Admin::NewIntegrationsController#create_connected_account` — comments narrating each self-evident step (`app/controllers/admin/new_integrations_controller.rb:113-120`)

```ruby
    # Make sure the new integration doesn't already have a connected account.
    if new_integration.connected_account_id.present?
      raise Errors::InvalidRequestError.new("Integration already has a connected account")
    end

    # Create a connected account from the provided params.
    connected_account = ConnectedAccount.for_new_integration(new_integration).new
    consume!(connected_account)
```

**Why this violates the principle:** Both comments restate what the immediately following code already says in plain terms: the guard literally checks `connected_account_id.present?` and raises 'Integration already has a connected account', and `ConnectedAccount.for_new_integration(new_integration).new` self-evidently creates a connected account. These are step-narration what-comments — the kind that pace the reader through obvious lines — adding nothing beyond the code and the well-named method/error string.

**Why fizzy's version doesn't excuse this:** fizzy controllers comment only to defend a non-obvious choice (Notifications::TraysController explains why `fresh_when` keys on the whole set, pre-empting a wrong 'optimization'); they do not annotate a present?-guard or a `.new` call with a sentence repeating it.

**What good would look like:** Remove both narration comments; the guard and the well-named factory call read fine on their own. Reserve comments here for anything non-obvious (e.g. why the create is wrapped in the transaction with two operations).

### Example 3: `### Proper Controller Start Here ###` decorative ASCII banner, copy-pasted across base controllers (`app/controllers/v1/application_controller.rb:5-7`, also `app/controllers/shopify_extensions/legacy_base_controller.rb:8-10`, `app/controllers/smile_notifications/base_controller.rb:8-10`)

```ruby
class V1::ApplicationController < ApplicationController
  include ActionController::MimeResponds
  include ActionController::HttpAuthentication::Token::ControllerMethods

  ###################################
  ##  Proper Controller Start Here ##
  ###################################

  # Authentication is our custom authentication mixin, and contains the logic
  # needed to authenticate API access. Provides the public
  # "authenticated_context" method, which returns an instance of
  # AuthenticatedContext.
  include Authentication
```

**Why this violates the principle:** A three-line box of hash marks framing the words 'Proper Controller Start Here' is noisy, information-free formatting. It conveys nothing the code doesn't already show (the class body just started two lines up after the two framework includes) and exists only as visual decoration. Worse, it is copy-pasted verbatim into three base controllers, so the noise is multiplied; the comment density signals 'surprise' where there is none. It also implies the includes above it are somehow 'improper', which is misleading rather than explanatory.

**Why fizzy's version doesn't excuse this:** fizzy uses no decorative ASCII banners anywhere; its concerns (e.g. Authentication at `app/controllers/concerns/authentication.rb:1-46`) open straight into the included block with the formatter providing all the structure, and reserve comments for genuine why-knowledge like '# Checking and setting account must happen first'.

**What good would look like:** Delete the banner entirely; the class declaration and the include statements already mark where the controller begins. Let RuboCop/Omakase layout provide the visual structure.

### Example 4: Per-action `# VERB /route` what-comments, plus journal comments that annotate code the team has already decided to remove (`app/controllers/internal/email_controls_controller.rb:7,17,61`; `internal/accounts_controller.rb:37-39`; `smile_ui/customers_controller.rb:8-23`; `app/models/trackable_task/shopify_integration_perform_initial_sync.rb:1-5`)

```ruby
  # GET /internal/email_controls
  def index
    # ...

  # PUT /internal/email_controls/manage/:operation
  def manage
    # ...

  # DELETE /internal/email_controls/:id
  def destroy
```

```ruby
  # internal/accounts_controller.rb:37-39 — a PR-relative journal note on live, routed code
  # PR 1.5 → PR 3 back-compat shim: smile-internal still mints single-use login
  # tokens via ?include=users.single_use_login_token on this read endpoint. New
  # callers should POST /internal/accounts/:id/login_tokens instead. Removed in PR 4.

  # smile_ui/customers_controller.rb:8-23 — a 16-line journal above a kept endpoint
  # POST /smile_ui/customers/identify_with_jwt
  #
  # IMPORTANT!
  # Technically speaking, this endpoint is actually unecessary with the
  # new approach for initializing Smile UI. ... During the migration it was simpler
  # on the frontend to not have two different flows ..., so for now
  # we're keeping this endpoint around in a much simplified form. Once we've fully
  # migrated to the new initialization approach, we can update the frontend to skip
  # this step and then remove this endpoint ...

  # app/models/trackable_task/shopify_integration_perform_initial_sync.rb:1-5 — the terminal form
  # DEPRECATED: This task is no longer used.
  class TrackableTask
    class ShopifyIntegrationPerformInitialSync < TrackableTask
    end
  end
```

**Why this violates the principle:** Each action is prefixed with a comment that just restates the RESTful route the Rails routing convention already maps (`# GET /internal/email_controls` above `def index` — three times in one file, and the same pattern across many controllers). It is a textbook what-comment narrating the obvious. The journal variants are worse because they rot against the code: the accounts shim comment promises "Removed in PR 4" above code that is still live and routed — the comment will silently lie the moment PR 4 lands (or never lands); the `identify_with_jwt` journal spends 16 lines declaring the routed endpoint "actually unecessary" and kept "for now" pending a frontend change that hasn't happened; and the empty `# DEPRECATED` class is the terminal form of the same disease — dead code annotated instead of deleted, shipped in every deploy.

**Why fizzy's version doesn't excuse this:** fizzy controllers do not annotate actions with their route: Notifications::TraysController#show (`app/controllers/notifications/trays_controller.rb:4`) and Public::Boards::ColumnsController open the action directly, spending comment budget only on non-obvious caching/override decisions, and never leave PR-relative 'Removed in PR N' journal notes or `# DEPRECATED` empty classes in the source.

**What good would look like:** Drop the `# VERB /route` comments (routes.rb is the source of truth) and act on the journal notes instead of writing them: delete the shim now that `POST /internal/accounts/:id/login_tokens` exists, ticket the frontend change that unblocks removing `identify_with_jwt`, and delete the empty deprecated class — track removals in tickets, not comments that rot against the code.

## Job examples

### Example 1: `Shopify::WebPixel::ActivateWorker#perform` — verbose YARD what-doc restating a 4-line body (`app/jobs/shopify/web_pixel/activate_worker.rb:8-16`)

```ruby
      # Activates the Shopify Web Pixel for a given NewIntegration.
      #
      # This worker processes the activation of a Shopify Web Pixel by finding the
      # NewIntegration record and running the activation operation with the appropriate
      # authentication context.
      #
      # @param new_integration_id [Integer, String] The ID of the NewIntegration::ShopifyNewIntegration record
      # @return [void]
      def perform(new_integration_id)
        new_integration = NewIntegration::ShopifyNewIntegration.find(new_integration_id)
        auth_context = AuthenticatedContext.new(system: true)
```

**Why this violates the principle:** Eight lines of comment narrate what the four-line body plainly does: 'finding the NewIntegration record and running the activation operation with the appropriate authentication context' is a literal paraphrase of `find(...)` then `...ActivateWebPixel.run(...)`. The `@param new_integration_id ... The ID of the NewIntegration` and `@return [void]` add type/return facts already obvious from the signature and the no-value method. None of this is *why*-knowledge — it's restatement plus YARD ceremony around self-explanatory code.

**Why fizzy's version doesn't excuse this:** fizzy's documented jobs earn their headers with knowledge the code can't show — SearchReindexJob's header explains it's a manual repair tool, that it's idempotent/continuable, and an OOM that 'has happened in practice'; fizzy's self-evident jobs (the majority) carry no comment at all, never a @param/@return narration of a one-liner.

**What good would look like:** Delete the what-narration and the redundant @param/@return; if anything is worth a line it's *why* the pixel activation runs in a system auth context and why both rescues swallow-without-retry — not what the find/run does.

### Example 2: `PromotionResultDeliverySchedules::NightlySchedulerJob#queue_delivery!` — what-comment plus an inline joke as noise (`app/jobs/promotion_result_delivery_schedules/nightly_scheduler_job.rb:26-28`)

```ruby
    # Mark the schedule as queued and then queue a scheduled job in Sidekiq
    # (wow, that felt like a palindrome).
    def queue_delivery!(promotion_result_delivery_schedule)
      promotion_result_delivery_schedule.with_lock do
        PromotionResultDeliverySchedules::Update.run(
          promotion_result_delivery_schedule: promotion_result_delivery_schedule,
```

**Why this violates the principle:** The first line restates what the well-named `queue_delivery!` does ('Mark the schedule as queued and then queue a scheduled job'), and the second line is a parenthetical joke ('wow, that felt like a palindrome') that conveys no information at all. Together they are exactly the low-value, attention-costing noise the topic warns against — a what-comment padded with a quip, on a method whose name and body already explain it.

**Why fizzy's version doesn't excuse this:** fizzy keeps job comment budget for hard-won rationale (AccountTenanted explains why account resolution is deferred so `discard_on` can catch it); it has no jokey asides and never restates a method name like `queue_delivery!`.

**What good would look like:** Delete both lines; `queue_delivery!` is self-describing. If the with_lock matters, a one-line *why* about the lock (concurrent scheduler runs) would be the only justified comment here.

### Example 3: `ScheduleAccountDeleteAssociatedDataJob#perform` — comment restating the call it sits above (`app/jobs/schedule_account_delete_associated_data_job.rb:18-21`)

```ruby
    eligible_accounts.find_each do |account|
      # Create and start the deletion task
      account.delete_associated_data
      Rails.logger.info "ScheduleAccountDeleteAssociatedDataJob: Started task for account", {account_id: account.id}
    rescue => e
```

**Why this violates the principle:** '# Create and start the deletion task' narrates the single line directly beneath it, `account.delete_associated_data` — a method whose name already says it deletes associated data. It's a pure what-comment that pads an otherwise self-explanatory loop body with a restatement, the kind of line-by-line narration the topic flags as noise.

**Why fizzy's version doesn't excuse this:** fizzy's jobs comment only where the code would otherwise look wrong or removable; a self-evident call like `card.clean_inaccessible_data` is left uncommented by design — it would never get a '# clean the card' annotation.

**What good would look like:** Delete the comment; `account.delete_associated_data` is self-describing. (The later `# Continue processing other accounts even if one fails` is closer to a real *why* for the bare rescue and can stay.)

## Takeaways

- The recurring failure mode here is **comments that narrate the code instead of justifying it** — restated method names, RESTful-route labels, and YARD paraphrases of one-liners — the exact inverse of fizzy's "comment the surprise, not the obvious" discipline.
- **History belongs in version control, not in source**: incident sagas ("for now", channel 17786), commented-out hacks, stacked TODO/HACK rename-promises, PR-relative notes ("Removed in PR 4"), and `# DEPRECATED` annotations on empty classes all rot until the comment actively lies about what the code does.
- **Copy-paste multiplies the cost**: the auth-filter sentence and the ASCII banner each show that a single low-value comment becomes a parallel-maintenance liability when duplicated across seven (or three) base controllers.
- **When in doubt about a defend-the-line comment, state the mechanism or say nothing** — speculation ("probably reserved or has special abilities or something") and jokes ("felt like a palindrome") leave a maintainer with superstition and noise rather than knowledge.

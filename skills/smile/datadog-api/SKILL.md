---
name: datadog-api
description: Query the Smile.io Datadog instance via API for debugging production issues, checking metrics, monitors, traces, logs, SLOs, dashboards, synthetics, and events. Use when the user asks to check logs, investigate errors, debug production issues, query metrics, check monitors, review traces, look up SLOs, or inspect any Datadog data.
---

# Datadog API — Smile.io

Query the Smile.io Datadog instance for debugging and observability.

## Prerequisites

Two credentials, `DD_API_KEY` and `DD_APP_KEY`, resolved in this order:

1. The environment variables, when both are already set.
2. Otherwise the macOS login keychain, services `dd-api-key` and `dd-app-key`,
   account `claude`:

   ```bash
   DD_API_KEY=$(security find-generic-password -s dd-api-key -a claude -w)
   DD_APP_KEY=$(security find-generic-password -s dd-app-key -a claude -w)
   ```

Only report Datadog as unavailable when neither source yields both keys, and
never ask the user to paste a key. Do not use the 1Password CLI here: it pops a
desktop dialog on every call.

The application key is unscoped, so it carries the user's own Datadog
permissions, which include `monitors_write` and `dashboards_write`. Creating or
updating a monitor, dashboard or SLO changes a shared workspace, so confirm with
the user before any POST, PUT or DELETE.

**Base URL**: `https://api.datadoghq.com`

**Common headers** (use in every request):

```bash
-H "Content-Type: application/json" \
-H "DD-API-KEY: ${DD_API_KEY}" \
-H "DD-APPLICATION-KEY: ${DD_APP_KEY}"
```

---

## Smile.io Environment Context

### Environments and Infrastructure

| env tag      | Cluster    | Usage                                       |
| ------------ | ---------- | ------------------------------------------- |
| `production` | `eks-prod` | Live production — **default for debugging** |
| `dev`        | `eks-dev`  | Development                                 |
| `staging`    | —          | Rarely used                                 |

**Namespace**: Always `applications`. No need to filter by namespace in DD queries — it's the only one that matters.

### Repositories

The user primarily works with **smile-core** and **smile-data-ingestion-endpoints**. Other repos in the workspace: `smile-admin`, `smile-ui`, `smile-internal`, `smile-ops-panel`, `smile-developers`, `smile-partners`, `smile-shopify-app-extensions`, `smile-cli`, `smile-config`, `smile-ruby-monitoring`.

### Services — smile-core

All services are prefixed `smile-core.<applicationName>` in Datadog. The repo is a Ruby/Rails app using Sidekiq workers, Karafka consumers, and cron jobs.

**Web (API)**:

- `smile-core.web` — Main Rails API (port 3000, nginx sidecar, HPA on HTTP queue time)

**Sidekiq Workers**:

| DD service                                                   | Sidekiq config                               | Role                              |
| ------------------------------------------------------------ | -------------------------------------------- | --------------------------------- |
| `smile-core.referral-processing-worker`                      | referral_processing.yml                      | Referral processing               |
| `smile-core.reward-fulfillment-processing-worker`            | reward_fulfillment_processing.yml            | Reward fulfillment                |
| `smile-core.vip-customer-data-worker`                        | vip_customer_data.yml                        | VIP customer data (HPA)           |
| `smile-core.vip-full-refresh-worker`                         | vip_full_refresh.yml                         | VIP full refresh                  |
| `smile-core.vip-full-refresh-smile-plus-worker`              | vip_full_refresh_smile_plus.yml              | VIP full refresh Smile+ (HPA)     |
| `smile-core.vip-nightly-refresh-worker`                      | vip_nightly_refresh.yml                      | VIP nightly refresh               |
| `smile-core.customer-notifications-worker`                   | customer_notifications.yml                   | Customer notifications (HPA)      |
| `smile-core.customer-notifications-high-worker`              | customer_notifications_high.yml              | High-priority notifications (HPA) |
| `smile-core.bust-cache-worker`                               | bust_cache.yml                               | Cache busting                     |
| `smile-core.metrics-worker`                                  | metrics.yml                                  | Metrics collection                |
| `smile-core.data-ingestion-general-dedicated-worker`         | data_ingestion.yml                           | Data ingestion (HPA)              |
| `smile-core.activity-processing-worker`                      | activity_processing.yml                      | Activity processing (HPA)         |
| `smile-core.platform-reporting-worker`                       | platform_reporting.yml                       | Platform reporting                |
| `smile-core.klaviyo-events-worker`                           | klaviyo_events.yml                           | Klaviyo events                    |
| `smile-core.klaviyo-profile-update-processor`                | klaviyo_profile_update_processor.yml         | Klaviyo profile updates           |
| `smile-core.klaviyo-webhooks-processor`                      | klaviyo_webhooks_processor.yml               | Klaviyo webhooks                  |
| `smile-core.klaviyo-bulk-profile-updates`                    | klaviyo_bulk_profile_updates.yml             | Klaviyo bulk updates              |
| `smile-core.data-emission-worker`                            | data_emission.yml                            | Data emission                     |
| `smile-core.outgoing-webhooks-worker`                        | outgoing_webhooks.yml                        | Outbound webhooks                 |
| `smile-core.trackable-tasks-worker`                          | trackable_tasks.yml                          | Trackable tasks                   |
| `smile-core.channel-sync-worker`                             | channel_sync.yml                             | Channel synchronization           |
| `smile-core.initial-sync-worker`                             | initial_sync.yml                             | Initial sync                      |
| `smile-core.shopify-initial-import-worker`                   | shopify_initial_import.yml                   | Shopify initial import            |
| `smile-core.high-priority-backfill-import-worker`            | high_priority_backfill_import.yml            | High-priority backfill            |
| `smile-core.account-deletion-worker`                         | account_deletion.yml                         | Account deletion                  |
| `smile-core.shopify-customer-webhook-enricher`               | shopify_customer_webhook_enricher.yml        | Customer webhook enrichment       |
| `smile-core.shopify-shop-webhook-processor`                  | shopify_shop_webhook_processor.yml           | Shop webhook processing           |
| `smile-core.shopify-app-webhook-processor`                   | shopify_app_webhook_processor.yml            | App webhook processing            |
| `smile-core.shopify-theme-webhook-processor`                 | shopify_theme_webhook_processor.yml          | Theme webhook processing          |
| `smile-core.shopify-order-webhook-processor`                 | shopify_order_webhook_processor.yml          | Order webhook processing          |
| `smile-core.shopify-customer-webhook-processor`              | shopify_customer_webhook_processor.yml       | Customer webhook processing       |
| `smile-core.shopify-flow-webhook-processor`                  | shopify_flow_webhook_processor.yml           | Flow webhook processing           |
| `smile-core.shopify-vip-metafield-sync-priority-high-worker` | shopify_vip_metafield_sync_priority_high.yml | VIP metafield sync (high)         |
| `smile-core.shopify-vip-metafield-sync-priority-mid-worker`  | shopify_vip_metafield_sync_priority_mid.yml  | VIP metafield sync (mid)          |
| `smile-core.shopify-vip-metafield-sync-priority-low-worker`  | shopify_vip_metafield_sync_priority_low.yml  | VIP metafield sync (low)          |

**Karafka Consumers** (Kafka consumer groups):

| DD service                                                    | Consumer groups                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `smile-core.karafka-default`                                  | echo_requested, referral_processing, match_order_with_reward_fulfillments, match_order_with_referrals, send_customer_notifications, reward_fulfillment_processing, vip_tier_change_completion, customer_notification_suppression_syncing, schedule_customer_notifications |
| `smile-core.karafka-customer-seen`                            | customer_stats, shopify_extensions                                                                                                                                                                                                                                        |
| `smile-core.karafka-data-ingestion-shopify`                   | shopify_flow_process_activity                                                                                                                                                                                                                                             |
| `smile-core.karafka-data-ingestion-general`                   | process_event, bigcommerce_process_webhook                                                                                                                                                                                                                                |
| `smile-core.karafka-cached-counts`                            | cached_counts                                                                                                                                                                                                                                                             |
| `smile-core.karafka-smile-ui-init`                            | smile_ui_init                                                                                                                                                                                                                                                             |
| `smile-core.karafka-refresh-customer-tier`                    | refresh_customer_tier                                                                                                                                                                                                                                                     |
| `smile-core.karafka-klaviyo-events`                           | klaviyo_events                                                                                                                                                                                                                                                            |
| `smile-core.klaviyo-profile-update-consumer`                  | klaviyo_profile_update                                                                                                                                                                                                                                                    |
| `smile-core.klaviyo-event-points-expiring-consumer`           | klaviyo_event_points_expiring                                                                                                                                                                                                                                             |
| `smile-core.karafka-data-emission`                            | mailchimp, dotmailer, hubspot, shopify_vip_tags                                                                                                                                                                                                                           |
| `smile-core.karafka-outgoing-webhooks`                        | outgoing_webhooks_preparation, outgoing_webhooks_sending                                                                                                                                                                                                                  |
| `smile-core.karafka-shopify-vip-metafield-sync`               | shopify_vip_metafield_sync                                                                                                                                                                                                                                                |
| `smile-core.shopify-webhook-consumer`                         | shopify_webhooks                                                                                                                                                                                                                                                          |
| `smile-core.shopify-order-webhook-consumer`                   | shopify_order_webhooks                                                                                                                                                                                                                                                    |
| `smile-core.shopify-customer-webhook-consumer`                | shopify_customer_webhooks                                                                                                                                                                                                                                                 |
| `smile-core.shopify-shop-webhook-consumer`                    | shopify_shop_webhooks                                                                                                                                                                                                                                                     |
| `smile-core.shopify-app-webhook-consumer`                     | shopify_app_webhooks                                                                                                                                                                                                                                                      |
| `smile-core.shopify-theme-webhook-consumer`                   | shopify_theme_webhooks                                                                                                                                                                                                                                                    |
| `smile-core.customer-signed-up-consumer`                      | signup_activity_creation                                                                                                                                                                                                                                                  |
| `smile-core.karafka-email-marketing-consent`                  | email_marketing_consent                                                                                                                                                                                                                                                   |
| `smile-core.karafka-shopify-initial-import-platform-customer` | shopify_initial_import_platform_customer (HPA)                                                                                                                                                                                                                            |
| `smile-core.karafka-shopify-initial-import-progress-tracker`  | shopify_initial_import_progress_tracker (HPA)                                                                                                                                                                                                                             |

### Services — smile-data-ingestion-endpoints

| DD service                           | Role                                                    |
| ------------------------------------ | ------------------------------------------------------- |
| `smile-data-ingestion-endpoints.web` | Data ingestion HTTP endpoint (port 3000, nginx sidecar) |

### Key Tags for Filtering

- `env:production` / `env:dev` (default to `env:production`)
- `service:<service-name>` (see tables above)
- `repository:smile-core` / `repository:smile-data-ingestion-endpoints`
- `kube_namespace:applications`
- `cluster_name:eks-prod` / `cluster_name:eks-dev`

---

## jq Safety

API responses may return `null` or empty arrays for `.data`. Always use the `?` try operator when iterating to avoid `Cannot iterate over null` errors:

```bash
# WRONG — blows up if .data is null or empty
jq '[.data[:3][] | .attributes.resource_name]'

# RIGHT — gracefully handles null/empty
jq '[.data[:3][]? | .attributes.resource_name]'
```

When building jq pipelines, wrap the whole expression in an array and use `[]?`:

```bash
jq '{count: (.data | length), samples: [.data[:3][]? | {message: .attributes.message}]}'
```

---

## Timestamp Helper

Always compute timestamps dynamically:

```bash
NOW_MS=$(date +%s000)
FROM_MS=$(( $(date +%s) - 900 ))000   # Last 15 minutes
FROM_MS=$(( $(date +%s) - 3600 ))000  # Last 1 hour
FROM_MS=$(( $(date +%s) - 86400 ))000 # Last 24 hours
```

---

## 1. Log Search

```bash
curl -s -X POST "https://api.datadoghq.com/api/v2/logs/events/search" \
  -H "Content-Type: application/json" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  -d '{
    "filter": {
      "from": "'$(( $(date +%s) - 900 ))000'",
      "to": "'$(date +%s000)'",
      "query": "service:smile-core.web status:error env:production"
    },
    "page": { "limit": 25 }
  }'
```

**Parse**: `.data[].attributes` — fields: `.message`, `.status`, `.service`, `.timestamp`, `.attributes`

**Pagination**: `"page": {"limit": 25, "cursor": "<meta.page.after>"}`

**Query syntax**: `service:X status:error env:production "text"`, wildcard: `service:smile-core.*`, exclude: `-service:kube-proxy`

**Tip**: `| jq '[.data[]? | .attributes | {timestamp, service, status, message}]'`

### Error Log Attributes

Error logs from smile-core have structured attributes under `.attributes.attributes`:

| Path                                   | Content                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| `exception.name`                       | Exception class (e.g. `ActiveRecord::RecordNotFound`, `Shopify::CustomerNotFoundError`) |
| `exception.message`                    | Human-readable error message                                                            |
| `exception.stack_trace`                | Array of strings — full Ruby stack trace                                                |
| `http.host`                            | API hostname (`api.smile.io`)                                                           |
| `http.request_id`                      | Rails request UUID                                                                      |
| `dd.service` / `dd.env` / `dd.version` | Datadog correlation fields                                                              |
| `logger.name`                          | Logger name (typically `Rails`)                                                         |

**Note**: Trace correlation (`dd.trace_id`) is **not present** on error logs. You cannot join logs to traces via trace_id in log queries.

### Searching Logs by Controller Namespace

Full-text search (`*:"app/controllers/v1/*"`) is **unreliable** for finding logs from specific controllers — it doesn't reliably match inside the `exception.stack_trace` array. Use the facet instead:

```
@exception.stack_trace:*controllers/v1*
@exception.stack_trace:*controllers/smile_js*
```

Example query for V1 controller errors:

```
service:smile-core.web status:error env:production @exception.stack_trace:*controllers\/v1*
```

---

## 2. APM Trace / Span Search

Traces are from the Ruby app (dd-trace-rb). Spans contain `resource_name` (e.g. `PointsTransaction::Apply`), `account_id`, `customer_id`, `duration`.

```bash
curl -s -X POST "https://api.datadoghq.com/api/v2/spans/events/search" \
  -H "Content-Type: application/json" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" \
  -d '{
    "data": {
      "attributes": {
        "filter": {
          "from": "'$(( $(date +%s) - 900 ))000'",
          "to": "'$(date +%s000)'",
          "query": "service:smile-core.web env:production"
        },
        "page": { "limit": 10 }
      },
      "type": "search_request"
    }
  }'
```

**Key span fields** (`.data[].attributes`): `.service`, `.resource_name`, `.status` (ok/error), `.custom.duration` (nanoseconds), `.custom.env`, `.custom.account_id`, `.custom.customer_id`, `.trace_id`, `.tags`

**Resource name format** for `rack.request` spans (controllers): `V1::PointsTransactionsController#index`, `SmileJs::PreloadableCustomerDataController#index`, etc.

**Query examples**: `service:smile-core.web resource_name:PointsTransaction::Apply`, `service:smile-core.web status:error @duration:>1s`

**CRITICAL — Colons in resource names.** The `::` in Ruby namespaces (e.g. `V1::SomeController`) breaks DD query parsing. Use prefix-only wildcards to avoid the issue: `resource_name:V1*` instead of `resource_name:V1::*`. This is safe because resource name prefixes are unique across namespaces.

---

## 3. Metrics Query

About 3,900 metrics available. Query time-series data.

> **CRITICAL — URL-encode the query parameter.** Datadog metric queries contain curly braces (e.g. `{env:production}`) which the shell interprets as brace expansion, silently stripping them and producing a parse error from the API. **Always** URL-encode the query using `python3 -c "import urllib.parse; print(urllib.parse.quote('...'))"` before passing it to curl. This only affects GET endpoints (metrics, events); POST endpoints (logs, traces) pass queries inside JSON strings and are not affected.

```bash
QUERY=$(python3 -c "import urllib.parse; print(urllib.parse.quote('avg:sidekiq.busy{env:production}'))")
curl -s "https://api.datadoghq.com/api/v1/query?from=$(( $(date +%s) - 3600 ))&to=$(date +%s)&query=${QUERY}" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}"
```

**Response**: `.series[].pointlist` — `[timestamp_ms, value]` pairs.

### Key Metrics for Debugging

| Area                  | Metrics                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sidekiq** (20)      | `sidekiq.busy`, `sidekiq.enqueued`, `sidekiq.failed`, `sidekiq.dead`, `sidekiq.jobs.perform.95percentile`, `sidekiq.jobs.count`                          |
| **Karafka** (59)      | `karafka.consume.errors`, `karafka.consume.attempts`, `karafka.consumer.batch_size.avg`, `karafka.connection.connects/disconnects`                       |
| **PGBouncer** (27)    | `pgbouncer.pools.cl_active`, `pgbouncer.pools.cl_waiting`, `pgbouncer.pools.maxwait`, `pgbouncer.databases.current_connections`                          |
| **Smile app** (68)    | `smile.activity_processing_ms`, `smile.frontend.largest_contentful_paint`, `smile.frontend.cumulative_layout_shift`, `smile.frontend.time_to_first_byte` |
| **Ruby runtime** (46) | `runtime.ruby.gc.count`, `runtime.ruby.gc.heap_allocated_pages`, `runtime.ruby.class_count`                                                              |
| **APM traces** (40)   | `trace.rack.request`, `trace.rack.request.errors`, `trace.rack.request.apdex`, `trace.karafka.consumer`                                                  |
| **Kafka (AWS MSK)**   | `aws.kafka.messages_in_per_sec`, `aws.kafka.sum_offset_lag`, `aws.kafka.cpu_user`, `aws.kafka.bytes_in_per_sec`                                          |
| **ALB**               | `aws.applicationelb.request_count`, `aws.applicationelb.httpcode_target_5xx`, `aws.applicationelb.target_response_time.p99`                              |
| **Containers**        | `container.cpu.*`, `container.memory.*`, `container.net.*`                                                                                               |

### List/Search Metrics

```bash
curl -s "https://api.datadoghq.com/api/v1/metrics?from=$(( $(date +%s) - 3600 ))" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" | jq '[.metrics[] | select(test("PATTERN"))]'
```

### Multiple Metrics in One Script

When querying several metrics, define a helper to avoid repeating the URL-encoding boilerplate:

```bash
dd_query() {
  local QUERY=$(python3 -c "import urllib.parse; print(urllib.parse.quote('$1'))")
  curl -s "https://api.datadoghq.com/api/v1/query?from=$(( $(date +%s) - ${2:-3600} ))&to=$(date +%s)&query=${QUERY}" \
    -H "DD-API-KEY: ${DD_API_KEY}" \
    -H "DD-APPLICATION-KEY: ${DD_APP_KEY}"
}

# Usage:
dd_query 'avg:sidekiq.busy{env:production}'          # last 1h (default)
dd_query 'sum:sidekiq.failed{env:production}' 7200    # last 2h
```

### Metric Query Syntax

```text
avg:sidekiq.busy{env:production}
sum:sidekiq.failed{env:production}.as_count()
max:karafka.consume.errors{service:smile-core.karafka-default}
avg:trace.rack.request{env:production,service:smile-core.web}.as_rate()
```

---

## 4. Monitors

About 430 monitors. List all or filter by state:

```bash
# All monitors
curl -s "https://api.datadoghq.com/api/v1/monitor" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" | jq '[.[] | {id, name, overall_state, tags}]'

# Currently alerting
# ... same ... | jq '[.[] | select(.overall_state != "OK") | {id, name, overall_state, tags}]'

# Specific monitor
curl -s "https://api.datadoghq.com/api/v1/monitor/<ID>" ...
```

### Key Monitors

| ID       | Name                                       | Tags                                       |
| -------- | ------------------------------------------ | ------------------------------------------ |
| 9185869  | Data Ingestion Rate below expected bounds  | team:core-squad                            |
| 13580960 | Async Kafka Producer Buffer usage too high | —                                          |
| 13622666 | Data Ingestion Endpoints HTTP Latency      | service:smile-data-ingestion-endpoints.web |
| 13712368 | Data Ingestion Postgres Connections High   | —                                          |
| 15515557 | Reward Fulfillment Failure Rate            | team:points-squad, sli                     |
| 15823801 | High delays merchant-facing trackable task | service:smile-core.merchant-actions-worker |
| 25969126 | Sidekiq Worker Not Running                 | source:sidekiq                             |
| 20783713 | Deployment unavailable pods                | team:squad-infra                           |
| 20805299 | K8s Node Low Idle CPU                      | team:squad-infra, source:kubernetes        |

---

## 5. SLOs

```bash
curl -s "https://api.datadoghq.com/api/v1/slo" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" | jq '[.data[] | {id, name, type, tags}]'

# SLO history
curl -s "https://api.datadoghq.com/api/v1/slo/<SLO_ID>/history?from_ts=$(( $(date +%s) - 86400 ))&to_ts=$(date +%s)" ...
```

Key SLOs: Smile API Error Rate, Smile Core Web Latency, Orders Process Latency, Points Purchase Latency/Errors, Reward Fulfillment, Billing Endpoint Error Rates, Shopify/BigC Customer Identify Uptime.

---

## 6. Dashboards

About 300 dashboards. List and get definition:

```bash
curl -s "https://api.datadoghq.com/api/v1/dashboard" ... | jq '[.dashboards[] | {id, title}]'
curl -s "https://api.datadoghq.com/api/v1/dashboard/<ID>" ...
```

### Cloning / Creating Dashboards

To clone a dashboard: GET the original, modify it, POST as a new dashboard. To update in place, use PUT.

**Before PUT/POST**, strip read-only fields:

```bash
jq 'del(.id, .author_handle, .author_name, .created_at, .modified_at, .url)' original.json > payload.json
```

### Dashboard Widget Data Sources for `list_stream`

| `data_source`  | What it shows                         | Key query fields                                                 |
| -------------- | ------------------------------------- | ---------------------------------------------------------------- |
| `logs_stream`  | Log events                            | `service`, `status`, `@exception.name`, `@exception.stack_trace` |
| `trace_stream` | APM traces                            | `service`, `resource_name`, `status`, `env`                      |
| `issue_stream` | Error Tracking issues (de-duplicated) | `service`, `resource_name`                                       |

**Note**: Error Tracking (`issue_stream`) is **not currently enabled** for the Smile.io org. Use `trace_stream` or `logs_stream` instead.

**`trace_stream` query pitfall**: Avoid `::` in filter values (see APM section on colons). Use `resource_name:V1*` not `resource_name:V1::*`.

### Key Dashboards

| ID            | Title                                      |
| ------------- | ------------------------------------------ |
| `fy9-63v-kzs` | Core Squad Dashboard                       |
| `mg7-89s-fek` | Kafka - Overview Smile Core                |
| `smn-5fy-dej` | Data Ingestion Details                     |
| `w6h-95k-zc7` | Sidekiq Overview (Smile Customized)        |
| `f3d-nqv-gun` | Sidekiq Overview (Core Squad)              |
| `ygr-9wa-kzj` | PGBouncer                                  |
| `kru-49q-2ue` | Kubernetes Pod OOM Monitoring              |
| `jpt-x4j-rkf` | Strategic User Flows - Order Processing    |
| `tge-m5v-ckm` | Strategic User Flows - Overview            |
| `w3s-6ej-ewt` | Strategic User Flows - Points Redemption   |
| `u3q-xiy-j89` | Strategic User Flows - Awarding for Orders |
| `fwb-tyy-uvw` | Strategic User Flows - Billing System      |
| `hmq-ch6-69p` | Earn Points for Activity Lead Time         |

---

## 7. Synthetics

```bash
curl -s "https://api.datadoghq.com/api/v1/synthetics/tests" ... | jq '[.tests[] | {public_id, name, type, status}]'
curl -s "https://api.datadoghq.com/api/v1/synthetics/tests/<PUBLIC_ID>/results" ...
```

Active tests: Smile-UI Launcher Visible (`rak-4ap-gan`), Referral Magic Link (`ckh-g2b-9cb`), Smile-UI Performance Baseline (`5mi-bdx-ba9`).

---

## 8. Events

Deployment tracking (Change Tracking), security (Falco). Note: if filtering events with tag queries containing curly braces, URL-encode them (see [Metrics Query](#3-metrics-query) warning).

```bash
curl -s "https://api.datadoghq.com/api/v1/events?start=$(( $(date +%s) - 86400 ))&end=$(date +%s)" \
  -H "DD-API-KEY: ${DD_API_KEY}" \
  -H "DD-APPLICATION-KEY: ${DD_APP_KEY}" | jq '[.events[] | {title, source, tags}]'
```

---

## Debugging Workflow

1. **Check alerting monitors**: `| jq '[.[] | select(.overall_state != "OK") | {name, overall_state}]'`
2. **Search logs** for the relevant service + `status:error` + `env:production`
3. **Search traces** for error spans or slow operations (`@duration:>1s`)
4. **Query metrics** — Sidekiq queues, Kafka lag, PGBouncer pools, container resources
5. **Check SLO burn rate** if a reliability concern
6. **Review dashboard** definitions to understand what the team tracks

### Quick Diagnosis by Area

| Problem                        | What to check                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| **Slow API**                   | `trace.rack.request` latency, `smile-core-web-http-queue-time-metric`, `pgbouncer.pools.cl_waiting` |
| **Data ingestion lag**         | `karafka.consume.errors`, `aws.kafka.sum_offset_lag`, monitor 9185869                               |
| **Sidekiq backlog**            | `sidekiq.enqueued`, `sidekiq.busy`, `sidekiq.failed`, specific worker logs                          |
| **Kafka issues**               | `aws.kafka.messages_in_per_sec`, `aws.kafka.cpu_user`, `karafka.connection.disconnects`             |
| **Database**                   | `pgbouncer.pools.cl_waiting`, `pgbouncer.pools.maxwait`, `pgbouncer.databases.current_connections`  |
| **Memory/OOM**                 | Dashboard `kru-49q-2ue`, `container.memory.*` per service                                           |
| **Webhook delivery**           | Logs for `smile-core.outgoing-webhooks-worker`, `karafka-outgoing-webhooks`                         |
| **Shopify webhook processing** | Logs/traces for `smile-core.shopify-*-webhook-*` services                                           |

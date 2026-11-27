#!/usr/bin/env python3
"""Collect the Points Squad's BFCM health for the last hour, next to the same hour last week.

Reads Datadog through the `pup` CLI (needs `pup auth login`). Prints one JSON
object: one entry per area with `ok` (true/false), the raw facts behind it,
and the monitors that are not OK. The numbers are for judging, not for the
message: the message itself carries no numbers.
"""
import json
import subprocess
import sys
import time

WEEK = 7 * 86400
HOUR = 3600

# 5-minute buckets over exactly one hour, summed (counts) or maxed (latencies).
QUERIES = {
    "points_p99_ms": ("max", "p99:smile.activity_processing_ms{env:production,type:order}.rollup(max, 300)"),
    "redeem_attempts": ("sum", "sum:smile.kpis.reward_fulfillment.attempts{env:production,source_type:points_purchase}.as_count().rollup(sum, 300)"),
    "redeem_failures": ("sum", "sum:smile.kpis.reward_fulfillment.failures{env:production,source_type:points_purchase,!failure_type:external_resource_invalid}.as_count().rollup(sum, 300)"),
    "refvip_attempts": ("sum", "sum:smile.kpis.reward_fulfillment.attempts{env:production,source_type:vip_tier_change OR source_type:referral_tracking_reward OR source_type:referral_sender_reward}.as_count().rollup(sum, 300)"),
    "refvip_failures": ("sum", "sum:smile.kpis.reward_fulfillment.failures{env:production,source_type:vip_tier_change OR source_type:referral_tracking_reward OR source_type:referral_sender_reward,!failure_type:external_resource_invalid}.as_count().rollup(sum, 300)"),
    "vip_refresh_delay_s": ("max", "max:sidekiq.queue.latency{queue:customer_tier_calculate_high,env:production}.rollup(max, 300)"),
    "scheduled_overdue": ("max", "avg:smile.scheduled_reward_fulfillments.overdue_count{env:production}.rollup(max, 300)"),
}

# Storefront uptime checks (synthetics) the squad owns.
STOREFRONT_MONITORS = {30900347: "Loyalty panel (Smile UI)", 30902709: "Referral links"}


def pup(*args):
    out = subprocess.run(["pup", *args, "--no-agent"], capture_output=True, text=True, timeout=60)
    if out.returncode != 0:
        sys.exit(f"pup {' '.join(args[:2])} failed: {(out.stderr or out.stdout).strip()[:300]}\n"
                 "Run `pup auth login` and try again.")
    return json.loads(out.stdout)


def window(query, agg, frm, to):
    series = pup("metrics", "query", f"--query={query}", f"--from={frm}", f"--to={to}").get("series") or []
    vals = [v for _, v in series[0]["pointlist"] if v is not None] if series else []
    if not vals:
        return 0.0 if agg == "sum" else None
    return sum(vals) if agg == "sum" else max(vals)


def rate(fail, total):
    return round(fail / total * 100, 2) if total else None


def main():
    now = int(time.time())
    m = {}
    for key, (agg, q) in QUERIES.items():
        m[key] = {"now": window(q, agg, now - HOUR, now), "last_week": window(q, agg, now - WEEK - HOUR, now - WEEK)}

    redeem_rate = rate(m["redeem_failures"]["now"], m["redeem_attempts"]["now"])
    refvip_rate = rate(m["refvip_failures"]["now"], m["refvip_attempts"]["now"])

    squad = pup("monitors", "search", "--query=team:points-squad", "--per-page=100")
    not_ok = [dict(id=x["id"], name=x["name"], status=x.get("status"))
              for x in squad.get("monitors", []) if x.get("status") != "OK"]

    storefront = {}
    for mid, label in STOREFRONT_MONITORS.items():
        storefront[label] = pup("monitors", "get", str(mid)).get("overall_state")

    p99 = m["points_p99_ms"]["now"]
    vip = m["vip_refresh_delay_s"]["now"]
    areas = {
        "Points": {
            # BFCM dashboard: look at 2 min, act at 5 min.
            "ok": p99 is not None and p99 < 120_000,
            "p99_ms_now": p99, "p99_ms_last_week": m["points_p99_ms"]["last_week"],
        },
        "Rewards": {
            # look at 2% (redemptions) / 5% (referral & VIP); nothing overdue.
            "ok": (redeem_rate or 0) < 2 and (refvip_rate or 0) < 5 and not m["scheduled_overdue"]["now"],
            "redemptions_now": m["redeem_attempts"]["now"], "redemptions_last_week": m["redeem_attempts"]["last_week"],
            "redemption_failure_pct": redeem_rate,
            "referral_vip_now": m["refvip_attempts"]["now"], "referral_vip_failure_pct": refvip_rate,
            "scheduled_overdue": m["scheduled_overdue"]["now"],
        },
        "VIP tiers": {
            # look at 33 min, act at 60 min.
            "ok": vip is not None and vip < 33 * 60,
            "delay_s_now": vip, "delay_s_last_week": m["vip_refresh_delay_s"]["last_week"],
        },
        "Storefront": {
            "ok": all(s == "OK" for s in storefront.values()),
            "checks": storefront,
        },
        "Monitors": {
            "ok": not any(x["status"] == "Alert" for x in not_ok),
            "total": len(squad.get("monitors", [])),
            "not_ok": not_ok,
        },
    }
    print(json.dumps({"checked_at": time.strftime("%Y-%m-%d %H:%M %Z"), "areas": areas}, indent=2))


if __name__ == "__main__":
    main()

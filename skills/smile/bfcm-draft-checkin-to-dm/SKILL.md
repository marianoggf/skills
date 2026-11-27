---
name: bfcm-draft-checkin-to-dm
description: >
  Write the Points Squad's BFCM status update for #eng-bfcm-2026: check the
  squad's areas in Datadog (points, rewards, VIP tiers, storefront, monitors)
  for the last hour against the same hour last week, turn that into a short,
  friendly check-in with no numbers, and send it to my own Slack DM so I can
  forward it. Only on the literal string "/bfcm-draft-checkin-to-dm" typed in the
  message, never on intent or a similar-looking request.
---

# Draft BFCM check-in to DM

During the BFCM freeze each squad posts a short health check-in in
#eng-bfcm-2026 (`C0CHQUQFG95`). This skill writes the Points Squad's.

## 1. Collect

```bash
python3 ~/.claude/skills/bfcm-draft-checkin-to-dm/scripts/collect.py
```

It reads Datadog through `pup` (needs `pup auth login`; if it fails on auth,
say so and stop) and prints, per area, `ok` plus the facts behind it: the last
hour next to the same hour last week, failure rates, the storefront uptime
checks and every squad monitor that isn't OK. Its thresholds are the
look-levels from the BFCM Services of Concern dashboard.

Also read the last ~20 messages of #eng-bfcm-2026 so the update doesn't
repeat or contradict what other squads already posted.

## 2. What belongs to us

Points, Rewards (redemptions, referral and VIP rewards, scheduled rewards),
VIP tiers, Storefront (loyalty panel and referral links) and the squad's own
monitors. Smile.js, the v1 API and the Shopify Flow actions are reported by the
Solutions Squad. Web, database, order and customer ingestion are Core and
Infra's. Leave all of those out.

## 3. Write it

Friendly and plain, about what shoppers get, with no numbers. A comparison
with last week is welcome when it's clearly better or worse ("a lot faster than
last week"). One line per area, five at most. Exactly this shape:

```markdown
**Points Squad check-in:** all calm on our side so far!

:checkbox-with-checkmark: `Points`: shoppers get their points a couple of seconds after ordering, a lot faster than last week
:checkbox-with-checkmark: `Rewards`: redemptions, referral and VIP rewards are all going out fine, nothing stuck or failing
:checkbox-with-checkmark: `VIP tiers`: they update right after an order, also faster than last week
:checkbox-with-checkmark: `Storefront`: the loyalty panel and referral links are up and loading normally for shoppers
:checkbox-with-checkmark: `Monitors`: all quiet. The only yellow one is about outdated dependencies, nothing to do with traffic
```

- Each line: `:checkbox-with-checkmark:`, the area name in backticks, a colon, the text.
- An area that isn't `ok` gets `:checkbox-with-no-checkmark:` and says plainly
  what shoppers notice and that we're looking into it. The headline changes to
  match ("one thing we're watching", not "all calm").
- A slow-burn monitor (libyears, a 30-day error budget) is not a problem for
  shoppers: mention it as harmless, like the example. "No Data" monitors are
  normal when nothing happened; leave them out.
- No other emojis, no face emojis, no tables, no green circles, no bullets.
  Other squads use tables with green circles; ours is meant to look different.
- No em dashes, no semicolons.

## 4. Send

Send it to my own DM (`U04J1AJ8HH8`) with `slack_send_message`, which renders
the markdown (the `slack-format` skill explains why pasting doesn't work). That
needs no confirmation. Posting to #eng-bfcm-2026 or anywhere else only on an
explicit ask, after showing the final text.

Reply with one line: the message link, and that forwarding it keeps the
formatting. Mention any area that wasn't `ok` in one more line.

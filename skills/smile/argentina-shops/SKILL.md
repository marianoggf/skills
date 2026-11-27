---
name: argentina-shops
description: >-
  List the Argentine merchants that have Smile installed and actually running
  on their storefront, ordered by orders in the last 28 days. Runs a Metabase
  query against the Smile production database, verifies a random sample of
  four results by fetching their storefronts, and repairs the query when a
  result turns out not to have Smile. Use when asked which Argentine shops,
  locales, tiendas or comercios have Smile, which merchants in Argentina are
  live on Smile, or on "/argentina-shops". Read-only against Metabase and the
  public storefronts.
---

# Argentina shops running Smile

Answer the question "which shops in Argentina have Smile installed and working".
The Metabase query alone is not proof, so the skill always ends with a live
check against real storefronts.

## 1. Run the query

Use `mcp__claude_ai_Metabase__execute_sql` with `database_id: 1001`
("Smile Production Database Direct Access"). The application tables live in the
`data` schema, not `public`.

```sql
select a.url,
       a.name,
       count(o.id) as orders_28d,
       a.last_seen_smile_ui_init_request as smile_ui_last_seen
from data.accounts a
left join data.orders o
  on o.account_id = a.id
 and o.external_created_at >= now() - interval '28 days'
where a.country_name = 'Argentina'
  and a.deleted_at is null
  and a.last_seen_smile_ui_init_request >= now() - interval '24 hours'
  and exists (
    select 1 from data.reward_programs rp
    where rp.account_id = a.id and rp.is_enabled and rp.launched_at is not null
  )
group by a.url, a.name, a.last_seen_smile_ui_init_request
order by orders_28d desc
```

Why each filter is there:

- `country_name = 'Argentina'` is the account's registered country in Smile, not
  the shoppers' country. Change the literal for another country.
- `deleted_at is null` drops closed accounts.
- `last_seen_smile_ui_init_request` is the last time the Smile UI booted on a
  storefront. Anything older than 24 hours is very likely a shop that removed
  the app embed. Widening this window is what breaks precision first.
- The `reward_programs` check is the live "has an active program" signal. Do not
  use `HAS_ACTIVE_PROGRAM` from the Snowflake `ANALYTICS.ACCOUNTS` table for
  this: it lags and both misses live shops and keeps dead ones.

For another country, swap the country literal. For "installed but no program
running", drop the `reward_programs` block.

## 2. Verify four random rows

Pick four rows at random from the result (not the top four) and fetch each
storefront. Smile's Shopify app embed is server-rendered, so a plain fetch is
enough and it is much cheaper than a browser:

```bash
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"
for u in <the four hosts>; do
  if curl -sL --max-time 25 -A "$UA" "https://$u/" \
     | grep -q -i -E 'smile-loader\.js|smile-shopify-init|js\.smile\.io'; then
    echo "SMILE  $u"
  else
    echo "-----  $u"
  fi
done
```

A hit on any of those three markers means Smile is installed and loading. That
is the verdict, whatever the shop looks like on screen.

## 3. What counts as a failure

A row is fine when the markers are present, **even if the button is nowhere to
be seen**. Three real cases that are not failures:

- The merchant hides the launcher with their own theme CSS, outside of Smile.
  Seen on `theglowfactor.com`, whose `custom.css` sets
  `.smile-launcher-frame-container ... { opacity: 0 !important; z-index: -1 !important; }`
  while `launchers.customized_visibility_setting` is null, so Smile itself has
  it visible. They open the panel from a link in their own menu.
- The launcher is set to be hidden on the home page
  (`launchers.customized_hide_on_index_page = true`). Seen on `enasport.com`,
  where the button shows on every other page.
- The launcher is hidden while the panel is open, so a snapshot of the DOM can
  show `visibility: hidden` on a shop that works perfectly.

A row is a real failure only when the markers are absent, meaning the app embed
is off in the live theme.

## 4. When a row really fails

Do not just report it. Work out whether the query needs to change:

1. Re-fetch that storefront once, and also fetch one inner page such as
   `/collections/all`, to rule out a transient fetch.
2. Look up that account in `data.accounts` and compare it against the rows that
   passed: how old is `last_seen_smile_ui_init_request`, is `deleted_at` set, is
   there still an enabled `reward_programs` row.
3. If the failing rows share something the passing rows do not, tighten the
   query with it, re-run, and verify four fresh random rows.
4. If they share nothing, leave the query as it is and say so in the answer,
   naming the shop that failed and the share of the sample that passed.

Known limit, do not spend the session rediscovering it: nothing in the database
records whether the Shopify app embed is enabled in the live theme.
`last_seen_smile_ui_init_request` is the closest proxy and it also fires from
places that are not the public storefront, so a small number of false positives
is expected and cannot be filtered away in SQL. `connected_accounts.connection_status`
does not separate them either: it reads `healthy` on shops that removed the embed.

## 5. Answer

The list, one shop per line, ordered by orders descending:

```
- [<host>](https://<host>/) | <orders_28d>
```

Every shop is a markdown link to its storefront: `<host>` is the account `url`
without the `http://` scheme, and the link always uses `https://`. Shops named
anywhere else in the answer, such as the sampled ones, are links the same way.

Then one line saying how many of the four sampled shops were confirmed, and, if
any failed, which one and what was done about the query. Nothing else.

---
name: calcular-aumento-alquiler
description: >-
  Calculate the rent adjustment for Torres Agustinas 12°8 from the contract and
  the BCRA's ICL index: which month it applies and the new amount. Holds the
  table of confirmed rents. Use on the literal "/calcular-aumento-alquiler", on
  plain asks about how much or when this rent goes up, and from aumento-alquiler
  and factura. Only calculates: it writes no message to the tenant.
---

# Calcular el aumento del alquiler

Answer in Spanish and keep it short: the user does not want extra text.

## Confirmed rents

The only record of what the rent is. The base of a calculation is the latest row before the adjustment month.

| From | Rent |
|---------|------------|
| 2026-11 | $1.160.000 |

## What the contract says (clause 12)

Term 2026-11-01 to 2028-10-31. Starting rent $1.160.000, adjusted every 4 months, cumulative, by an index made of equal parts IPC and RIPTE, published by the BCRA. The contract is an unsigned draft, and the user said to use it until told otherwise.

It leaves these open, so they are assumptions. Never present them as what the contract says:

- **Index:** the BCRA's Índice para Contratos de Locación (ICL), the one that matches that description. The contract does not name it, and the clause's title says only RIPTE.
- **Months:** 2027-03, 2027-07, 2027-11, 2028-03, 2028-07. The previous contract also adjusted in March and July. There are none after the term ends.
- **Formula:** rent in force × ICL on the 1st of the adjustment month ÷ ICL on the 1st of the month that rent started.
- **Rounding:** to the nearest $10, as all past rents were.

## Past cases

From the WhatsApp group, which starts in January 2026:

- **March 2026:** $782.000 to $844.700. The formula gives $844.704, which rounds to exactly that. This is the only case that confirms the formula.
- **July 2026:** the formula gives $945.799. The user told the tenant $953.640, and no date in that month reproduces it. She then paid $1.062.580 in September and October, which the user confirmed. This case does not confirm or refute anything: ask the user before using it as a reference.

## 1. Pick the month

Use the month given by the user or the calling skill. Otherwise, use the next adjustment month with no row in the table.

If an earlier adjustment month has no row, say so: the amount assumes that adjustment was never charged separately.

## 2. Get the two ICL values

The API rejects a `desde` later than today and publishes about two weeks ahead. Results come newest first.

```bash
curl -sS -m 30 "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/40?desde=<earlier of today and the 1st of the month>&hasta=<1st of the month>"
curl -sS -m 30 "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/40?desde=<1st of the base month>&hasta=<1st of the base month>"
```

- The first result's `fecha` is not the 1st of the adjustment month: that value is not out yet. Report the last date published and to try again closer to the 1st. Do not estimate an amount.
- The API fails: tell the user. Do not take the value from a third-party site.

## 3. Report

- Month it applies from, and the last month it lasts.
- Current rent, new rent, and the difference in pesos and in percent.
- Both ICL values with their dates, so the user can check them.

## 4. After the user confirms

When the user says the amount is settled, add the row to the table above. Add nothing before that, since the user may agree on a different amount with the tenant. Never change a row that is already there.

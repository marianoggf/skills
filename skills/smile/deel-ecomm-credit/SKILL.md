---
name: deel-ecomm-credit
description: >-
  Load an online purchase into Deel as my Smile Ecomm Credit: read the order
  from a confirmation page, thank-you URL, receipt or email, check that the store
  runs Smile and how much of this month's USD 100 is left, then fill the expense
  form in Chrome with the receipt attached and stop before Submit. Use on
  "/deel-ecomm-credit" and whenever I share a purchase and ask to load, expense,
  claim or reimburse it in Deel, for example "cargá esta compra en Deel",
  "rendí este gasto de e-commerce" or "ecomm credit de esta compra". Never submits
  the expense. Not for other Deel expense categories such as AI Tools or
  Remote Work.
---

# Ecomm Credit in Deel

Answer in Spanish and keep it short. Use the Chrome route from `browser-access`, with my logged-in sessions.

Submit is mine because Deel does not let the amount change afterwards. The run ends with the form filled and on screen.

## The rules

Taken from the Notion pages "Ecomm Credit (2026)" and "Reimbursements Using Deel", as of 2026-11-04. If Notion is signed in, read those pages first, since they outrank this list. If it isn't, use this list and say so in the final report. Don't log in to Notion on my behalf.

- USD 100 per calendar month, across any number of purchases and stores.
- The store must run Smile with a live points, referrals or VIP program. The free plan counts.
- Shipping and import taxes are covered. A gift card from a valid store is too.
- Load the amount in USD, converted at the rate of the purchase day.
- Never load more than what's left of the 100. If I spent 130, load 100.
- One expense and one receipt per purchase.
- Load it in the month of the purchase, and before the 23rd so it makes that month's invoice.

Reimbursing the fee of my own store is also allowed under the same cap, but it has no Smile check and no order page. For that case, ask me for the receipt and skip step 2.

## 1. Read the purchase

Open what I shared in a new tab. A Shopify thank-you URL redirects to the order page in the customer account. Get the store, order number, purchase date, total and currency.

If the page asks for a login or doesn't show the total, ask me for the receipt or a signed-in page. Don't guess from a cart or a product page. If the order shows as cancelled or refunded, stop and tell me.

## 2. Check the store

Open the store's home page with `#smile-home` added to the URL, then reload, because the panel only reads the hash on load. The store qualifies when the Smile panel opens with a program and doesn't say "This rewards program has not been launched yet".

Take a screenshot to confirm. A Smile script on the page isn't enough, because a store can have it installed without a launched program.

## 3. Check the balance and the dates

Open `https://app.deel.com/adjustments/overview/list` and add up the `Ecommerce Credit *Contractor*` rows dated in the purchase's month, in any status except rejected. Dates with no year are the current year, and the list isn't strictly sorted by date, so read every row that loaded. Amounts show in contract currency, which is USD. `balance = 100 - used`.

Stop and report before filling anything when:

- the store doesn't qualify
- the balance is 0
- the same order number or amount is already loaded for that date
- the purchase is from an earlier month

After the 23rd, carry on but warn me that it may miss this month's invoice.

## 4. Work out the amount

Already in USD: use the total.

In another currency: get the rate of the purchase day from Google or oanda.com. Deel's own conversion appears under the amount when the original currency is selected, and works as a cross-check.

`amount = min(total in USD, balance)`, with two decimals. When the result is the cap, the exact rate doesn't change it. When it's below the cap, the rate decides the number, so state the rate in the report.

## 5. Make the receipt

Use the file I gave you if there is one. Deel takes PDF, PNG and JPG up to 8 MB.

Otherwise take a screenshot of the order page with `save_to_disk`. First check that the tab really shows the order with its total: a failed navigation leaves the old page there, and the screenshot would capture that instead. Look at the image, then copy it into the scratchpad as `<store>-pedido-<number>.jpg`. Upload that copy.

## 6. Fill the form

Notion describes an older route through the contract and a +/- button, with screenshots from 2021. The current route is:

Home → Quick actions → **Add expense** → **Individual items** → Continue → **Enter details manually**.

| Field | Value |
|---|---|
| Category | `Ecommerce Credit *Contractor*`. The `*EOR*` entry is the taxable one and isn't mine |
| Transaction date | Purchase date as `DD/MM/YYYY` |
| Description | `Ecomm Credit` |
| Currency | `USD`, even when I paid in another currency |
| Amount | From step 4 |
| Attachment | The receipt, through the hidden `input[type=file]` with `file_upload`, never by clicking the drop zone |

The form behaves in ways that swallow input, so take a screenshot after each group of fields:

- The date picker stays open after typing and covers the fields below it. Press Escape and click an empty part of the panel before moving on, or the next clicks and typing are lost.
- For Category and Currency, type to filter and then click the option. Typing alone leaves it unselected. To replace a value, use `cmd+a` first.
- Uploading a receipt adds a "Suggestions found" banner that pushes every field down. Don't reuse coordinates from before the upload.
- Submit shows a spinner while Deel reads the receipt. Wait until it settles before the final check.

Leave **Apply suggestions** alone. Deel derives them from the receipt, so they can overwrite the capped USD amount with the receipt's total. Also leave Submit and Delete alone.

Check every value on a final screenshot.

## 7. Report

Close the tabs you opened, except the Deel form. Then send a table with the final values, and only these notes:

- that it's ready for Submit and wasn't sent
- how the amount came out: total, rate, cap and what's left of the month
- how the store qualified
- that the rules came from this skill, if Notion wasn't readable
- that the receipt shows my address and phone, if it does
- any warning from step 3

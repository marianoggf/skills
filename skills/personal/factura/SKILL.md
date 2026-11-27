---
name: factura
description: >-
  Issue a Factura C in ARCA, for either of two cases chosen at the start: the
  Torres Agustinas 12°8 rent (Gabriela's payment receipt from the WhatsApp
  group), or "Honorarios profesionales" for Mariano or Aixa (the amount from
  Nico Valdivia's last transfer to that person, in his WhatsApp chat). Fill the
  invoice, stop for my OK before emitting, then file the receipt and the
  invoice in Google Drive. For the rent, also leave the invoice loaded and
  unsent in the WhatsApp group.
  Use on the literal "/factura" and on plain asks to invoice the rent or
  professional fees. Never changes anything in the monotributo or the
  activities.
---

# Factura

Answer in Spanish and keep it short: the user does not want extra text.

> **Status:** both cases have run (honorarios first on 2026-11-11, Aixa,
> invoice 00001-00000058). Report anything that does not match this file and
> update it.

## 0. Choose the case

Ask, and wait for the answer:

> ¿Qué deseás facturar?
> a. Alquiler
> b. Honorarios profesionales

For **b**, ask next, and wait:

> ¿Para quién?
> a. Aixa
> b. Mariano

## Fixed data: alquiler

One run is always for **the current month's payment**. Past months are never
invoiced here: they are reported as an anomaly.

- Tenant: Patiño Gabriela María, CUIT 27-21391130-4, Consumidor Final, Uruguay 526, San José, Mendoza.
- Issuer: González Mariano Gabriel, CUIT 20-33577991-7. RCEL also offers ALDIBS S.A.S: never pick it.
- Point of sale 00001, Factura C, concept Servicios. Activity `681098`.
- Receiving account: CVU 0000003100075358061205.
- Line: quantity 1, unit "unidades", detail `Alquiler <mes> <año> - Torres Agustinas 12°8`.
- WhatsApp group: "[Alquiler] 12°8 - Comprobantes", JID `120363381899870748@g.us`.
- Contract: the `.docx` the user sent to that group on 2026-10-29. It is an unsigned draft, and the user said to use it until told otherwise.
- Rent: paid in advance on the 1st, grace until the 10th. The confirmed rents, the adjustment months and the calculation are in `calcular-aumento-alquiler`: read the rent in force from its table.
- Receipt name in Drive: `comprobante-pago-YYYY-MM.jpg`.

## Drive folders

Every invoice is filed in the user's personal Google Drive
(marianoggf@gmail.com), whoever the issuer is, under
`My Drive/COSAS SERIAS PIPINOS/` (id `18FkTUCJ4RC1NEkMF-DLC0NeXHLdPAdln`):

```
<issuer's folder>/<YYYY-MM>/<case>/<files>
```

- Issuer's folder: "Facturas Mariano" (id `1SBA7DxLpimzRd1zQbT5ZS7CUYCnaQU6r`) for the rent and Mariano's honorarios, "Facturas Aixa" (id `1uubq0WLh0lBLuyrkSNcuDxPFj6HcFzKg`) for Aixa's honorarios.
- `YYYY-MM`: the month the invoice is issued, for example `2026-11`.
- Case: `Alquiler` or `Honorarios profesionales`.
- Files: the invoice PDF and the receipt, named as in the case's fixed data.

For example, `Facturas Mariano/2026-11/Alquiler/` holds
`20335779917_011_00001_00000088.pdf` and `comprobante-pago-2026-11.jpg`, and
`Facturas Aixa/2026-11/Honorarios profesionales/` holds
`27364172759_011_00001_00000058.pdf` and
`transferencia-2026-11-03-1500000.jpg`.

## Drive access

At the start of every run, check whether the Google Drive connector can reach
these folders: get the metadata of the issuer's folder id. If it answers, use
the connector for listing, creating folders and checking files. On
2026-11-11 it was signed in to mariano.gonzalez@smile.io and returned "not
found".

When it cannot, do the Drive steps in Chrome, through the chrome-devtools MCP,
at `https://drive.google.com/drive/folders/<id>`, and check that the account
button shows marianoggf@gmail.com. Read a folder's contents from its
`[role=row]` elements (name and `data-id`).

Uploads always go through Chrome: the connector would need the whole file as
base64.

## Fixed data: honorarios

- Payer: Nico Valdivia (Jorge Nicolas Valdivia, CUIT 20-33233747-6, as his Mercado Pago receipts show it). WhatsApp chat JID `5492614163565@s.whatsapp.net`.
- Factura C, concept Servicios.
- Receiver: Consumidor Final, anonymous (no document), confirmed by the user. Never Nico.
- Line: quantity 1, unit "unidades", detail `Honorarios profesionales`, price = the transfer amount.
- Period: the whole month before the transfer's month, from its 1st to its last day (a transfer on 2026-02-20 gives 2026-01-01 to 2026-01-31). Set it automatically: never propose it or ask about it.

| Person | As ARCA shows it | Receiving CVU | Receiving CUIT | Point of sale | Activity |
| --- | --- | --- | --- | --- | --- |
| Mariano | González Mariano Gabriel | 0000003100075358061205 | 20-33577991-7 | 00001 (the only one) | `620300` |
| Aixa | Nazar Aixa | 0000003100083214970592 | 27-36417275-9 | 00001 (the only one) | `620100` |

Choose the person in RCEL, never a company (Mariano's RCEL also lists ALDIBS
S.A.S: never pick it).

Receipt name in Drive: `transferencia-YYYY-MM-DD-<monto sin separadores>.jpg`
(or `.pdf`), with the transfer's date and amount.

## 1. Pre-checks in WhatsApp

**Both cases: is the local database current?** Do this first, every run. A
stale database looks exactly like "no new payment", so never trust a search
before this passes.

1. If the main app is not running (`pgrep -x WhatsApp` finds nothing; the
   `ServiceExtension` process alone does not count), run `open -g -a WhatsApp`
   and give it time to sync (a foreground `sleep` is blocked: read the
   timestamp below in a later call, or poll it with Monitor).
2. Read the newest message in the whole database:
   `sqlite3 -readonly ChatStorage.sqlite "SELECT datetime(MAX(ZMESSAGEDATE)+978307200,'unixepoch','localtime') FROM ZWAMESSAGE;"`
   If it is less than an hour old, the database is current: go on.
3. Otherwise read it again after a short while. Still older than an
   hour: tell the user the timestamp, ask them to check that WhatsApp on the
   Mac shows the latest messages, and wait. Never go on with a stale database.

After the case's search, look at the rows newer than the payment you found:
a row with an empty `ZMEDIALOCALPATH` is media that never downloaded, and it
could be a newer payment. Stop, say the date, and ask the user to open that
chat in WhatsApp so it downloads, then search again.

**Alquiler: the receipt.** Search once:

```bash
cd ~/Library/Group\ Containers/group.net.whatsapp.WhatsApp.shared/ && sqlite3 -readonly -separator ' | ' ChatStorage.sqlite "SELECT datetime(m.ZMESSAGEDATE+978307200,'unixepoch','localtime'), mi.ZMEDIALOCALPATH FROM ZWAMESSAGE m JOIN ZWAMEDIAITEM mi ON mi.ZMESSAGE=m.Z_PK JOIN ZWACHATSESSION c ON c.Z_PK=m.ZCHATSESSION WHERE c.ZCONTACTJID='120363381899870748@g.us' AND m.ZISFROMME=0 AND m.ZMESSAGETYPE IN (1,8) ORDER BY m.ZMESSAGEDATE DESC LIMIT 5;"
```

The media lives under `Message/` in that same folder. Read the image and take the amount from it.

- No receipt dated in the current month: stop and say so. The freshness check above already ruled out a stale database. Never fall back to an older receipt.
- Must match: payer CUIT is the tenant's, recipient CUIT and CVU are the user's, concept is rent, date and amount are legible. Anything else: stop.
- Compare the amount with the rent in force for the month. It differs from the table: show both amounts and let the user decide.
- The month is an adjustment month, or later, and the table has no row for it: an adjustment was due. Run `calcular-aumento-alquiler` and report when it applied and how much it should be. If the payment equals the previous rent, say the tenant probably paid without the increase. It has happened: the user forgot to notify her, and it is an innocent mistake on her side. Wait for the user to say whether to continue.
- Late fees and partial payments are not checked.

**Honorarios: the transfer.** Run the same query with
`c.ZCONTACTJID='5492614163565@s.whatsapp.net'` and `LIMIT 15`, then read the
images and PDFs from newest to oldest until one is a transfer **to the chosen
person**: recipient CVU or CUIT from the table, or the person's name. Nico also
sends transfers to other people (for example "Asociacion Civil Salvando
Patas"): skip them. Two formats seen:

- Mercado Pago "Comprobante de transferencia": shows origin and destination with name, CVU and CUIT.
- A dark app screenshot ("Esta transacción es operada por Nvio Argentina"): shows only the destination ("Titular de la cuenta", CVU, CUIT). The payer is Nico because he sent it.

Take the amount and the date. Then:

- Nothing found in the last 15 media: stop and say so.
- An older transfer is not a reason to stop: the duplicate checks below and in step 3 decide whether it was already invoiced. If it is more than 10 days old, add a warning for step 5 that the invoice is issued late.

**Both cases: already filed in Drive?** Open the issuer's folder (see Drive
folders and Drive access). In each month subfolder from the payment's month to
the current month, open the case's subfolder (`Alquiler` or `Honorarios
profesionales`) and look for a receipt that is this same payment next to an
invoice PDF. Match by file name first (`comprobante-pago-YYYY-MM` or
`transferencia-<fecha>-<monto>`), then open any candidate and compare date,
amount and operation number with the WhatsApp image. A match with an invoice
next to it means the payment is already invoiced: stop and show both files.
This check runs before, and does not replace, the ARCA check in step 3.

**Both cases: confirm before ARCA.** With every check above passed, and before
opening ARCA, say in one or two lines what will be invoiced and why, and wait:
issuer, amount, and the payment it comes from (date, and payer for the rent),
plus any warning from step 1. For example: "Voy a facturar $1.500.000 como
Aixa: honorarios de octubre 2026, por la transferencia de Nico del 03/11.
¿Ok?". Continue only on "ok". Anything else: stop and do what the user says.

## 2. Sign in to ARCA

Use the chrome-devtools MCP, never the Claude in Chrome extension: the
extension is tied to a Chrome profile that is not the one where the user signs
in to ARCA. If Chrome shows "Allow remote debugging?", tell the user to accept
it. Open your own tab on
`https://auth.afip.gob.ar/contribuyente_/login.xhtml`. If the tab shows the
ARCA portal instead of the login form, the session is already open: go on.
Otherwise say in one line that the login is open in that tab and you are
waiting, and ask the user to sign in with the issuer's account (always Mariano
for the rent) and write "ok". Wait for the "ok", then check that the portal
header shows the issuer's name. Never type the CUIT, the CUIL or the clave
fiscal, and never press "Siguiente" or "Ingresar".

## 3. Pre-checks in ARCA

In RCEL, Consultas, then Buscar:

- **Alquiler:** "Desde" set to the 1st of the previous month. This month's invoice already exists: stop and report it. The previous month's is missing: report it. Only check from 2026-11 on: nothing earlier was invoiced, and the first one is 00001-00000088.
- **Honorarios:** "Desde" set to the transfer date. An invoice for the same amount on or after that date means the transfer is probably already invoiced: show it and ask.

Report every anomaly from steps 1 and 3 together and wait. With no anomaly,
carry on without asking.

## 4. Fill the invoice

Fill only what ARCA requires, plus the activity: the less data on the invoice, the better. Leave every other field empty, and never add anything this file does not list.

Portal home, "Comprobantes en línea" (when it is not among "Más utilizados",
open "Ver todos" and click the "COMPROBANTES EN LÍNEA" card; it opens a new
RCEL tab), then the issuer's name, Generar Comprobantes.

1. Point of sale and Factura C. Option text has a leading space, so `fill` fails on these selects: set the value by script and fire `change`.
2. Date today; Servicios (`idConcepto` = 2); period (`periodoFacturadoDesde`, `periodoFacturadoHasta`): for the rent, the current month; for honorarios, the month before the transfer's month; payment due date today. Select the activity in `actiAsociadaId` (rent `681098`, honorarios from the table): the user wants it even if it is optional. The rent's activity did not show on the summary or the PDF of invoice 00000088, and the user accepted that: do not report it as a problem.
3. Receiver: IVA Consumidor Final (`idIVAReceptor` = 5). Tick Transferencia Bancaria (`formadepago6`): ARCA requires a condición de venta ("Debe ingresar al menos una condición de venta", seen on 2026-11-11). Tick no other one.
   - Alquiler: never type the tenant's CUIT. Ask the user to type it in the receiver field, with no dashes, press Tab and write "ok", and wait. Then check that ARCA filled the name and address and that they match the fixed data.
   - Honorarios: no document. If ARCA asks for one because of the amount, stop and tell the user.
4. Line with the detail above, price with no separators. In `detalle_medida1`, "seleccionar..." and "unidades" share the value 7: select "unidades" by setting `selectedIndex` to its option, not by value. Check that the total matches the receipt or the transfer.
5. Continue to the summary (step 4 of 4) and **stop**.

## 5. Ask for the OK

Show issuer, receiver, period, detail, total and any warning. Do not press
"Confirmar Datos..." without an explicit yes for this invoice: once issued, it
can only be undone with a credit note.

## 6. Emit and file

1. Press "Confirmar Datos...". On 2026-11-11 (Aixa) a page dialog "Generar Comprobante" asked "¿Confirma la Operación?": press its "Confirmar" (the user's yes covers it). On 2026-11-03 (rent) there was none. The page then adds "Comprobante Generado" at the bottom. "Imprimir..." downloads the PDF to `~/Downloads` as `<CUIT sin guiones>_011_<punto de venta>_<number>.pdf`, which gives the invoice number.
2. File in Drive as in Drive folders, in Chrome (see Drive access). Open the issuer's folder, then the month's subfolder, then the case's subfolder, creating each one that is missing (New, New folder).
3. Upload the invoice and the receipt, one file at a time: New, File upload, using `upload_file` on that menu item. chrome-devtools only uploads files inside the session's working directory (checked on 2026-11-11: `/Users/mariano/Projects` and the scratchpad are refused). Copy both files first to a temporary folder `.factura-tmp/` in the working directory, rename the receipt as in the fixed data, and delete the folder afterwards, even if the upload fails, so it never ends up in a commit. Reload the case's subfolder and check that both files are there.
4. **Alquiler only** (skip for honorarios): load the invoice in the rent group with a short message, **without sending it**. The user always presses send: never press Return or the send button.
   - Message: greets Gabriela by name with the time of day, says this is the month's invoice, and thanks her, as in "Hola Gabriela! Buen día. Te dejo la factura de noviembre. Gracias como siempre!". Change the wording every time. No opening "¡" or "¿". Never mention her personal situation.
   - Read the `orca computer` guide (`orca skills get computer-use`), then open the window and the chat as in step 3 of `aumento-alquiler`, chaining the steps in one command. If the message field already has text, or a file preview is open, leave them alone and use the fallback.
   - `osascript -e 'set the clipboard to POSIX file "<pdf>"'`, click "Compose message", `orca computer hotkey --key CmdOrCtrl+V`. A preview opens with "Caption text field". Set the message with `orca computer set-value --element-index <caption>` and read it back.
   - Fallback: if any step fails, say so and put the message in the chat output. The PDF is in `~/Downloads`.
5. Close the tabs you opened and report the invoice number and the Drive link of the case's subfolder. For the rent, also say whether the invoice is loaded and unsent, and that the clipboard was replaced.

## Changing activities (not part of a run)

A new activity is only saved after the last screen of the Registro Único Tributario flow: confirm it, press SIGUIENTE, then CONFIRMAR on "Confirmación de datos". Seeing it listed after a reload proves nothing: check the Registro's home page.

## Never

- Change the monotributo, the activities or any other ARCA data.
- Type a CUIT, a CUIL or the clave fiscal in ARCA. The user types them.
- Invoice the rent without a receipt from the current month.
- Invoice as a company, or as a person other than the one signed in.
- Emit without an explicit yes.
- Send anything on WhatsApp. Only the user does.
- Upload to any Google account other than marianoggf@gmail.com.

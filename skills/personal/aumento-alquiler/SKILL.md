---
name: aumento-alquiler
description: >-
  Prepare the rent increase notice for Gabriela, Torres Agustinas 12°8: get the
  amount from calcular-aumento-alquiler, write the message in my tone and leave
  it unsent in the WhatsApp group, or show it in chat if WhatsApp cannot be
  reached. Run it a few days before the 1st of an adjustment month. Use on the
  literal "/aumento-alquiler" and on plain asks to notify this rent's increase.
  Never sends the message.
---

# Aviso de aumento del alquiler

Answer in Spanish and keep it short: the user does not want extra text.

## 1. Get the amount

Run `calcular-aumento-alquiler` for the month. If the ICL value is not out yet, or the API fails, report that and stop: no amount means no message.

## 2. Write the message

Read the user's own messages about this first, to match the tone and avoid repeating the wording:

```bash
cd ~/Library/Group\ Containers/group.net.whatsapp.WhatsApp.shared/ && sqlite3 -readonly -separator ' | ' ChatStorage.sqlite "SELECT datetime(m.ZMESSAGEDATE+978307200,'unixepoch','localtime'), m.ZTEXT FROM ZWAMESSAGE m JOIN ZWACHATSESSION c ON c.Z_PK=m.ZCHATSESSION WHERE c.ZCONTACTJID='120363381899870748@g.us' AND m.ZISFROMME=1 AND (m.ZTEXT LIKE '%aument%' OR m.ZTEXT LIKE '%ajust%' OR m.ZTEXT LIKE '%diferencia%' OR m.ZTEXT LIKE '%alquiler%') ORDER BY m.ZMESSAGEDATE DESC LIMIT 10;"
```

The tone, taken from those messages:

- Greets her by name with the day or time, and sometimes asks how she is: "Hola Gabriela, buen domingo, como va?".
- Short paragraphs, one fact each, and plain language. It does not explain the index or the formula.
- Thanks her at the end, and may add "Cualquier cosa avisame".
- Amounts with dots: $953.640.
- No opening "¡" or "¿": "Muchas gracias!", "como va?". One past message used "¡": do not copy it.

Change the wording every time. Never mention her personal situation.

Which message depends on whether she already paid. Check for receipts from the adjustment month on, with the query in step 1 of the `factura` skill:

- **Not paid yet:** the new amount, the month it applies from, and the last month it lasts ("hasta junio"). The past messages were all late notices, so this case has no example to follow.
- **Already paid at the old rent:** a light admission that the user forgot, as in "se me pasó". Then the new amount, the difference for each month paid short, and the total to transfer. It was never her mistake.

Keep the monthly rent and any one-time difference clearly apart, and say what she pays in the following months. In August 2026 a message mixed them ("Total a transferir de agosto a octubre"), and she paid a different amount from the one it meant.

## 3. Load it in WhatsApp, without sending

The user always presses send. **Never press Return or the send button**, and never type the message key by key, because Return sends it.

WhatsApp Desktop is driven with `orca computer` (bundle `net.whatsapp.WhatsApp`). Read its version-matched guide first with `orca skills get computer-use`. Chain these steps in one command, because the window disappears when WhatsApp loses the foreground:

1. Open the window: `osascript -e 'tell application "WhatsApp" to activate' -e 'delay 0.5' -e 'tell application "System Events" to tell process "WhatsApp" to click menu item 5 of menu 1 of menu bar item 2 of menu bar 1'` ("Open main window").
2. Open the group "[Alquiler] 12°8 - Comprobantes", and check that its name is in the chat's header.
3. Look at the "Compose message" field. If it already has text, or a file preview is open, leave them alone: that is the user's, so go to the fallback below.
4. Set the text with `orca computer set-value --element-index <Compose message>`, then read the field back to check it.

**Fallback:** if any step fails, put the full message in the chat output instead, and say that it could not be loaded.

## 4. Report

- What `calcular-aumento-alquiler` reported.
- Whether the message is loaded and unsent in the group. If it is not, the message itself.

## Never

- Send the message. Only the user does.
- Overwrite something already in the chat's message field.

---
name: rotate-aws-key
description: >-
  Rotate the user's AWS IAM access key with `smile-cli aws rotate`, without
  asking for any 2FA code, then check that AWS and smile-cli both show the new
  key. Use on the literal "/rotate-aws-key", on the Access-Key-Monitoring
  "IAM Access Key Alert" Slack message ("Found 1 access keys older than 80
  days ... Please run smile-cli aws rotate"), on smile-cli refusing to run
  because "Your access keys require rotation", and on asks like "rotá la
  clave de AWS" or "rotate my AWS key".
---

# Rotate AWS key

`smile-cli aws rotate` runs `aws-vault rotate smile-security`. It creates a
new access key, stores it in aws-vault, and deletes the old one. smile-cli
warns at 80 days and refuses to run at 90.

## How 2FA works here (no hardware key)

The user has no YubiKey. `~/.zshrc` sets `AWS_VAULT_PROMPT=ykman`, and
`~/bin/ykman` is the user's own shell script that pretends to be ykman. It
prints the AWS TOTP code with
`oathtool --totp` from the keychain item `smile-totp` / `aws-marianogonzalez`.
So aws-vault gets every code by itself and nobody types one. Never tell the
user to touch a key or type a code, and never edit that script.

A TOTP code is valid for 30 seconds and AWS rejects the same code twice. If
two MFA calls fall in the same 30-second window, the second fails with
`MultiFactorAuthentication failed with invalid MFA one time pass code`. That
is what made the first try on 2026-11-01 fail. Opening a session first (step
2) means the rotation starts from the cached session and needs fewer new codes.

## Steps

1. **Read the alert.** If it came from Slack, note the key id and its age.
   Nothing else in the thread needs an answer.

2. **Open a session and check the code works.**

   ```
   AWS_CONFIG_FILE=~/.smile/aws/config aws-vault exec smile-security -- aws sts get-caller-identity
   ```

   It must print the `arn:aws:iam::777170570448:user/marianogonzalez` identity.
   If it fails with an MFA error, the keychain secret or the MFA device is
   out of sync: stop and tell the user. Do not start the rotation.

3. **Rotate.** The command asks for `yes` on a TTY and then waits 30 seconds,
   so give it a pseudo-terminal and filter out the spinner:

   ```
   printf 'yes\n' | script -q /dev/null smile-cli aws rotate 2>&1 \
     | sed 's/\x1b\[[0-9;]*[a-zA-Z]//g' | tr '\r' '\n' \
     | grep -v "pong meanwhile" | grep -v "only .yes. is accepted" | tail -25
   ```

   Use a 5-minute timeout. Use `smile-cli aws rotate`, not `aws-vault rotate`
   directly: after rotating, smile-cli also writes the new key date to
   `~/.smile/smile-cli.yaml`, and without that it keeps blocking.

   Success looks like `Created new access key ****XXXX`, `Deleted old access
   key ****YYYY`, `Finished rotating access key`.

4. **If it failed, find out at which step.**
   - Failed at `Creating a new access key` with the MFA error: nothing
     changed. Run step 2 again, then step 3 once more.
   - Failed after `Created new access key`: aws-vault already holds the new
     key, and the old one may still be active in IAM. List the keys (step 5).
     If two are active, delete the old one, the one from the alert, with
     `aws iam delete-access-key --access-key-id <old id>` inside the same
     `aws-vault exec` wrapper. Do not run `smile-cli aws rotate` again. If
     the date in `smile-cli.yaml` (step 5) is still the old one, tell the
     user.
   - Stop after two failed tries and report the exact error.

5. **Verify.**

   ```
   AWS_CONFIG_FILE=~/.smile/aws/config aws-vault exec smile-security -- \
     aws iam list-access-keys --query 'AccessKeyMetadata[].[AccessKeyId,Status,CreateDate]' --output text
   grep -A1 "^access_key:" ~/.smile/smile-cli.yaml
   ```

   There must be exactly one `Active` key, created today, and
   `create_date` in `smile-cli.yaml` must match its `CreateDate`.

## Report

In the user's language, short:

- the new key, by its last four characters only, and its creation date
- the old key from the alert, deleted
- smile-cli updated, and the next rotation date (creation date + 90 days)
- any failed try, at which step, and that it changed nothing (or what it
  changed)

Never print a full access key id or any secret.

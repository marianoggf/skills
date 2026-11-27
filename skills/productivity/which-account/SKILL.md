---
name: which-account
description: >
  Say which account Claude Code is signed in with: personal or Smile. Reads the
  signed-in account from this session's config folder (CLAUDE_CONFIG_DIR, else
  the home folder) and answers in one line. Use on
  "/which-account" and on plain asks like "is this my personal or Smile
  account?", "which account am I on?", "am I logged in with work?".
---

# Which account

Read the signed-in Claude account. A session started with `CLAUDE_CONFIG_DIR` (Herdr's
`bin/claude-account` does this for the personal account) keeps its sign-in in that folder,
not in `~/.claude.json`:

```bash
python3 -c "import json,os;d=os.environ.get('CLAUDE_CONFIG_DIR') or os.path.expanduser('~');a=json.load(open(os.path.join(d,'.claude.json'))).get('oauthAccount') or {};print(a.get('emailAddress'),'|',a.get('organizationName'),'|',os.environ.get('CLAUDE_CONFIG_DIR') or 'default')"
```

- Email ends in `@smile.io` or the organization is `Smile` → **Smile account**.
- Anything else → **personal account**.
- No `oauthAccount` (API key or not signed in) → say so, and check `ANTHROPIC_API_KEY` is set.

Answer in one line: the verdict in bold, then the email in a code span. Nothing else.

Example: **Smile account**: `mariano.gonzalez@smile.io`.

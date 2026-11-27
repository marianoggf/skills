---
name: snel-publish
description: >-
  Publish or read a page on snel, Smile's internal static-site host
  (https://{name}.snel.smilehq.co), after making sure the snel plugin is on
  its latest version. Use this for every snel request — "publish this to
  snel", "put this page on snel", "deploy this HTML", "share this page",
  "read a snel page", or any ask for a quick live URL for HTML, optionally
  with a custom name or password.
---

# Publish to snel, latest version first

A thin wrapper around the `snel` command that checks for a newer snel plugin
release before doing the work. The plugin no longer ships a publish skill: it
brings snel's MCP server (the `guide` and `cli_login` tools) and makes sure the
`snel` command is installed (`~/.local/bin/snel`).

## Steps

1. Run the update check:

   ```bash
   bash ~/.claude/skills/snel-publish/scripts/check_update.sh
   ```

   It refreshes the `smile-io` marketplace (at most once every 24h), compares the
   installed snel version against the published one, and installs the newer one
   when there is one. It never fails the run — a network problem or a missing
   marketplace just prints a note and falls through to step 2.

2. Do the actual publish or read with the `snel` command. Before the first snel
   use in the session, call the snel server's `guide` tool and follow it; when
   that tool is not in the session, ask once to connect snel (`/mcp`, snel,
   Authenticate), or follow `snel docs agents` instead. Then, passing along
   whatever the user asked for (target files, custom name, password):

   - Publish: `snel publish <folder or file.html> --name <name> --json`. Add
     `--restricted` for something meant for the user alone; a password
     (`SNEL_PAGE_PASSWORD`) is only for people outside Smile. Exit 5 means
     someone published since: `snel pull`, re-apply, publish again, never
     `--force` unless the user says so.
   - Read: `snel pull <name> <dir>` (never fetch a snel address).

3. If step 1 printed a line starting with `UPDATED:`, tell the user at the end of
   your reply that a newer snel plugin was installed and a restart of Claude Code
   is needed to load it. The publish itself still went through the version that
   was already loaded in this session, which is expected.

## Notes

- A plugin update only takes effect after a restart, so this skill can never
  publish *with* a version it just installed. That is fine: the point is that the
  update lands, not that it applies immediately.
- If the check reports that snel is not installed, stop and tell the user to run
  `claude plugin install snel@smile-io`.

## Any other repo

No template is defined here, so derive one rather than guessing:

1. Read the repo's `.github/pull_request_template.md` if it has one.
2. Read two or three recent merged pull requests by `marianoggf` or
   `diegonakamashi` — `gh api "repos/<owner>/<repo>/pulls?state=closed&per_page=100"`,
   filtered on `.merged_at != null` and those logins. If neither has one, use
   recent merged pull requests by any human author, ignoring bots
   (`renovate[bot]`, `dependabot[bot]`, `github-actions[bot]`).
3. Copy what those pull requests actually do: the heading level, the ticket
   line's exact label, and the section names and their order. The ticket itself
   still goes in as a full Linear link, as above, whatever label those pull
   requests use.
   Leave out any rollback-instructions or additional-checks section, even when the
   repo's checked-in template has one — these descriptions do not carry them.
4. Where the checked-in template and the real pull requests disagree, follow the
   real pull requests.
5. Say in your reply which pull requests you took the shape from, so the user can
   check the call.


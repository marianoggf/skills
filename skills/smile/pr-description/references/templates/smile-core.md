## smile-core

Ruby API. Backend changes, so there is usually nothing to screenshot — add a
`# Screenshots` section only when the change is genuinely visible (a mailer, an
admin view). Level-1 headings.

````markdown
**LINEAR Ticket:** [ACT-XXXX](https://linear.app/smile/issue/ACT-XXXX)

# Description

# How has this been tested?

## Manual testing

- **TODO:** what still has to be run by hand

## Automated testing

# Deployment dependencies
````

- **Manual testing** is bullets — the commands you ran with their result line,
  "Not checked in the app yet." when that was a deliberate call, or a
  `- **TODO:**` line when it still has to happen.
- **Automated testing** is prose: what the new cases cover, and the point worth
  making about them (which fail without the fix, which are regression guards).
  Finish with the command and its result line, e.g. `bundle exec rspec … — 20
  examples, 0 failures. standardrb clean.`
- **Deployment dependencies** is one line, usually `None.`


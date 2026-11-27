## smile-babelfish

Ruby gem and GitHub action. No UI, so never a screenshots section. Level-1
headings.

````markdown
**LINEAR Ticket:** [ACT-XXXX](https://linear.app/smile/issue/ACT-XXXX)

# Description

# How has this been tested?

## Manual testing

- **TODO:** what still has to be run by hand

## Automated testing
````

- **Short form for maintenance.** Most pull requests here are dependency bumps
  and one-line fixes, and they skip the headings entirely: the ticket link, then
  two short paragraphs — what moved and why it is safe, then how it was verified
  with the test count. Use the short form when the diff is a lockfile, a version
  pin, or a single mechanical change; use the full template when there is real
  behaviour to describe.


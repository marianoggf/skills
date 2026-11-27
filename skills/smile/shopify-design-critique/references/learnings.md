# Learnings

Mistakes from past runs and fixes not yet folded into the rules. Newest first.
Each entry: date, what happened, suggested change, status (open / done).

## 2026-10-16: first evaluation round (3 test reviews)

- **Verdict did not match the findings.** A report said "Ready after the
  blockers" with no Blocker in the table. Suggested change: the verdict must
  follow from the highest severity found. Open.
- **App block missing `{{ block.shopify_attributes }}`.** Not checked, so the
  theme editor cannot select the block. Suggested change: add it to the
  storefront code pass. Open.
- **Referenced assets not checked.** A block linked an image that was not in
  `assets/`. Suggested change: check every `asset_url` target exists. Open.
- **Character count guessed.** A report said a name was 47 characters; it
  was 41. Suggested change: count with a command (`printf %s '...' | wc -m`)
  before citing a length limit. Open.
- **Layout shift and stylesheet placement not checked.** Suggested change:
  add to the storefront performance checks. Open.

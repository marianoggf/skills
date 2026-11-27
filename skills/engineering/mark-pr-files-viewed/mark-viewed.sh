#!/usr/bin/env bash
# Mark a PR's translation, test and mock files as "Viewed" on GitHub.
# Usage: mark-viewed.sh <pr-url | number> [-R owner/repo] [--only translations|tests|mocks] [--dry-run] [--unview]
set -euo pipefail

pr="" repo="" only="all" dry=0 unview=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    -R|--repo) repo="$2"; shift 2 ;;
    --only) only="$2"; shift 2 ;;
    --dry-run) dry=1; shift ;;
    --unview) unview=1; shift ;;
    *) pr="$1"; shift ;;
  esac
done

if [[ "$pr" =~ github\.com/([^/]+)/([^/]+)/pull/([0-9]+) ]]; then
  owner="${BASH_REMATCH[1]}" name="${BASH_REMATCH[2]}" number="${BASH_REMATCH[3]}"
else
  if [[ -z "$pr" ]]; then pr="$(gh pr view --json number --jq .number)"; fi
  number="$pr"
  [[ -z "$repo" ]] && repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
  owner="${repo%%/*}" name="${repo##*/}"
fi

# Translation / localisation files, any ecosystem.
translations_re='(^|/)(translations?|locales?|i18n|l10n|lang|langs|languages)/|\.lproj/|\.(po|pot|mo|xliff|xlf|arb|strings|stringsdict|resx)$|(^|/)values-[a-z]{2}(-r?[A-Z]{2})?/strings\.xml$'
# Test files: test dirs and test-named files, any ecosystem.
tests_re='(^|/)(tests?|specs?|__tests__|__mocks__|__snapshots__|e2e|cypress|playwright|testdata|test-helpers|spec_helpers?)/|(_test|_spec|\.test|\.spec|-test|-spec|Test|Tests|Spec|IT)\.[A-Za-z0-9]+$|(^|/)test_[^/]+\.py$|(^|/)conftest\.py$|\.snap$'
# Mock data: Mirage, fixtures, mock modules. Docs about them stay open.
mocks_re='^(?!(docs?|documentation)/)(.*/)?(mirage|fixtures|__fixtures__|mocks?)/|\.(mocks?|fixtures?)\.[A-Za-z0-9]+$'

case "$only" in
  translations) pattern="$translations_re" ;;
  tests) pattern="$tests_re" ;;
  mocks) pattern="$mocks_re" ;;
  all) pattern="($translations_re)|($tests_re)|($mocks_re)" ;;
  *) echo "--only must be translations, tests or mocks" >&2; exit 1 ;;
esac

files_json="$(gh api graphql --paginate -F owner="$owner" -F name="$name" -F number="$number" -f query='
query($owner:String!,$name:String!,$number:Int!,$endCursor:String){
  repository(owner:$owner,name:$name){ pullRequest(number:$number){ id
    files(first:100, after:$endCursor){ pageInfo{hasNextPage endCursor} nodes{ path viewerViewedState } } } } }' \
  --jq '.data.repository.pullRequest as $p | $p.files.nodes[] | {id:$p.id, path, state:.viewerViewedState}')"

pr_id="$(jq -rs '.[0].id // empty' <<<"$files_json")"
[[ -z "$pr_id" ]] && { echo "No files found for $owner/$name#$number" >&2; exit 1; }

want_state=$([[ $unview -eq 1 ]] && echo VIEWED || echo UNVIEWED_OR_DISMISSED)
targets=(); while IFS= read -r line; do [[ -n "$line" ]] && targets+=("$line"); done < <(jq -rs --arg re "$pattern" --arg want "$want_state" '
  .[] | select(.path | test($re)) |
  select(if $want == "VIEWED" then .state == "VIEWED" else .state != "VIEWED" end) | .path' <<<"$files_json")
already=$(jq -rs --arg re "$pattern" --arg u "$unview" '[.[] | select(.path|test($re)) | select(if $u=="1" then .state!="VIEWED" else .state=="VIEWED" end)] | length' <<<"$files_json")
total=$(jq -rs 'length' <<<"$files_json")

echo "$owner/$name#$number: $total files, ${#targets[@]} to $([[ $unview -eq 1 ]] && echo unview || echo mark viewed), $already already done"
printf '  %s\n' "${targets[@]+"${targets[@]}"}"
[[ $dry -eq 1 || ${#targets[@]} -eq 0 ]] && exit 0

mutation=$([[ $unview -eq 1 ]] && echo unmarkFileAsViewed || echo markFileAsViewed)
for ((i=0; i<${#targets[@]}; i+=25)); do
  body=""; j=0
  for path in "${targets[@]:i:25}"; do
    esc="$(jq -Rn --arg p "$path" '$p')"
    body+="m$j: $mutation(input:{pullRequestId:\"$pr_id\", path:$esc}){ clientMutationId } "
    j=$((j+1))
  done
  gh api graphql -f query="mutation { $body }" >/dev/null
done
echo "Done."

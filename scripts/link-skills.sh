#!/usr/bin/env bash
set -euo pipefail

# Links every skill in this repo into the local skill directories each agent
# harness reads:
#   - ~/.claude/skills: Claude Code
#   - ~/.agents/skills: Codex and other Agent Skills-compatible harnesses
# Each entry is a symlink into this repo, so a `git pull` keeps installed
# skills current. Re-run it after adding, removing, or renaming a skill.
#
# A real folder already sitting where a link goes (an old copy) is moved to
# ~/.Trash/skills-replaced-<timestamp>/<dest>/, never deleted.
#
# Usage: scripts/link-skills.sh [--dry-run]

REPO="$(cd "$(dirname "$0")/.." && pwd)"
DESTS=("$HOME/.claude/skills" "$HOME/.agents/skills")
DRY_RUN=0
[ "${1:-}" = "--dry-run" ] && DRY_RUN=1
BACKUP="$HOME/.Trash/skills-replaced-$(date +%Y%m%d-%H%M%S)"

names=()
srcs=()
while IFS= read -r -d '' skill_md; do
  src="$(dirname "$skill_md")"
  names+=("$(basename "$src")")
  srcs+=("$src")
done < <(find "$REPO/skills" -mindepth 3 -maxdepth 3 -name SKILL.md -print0 | sort -z)

for DEST in "${DESTS[@]}"; do
  # A destination that is itself a link into this repo would make us write the
  # per-skill links back into the repo's own tree.
  if [ -L "$DEST" ]; then
    resolved="$(readlink -f "$DEST")"
    case "$resolved" in
      "$REPO" | "$REPO"/*)
        echo "error: $DEST is a symlink into this repo ($resolved). Remove it and re-run." >&2
        exit 1
        ;;
    esac
  fi

  [ "$DRY_RUN" = 1 ] || mkdir -p "$DEST"

  for i in "${!names[@]}"; do
    name="${names[$i]}"
    src="${srcs[$i]}"
    target="$DEST/$name"

    if [ -L "$target" ] && [ "$(readlink "$target")" = "$src" ]; then
      continue
    fi

    if [ "$DRY_RUN" = 1 ]; then
      if [ -e "$target" ] && [ ! -L "$target" ]; then
        echo "would replace folder $target"
      else
        echo "would link $target -> $src"
      fi
      continue
    fi

    if [ -e "$target" ] && [ ! -L "$target" ]; then
      mkdir -p "$BACKUP/$(basename "$(dirname "$DEST")")"
      mv "$target" "$BACKUP/$(basename "$(dirname "$DEST")")/$name"
      echo "moved old $target to $BACKUP"
    fi

    ln -sfn "$src" "$target"
    echo "linked $target -> $src"
  done
done

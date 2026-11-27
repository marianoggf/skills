#!/usr/bin/env bash
set -euo pipefail

# Prints every skill as <bucket>/<name>, one per line.

REPO="$(cd "$(dirname "$0")/.." && pwd)"
find "$REPO/skills" -mindepth 3 -maxdepth 3 -name SKILL.md \
  | sed -E "s#^$REPO/skills/##; s#/SKILL.md\$##" \
  | sort

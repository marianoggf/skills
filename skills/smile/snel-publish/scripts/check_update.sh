#!/usr/bin/env bash
# Refresh the smile-io marketplace and update the snel plugin if a newer
# version is published. Prints one line of status; exits 0 even when the
# update fails, so publishing is never blocked by a stale marketplace.
set -uo pipefail

PLUGINS_DIR="${HOME}/.claude/plugins"
MARKET="${PLUGINS_DIR}/marketplaces/smile-io"
MAX_AGE_HOURS=24

version_of() {  # <json file> <dotted.path>
  python3 - "$@" <<'PY'
import json, sys
try:
    node = json.load(open(sys.argv[1]))
    for key in sys.argv[2].split('.'):
        node = node[int(key)] if isinstance(node, list) else node[key]
    print(node)
except Exception:
    print('')
PY
}

installed="$(version_of "${PLUGINS_DIR}/installed_plugins.json" 'plugins.snel@smile-io.0.version')"
if [[ -z "${installed}" ]]; then
  echo "snel plugin is not installed — run: claude plugin install snel@smile-io"
  exit 0
fi

# Only hit the network when the marketplace clone is older than MAX_AGE_HOURS.
stale="$(python3 - "${PLUGINS_DIR}/known_marketplaces.json" "${MAX_AGE_HOURS}" <<'PY'
import json, sys
from datetime import datetime, timezone
try:
    stamp = json.load(open(sys.argv[1]))['smile-io']['lastUpdated']
    age = (datetime.now(timezone.utc) - datetime.fromisoformat(stamp.replace('Z', '+00:00')))
    print('yes' if age.total_seconds() > float(sys.argv[2]) * 3600 else 'no')
except Exception:
    print('yes')
PY
)"

if [[ "${stale}" == "no" ]]; then
  echo "snel ${installed} (marketplace checked within the last ${MAX_AGE_HOURS}h)"
  exit 0
fi

claude plugin marketplace update smile-io >/dev/null 2>&1 \
  || { echo "snel ${installed} (marketplace refresh failed — publishing with the installed version)"; exit 0; }

available="$(version_of "${MARKET}/plugins/snel/.claude-plugin/plugin.json" 'version')"
by_commit=""
if [[ -z "${available}" ]]; then
  # The manifest has no version on purpose: Claude Code takes the
  # marketplace commit as the version (a 12-character sha).
  available="$(git -C "${MARKET}" rev-parse HEAD 2>/dev/null | cut -c1-${#installed})"
  by_commit="yes"
fi
if [[ -z "${available}" || "${available}" == "${installed}" ]]; then
  echo "snel ${installed} is up to date"
  exit 0
fi

if [[ -z "${by_commit}" ]]; then
  newest="$(printf '%s\n%s\n' "${installed}" "${available}" | sort -V | tail -1)"
  if [[ "${newest}" == "${installed}" ]]; then
    echo "snel ${installed} is up to date (marketplace has ${available})"
    exit 0
  fi
fi

if claude plugin update snel@smile-io >/dev/null 2>&1; then
  echo "UPDATED: snel ${installed} -> ${available}; restart Claude Code to load it. This run uses ${installed}."
else
  echo "snel ${available} is available but the update failed — run: claude plugin update snel@smile-io"
fi

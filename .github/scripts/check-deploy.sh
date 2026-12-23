#!/usr/bin/env bash
# Waits until a live deployment serves the code of the commit being checked.
#
#   check-deploy.sh <name> <folder> <url> <json-field>
#
# Reads the deployed commit from <url> (a JSON document, field <json-field>)
# and passes once that commit has the same <folder> as $TARGET_SHA, so a
# deploy that skipped commits which didn't touch <folder> still counts.
# Needs full git history (actions/checkout with fetch-depth: 0).
#
# Env: TARGET_SHA (required), TIMEOUT_SECONDS (default 1200), INTERVAL_SECONDS (default 30)
set -uo pipefail

name="$1" folder="$2" url="$3" field="$4"
timeout="${TIMEOUT_SECONDS:-1200}"
interval="${INTERVAL_SECONDS:-30}"
deadline=$(( $(date +%s) + timeout ))
last=""

echo "Waiting for $name ($url) to serve $folder/ as of ${TARGET_SHA:0:7}"

while :; do
  body=$(curl -fsS --max-time 60 -H 'Cache-Control: no-cache' "$url?ts=$(date +%s)" 2>/dev/null || true)
  live=$(printf '%s' "$body" | jq -r --arg f "$field" '.[$f] // empty' 2>/dev/null || true)

  if [ -z "$live" ] || [ "$live" = "null" ] || [ "$live" = "unknown" ]; then
    state="no commit reported"
  elif ! git cat-file -e "$live^{commit}" 2>/dev/null; then
    state="live commit ${live:0:7} is not in this repository's history"
  elif git diff --quiet "$live" "$TARGET_SHA" -- "$folder"; then
    echo "✔ $name is up to date: live commit ${live:0:7} has the same $folder/ as ${TARGET_SHA:0:7}"
    exit 0
  else
    state="live commit ${live:0:7} has different $folder/ files"
  fi

  if [ "$state" != "$last" ]; then echo "  $(date -u +%H:%M:%S) $state"; last="$state"; fi

  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "::error title=$name is not serving the latest code::After $((timeout / 60)) minutes, $url still reports: $state. Check that the deploy succeeded and that this address points at the deployment built from main."
    exit 1
  fi
  sleep "$interval"
done

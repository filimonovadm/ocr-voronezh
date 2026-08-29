#!/usr/bin/env bash
#
# Adds or overrides environment variables on a Yandex Serverless Container
# without touching the running image.
#
# Why this script exists: `yc serverless container revision deploy --environment`
# REPLACES the whole variable set rather than merging into it. Passing only the
# new variable would silently wipe JWT_SECRET, SA_KEY_B64 and the OAuth
# credentials, taking the API down. So the current values must be read back and
# resent verbatim - and since they are secrets, they are never printed.
#
# Dry-run by default: prints the resulting command with values masked and exits.
# Pass --apply to actually deploy a new revision.
#
# Usage:
#   scripts/set-container-env.sh --profile eminov --container-id bbapj38fh9o66bhk59k0 \
#       CONSENT_ENFORCE=true
#   scripts/set-container-env.sh --profile eminov --container-id bbapj38fh9o66bhk59k0 \
#       CONSENT_ENFORCE=true --apply

set -euo pipefail

PROFILE=""
CONTAINER_ID=""
APPLY=0
# macOS ships bash 3.2, which has neither mapfile nor safe empty-array expansion
# under `set -u`, so overrides are accumulated as newline-separated text.
OVERRIDES=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)      PROFILE="$2"; shift 2 ;;
    --container-id) CONTAINER_ID="$2"; shift 2 ;;
    --apply)        APPLY=1; shift ;;
    *=*)            OVERRIDES="${OVERRIDES}$1"$'\n'; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$PROFILE" || -z "$CONTAINER_ID" || -z "$OVERRIDES" ]]; then
  echo "Usage: $0 --profile <yc-profile> --container-id <id> KEY=VALUE [KEY=VALUE ...] [--apply]" >&2
  exit 2
fi

YC=(yc --profile "$PROFILE")

REVISION_ID="$("${YC[@]}" serverless container revision list \
  --container-id "$CONTAINER_ID" --format json \
  | python3 -c 'import sys,json; rs=json.load(sys.stdin); print(sorted(rs, key=lambda r: r["created_at"])[-1]["id"])')"

REVISION_JSON="$("${YC[@]}" serverless container revision get --id "$REVISION_ID" --format json)"

# Environment lives under image.environment, not at the top level - reading the
# top-level key returns nothing and would produce an empty variable set.
ARGS=()
while IFS= read -r line; do
  ARGS+=("$line")
done < <(
  REV="$REVISION_JSON" OVR="$OVERRIDES" python3 <<'PY'
import json, os

rev = json.loads(os.environ["REV"])
env = dict(rev.get("image", {}).get("environment") or {})
for line in os.environ["OVR"].splitlines():
    if line.strip():
        key, _, value = line.partition("=")
        env[key] = value

for key in sorted(env):
    print("--environment")
    print(f"{key}={env[key]}")
PY
)

echo "container : $CONTAINER_ID"
echo "profile   : $PROFILE"
echo "base rev  : $REVISION_ID"
echo "image     : $(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["image"]["image_url"])')"
echo
echo "resulting environment (values masked):"
for ((i = 1; i < ${#ARGS[@]}; i += 2)); do
  key="${ARGS[i]%%=*}"
  value="${ARGS[i]#*=}"
  # Only the variables being changed are shown in clear - they are the ones the
  # operator needs to eyeball, and they are supplied on the command line anyway.
  if printf '%s' "$OVERRIDES" | grep -qx -- "$key=$value"; then
    printf '  %-24s = %s   <-- CHANGED\n' "$key" "$value"
  else
    printf '  %-24s = <kept, %d chars>\n' "$key" "${#value}"
  fi
done

DEPLOY=(
  "${YC[@]}" serverless container revision deploy
  --container-id "$CONTAINER_ID"
  --image "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["image"]["image_url"])')"
  --service-account-id "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["service_account_id"])')"
  --cores "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["resources"]["cores"])')"
  # yc does not read a bare number as bytes, so the byte count from the API has
  # to be handed back with an explicit unit or it lands outside the valid range.
  --memory "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(int(json.load(sys.stdin)["resources"]["memory"])//1048576, "MB", sep="")')"
  --core-fraction "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["resources"].get("core_fraction", 100))')"
  --concurrency "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["concurrency"])')"
  --execution-timeout "$(printf '%s' "$REVISION_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["execution_timeout"])')"
  "${ARGS[@]}"
)

if [[ "$APPLY" -ne 1 ]]; then
  echo
  echo "DRY RUN - nothing deployed. Re-run with --apply to deploy a new revision."
  exit 0
fi

echo
echo "Deploying new revision..."
# On success yc dumps the whole revision, secrets included, so stdout is dropped
# and only the new revision id is echoed. Failures still surface through stderr.
"${DEPLOY[@]}" >/dev/null
echo "done: $("${YC[@]}" serverless container revision list \
  --container-id "$CONTAINER_ID" --format json \
  | python3 -c 'import sys,json; rs=json.load(sys.stdin); print(sorted(rs, key=lambda r: r["created_at"])[-1]["id"])')"
